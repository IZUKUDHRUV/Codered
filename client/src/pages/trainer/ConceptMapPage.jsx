import { useEffect, useMemo, useState } from "react";
import ReactFlow, { Background, Controls } from "reactflow";
import "reactflow/dist/style.css";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

const CATEGORY_COLORS = {
  foundational: { bg: "#2F5D50", text: "#FFFFFF", border: "#1F4238" },
  production_critical: { bg: "#8A4A1C", text: "#FFFFFF", border: "#6C3712" },
  advanced: { bg: "#436B8E", text: "#FFFFFF", border: "#2F4E6A" },
  optional: { bg: "#DCE6DA", text: "#1F2D27", border: "#B7C7B5" },
};

export function ConceptMapPage() {
  const [concepts, setConcepts] = useState([]);
  const [estimate, setEstimate] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    apiRequest("/trainer/concepts").then((res) => {
      setConcepts(res.concepts || []);
      setEstimate(res.estimate || null);
      if (res.concepts?.length) setSelected(res.concepts[0]);
    });
  }, []);

  const { nodes, edges } = useMemo(() => {
    // Simple layered layout by prerequisite depth
    const depth = new Map();
    const byId = new Map(concepts.map((c) => [c.id, c]));
    function getDepth(id, seen = new Set()) {
      if (depth.has(id)) return depth.get(id);
      const c = byId.get(id);
      if (!c || !c.prerequisites?.length) {
        depth.set(id, 0);
        return 0;
      }
      let maxP = 0;
      for (const pid of c.prerequisites) {
        if (!seen.has(pid)) {
          seen.add(pid);
          maxP = Math.max(maxP, getDepth(pid, seen) + 1);
        }
      }
      depth.set(id, maxP);
      return maxP;
    }
    concepts.forEach((c) => getDepth(c.id));

    const layerCounts = new Map();
    const builtNodes = concepts.map((c) => {
      const d = depth.get(c.id) || 0;
      const idxInLayer = layerCounts.get(d) || 0;
      layerCounts.set(d, idxInLayer + 1);
      const styleCfg = CATEGORY_COLORS[c.category] || CATEGORY_COLORS.foundational;
      return {
        id: c.id,
        position: { x: idxInLayer * 270 + 40, y: d * 145 + 30 },
        data: { label: `${c.name} (${c.estimated_hours}h)` },
        style: {
          backgroundColor: styleCfg.bg,
          color: styleCfg.text,
          border: `2px solid ${styleCfg.border}`,
          borderRadius: "20px",
          padding: "10px 14px",
          fontSize: "12px",
          fontWeight: 600,
          width: 230,
        },
      };
    });

    const builtEdges = [];
    for (const c of concepts) {
      for (const pid of c.prerequisites || []) {
        builtEdges.push({
          id: `${pid}->${c.id}`,
          source: pid,
          target: c.id,
          animated: c.category === "production_critical",
          style: { stroke: "var(--muted)", strokeWidth: 2 },
        });
      }
    }
    return { nodes: builtNodes, edges: builtEdges };
  }, [concepts]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Concept Dependency Map"
          subtitle="Prerequisite DAG extracted from canonical chunks, colored by category priority."
        >
          {estimate && (
            <span className="px-4 py-1.5 text-xs font-semibold tag-sage">
              Full path estimate: {estimate.totalHours}h
            </span>
          )}
        </SeasonalHeader>

        {/* Legend */}
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {Object.entries(CATEGORY_COLORS).map(([cat, cfg]) => (
            <span
              key={cat}
              className="px-3.5 py-1.5 trail-pill border"
              style={{ backgroundColor: cfg.bg, color: cfg.text, borderColor: cfg.border }}
            >
              {cat.replace("_", " ")}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div
            className="lg:col-span-2 trail-card overflow-hidden"
            style={{ height: 460 }}
            aria-label="Interactive concept prerequisite graph"
          >
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              onNodeClick={(_, node) => {
                const found = concepts.find((c) => c.id === node.id);
                if (found) setSelected(found);
              }}
            >
              <Background />
              <Controls />
            </ReactFlow>
          </div>

          <aside className="trail-card p-6 space-y-4">
            {selected ? (
              <>
                <span className="inline-block px-3 py-1 text-xs font-semibold tag-sage">
                  {selected.category.replace("_", " ")}
                </span>
                <h2 className="text-xl font-semibold">{selected.name}</h2>
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  {selected.summary}
                </p>
                <div
                  className="p-3.5 rounded-2xl text-xs border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                >
                  <p className="font-semibold mb-1">R4 Duration Formula</p>
                  <p style={{ color: "var(--muted)" }}>{selected.formula_breakdown}</p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold mb-1.5">
                    Practical Exercises ({selected.exercises?.length || 0})
                  </h3>
                  <ul className="space-y-1.5 text-xs" style={{ color: "var(--muted)" }}>
                    {(selected.exercises || []).map((ex) => (
                      <li key={ex.id}>
                        <strong style={{ color: "var(--text)" }}>{ex.title}:</strong> {ex.prompt}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : (
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Click any node on the graph to inspect prerequisites and exercises.
              </p>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
