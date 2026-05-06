import type { FastifyReply } from "fastify";
import { ZodError } from "zod";

export function sendError(
  reply: FastifyReply,
  statusCode: number,
  message: string,
  details?: unknown
) {
  return reply.status(statusCode).send({ error: { message, details } });
}

export function handleZodError(reply: FastifyReply, err: ZodError) {
  return sendError(reply, 400, "입력값이 올바르지 않습니다.", err.flatten().fieldErrors);
}

export function badRequest(reply: FastifyReply, message: string) {
  return sendError(reply, 400, message);
}

export function unauthorized(reply: FastifyReply, message = "인증이 필요합니다") {
  return sendError(reply, 401, message);
}

export function notFound(reply: FastifyReply, message = "리소스를 찾을 수 없습니다") {
  return sendError(reply, 404, message);
}
