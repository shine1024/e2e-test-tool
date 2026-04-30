import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { sendError, handleZodError } from "../lib/errors.js";
import { runTestSuite, requestCancel } from "../services/runner.js";

const CreateTestRunSchema = z.object({
  testCaseIds: z.array(z.string()).min(1, "실행할 테스트 케이스를 하나 이상 선택하세요."),
});

export const testRunsRouter: FastifyPluginAsync = async (app) => {
  // GET /api/projects/:projectId/runs
  app.get<{ Params: { projectId: string } }>("/", async (req, reply) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");

    const testRuns = await prisma.testRun.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { results: true } },
        results: { select: { status: true } },
      },
    });
    return reply.send({ testRuns });
  });

  // GET /api/projects/:projectId/runs/:id
  app.get<{ Params: { projectId: string; id: string } }>("/:id", async (req, reply) => {
    const testRun = await prisma.testRun.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
      include: {
        results: {
          include: { testCase: { select: { id: true, title: true, priority: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!testRun) return sendError(reply, 404, "테스트 실행 기록을 찾을 수 없습니다.");
    return reply.send({ testRun });
  });

  // POST /api/projects/:projectId/runs — TestRun 생성 후 비동기 실행
  app.post<{ Params: { projectId: string } }>("/", async (req, reply) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");

    const result = CreateTestRunSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);

    const { testCaseIds } = result.data;
    const testCases = await prisma.testCase.findMany({
      where: { id: { in: testCaseIds }, projectId: req.params.projectId },
    });
    if (testCases.length !== testCaseIds.length) {
      return sendError(reply, 400, "존재하지 않는 테스트 케이스가 포함되어 있습니다.");
    }

    const testRun = await prisma.testRun.create({
      data: {
        projectId: req.params.projectId,
        results: {
          create: testCaseIds.map((testCaseId) => ({ testCaseId, status: "SKIPPED" })),
        },
      },
      include: { results: true },
    });

    // 비동기 실행 — HTTP 응답을 막지 않음
    setImmediate(() => {
      runTestSuite(testRun.id).catch((err) => {
        console.error(`TestRun ${testRun.id} 실행 오류:`, err);
      });
    });

    return reply.status(201).send({ testRun });
  });

  // POST /api/projects/:projectId/runs/:id/cancel
  app.post<{ Params: { projectId: string; id: string } }>("/:id/cancel", async (req, reply) => {
    const testRun = await prisma.testRun.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
    });
    if (!testRun) return sendError(reply, 404, "테스트 실행을 찾을 수 없습니다.");
    if (testRun.status !== "RUNNING") return sendError(reply, 400, "실행 중인 테스트만 취소할 수 있습니다.");

    requestCancel(req.params.id);
    return reply.send({ ok: true });
  });

  // PATCH /api/projects/:projectId/runs/:runId/results/:resultId
  app.patch<{ Params: { projectId: string; runId: string; resultId: string } }>(
    "/:runId/results/:resultId",
    async (req, reply) => {
      const UpdateResultSchema = z.object({
        status: z.enum(["PASS", "FAIL", "BLOCKED", "SKIPPED"]),
        log: z.string().optional(),
      });

      const result = UpdateResultSchema.safeParse(req.body);
      if (!result.success) return handleZodError(reply, result.error);

      const existing = await prisma.testRunResult.findFirst({
        where: { id: req.params.resultId, testRunId: req.params.runId },
      });
      if (!existing) return sendError(reply, 404, "결과를 찾을 수 없습니다.");

      const updated = await prisma.testRunResult.update({
        where: { id: req.params.resultId },
        data: result.data,
      });
      return reply.send({ result: updated });
    }
  );
};
