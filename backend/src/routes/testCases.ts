import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { sendError, handleZodError, badRequest, unauthorized } from "../lib/errors.js";

const CreateTestCaseSchema = z.object({
  title: z.string().min(1, "제목은 필수입니다."),
  precondition: z.string().optional(),
  expectedResult: z.string().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
});

const UpdateTestCaseSchema = CreateTestCaseSchema.partial();

const ALLOWED_TRANSITIONS: Record<string, { to: string[]; role?: "PM" }[]> = {
  DRAFT:     [{ to: ["IN_REVIEW"] }],
  IN_REVIEW: [{ to: ["DRAFT"] }, { to: ["APPROVED"], role: "PM" }],
  APPROVED:  [{ to: ["DRAFT"], role: "PM" }],
};

const StatusSchema = z.object({
  status: z.enum(["DRAFT", "IN_REVIEW", "APPROVED"]),
});

const TestCaseObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    precondition: { type: "string", nullable: true },
    expectedResult: { type: "string", nullable: true },
    priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
    status: { type: "string", enum: ["DRAFT", "IN_REVIEW", "APPROVED"] },
    projectId: { type: "string" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

const StepObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    order: { type: "integer" },
    actionType: { type: "string" },
    target: { type: "string", nullable: true },
    value: { type: "string", nullable: true },
    testCaseId: { type: "string" },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const TestCaseWithStepsObj = {
  type: "object",
  properties: {
    ...TestCaseObj.properties,
    steps: { type: "array", items: StepObj },
  },
} as const;

const idParams = {
  type: "object",
  properties: { projectId: { type: "string" }, id: { type: "string" } },
} as const;

export const testCasesRouter: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { projectId: string } }>("/", {
    schema: {
      tags: ["TestCases"],
      summary: "테스트 케이스 목록 조회",
      params: { type: "object", properties: { projectId: { type: "string" } } },
      response: { 200: { type: "object", properties: { testCases: { type: "array", items: TestCaseObj } } } },
    },
  }, async (req, reply) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");
    const testCases = await prisma.testCase.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { steps: true } } },
    });
    return reply.send({ testCases });
  });

  app.get<{ Params: { projectId: string; id: string } }>("/:id", {
    schema: {
      tags: ["TestCases"],
      summary: "테스트 케이스 상세 조회 (스텝 포함)",
      params: idParams,
      response: { 200: { type: "object", properties: { testCase: TestCaseWithStepsObj } } },
    },
  }, async (req, reply) => {
    const testCase = await prisma.testCase.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
      include: { steps: { orderBy: { order: "asc" } } },
    });
    if (!testCase) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");
    return reply.send({ testCase });
  });

  app.post<{ Params: { projectId: string } }>("/", {
    schema: {
      tags: ["TestCases"],
      summary: "테스트 케이스 생성",
      params: { type: "object", properties: { projectId: { type: "string" } } },
      body: {
        type: "object",
        required: ["title"],
        properties: {
          title: { type: "string", minLength: 1 },
          precondition: { type: "string" },
          expectedResult: { type: "string" },
          priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
        },
      },
      response: { 201: { type: "object", properties: { testCase: TestCaseObj } } },
    },
  }, async (req, reply) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");
    const result = CreateTestCaseSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);
    const testCase = await prisma.testCase.create({
      data: { ...result.data, projectId: req.params.projectId },
    });
    return reply.status(201).send({ testCase });
  });

  app.put<{ Params: { projectId: string; id: string } }>("/:id", {
    schema: {
      tags: ["TestCases"],
      summary: "테스트 케이스 수정",
      params: idParams,
      body: {
        type: "object",
        properties: {
          title: { type: "string", minLength: 1 },
          precondition: { type: "string" },
          expectedResult: { type: "string" },
          priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"] },
        },
      },
      response: { 200: { type: "object", properties: { testCase: TestCaseObj } } },
    },
  }, async (req, reply) => {
    const result = UpdateTestCaseSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);
    const existing = await prisma.testCase.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
    });
    if (!existing) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");
    const testCase = await prisma.testCase.update({ where: { id: req.params.id }, data: result.data });
    return reply.send({ testCase });
  });

  app.delete<{ Params: { projectId: string; id: string } }>("/:id", {
    schema: {
      tags: ["TestCases"],
      summary: "테스트 케이스 삭제",
      params: idParams,
      response: { 204: { type: "null" } },
    },
  }, async (req, reply) => {
    const existing = await prisma.testCase.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
    });
    if (!existing) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");
    await prisma.testCase.delete({ where: { id: req.params.id } });
    return reply.status(204).send();
  });

  app.patch<{ Params: { projectId: string; id: string } }>(
    "/:id/status",
    {
      schema: {
        tags: ["TestCases"],
        summary: "테스트 케이스 상태 전환 (DRAFT→IN_REVIEW→APPROVED)",
        description: "DRAFT→IN_REVIEW: 누구나. IN_REVIEW→APPROVED: PM만. JWT 인증 필요.",
        security: [{ bearerAuth: [] }],
        params: idParams,
        body: {
          type: "object",
          required: ["status"],
          properties: { status: { type: "string", enum: ["DRAFT", "IN_REVIEW", "APPROVED"] } },
        },
        response: { 200: { type: "object", properties: { testCase: TestCaseObj } } },
      },
      preHandler: [app.authenticate],
    },
    async (req, reply) => {
      const body = StatusSchema.safeParse(req.body);
      if (!body.success) return badRequest(reply, body.error.issues[0].message);

      const existing = await prisma.testCase.findFirst({
        where: { id: req.params.id, projectId: req.params.projectId },
      });
      if (!existing) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");

      const { sub, role } = req.user as { sub: string; role: string };
      const nextStatus = body.data.status;
      const currentStatus = existing.status as string;

      const allowed = ALLOWED_TRANSITIONS[currentStatus] ?? [];
      const matched = allowed.find((t) => t.to.includes(nextStatus));
      if (!matched) return badRequest(reply, `${currentStatus} → ${nextStatus} 전환은 허용되지 않습니다`);
      if (matched.role === "PM" && role !== "PM") return unauthorized(reply, "PM만 이 상태로 변경할 수 있습니다");

      void sub;
      const testCase = await prisma.testCase.update({
        where: { id: req.params.id },
        data: { status: nextStatus },
      });
      return reply.send({ testCase });
    }
  );
};
