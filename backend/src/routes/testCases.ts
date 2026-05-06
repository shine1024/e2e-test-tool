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

// 상태 전환 규칙: 누가 어떤 상태로 바꿀 수 있는지
// DRAFT → IN_REVIEW: 누구나 (리뷰 요청)
// IN_REVIEW → APPROVED: PM만
// IN_REVIEW → DRAFT: 누구나 (리뷰 취소)
// APPROVED → DRAFT: PM만 (재작업 요청)
const ALLOWED_TRANSITIONS: Record<string, { to: string[]; role?: "PM" }[]> = {
  DRAFT:     [{ to: ["IN_REVIEW"] }],
  IN_REVIEW: [{ to: ["DRAFT"] }, { to: ["APPROVED"], role: "PM" }],
  APPROVED:  [{ to: ["DRAFT"], role: "PM" }],
};

const StatusSchema = z.object({
  status: z.enum(["DRAFT", "IN_REVIEW", "APPROVED"]),
});

export const testCasesRouter: FastifyPluginAsync = async (app) => {
  // GET /api/projects/:projectId/cases
  app.get<{ Params: { projectId: string } }>("/", async (req, reply) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");

    const testCases = await prisma.testCase.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { steps: true } } },
    });
    return reply.send({ testCases });
  });

  // GET /api/projects/:projectId/cases/:id
  app.get<{ Params: { projectId: string; id: string } }>("/:id", async (req, reply) => {
    const testCase = await prisma.testCase.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
      include: { steps: { orderBy: { order: "asc" } } },
    });
    if (!testCase) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");
    return reply.send({ testCase });
  });

  // POST /api/projects/:projectId/cases
  app.post<{ Params: { projectId: string } }>("/", async (req, reply) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.projectId } });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");

    const result = CreateTestCaseSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);

    const testCase = await prisma.testCase.create({
      data: { ...result.data, projectId: req.params.projectId },
    });
    return reply.status(201).send({ testCase });
  });

  // PUT /api/projects/:projectId/cases/:id
  app.put<{ Params: { projectId: string; id: string } }>("/:id", async (req, reply) => {
    const result = UpdateTestCaseSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);

    const existing = await prisma.testCase.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
    });
    if (!existing) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");

    const testCase = await prisma.testCase.update({
      where: { id: req.params.id },
      data: result.data,
    });
    return reply.send({ testCase });
  });

  // DELETE /api/projects/:projectId/cases/:id
  app.delete<{ Params: { projectId: string; id: string } }>("/:id", async (req, reply) => {
    const existing = await prisma.testCase.findFirst({
      where: { id: req.params.id, projectId: req.params.projectId },
    });
    if (!existing) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");

    await prisma.testCase.delete({ where: { id: req.params.id } });
    return reply.status(204).send();
  });

  // PATCH /api/projects/:projectId/cases/:id/status
  app.patch<{ Params: { projectId: string; id: string } }>(
    "/:id/status",
    { preHandler: [app.authenticate] },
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

      // 현재 상태에서 허용된 전환인지 확인
      const allowed = ALLOWED_TRANSITIONS[currentStatus] ?? [];
      const matched = allowed.find((t) => t.to.includes(nextStatus));
      if (!matched) return badRequest(reply, `${currentStatus} → ${nextStatus} 전환은 허용되지 않습니다`);
      if (matched.role === "PM" && role !== "PM") return unauthorized(reply, "PM만 이 상태로 변경할 수 있습니다");

      const testCase = await prisma.testCase.update({
        where: { id: req.params.id },
        data: { status: nextStatus },
      });
      return reply.send({ testCase });
    }
  );
};
