import fs from "node:fs";
import path from "node:path";
import express from "express";
import { ensureAdmin1User, initSchema } from "./db.js";
import adminRoutes from "./routes/admin.js";
import authRoutes from "./routes/auth.js";
import learnerRoutes from "./routes/learner.js";
import trainerRoutes from "./routes/trainer.js";
import { seedIfEmpty } from "./seed.js";
import { isLiveAiEnabled } from "./services/ai.js";

const app = express();
const PORT = process.env.PORT || 3001;

let bootPromise = null;
export function ensureBooted() {
  if (!bootPromise) {
    bootPromise = (async () => {
      initSchema();
      await seedIfEmpty();
      ensureAdmin1User();
    })();
  }
  return bootPromise;
}

app.use(express.json({ limit: "2mb" }));
app.use(async (_req, _res, next) => {
  try {
    await ensureBooted();
    next();
  } catch (err) {
    next(err);
  }
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "skillpath-ps08",
    aiMode: isLiveAiEnabled() ? "gemini" : "mock",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/trainer", trainerRoutes);
app.use("/api/learner", learnerRoutes);

// Serve built React client when running as standalone Node server
if (!process.env.VERCEL) {
  const clientDist = path.resolve(process.cwd(), "client", "dist");
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  ensureBooted().then(() => {
    app.listen(PORT, () => {
      console.log(`SkillPath server listening on port ${PORT} (AI: ${isLiveAiEnabled() ? "Gemini" : "Mock"})`);
    });
  });
}

export default app;
