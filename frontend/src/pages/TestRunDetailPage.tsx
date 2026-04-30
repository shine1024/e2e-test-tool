import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { testRunApi, type RunStatus } from "../lib/api";

const STATUS_LABEL: Record<RunStatus, string> = {
  PASS: "PASS", FAIL: "FAIL", BLOCKED: "BLOCKED", SKIPPED: "SKIPPED",
};
const STATUS_COLOR: Record<RunStatus, string> = {
  PASS: "#090", FAIL: "#e00", BLOCKED: "#f90", SKIPPED: "#888",
};
const STATUS_BG: Record<RunStatus, string> = {
  PASS: "#f0fff0", FAIL: "#fff0f0", BLOCKED: "#fff8e8", SKIPPED: "#f5f5f5",
};

const RUN_STATUS_CONFIG = {
  RUNNING:   { label: "⏳ 실행 중...", color: "#a60", bg: "#fff8e8", border: "#f90" },
  DONE:      { label: "✅ 완료",      color: "#060", bg: "#e8ffe8", border: "#090" },
  CANCELLED: { label: "⛔ 취소됨",   color: "#c00", bg: "#fff0f0", border: "#e00" },
};

export default function TestRunDetailPage() {
  const { id, runId } = useParams<{ id: string; runId: string }>();
  const queryClient = useQueryClient();

  const { data: testRun, isLoading } = useQuery({
    queryKey: ["testRun", id, runId],
    queryFn: () => testRunApi.get(id!, runId!),
    enabled: !!id && !!runId,
    refetchInterval: (query) =>
      query.state.data?.status === "RUNNING" ? 2000 : false,
  });

  const cancelMutation = useMutation({
    mutationFn: () => testRunApi.cancel(id!, runId!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["testRun", id, runId] }),
  });

  useEffect(() => {
    if (testRun?.status === "DONE" || testRun?.status === "CANCELLED") {
      queryClient.invalidateQueries({ queryKey: ["testRuns", id] });
    }
  }, [testRun?.status]);

  if (isLoading) return <div style={{ padding: 40 }}>로딩 중...</div>;
  if (!testRun) return <div style={{ padding: 40, color: "red" }}>실행 기록을 찾을 수 없습니다.</div>;

  const results = testRun.results ?? [];
  const passCount = results.filter((r) => r.status === "PASS").length;
  const failCount = results.filter((r) => r.status === "FAIL").length;
  const runStatusCfg = RUN_STATUS_CONFIG[testRun.status as keyof typeof RUN_STATUS_CONFIG];

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px", fontFamily: "system-ui" }}>
      <Link to={`/projects/${id}`} style={{ color: "#666", fontSize: 14 }}>← 프로젝트로</Link>

      <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20 }}>테스트 실행 결과</h1>
          <small style={{ color: "#999" }}>{new Date(testRun.createdAt).toLocaleString("ko-KR")}</small>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {testRun.status === "RUNNING" && (
            <button
              onClick={() => { if (confirm("실행을 취소할까요?")) cancelMutation.mutate(); }}
              disabled={cancelMutation.isPending}
              style={{ padding: "4px 12px", fontSize: 13, color: "#e00", border: "1px solid #e00", borderRadius: 4, cursor: "pointer", background: "none" }}
            >
              취소
            </button>
          )}
          <span style={{
            padding: "4px 12px", borderRadius: 4, fontSize: 13, fontWeight: "bold",
            background: runStatusCfg.bg, color: runStatusCfg.color, border: `1px solid ${runStatusCfg.border}`,
          }}>
            {runStatusCfg.label}
          </span>
        </div>
      </div>

      {testRun.status !== "RUNNING" && (
        <div style={{ marginTop: 16, display: "flex", gap: 12 }}>
          <span style={{ padding: "4px 12px", background: "#f0fff0", color: "#090", borderRadius: 4, fontSize: 13 }}>PASS {passCount}</span>
          <span style={{ padding: "4px 12px", background: "#fff0f0", color: "#e00", borderRadius: 4, fontSize: 13 }}>FAIL {failCount}</span>
          <span style={{ padding: "4px 12px", background: "#f5f5f5", color: "#888", borderRadius: 4, fontSize: 13 }}>SKIP {results.filter((r) => r.status === "SKIPPED").length}</span>
        </div>
      )}

      <section style={{ marginTop: 24 }}>
        {results.map((result) => {
          const status = result.status as RunStatus;
          return (
            <div
              key={result.id}
              style={{
                border: `1px solid ${STATUS_COLOR[status]}40`,
                borderLeft: `4px solid ${STATUS_COLOR[status]}`,
                borderRadius: 4, marginBottom: 10, overflow: "hidden",
                background: STATUS_BG[status],
              }}
            >
              <div style={{ padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: "bold", fontSize: 14 }}>
                  {result.testCase?.title ?? "알 수 없는 케이스"}
                </span>
                <span style={{ fontSize: 12, fontWeight: "bold", color: STATUS_COLOR[status] }}>
                  {STATUS_LABEL[status]}
                </span>
              </div>
              {result.log && (
                <pre style={{
                  margin: 0, padding: "8px 14px", fontSize: 11, color: "#555",
                  background: "rgba(0,0,0,0.03)", borderTop: "1px solid #eee",
                  overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all",
                }}>
                  {result.log}
                </pre>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
