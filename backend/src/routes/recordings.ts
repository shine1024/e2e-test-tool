import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { sendError, handleZodError } from "../lib/errors.js";

const ActionSchema = z.object({
  type: z.enum(["CLICK", "INPUT", "NAVIGATE", "WAIT", "SELECT", "SCROLL"]),
  selector: z.union([z.string(), z.array(z.string())]).nullish(),
  value: z.string().nullish(),
  url: z.string().nullish(),
  timestamp: z.number(),
});

const CreateRecordingSchema = z.object({
  actions: z.array(ActionSchema).min(1, "액션이 하나 이상 있어야 합니다."),
});

const RecordingObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    testCaseId: { type: "string" },
    data: { type: "object", additionalProperties: true },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const caseParams = {
  type: "object",
  properties: { projectId: { type: "string" }, caseId: { type: "string" } },
} as const;

export const recordingsRouter: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { projectId: string; caseId: string } }>("/", {
    schema: {
      tags: ["Recordings"],
      summary: "녹화 목록 조회",
      params: caseParams,
      response: { 200: { type: "object", properties: { recordings: { type: "array", items: RecordingObj } } } },
    },
  }, async (req, reply) => {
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

  app.get<{ Params: { projectId: string; caseId: string; id: string } }>("/:id", {
    schema: {
      tags: ["Recordings"],
      summary: "녹화 상세 조회",
      params: { ...caseParams, properties: { ...caseParams.properties, id: { type: "string" } } },
      response: { 200: { type: "object", properties: { recording: RecordingObj } } },
    },
  }, async (req, reply) => {
    const recording = await prisma.recording.findFirst({
      where: { id: req.params.id, testCaseId: req.params.caseId },
    });
    if (!recording) return sendError(reply, 404, "녹화를 찾을 수 없습니다.");
    return reply.send({ recording });
  });

  app.post<{ Params: { projectId: string; caseId: string } }>("/", {
    schema: {
      tags: ["Recordings"],
      summary: "녹화 저장 (Chrome Extension에서 호출)",
      params: caseParams,
      body: {
        type: "object",
        required: ["actions"],
        properties: {
          actions: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              required: ["type", "timestamp"],
              properties: {
                type: { type: "string", enum: ["CLICK", "INPUT", "NAVIGATE", "WAIT", "SELECT", "SCROLL"] },
                selector: {
                  anyOf: [
                    { type: "string" },
                    { type: "array", items: { type: "string" } },
                    { type: "null" },
                  ],
                },
                value: { type: "string", nullable: true },
                url: { type: "string", nullable: true },
                timestamp: { type: "number" },
              },
            },
          },
        },
      },
      response: { 201: { type: "object", properties: { recording: RecordingObj } } },
    },
  }, async (req, reply) => {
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

  app.delete<{ Params: { projectId: string; caseId: string; id: string } }>("/:id", {
    schema: {
      tags: ["Recordings"],
      summary: "녹화 삭제",
      params: { ...caseParams, properties: { ...caseParams.properties, id: { type: "string" } } },
      response: { 204: { type: "null" } },
    },
  }, async (req, reply) => {
    const recording = await prisma.recording.findFirst({
      where: { id: req.params.id, testCaseId: req.params.caseId },
    });
    if (!recording) return sendError(reply, 404, "녹화를 찾을 수 없습니다.");
    await prisma.recording.delete({ where: { id: req.params.id } });
    return reply.status(204).send();
  });
};
