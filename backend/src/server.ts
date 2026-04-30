import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { projectsRouter } from "./routes/projects.js";
import { testCasesRouter } from "./routes/testCases.js";
import { testRunsRouter } from "./routes/testRuns.js";
import { recordingsRouter } from "./routes/recordings.js";

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: (origin, cb) => {
    // 프론트엔드, Chrome Extension, curl 등 로컬 개발 도구 허용
    if (!origin || origin.startsWith("http://localhost") || origin.startsWith("chrome-extension://")) {
      cb(null, true);
    } else {
      cb(new Error("Not allowed by CORS"), false);
    }
  },
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
});

app.get("/health", async () => {
  return { status: "ok", timestamp: new Date().toISOString() };
});

await app.register(projectsRouter, { prefix: "/api/projects" });
await app.register(testCasesRouter, { prefix: "/api/projects/:projectId/cases" });
await app.register(testRunsRouter, { prefix: "/api/projects/:projectId/runs" });
await app.register(recordingsRouter, { prefix: "/api/projects/:projectId/cases/:caseId/recordings" });

const port = Number(process.env.PORT) || 3001;
try {
  await app.listen({ port, host: "0.0.0.0" });
  console.log(`Server listening on http://localhost:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
