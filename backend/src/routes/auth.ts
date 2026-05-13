import type { FastifyPluginAsync } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { badRequest, unauthorized } from "../lib/errors.js";

const RegisterSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(6),
  role: z.enum(["PM", "DEVELOPER"]).optional(),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const UserObj = {
  type: "object",
  properties: {
    id: { type: "string" },
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string", enum: ["PM", "DEVELOPER"] },
  },
} as const;

const AuthResponse = {
  type: "object",
  properties: {
    token: { type: "string", description: "JWT Bearer 토큰" },
    user: UserObj,
  },
} as const;

export const authRouter: FastifyPluginAsync = async (app) => {
  app.post("/register", {
    schema: {
      tags: ["Auth"],
      summary: "회원가입",
      body: {
        type: "object",
        required: ["email", "name", "password"],
        properties: {
          email: { type: "string", format: "email" },
          name: { type: "string", minLength: 1 },
          password: { type: "string", minLength: 6 },
          role: { type: "string", enum: ["PM", "DEVELOPER"] },
        },
      },
      response: { 201: AuthResponse },
    },
  }, async (req, reply) => {
    const body = RegisterSchema.safeParse(req.body);
    if (!body.success) return badRequest(reply, body.error.issues[0].message);

    const exists = await prisma.user.findUnique({ where: { email: body.data.email } });
    if (exists) return badRequest(reply, "이미 사용 중인 이메일입니다");

    const hashed = await bcrypt.hash(body.data.password, 10);
    const user = await prisma.user.create({
      data: {
        email: body.data.email,
        name: body.data.name,
        password: hashed,
        role: body.data.role ?? "DEVELOPER",
      },
    });

    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: "7d" });
    return reply.code(201).send({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
  });

  app.post("/login", {
    schema: {
      tags: ["Auth"],
      summary: "로그인 (JWT 토큰 발급)",
      body: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 1 },
        },
      },
      response: { 200: AuthResponse },
    },
  }, async (req, reply) => {
    const body = LoginSchema.safeParse(req.body);
    if (!body.success) return badRequest(reply, body.error.issues[0].message);

    const user = await prisma.user.findUnique({ where: { email: body.data.email } });
    if (!user) return unauthorized(reply, "이메일 또는 비밀번호가 올바르지 않습니다");

    const valid = await bcrypt.compare(body.data.password, user.password);
    if (!valid) return unauthorized(reply, "이메일 또는 비밀번호가 올바르지 않습니다");

    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: "7d" });
    return { token, user: { id: user.id, email: user.email, name: user.name, role: user.role } };
  });

  app.get("/me", {
    schema: {
      tags: ["Auth"],
      summary: "현재 로그인 유저 정보",
      security: [{ bearerAuth: [] }],
      response: { 200: UserObj },
    },
    preHandler: [app.authenticate],
  }, async (req) => {
    const user = await prisma.user.findUnique({
      where: { id: (req.user as { sub: string }).sub },
      select: { id: true, email: true, name: true, role: true },
    });
    return user;
  });
};
