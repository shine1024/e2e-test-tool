import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { sendError, handleZodError } from "../lib/errors.js";

const ActionSchema = z.object({
  type: z.enum(["CLICK", "INPUT", "NAVIGATE", "WAIT", "SELECT", "SCROLL"]),
  selector: z.string().nullish(),
  value: z.string().nullish(),
  url: z.string().nullish(),
  timestamp: z.number(),
});

const CreateRecordingSchema = z.object({
  actions: z.array(ActionSchema).min(1, "액션이 하나 이상 있어야 합니다."),
});

export const recordingsRouter: FastifyPluginAsync = async (app) => {
  // GET /api/projects/:projectId/cases/:caseId/recordings
  app.get<{ Params: { projectId: string; caseId: string } }>("/", async (req, reply) => {
    const testCase = await prisma.testCase.findFirst({
      where: { id: req.params.caseId, projectId: req.params.projectId },
    });
    if (!testCase) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");

    const recordings = await prisma.recording.findMany({
      where: { testCaseId: req.params.caseId },
      orderBy: { createdAt: "desc" },
    });
    return reply.send({ recordings });
  });

  // GET /api/projects/:projectId/cases/:caseId/recordings/:id
  app.get<{ Params: { projectId: string; caseId: string; id: string } }>("/:id", async (req, reply) => {
    const recording = await prisma.recording.findFirst({
      where: { id: req.params.id, testCaseId: req.params.caseId },
    });
    if (!recording) return sendError(reply, 404, "녹화를 찾을 수 없습니다.");
    return reply.send({ recording });
  });

  // POST /api/projects/:projectId/cases/:caseId/recordings
  app.post<{ Params: { projectId: string; caseId: string } }>("/", async (req, reply) => {
    const testCase = await prisma.testCase.findFirst({
      where: { id: req.params.caseId, projectId: req.params.projectId },
    });
    if (!testCase) return sendError(reply, 404, "테스트 케이스를 찾을 수 없습니다.");

    const result = CreateRecordingSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);

    const recording = await prisma.recording.create({
      data: { testCaseId: req.params.caseId, data: result.data },
    });
    return reply.status(201).send({ recording });
  });

  // DELETE /api/projects/:projectId/cases/:caseId/recordings/:id
  app.delete<{ Params: { projectId: string; caseId: string; id: string } }>("/:id", async (req, reply) => {
    const recording = await prisma.recording.findFirst({
      where: { id: req.params.id, testCaseId: req.params.caseId },
    });
    if (!recording) return sendError(reply, 404, "녹화를 찾을 수 없습니다.");

    await prisma.recording.delete({ where: { id: req.params.id } });
    return reply.status(204).send();
  });
};
