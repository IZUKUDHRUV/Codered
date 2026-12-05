// R4: Pure JS learning duration estimator
// Formula: (words / 200 / 60) * difficulty + 0.5 * exercises + (videoMinutes / 60)
export function estimateConceptHours({
  wordCount = 0,
  difficulty = 1.0,
  exerciseCount = 1,
  videoMinutes = 0,
}) {
  const readingHours = (wordCount / 200 / 60) * difficulty;
  const exerciseHours = exerciseCount * 0.5;
  const videoHours = videoMinutes / 60;
  const total = Number(Math.max(0.5, readingHours + exerciseHours + videoHours).toFixed(2));
  const formula = `(${wordCount}w / 200 / 60) * ${difficulty.toFixed(1)} + (0.5h * ${exerciseCount} ex) + (${videoMinutes}m / 60) = ${total}h`;
  return { hours: total, formula };
}

export function summarizeTotalEstimate(concepts) {
  const totalHours = Number(
    concepts.reduce((sum, c) => sum + (c.estimated_hours || 0), 0).toFixed(2)
  );
  const byCategory = {
    foundational: 0,
    production_critical: 0,
    advanced: 0,
    optional: 0,
  };
  for (const c of concepts) {
    byCategory[c.category] = Number(((byCategory[c.category] || 0) + c.estimated_hours).toFixed(2));
  }
  return {
    totalHours,
    byCategory,
    formulaRule: "hours = (words / 200 / 60) * difficulty(1.0 | 1.3 | 1.6) + 0.5h * exercises + video_min / 60",
  };
}
