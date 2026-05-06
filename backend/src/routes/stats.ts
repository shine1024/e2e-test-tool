import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../lib/prisma.js";

export const statsRouter: FastifyPluginAsync = async (app) => {
  // GET /api/stats/dashboard
  // 프로젝트별 최근 10회 실행 추이 + 전체 최근 실패 20건
  app.get("/dashboard", { preHandler: [app.authenticate] }, async () => {
    const [projects, recentFailures] = await Promise.all([
      // 프로젝트마다 최근 10회 TestRun + 결과 집계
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
              results: {
                select: { status: true },
              },
            },
          },
        },
      }),

      // 전체 최근 FAIL 결과 20건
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

    // 각 TestRun의 결과를 PASS/FAIL/기타로 집계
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
      })).reverse(), // 오래된 것부터 정렬해 차트 시간축 맞춤
    }));

    return { projects: projectStats, recentFailures };
  });
};
