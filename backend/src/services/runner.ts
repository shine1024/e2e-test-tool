import { chromium } from "playwright";
import type { BrowserContext, Page, Locator } from "playwright";
import { prisma } from "../lib/prisma.js";
import path from "path";
import os from "os";

type RecordingAction = {
  type: "CLICK" | "INPUT" | "NAVIGATE" | "SELECT" | "SCROLL" | "WAIT";
  selector?: string | string[] | null; // 신규 녹화: string[], 이전 녹화: string
  value?: string | null;
  url?: string | null;
  timestamp: number;
};

// 셀렉터 배열을 앞에서부터 순차 시도해 첫 번째로 보이는 요소를 반환
// 각 fallback 후보는 짧은 타임아웃으로 시도하고, 마지막 후보만 원래 타임아웃 사용
async function resolveLocator(page: Page, selector: string | string[] | null | undefined, timeout: number): Promise<Locator> {
  const candidates = Array.isArray(selector) ? selector : selector ? [selector] : [];
  if (candidates.length === 0) throw new Error("셀렉터 없음");

  for (let i = 0; i < candidates.length; i++) {
    const isLast = i === candidates.length - 1;
    const waitTimeout = isLast ? timeout : 2000;
    try {
      const loc = page.locator(candidates[i]).first();
      await loc.waitFor({ state: "visible", timeout: waitTimeout });
      return loc;
    } catch {
      if (isLast) throw new Error(`요소를 찾을 수 없음 (시도한 셀렉터: ${candidates.join(", ")})`);
    }
  }

  throw new Error("unreachable");
}

const ACTION_TIMEOUT = 10000;

const ACTION_DELAY: Record<string, number> = {
  NAVIGATE: 0,
  CLICK: 800,
  INPUT: 100,
  SELECT: 300,
  SCROLL: 300,
  WAIT: 0,
};

// 쿠키·캐시·로컬스토리지를 디스크에 저장해 세션을 재사용
const BROWSER_PROFILE_DIR = path.join(os.homedir(), ".e2e-test-tool", "browser-profile");

const cancelFlags = new Map<string, boolean>();
const runningContexts = new Map<string, BrowserContext>();

export function requestCancel(testRunId: string) {
  cancelFlags.set(testRunId, true);
  const context = runningContexts.get(testRunId);
  if (context) context.close().catch(() => {});
}

async function executeTestCase(
  testRunId: string,
  resultId: string,
  testCaseId: string,
  context: BrowserContext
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

  // 브라우저 최초 실행 시 생기는 about:blank 탭을 재사용하고, 이후엔 새 탭 생성
  const existingPages = context.pages();
  const blankPage = existingPages.find((p) => p.url() === "about:blank");
  const page = blankPage ?? await context.newPage();

  page.on("dialog", async (dialog) => {
    log.push(`[DIALOG] type=${dialog.type()} message="${dialog.message()}"`);
    await dialog.accept().catch(() => {});
  });

  try {
    for (const action of actions) {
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
          const clickTarget = await resolveLocator(page, action.selector, ACTION_TIMEOUT);
          await clickTarget.click({ timeout: ACTION_TIMEOUT });
          await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
          log.push(`✓ CLICK ${Array.isArray(action.selector) ? action.selector[0] : action.selector}`);
          break;
        }

        case "INPUT": {
          if (!action.selector) break;
          const inputTarget = await resolveLocator(page, action.selector, ACTION_TIMEOUT);
          await inputTarget.fill(action.value ?? "", { timeout: ACTION_TIMEOUT });
          log.push(`✓ INPUT ${Array.isArray(action.selector) ? action.selector[0] : action.selector} = "${action.value ?? ""}"`);
          break;
        }

        case "SELECT": {
          if (!action.selector) break;
          const selectTarget = await resolveLocator(page, action.selector, ACTION_TIMEOUT);
          await selectTarget.selectOption(action.value ?? "", { timeout: ACTION_TIMEOUT });
          log.push(`✓ SELECT ${Array.isArray(action.selector) ? action.selector[0] : action.selector} = "${action.value ?? ""}"`);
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

  await prisma.testRunResult.update({
    where: { id: resultId },
    data: { status, log: log.join("\n") },
  });

  await page.close().catch(() => {});
}

export async function runTestSuite(testRunId: string): Promise<void> {
  cancelFlags.delete(testRunId);

  const testRun = await prisma.testRun.findUnique({
    where: { id: testRunId },
    include: { results: true },
  });
  if (!testRun) return;

  let context: BrowserContext | null = null;

  try {
    context = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, {
      headless: false,
      slowMo: 100,
    });
    runningContexts.set(testRunId, context);

    for (const result of testRun.results) {
      if (cancelFlags.get(testRunId)) break;
      await executeTestCase(testRunId, result.id, result.testCaseId, context);
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    // 브라우저 실행 자체가 실패한 경우 모든 결과를 FAIL 처리
    await prisma.testRunResult.updateMany({
      where: { testRunId, status: "SKIPPED" },
      data: { status: "FAIL", log: `브라우저 실행 오류: ${message}` },
    });
  } finally {
    runningContexts.delete(testRunId);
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

  // 실행 결과를 확인할 수 있도록 최대 5분간 브라우저 유지
  if (context) {
    await Promise.race([
      new Promise<void>((resolve) => context!.on("close", () => resolve())),
      new Promise<void>((resolve) => setTimeout(resolve, 5 * 60 * 1000)),
    ]);
    await context.close().catch(() => {});
  }
}
