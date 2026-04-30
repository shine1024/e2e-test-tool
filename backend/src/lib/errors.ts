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
