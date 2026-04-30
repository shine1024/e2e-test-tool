import { chromium } from "playwright";
import { prisma } from "../lib/prisma.js";

type RecordingAction = {
  type: "CLICK" | "INPUT" | "NAVIGATE" | "SELECT" | "SCROLL" | "WAIT";
  selector?: string | null;
  value?: string | null;
  url?: string | null;
  timestamp: number;
};

const ACTION_TIMEOUT = 10000;

const ACTION_DELAY: Record<string, number> = {
  NAVIGATE: 0,
  CLICK: 800,
  INPUT: 100,
  SELECT: 300,
  SCROLL: 300,
  WAIT: 0,
};

import type { Browser } from "playwright";

// 실행 중인 TestRun 취소 플래그 + 브라우저 인스턴스
const cancelFlags = new Map<string, boolean>();
const runningBrowsers = new Map<string, Browser>();

export function requestCancel(testRunId: string) {
  cancelFlags.set(testRunId, true);
  // 실행 중인 브라우저를 즉시 종료해서 현재 액션도 중단
  const browser = runningBrowsers.get(testRunId);
  if (browser) browser.close().catch(() => {});
}

async function executeTestCase(
  testRunId: string,
  resultId: string,
  testCaseId: string
): Promise<void> {
  const recording = await prisma.recording.findFirst({
    where: { testCaseId },
    orderBy: { createdAt: "desc" },
  });

  if (!recording) {
    await prisma.testRunResult.update({
      where: { id: resultId },
      data: { status: "SKIPPED", log: "녹화 데이터 없음" },
    });
    return;
  }

  const actions = (recording.data as { actions: RecordingAction[] }).actions;
  const log: string[] = [];
  let status: "PASS" | "FAIL" = "PASS";

  const browser = await chromium.launch({ headless: false, slowMo: 100 });
  runningBrowsers.set(testRunId, browser);
  const context = await browser.newContext();
  const page = await context.newPage();

  // dialog 내용을 로그에 기록 후 accept
  page.on("dialog", async (dialog) => {
    log.push(`[DIALOG] type=${dialog.type()} message="${dialog.message()}"`);
    await dialog.accept().catch(() => {});
  });

  try {
    for (const action of actions) {
      // 취소 요청 확인
      if (cancelFlags.get(testRunId)) {
        log.push("⚠ 취소 요청으로 중단됨");
        status = "FAIL";
        break;
      }

      switch (action.type) {
        case "NAVIGATE":
          if (!action.url) break;
          await page.goto(action.url, { waitUntil: "load", timeout: ACTION_TIMEOUT });
          await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
          log.push(`✓ NAVIGATE ${action.url}`);
          break;

        case "CLICK": {
          if (!action.selector) break;
          const clickTarget = page.locator(action.selector).first();
          await clickTarget.waitFor({ state: "visible", timeout: ACTION_TIMEOUT });
          await clickTarget.click({ timeout: ACTION_TIMEOUT });
          await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
          log.push(`✓ CLICK ${action.selector}`);
          break;
        }

        case "INPUT": {
          if (!action.selector) break;
          const inputTarget = page.locator(action.selector).first();
          await inputTarget.waitFor({ state: "visible", timeout: ACTION_TIMEOUT });
          await inputTarget.fill(action.value ?? "", { timeout: ACTION_TIMEOUT });
          log.push(`✓ INPUT ${action.selector} = "${action.value ?? ""}"`);
          break;
        }

        case "SELECT": {
          if (!action.selector) break;
          const selectTarget = page.locator(action.selector).first();
          await selectTarget.waitFor({ state: "visible", timeout: ACTION_TIMEOUT });
          await selectTarget.selectOption(action.value ?? "", { timeout: ACTION_TIMEOUT });
          log.push(`✓ SELECT ${action.selector} = "${action.value ?? ""}"`);
          break;
        }

        case "SCROLL":
          await page.evaluate(() => window.scrollBy(0, 300));
          log.push(`✓ SCROLL`);
          break;

        case "WAIT":
          await page.waitForTimeout(Number(action.value) || 1000);
          log.push(`✓ WAIT ${action.value ?? 1000}ms`);
          break;
      }

      const delay = ACTION_DELAY[action.type] ?? 300;
      if (delay > 0) await page.waitForTimeout(delay);
    }
  } catch (err: unknown) {
    status = "FAIL";
    const message = err instanceof Error ? err.message : String(err);
    log.push(`✗ ERROR: ${message}`);
  }

  runningBrowsers.delete(testRunId);

  // 결과를 즉시 저장 (브라우저 닫기 전에)
  await prisma.testRunResult.update({
    where: { id: resultId },
    data: { status, log: log.join("\n") },
  });

  // 브라우저는 사용자가 닫을 때까지 열어둠 (최대 5분), 결과와 무관
  await Promise.race([
    new Promise<void>((resolve) => browser.on("disconnected", () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, 5 * 60 * 1000)),
  ]);
  await browser.close().catch(() => {});
}

export async function runTestSuite(testRunId: string): Promise<void> {
  cancelFlags.delete(testRunId);

  const testRun = await prisma.testRun.findUnique({
    where: { id: testRunId },
    include: { results: true },
  });
  if (!testRun) return;

  for (const result of testRun.results) {
    if (cancelFlags.get(testRunId)) break;
    await executeTestCase(testRunId, result.id, result.testCaseId);
  }

  const isCancelled = cancelFlags.get(testRunId) ?? false;
  cancelFlags.delete(testRunId);

  await prisma.testRun.update({
    where: { id: testRunId },
    data: {
      status: isCancelled ? "CANCELLED" : "DONE",
      completedAt: new Date(),
    },
  });
}
