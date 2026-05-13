import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { sendError, handleZodError } from "../lib/errors.js";

const CreateProjectSchema = z.object({
  name: z.string().min(1, "이름은 필수입니다."),
  description: z.string().optional(),
});

const UpdateProjectSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
});

const ProjectObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    description: { type: "string", nullable: true },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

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

const ProjectWithCasesObj = {
  type: "object",
  properties: {
    ...ProjectObj.properties,
    testCases: { type: "array", items: TestCaseObj },
  },
} as const;

export const projectsRouter: FastifyPluginAsync = async (app) => {
  app.get("/", {
    schema: {
      tags: ["Projects"],
      summary: "프로젝트 목록 조회",
      response: { 200: { type: "object", properties: { projects: { type: "array", items: ProjectObj } } } },
    },
  }, async (_req, reply) => {
    const projects = await prisma.project.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { testCases: true } } },
    });
    return reply.send({ projects });
  });

  app.get<{ Params: { id: string } }>("/:id", {
    schema: {
      tags: ["Projects"],
      summary: "프로젝트 상세 조회 (테스트 케이스 포함)",
      params: { type: "object", properties: { id: { type: "string" } } },
      response: { 200: { type: "object", properties: { project: ProjectWithCasesObj } } },
    },
  }, async (req, reply) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: { testCases: { orderBy: { createdAt: "asc" } } },
    });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");
    return reply.send({ project });
  });

  app.post("/", {
    schema: {
      tags: ["Projects"],
      summary: "프로젝트 생성",
      body: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 1 },
          description: { type: "string" },
        },
      },
      response: { 201: { type: "object", properties: { project: ProjectObj } } },
    },
  }, async (req, reply) => {
    const result = CreateProjectSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);
    const project = await prisma.project.create({ data: result.data });
    return reply.status(201).send({ project });
  });

  app.put<{ Params: { id: string } }>("/:id", {
    schema: {
      tags: ["Projects"],
      summary: "프로젝트 수정",
      params: { type: "object", properties: { id: { type: "string" } } },
      body: {
        type: "object",
        properties: {
          name: { type: "string", minLength: 1 },
          description: { type: "string" },
        },
      },
      response: { 200: { type: "object", properties: { project: ProjectObj } } },
    },
  }, async (req, reply) => {
    const result = UpdateProjectSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);
    const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!existing) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");
    const project = await prisma.project.update({ where: { id: req.params.id }, data: result.data });
    return reply.send({ project });
  });

  app.delete<{ Params: { id: string } }>("/:id", {
    schema: {
      tags: ["Projects"],
      summary: "프로젝트 삭제",
      params: { type: "object", properties: { id: { type: "string" } } },
      response: { 204: { type: "null" } },
    },
  }, async (req, reply) => {
    const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!existing) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");
    await prisma.project.delete({ where: { id: req.params.id } });
    return reply.status(204).send();
  });
};
