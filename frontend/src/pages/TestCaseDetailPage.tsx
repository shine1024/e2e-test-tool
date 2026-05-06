import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { testCaseApi, recordingApi, type Priority, type RecordingAction } from "../lib/api";
import StatusBadge from "../components/StatusBadge";

const PRIORITY_LABEL: Record<Priority, string> = { LOW: "낮음", MEDIUM: "보통", HIGH: "높음" };
const PRIORITY_COLOR: Record<Priority, string> = { LOW: "#888", MEDIUM: "#f90", HIGH: "#e00" };

const ACTION_COLOR: Record<string, string> = {
  NAVIGATE: "#036",
  CLICK: "#830",
  INPUT: "#050",
  SELECT: "#508",
  SCROLL: "#555",
  WAIT: "#666",
};
const ACTION_BG: Record<string, string> = {
  NAVIGATE: "#e8f0ff",
  CLICK: "#fff0cc",
  INPUT: "#e8ffe8",
  SELECT: "#f0e8ff",
  SCROLL: "#f5f5f5",
  WAIT: "#f5f5f5",
};

function ActionBadge({ type }: { type: string }) {
  return (
    <span style={{
      display: "inline-block", padding: "1px 6px", borderRadius: 3, fontSize: 11, fontWeight: "bold",
      minWidth: 60, textAlign: "center",
      background: ACTION_BG[type] ?? "#eee", color: ACTION_COLOR[type] ?? "#333",
    }}>
      {type}
    </span>
  );
}

function ActionList({ actions }: { actions: RecordingAction[] }) {
  return (
    <ol style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
      {actions.map((a, i) => (
        <li key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", borderBottom: "1px solid #f0f0f0", fontSize: 12 }}>
          <ActionBadge type={a.type} />
          <span style={{ color: "#555", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {a.type === "NAVIGATE" ? a.url : a.selector}
            {a.value ? <span style={{ color: "#888" }}> = "{a.value.slice(0, 50)}"</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function TestCaseDetailPage() {
  const { id, caseId } = useParams<{ id: string; caseId: string }>();
  const queryClient = useQueryClient();
  const [expandedRecording, setExpandedRecording] = useState<string | null>(null);

  const { data: testCase, isLoading, error } = useQuery({
    queryKey: ["testCase", id, caseId],
    queryFn: () => testCaseApi.get(id!, caseId!),
    enabled: !!id && !!caseId,
  });

  const { data: recordings } = useQuery({
    queryKey: ["recordings", id, caseId],
    queryFn: () => recordingApi.list(id!, caseId!),
    enabled: !!id && !!caseId,
  });

  const deleteRecordingMutation = useMutation({
    mutationFn: (recId: string) => recordingApi.remove(id!, caseId!, recId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["recordings", id, caseId] }),
  });

  if (isLoading) return <div style={{ padding: 40 }}>로딩 중...</div>;
  if (error || !testCase) return <div style={{ padding: 40, color: "red" }}>테스트 케이스를 불러올 수 없습니다.</div>;

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px", fontFamily: "system-ui" }}>
      <Link to={`/projects/${id}`} style={{ color: "#666", fontSize: 14 }}>← 프로젝트로</Link>

      <div style={{ marginTop: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <h1 style={{ margin: 0 }}>{testCase.title}</h1>
          <StatusBadge status={testCase.status} />
        </div>
        <span style={{
          display: "inline-block", fontSize: 12,
          color: PRIORITY_COLOR[testCase.priority],
          border: `1px solid ${PRIORITY_COLOR[testCase.priority]}`,
          borderRadius: 3, padding: "2px 8px",
        }}>
          {PRIORITY_LABEL[testCase.priority]}
        </span>
      </div>

      <section style={{ marginTop: 24 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <tbody>
            <tr style={{ borderBottom: "1px solid #eee" }}>
              <th style={{ textAlign: "left", padding: "10px 0", color: "#666", width: 120 }}>사전 조건</th>
              <td style={{ padding: "10px 0" }}>{testCase.precondition ?? <span style={{ color: "#aaa" }}>없음</span>}</td>
            </tr>
            <tr>
              <th style={{ textAlign: "left", padding: "10px 0", color: "#666" }}>기대 결과</th>
              <td style={{ padding: "10px 0" }}>{testCase.expectedResult ?? <span style={{ color: "#aaa" }}>없음</span>}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 녹화 목록 */}
      <section style={{ marginTop: 32 }}>
        <h2>녹화 ({recordings?.length ?? 0})</h2>
        {recordings?.length === 0 && (
          <p style={{ color: "#999", fontSize: 14 }}>
            아직 녹화가 없습니다. Chrome Extension으로 녹화 후 저장하세요.
          </p>
        )}
        <ul style={{ listStyle: "none", padding: 0 }}>
          {recordings?.map((rec) => {
            const actions: RecordingAction[] = rec.data.actions;
            const isExpanded = expandedRecording === rec.id;
            return (
              <li key={rec.id} style={{ border: "1px solid #ddd", borderRadius: 4, marginBottom: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px" }}>
                  <button
                    onClick={() => setExpandedRecording(isExpanded ? null : rec.id)}
                    style={{ background: "none", border: "none", cursor: "pointer", textAlign: "left", padding: 0, fontSize: 13 }}
                  >
                    {isExpanded ? "▼" : "▶"} {new Date(rec.createdAt).toLocaleString("ko-KR")}
                    <span style={{ marginLeft: 8, color: "#888" }}>{actions.length}개 액션</span>
                  </button>
                  <button
                    onClick={() => { if (confirm("이 녹화를 삭제할까요?")) deleteRecordingMutation.mutate(rec.id); }}
                    style={{ padding: "3px 8px", fontSize: 11, color: "#e00", border: "1px solid #e00", borderRadius: 3, cursor: "pointer", background: "none" }}
                  >
                    삭제
                  </button>
                </div>
                {isExpanded && (
                  <div style={{ padding: "0 12px 12px" }}>
                    <ActionList actions={actions} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 테스트 스텝 */}
      <section style={{ marginTop: 32 }}>
        <h2>테스트 스텝 ({testCase.steps.length})</h2>
        {testCase.steps.length === 0 ? (
          <p style={{ color: "#999", fontSize: 14 }}>아직 스텝이 없습니다.</p>
        ) : (
          <ol style={{ padding: "0 0 0 20px" }}>
            {testCase.steps.map((step) => (
              <li key={step.id} style={{ marginBottom: 8, fontSize: 14 }}>
                <strong>{step.actionType}</strong>
                {step.target && <span style={{ color: "#666" }}> → {step.target}</span>}
                {step.value && <span style={{ color: "#888" }}> = "{step.value}"</span>}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section style={{ marginTop: 32 }}>
        <small style={{ color: "#aaa" }}>
          생성: {new Date(testCase.createdAt).toLocaleString("ko-KR")} ·
          수정: {new Date(testCase.updatedAt).toLocaleString("ko-KR")}
        </small>
      </section>
    </div>
  );
}
