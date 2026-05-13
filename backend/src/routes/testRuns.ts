import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { sendError, handleZodError } from "../lib/errors.js";
import { runTestSuite, requestCancel } from "../services/runner.js";

const CreateTestRunSchema = z.object({
  testCaseIds: z.array(z.string()).min(1, "실행할 테스트 케이스를 하나 이상 선택하세요."),
});

const RunObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    projectId: { type: "string" },
    status: { type: "string", enum: ["RUNNING", "DONE", "CANCELLED"] },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const ResultObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    testCaseId: { type: "string" },
    testRunId: { type: "string" },
    status: { type: "string", enum: ["PASS", "FAIL", "BLOCKED", "SKIPPED"] },
    log: { type: "string", nullable: true },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

export const testRunsRouter: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { projectId: string } }>("/", {
    schema: {
      tags: ["TestRuns"],
      summary: "테스트 실행 목록 조회",
      params: { type: "object", properties: { projectId: { type: "string" } } },
      response: { 200: { type: "object", properties: { testRuns: { type: "array", items: RunObj } } } },
    },
  }, async (req, reply) => {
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

  app.get<{ Params: { projectId: string; id: string } }>("/:id", {
    schema: {
      tags: ["TestRuns"],
      summary: "테스트 실행 상세 조회 (결과 포함)",
      params: { type: "object", properties: { projectId: { type: "string" }, id: { type: "string" } } },
      response: {
        200: {
          type: "object",
          properties: {
            testRun: {
              allOf: [RunObj, { type: "object", properties: { results: { type: "array", items: ResultObj } } }],
            },
          },
        },
      },
    },
  }, async (req, reply) => {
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

  app.post<{ Params: { projectId: string } }>("/", {
    schema: {
      tags: ["TestRuns"],
      summary: "테스트 실행 시작",
      description: "선택한 테스트 케이스를 Playwright로 비동기 실행합니다.",
      params: { type: "object", properties: { projectId: { type: "string" } } },
      body: {
        type: "object",
        required: ["testCaseIds"],
        properties: {
          testCaseIds: { type: "array", items: { type: "string" }, minItems: 1 },
        },
      },
      response: { 201: { type: "object", properties: { testRun: RunObj } } },
    },
  }, async (req, reply) => {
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
        results: { create: testCaseIds.map((testCaseId) => ({ testCaseId, status: "SKIPPED" })) },
      },
      include: { results: true },
    });

    setImmediate(() => {
      runTestSuite(testRun.id).catch((err) => {
        console.error(`TestRun ${testRun.id} 실행 오류:`, err);
      });
    });

    return reply.status(201).send({ testRun });
  });

  app.post<{ Params: { projectId: string; id: string } }>("/:id/cancel", {
    schema: {
      tags: ["TestRuns"],
      summary: "테스트 실행 취소",
      params: { type: "object", properties: { projectId: { type: "string" }, id: { type: "string" } } },
      response: { 200: { type: "object", properties: { ok: { type: "boolean" } } } },
    },
  }, async (req, reply) => {
    const testRun = await prisma.testRun.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
    });
    if (!testRun) return sendError(reply, 404, "테스트 실행을 찾을 수 없습니다.");
    if (testRun.status !== "RUNNING") return sendError(reply, 400, "실행 중인 테스트만 취소할 수 있습니다.");
    requestCancel(req.params.id);
    return reply.send({ ok: true });
  });

  app.patch<{ Params: { projectId: string; runId: string; resultId: string } }>(
    "/:runId/results/:resultId",
    {
      schema: {
        tags: ["TestRuns"],
        summary: "실행 결과 수동 업데이트",
        params: {
          type: "object",
          properties: {
            projectId: { type: "string" },
            runId: { type: "string" },
            resultId: { type: "string" },
          },
        },
        body: {
          type: "object",
          required: ["status"],
          properties: {
            status: { type: "string", enum: ["PASS", "FAIL", "BLOCKED", "SKIPPED"] },
            log: { type: "string" },
          },
        },
        response: { 200: { type: "object", properties: { result: ResultObj } } },
      },
    },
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
