import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../lib/prisma.js";

export const statsRouter: FastifyPluginAsync = async (app) => {
  app.get("/dashboard", {
    schema: {
      tags: ["Stats"],
      summary: "대시보드 — 프로젝트별 실행 추이 + 최근 실패 목록",
      description: "프로젝트별 최근 10회 실행의 PASS/FAIL 집계와 전체 최근 실패 20건을 반환합니다.",
      security: [{ bearerAuth: [] }],
      response: {
        200: {
          type: "object",
          properties: {
            projects: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  name: { type: "string" },
                  recentRuns: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        createdAt: { type: "string", format: "date-time" },
                        status: { type: "string" },
                        passCount: { type: "integer" },
                        failCount: { type: "integer" },
                        totalCount: { type: "integer" },
                      },
                    },
                  },
                },
              },
            },
            recentFailures: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    status: { type: "string" },
                    log: { type: "string", nullable: true },
                    createdAt: { type: "string", format: "date-time" },
                    testCase: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        title: { type: "string" },
                      },
                    },
                    testRun: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        createdAt: { type: "string", format: "date-time" },
                        project: {
                          type: "object",
                          properties: {
                            id: { type: "string" },
                            name: { type: "string" },
                          },
                        },
                      },
                    },
                  },
                },
              },
          },
        },
      },
    },
    preHandler: [app.authenticate],
  }, async () => {
    const [projects, recentFailures] = await Promise.all([
      prisma.project.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          testRuns: {
            where: { status: { not: "RUNNING" } },
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
              id: true,
              createdAt: true,
              status: true,
              results: { select: { status: true } },
            },
          },
        },
      }),

      prisma.testRunResult.findMany({
        where: { status: "FAIL" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          status: true,
          log: true,
          createdAt: true,
          testCase: { select: { id: true, title: true } },
          testRun: {
            select: {
              id: true,
              createdAt: true,
              project: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const projectStats = projects.map((p) => ({
      id: p.id,
      name: p.name,
      recentRuns: p.testRuns.map((run) => ({
        id: run.id,
        createdAt: run.createdAt,
        status: run.status,
        passCount: run.results.filter((r) => r.status === "PASS").length,
        failCount: run.results.filter((r) => r.status === "FAIL").length,
        totalCount: run.results.length,
      })).reverse(),
    }));

    return { projects: projectStats, recentFailures };
  });
};
