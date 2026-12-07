import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { listVoiceAnalyses, saveVoiceAnalysis } from "../db";
import { analyzeVoiceFeatures, VoiceFeatures, VoiceSource } from "../voiceAnalysis";

const memoryHistory: ReturnType<typeof analyzeVoiceFeatures>[] = [];

function isVoiceSource(value: unknown): value is VoiceSource {
  return value === "live" || value === "upload" || value === "demo";
}

function isFeaturePayload(value: unknown): value is VoiceFeatures {
  if (!value || typeof value !== "object") return false;
  const featureKeys: Array<keyof VoiceFeatures> = [
    "durationMs", "sampleRate", "sampleCount", "rms", "peak", "zeroCrossingRate",
    "spectralCentroid", "spectralFlatness", "dynamicRangeDb", "silenceRatio",
    "highFreqRatio", "clippedRatio",
  ];
  return featureKeys.every(key => typeof (value as Record<string, unknown>)[key] === "number" && Number.isFinite((value as Record<string, unknown>)[key]));
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });

  app.post("/api/voice/analyze", async (req, res) => {
    try {
      const { source, fileName, transcript, features, demoLabel } = req.body ?? {};
      if (!isVoiceSource(source)) return res.status(400).json({ error: "source must be live, upload, or demo" });
      if (!isFeaturePayload(features)) return res.status(400).json({ error: "A valid audio feature payload is required" });
      if (transcript !== undefined && typeof transcript !== "string") return res.status(400).json({ error: "transcript must be text" });
      const report = analyzeVoiceFeatures({ source, fileName: typeof fileName === "string" ? fileName : undefined, transcript, features, demoLabel });
      memoryHistory.unshift(report);
      memoryHistory.splice(50);
      const dbId = await saveVoiceAnalysis({
        source: report.source,
        fileName: report.fileName,
        authenticity: report.authenticity,
        aiProbability: report.aiProbability,
        humanProbability: report.humanProbability,
        riskLevel: report.riskLevel,
        scamRisk: report.scamRisk,
        durationMs: Math.round(report.features.durationMs),
        sampleRate: Math.round(report.features.sampleRate),
        features: JSON.stringify(report.features),
        suspicious: JSON.stringify(report.suspicious),
        explanation: report.explanation,
        safetyAction: report.safetyAction,
        transcript: report.transcript,
        modelMode: report.modelMode,
      });
      if (dbId) report.id = String(dbId);
      return res.json({ report });
    } catch (error) {
      console.error("[Voice analysis] Failed:", error);
      return res.status(500).json({ error: "Unable to analyze this recording. Please try another file." });
    }
  });

  app.get("/api/voice/history", async (_req, res) => {
    try {
      const persisted = await listVoiceAnalyses();
      if (persisted.length) {
        return res.json({ reports: persisted.map(row => ({
          id: String(row.id), createdAt: row.createdAt.toISOString(), source: row.source, fileName: row.fileName ?? undefined,
          authenticity: row.authenticity, aiProbability: row.aiProbability, humanProbability: row.humanProbability,
          confidence: Math.max(row.aiProbability, row.humanProbability), riskLevel: row.riskLevel, scamRisk: row.scamRisk,
          scamIndicators: [], suspicious: JSON.parse(row.suspicious), explanation: row.explanation, safetyAction: row.safetyAction,
          transcript: row.transcript ?? undefined, features: JSON.parse(row.features), modelMode: row.modelMode,
        })) });
      }
      return res.json({ reports: memoryHistory });
    } catch (error) {
      console.error("[Voice history] Failed:", error);
      return res.json({ reports: memoryHistory });
    }
  });

  registerOAuthRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server);
  else serveStatic(app);

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
