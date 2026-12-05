// R5 + R6: Pure JS topological sort + priority scheduler (no LLM)
const CATEGORY_WEIGHT = {
  foundational: 4,
  production_critical: 3,
  advanced: 2,
  optional: 1,
};

function countDependents(concepts) {
  const rev = new Map(concepts.map((c) => [c.id, new Set()]));
  for (const c of concepts) {
    for (const pid of c.prerequisites || []) {
      if (rev.has(pid)) rev.get(pid).add(c.id);
    }
  }
  const memo = new Map();
  function dfs(id, seen = new Set()) {
    if (memo.has(id)) return memo.get(id);
    let total = 0;
    for (const dep of rev.get(id) || []) {
      if (!seen.has(dep)) {
        seen.add(dep);
        total += 1 + dfs(dep, seen);
      }
    }
    memo.set(id, total);
    return total;
  }
  const counts = {};
  for (const c of concepts) counts[c.id] = dfs(c.id);
  return counts;
}

export function computeSchedule({
  concepts,
  profile,
  masteredIds = new Set(),
  struggleIds = new Set(),
  pulledForwardId = null,
}) {
  const initialWeeks = Math.max(1, Number(profile.initial_weeks ?? 3));
  const hoursPerDay = Math.max(0.5, Number(profile.hours_per_day ?? 6));
  const onJobHoursWeek = Math.max(1, Number(profile.on_job_hours_week ?? 3));

  let maxOnJobWeeks = 4;
  if (profile.target_date) {
    const diffDays = Math.max(
      7,
      Math.ceil((new Date(profile.target_date).getTime() - Date.now()) / 86400_000)
    );
    const totalTargetWeeks = Math.max(initialWeeks, Math.ceil(diffDays / 7));
    maxOnJobWeeks = Math.max(1, totalTargetWeeks - initialWeeks);
  }

  const dependentsCount = countDependents(concepts);
  const byId = new Map(concepts.map((c) => [c.id, c]));

  // Score = category weight (4/3/2/1) + dependents count (+ boost if pulled forward, - penalty if deferred by failure)
  const priorityOf = (c) => {
    const base = (CATEGORY_WEIGHT[c.category] || 1) + (dependentsCount[c.id] || 0);
    const pullBoost = pulledForwardId === c.id ? 10 : 0;
    const prereqStruggle = (c.prerequisites || []).some((pid) => struggleIds.has(pid)) ? -5 : 0;
    return base + pullBoost + prereqStruggle;
  };

  // Topological sort prioritizing highest priority among ready concepts
  const remaining = new Set(concepts.map((c) => c.id));
  const ordered = [];
  while (remaining.size > 0) {
    const ready = [];
    for (const id of remaining) {
      const c = byId.get(id);
      const unmet = (c.prerequisites || []).filter((p) => remaining.has(p) && byId.has(p));
      if (unmet.length === 0) ready.push(c);
    }
    const pool = ready.length > 0 ? ready : Array.from(remaining).map((id) => byId.get(id));
    pool.sort((a, b) => priorityOf(b) - priorityOf(a));
    const chosen = pool[0];
    ordered.push(chosen);
    remaining.delete(chosen.id);
  }

  const initialWeekCapacity = Number((hoursPerDay * 5).toFixed(2));
  const initialTotalCap = initialWeeks * initialWeekCapacity;
  const onJobTotalCap = maxOnJobWeeks * onJobHoursWeek;

  const items = [];
  const deferred = [];
  let initialUsed = 0;
  let onJobUsed = 0;

  for (const c of ordered) {
    const hours = Number(c.estimated_hours || 1);
    const priority = priorityOf(c);
    const prereqNames = (c.prerequisites || [])
      .map((pid) => byId.get(pid)?.name)
      .filter(Boolean);
    const status = masteredIds.has(c.id)
      ? "done"
      : struggleIds.has(c.id)
      ? "needs_review"
      : "pending";

    const whyFirst =
      c.category === "foundational"
        ? `Foundational building block (${dependentsCount[c.id] || 0} dependent concepts)`
        : c.category === "production_critical"
        ? `Production-critical invariant (${dependentsCount[c.id] || 0} dependents)`
        : `Scheduled after core foundations (priority ${priority})`;

    const canFitInitial =
      c.category !== "optional" &&
      !struggleIds.has(c.id) &&
      !(c.prerequisites || []).some((p) => struggleIds.has(p)) &&
      initialUsed + hours <= initialTotalCap;

    if (canFitInitial) {
      const weekNum = Math.min(
        initialWeeks,
        Math.floor(initialUsed / Math.max(0.5, initialWeekCapacity)) + 1
      );
      initialUsed += hours;
      items.push({
        concept_id: c.id,
        name: c.name,
        summary: c.summary,
        category: c.category,
        estimated_hours: hours,
        formula_breakdown: c.formula_breakdown,
        priority,
        dependents_count: dependentsCount[c.id] || 0,
        phase: "initial",
        week: weekNum,
        status,
        why_first: whyFirst,
        prerequisites: c.prerequisites || [],
        prerequisite_names: prereqNames,
        sources: c.sources || [],
        exercises: c.exercises || [],
      });
    } else if (onJobUsed + hours <= onJobTotalCap) {
      const onJobWeek =
        initialWeeks +
        Math.min(maxOnJobWeeks, Math.floor(onJobUsed / Math.max(0.5, onJobHoursWeek)) + 1);
      onJobUsed += hours;
      items.push({
        concept_id: c.id,
        name: c.name,
        summary: c.summary,
        category: c.category,
        estimated_hours: hours,
        formula_breakdown: c.formula_breakdown,
        priority,
        dependents_count: dependentsCount[c.id] || 0,
        phase: "on_job",
        week: onJobWeek,
        status,
        why_first: struggleIds.has(c.id)
          ? "Pushed for extra review after quiz score <60%"
          : whyFirst,
        prerequisites: c.prerequisites || [],
        prerequisite_names: prereqNames,
        sources: c.sources || [],
        exercises: c.exercises || [],
      });
    } else {
      deferred.push({
        concept_id: c.id,
        name: c.name,
        summary: c.summary,
        category: c.category,
        estimated_hours: hours,
        formula_breakdown: c.formula_breakdown,
        priority,
        dependents_count: dependentsCount[c.id] || 0,
        phase: "deferred",
        week: null,
        status: "deferred",
        why_first: "Deferred beyond current time budget to protect critical path",
        prerequisites: c.prerequisites || [],
        prerequisite_names: prereqNames,
        sources: c.sources || [],
        exercises: c.exercises || [],
      });
    }
  }

  // Mark the first unmastered scheduled item as "current"
  const firstCurrent = items.find((it) => it.status === "pending" || it.status === "needs_review");
  if (firstCurrent && firstCurrent.status === "pending") {
    firstCurrent.status = "current";
  }

  const totalPathHours = Number(
    concepts.reduce((s, c) => s + Number(c.estimated_hours || 0), 0).toFixed(2)
  );
  const scheduledHours = Number(
    items.reduce((s, it) => s + it.estimated_hours, 0).toFixed(2)
  );
  const availableHours = Number((initialTotalCap + onJobTotalCap).toFixed(2));
  const coveragePct =
    totalPathHours > 0 ? Math.min(100, Math.round((scheduledHours / totalPathHours) * 100)) : 100;

  return {
    constraints: {
      initial_weeks: initialWeeks,
      hours_per_day: hoursPerDay,
      on_job_hours_week: onJobHoursWeek,
      target_date: profile.target_date || null,
      initial_capacity_hours: Number(initialTotalCap.toFixed(1)),
      on_job_capacity_hours: Number(onJobTotalCap.toFixed(1)),
      available_hours: availableHours,
    },
    total_path_hours: totalPathHours,
    scheduled_hours: scheduledHours,
    coverage_pct: coveragePct,
    items,
    deferred,
  };
}
