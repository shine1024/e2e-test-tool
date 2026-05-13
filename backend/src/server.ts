import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { authRouter } from "./routes/auth.js";
import { statsRouter } from "./routes/stats.js";
import { projectsRouter } from "./routes/projects.js";
import { testCasesRouter } from "./routes/testCases.js";
import { testRunsRouter } from "./routes/testRuns.js";
import { recordingsRouter } from "./routes/recordings.js";

const app = Fastify({ logger: true });

await app.register(swagger, {
  openapi: {
    openapi: "3.0.0",
    info: {
      title: "E2E Test Tool API",
      description: "웹 기반 테스트 시나리오 관리·실행 시스템 API",
      version: "1.0.0",
    },
    servers: [{ url: "http://localhost:3001", description: "로컬 개발 서버" }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
    },
    tags: [
      { name: "Auth", description: "인증 (회원가입 / 로그인)" },
      { name: "Projects", description: "프로젝트 CRUD" },
      { name: "TestCases", description: "테스트 케이스 CRUD + 상태 전환" },
      { name: "TestRuns", description: "테스트 실행 및 결과" },
      { name: "Recordings", description: "브라우저 녹화 관리" },
      { name: "Stats", description: "통계 / 대시보드" },
    ],
  },
});

await app.register(swaggerUi, {
  routePrefix: "/docs",
  uiConfig: { deepLinking: true },
});

await app.register(cors, {
  origin: (origin, cb) => {
    if (!origin || origin.startsWith("http://localhost") || origin.startsWith("chrome-extension://")) {
      cb(null, true);
    } else {
      cb(new Error("Not allowed by CORS"), false);
    }
  },
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
});

await app.register(jwt, {
  secret: process.env.JWT_SECRET ?? "fallback-secret",
});

// authenticate 데코레이터 — preHandler로 사용
app.decorate("authenticate", async (req: any, reply: any) => {
  try {
    await req.jwtVerify();
  } catch {
    reply.status(401).send({ error: { message: "인증이 필요합니다" } });
  }
});

app.get("/health", async () => {
  return { status: "ok", timestamp: new Date().toISOString() };
});

await app.register(authRouter, { prefix: "/api/auth" });
await app.register(statsRouter, { prefix: "/api/stats" });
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
