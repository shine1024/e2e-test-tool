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

export const projectsRouter: FastifyPluginAsync = async (app) => {
  // GET /api/projects
  app.get("/", async (_req, reply) => {
    const projects = await prisma.project.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { testCases: true } } },
    });
    return reply.send({ projects });
  });

  // GET /api/projects/:id
  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: { testCases: { orderBy: { createdAt: "asc" } } },
    });
    if (!project) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");
    return reply.send({ project });
  });

  // POST /api/projects
  app.post("/", async (req, reply) => {
    const result = CreateProjectSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);

    const project = await prisma.project.create({ data: result.data });
    return reply.status(201).send({ project });
  });

  // PUT /api/projects/:id
  app.put<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const result = UpdateProjectSchema.safeParse(req.body);
    if (!result.success) return handleZodError(reply, result.error);

    const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!existing) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");

    const project = await prisma.project.update({
      where: { id: req.params.id },
      data: result.data,
    });
    return reply.send({ project });
  });

  // DELETE /api/projects/:id
  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const existing = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!existing) return sendError(reply, 404, "프로젝트를 찾을 수 없습니다.");

    await prisma.project.delete({ where: { id: req.params.id } });
    return reply.status(204).send();
  });
};
