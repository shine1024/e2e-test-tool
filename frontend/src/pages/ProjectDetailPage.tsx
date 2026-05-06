import { useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { projectApi, testCaseApi, testRunApi, type Priority, type RunStatus, type TestCaseStatus } from "../lib/api";
import StatusBadge from "../components/StatusBadge";

const PRIORITY_LABEL: Record<Priority, string> = { LOW: "낮음", MEDIUM: "보통", HIGH: "높음" };
const PRIORITY_COLOR: Record<Priority, string> = { LOW: "#888", MEDIUM: "#f90", HIGH: "#e00" };

const RUN_STATUS_COLOR: Record<RunStatus, string> = {
  PASS: "#090", FAIL: "#e00", BLOCKED: "#f90", SKIPPED: "#888",
};

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState("");
  const [precondition, setPrecondition] = useState("");
  const [expectedResult, setExpectedResult] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [selectedCaseIds, setSelectedCaseIds] = useState<Set<string>>(new Set());

  const { data: project, isLoading, error } = useQuery({
    queryKey: ["project", id],
    queryFn: () => projectApi.get(id!),
    enabled: !!id,
  });

  const { data: testRuns } = useQuery({
    queryKey: ["testRuns", id],
    queryFn: () => testRunApi.list(id!),
    enabled: !!id,
  });

  const createCaseMutation = useMutation({
    mutationFn: (input: { title: string; precondition?: string; expectedResult?: string; priority: Priority }) =>
      testCaseApi.create(id!, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["project", id] });
      setTitle(""); setPrecondition(""); setExpectedResult(""); setPriority("MEDIUM");
    },
  });

  const deleteCaseMutation = useMutation({
    mutationFn: (caseId: string) => testCaseApi.remove(id!, caseId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["project", id] }),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ caseId, status }: { caseId: string; status: TestCaseStatus }) =>
      testCaseApi.updateStatus(id!, caseId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["project", id] }),
  });

  const user = JSON.parse(localStorage.getItem("user") ?? "{}");
  const isPM = user.role === "PM";

  const deleteProjectMutation = useMutation({
    mutationFn: () => projectApi.remove(id!),
    onSuccess: () => navigate("/projects"),
  });

  const runMutation = useMutation({
    mutationFn: (testCaseIds: string[]) => testRunApi.create(id!, testCaseIds),
    onSuccess: (testRun) => {
      queryClient.invalidateQueries({ queryKey: ["testRuns", id] });
      navigate(`/projects/${id}/runs/${testRun.id}`);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createCaseMutation.mutate({ title, precondition: precondition || undefined, expectedResult: expectedResult || undefined, priority });
  };

  const toggleSelect = (caseId: string) => {
    setSelectedCaseIds((prev) => {
      const next = new Set(prev);
      next.has(caseId) ? next.delete(caseId) : next.add(caseId);
      return next;
    });
  };

  const handleRunAll = () => {
    const ids = project?.testCases.map((tc) => tc.id) ?? [];
    if (ids.length === 0) return;
    runMutation.mutate(ids);
  };

  const handleRunSelected = () => {
    const ids = [...selectedCaseIds];
    if (ids.length === 0) return;
    runMutation.mutate(ids);
  };

  if (isLoading) return <div style={{ padding: 40 }}>로딩 중...</div>;
  if (error || !project) return <div style={{ padding: 40, color: "red" }}>프로젝트를 불러올 수 없습니다.</div>;

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px", fontFamily: "system-ui" }}>
      <Link to="/projects" style={{ color: "#666", fontSize: 14 }}>← 목록으로</Link>

      <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 style={{ margin: 0 }}>{project.name}</h1>
          {project.description && <p style={{ color: "#666", marginTop: 4 }}>{project.description}</p>}
        </div>
        <button
          onClick={() => { if (confirm(`"${project.name}" 프로젝트를 삭제할까요?`)) deleteProjectMutation.mutate(); }}
          style={{ padding: "6px 12px", color: "#e00", border: "1px solid #e00", borderRadius: 4, cursor: "pointer", background: "none", fontSize: 13 }}
        >
          프로젝트 삭제
        </button>
      </div>

      {/* 테스트 케이스 목록 + 실행 */}
      <section style={{ marginTop: 32 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>테스트 케이스 ({project.testCases.length})</h2>
          <div style={{ display: "flex", gap: 8 }}>
            {selectedCaseIds.size > 0 && (
              <button
                onClick={handleRunSelected}
                disabled={runMutation.isPending}
                style={{ padding: "6px 14px", background: "#0066ff", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 13 }}
              >
                선택 실행 ({selectedCaseIds.size})
              </button>
            )}
            <button
              onClick={handleRunAll}
              disabled={runMutation.isPending || project.testCases.length === 0}
              style={{ padding: "6px 14px", background: "#090", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 13 }}
            >
              {runMutation.isPending ? "실행 중..." : "전체 실행"}
            </button>
          </div>
        </div>

        {project.testCases.length === 0 && <p style={{ color: "#999" }}>아직 테스트 케이스가 없습니다.</p>}
        <ul style={{ listStyle: "none", padding: 0 }}>
          {project.testCases.map((tc) => (
            <li
              key={tc.id}
              style={{
                padding: 12, border: "1px solid", borderRadius: 4, marginBottom: 8,
                borderColor: selectedCaseIds.has(tc.id) ? "#0066ff" : "#ddd",
                background: selectedCaseIds.has(tc.id) ? "#f0f5ff" : "#fff",
                display: "flex", justifyContent: "space-between", alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input
                  type="checkbox"
                  checked={selectedCaseIds.has(tc.id)}
                  onChange={() => toggleSelect(tc.id)}
                  style={{ cursor: "pointer" }}
                />
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <Link to={`/projects/${id}/cases/${tc.id}`} style={{ fontWeight: "bold" }}>{tc.title}</Link>
                    <StatusBadge status={tc.status} />
                  </div>
                  <span style={{ fontSize: 12, color: PRIORITY_COLOR[tc.priority], border: `1px solid ${PRIORITY_COLOR[tc.priority]}`, borderRadius: 3, padding: "1px 6px" }}>
                    {PRIORITY_LABEL[tc.priority]}
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {tc.status === "DRAFT" && (
                  <button
                    onClick={() => updateStatusMutation.mutate({ caseId: tc.id, status: "IN_REVIEW" })}
                    style={{ padding: "4px 10px", fontSize: 12, color: "#2b6cb0", border: "1px solid #2b6cb0", borderRadius: 4, cursor: "pointer", background: "none" }}
                  >
                    리뷰 요청
                  </button>
                )}
                {tc.status === "IN_REVIEW" && (
                  <>
                    {isPM && (
                      <button
                        onClick={() => updateStatusMutation.mutate({ caseId: tc.id, status: "APPROVED" })}
                        style={{ padding: "4px 10px", fontSize: 12, color: "#276749", border: "1px solid #276749", borderRadius: 4, cursor: "pointer", background: "none" }}
                      >
                        승인
                      </button>
                    )}
                    <button
                      onClick={() => updateStatusMutation.mutate({ caseId: tc.id, status: "DRAFT" })}
                      style={{ padding: "4px 10px", fontSize: 12, color: "#888", border: "1px solid #888", borderRadius: 4, cursor: "pointer", background: "none" }}
                    >
                      취소
                    </button>
                  </>
                )}
                {tc.status === "APPROVED" && isPM && (
                  <button
                    onClick={() => updateStatusMutation.mutate({ caseId: tc.id, status: "DRAFT" })}
                    style={{ padding: "4px 10px", fontSize: 12, color: "#888", border: "1px solid #888", borderRadius: 4, cursor: "pointer", background: "none" }}
                  >
                    재작업
                  </button>
                )}
                <button
                  onClick={() => { if (confirm(`"${tc.title}"을 삭제할까요?`)) deleteCaseMutation.mutate(tc.id); }}
                  style={{ padding: "4px 10px", fontSize: 12, color: "#e00", border: "1px solid #e00", borderRadius: 4, cursor: "pointer", background: "none" }}
                >
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* 새 테스트 케이스 추가 */}
      <section style={{ marginTop: 24 }}>
        <h2>새 테스트 케이스</h2>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <input type="text" placeholder="제목 *" value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding: 8, fontSize: 14 }} />
          <input type="text" placeholder="사전 조건 (선택)" value={precondition} onChange={(e) => setPrecondition(e.target.value)} style={{ padding: 8, fontSize: 14 }} />
          <input type="text" placeholder="기대 결과 (선택)" value={expectedResult} onChange={(e) => setExpectedResult(e.target.value)} style={{ padding: 8, fontSize: 14 }} />
          <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} style={{ padding: 8, fontSize: 14 }}>
            <option value="LOW">우선순위: 낮음</option>
            <option value="MEDIUM">우선순위: 보통</option>
            <option value="HIGH">우선순위: 높음</option>
          </select>
          <button type="submit" disabled={createCaseMutation.isPending || !title.trim()} style={{ padding: 8, fontSize: 14, cursor: "pointer" }}>
            {createCaseMutation.isPending ? "추가 중..." : "추가"}
          </button>
        </form>
      </section>

      {/* 실행 이력 */}
      {testRuns && testRuns.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2>실행 이력</h2>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {testRuns.map((run) => {
              const results = run.results ?? [];
              const passCount = results.filter((r) => r.status === "PASS").length;
              const failCount = results.filter((r) => r.status === "FAIL").length;
              const total = run._count?.results ?? results.length;
              return (
                <li key={run.id} style={{ marginBottom: 8 }}>
                  <Link
                    to={`/projects/${id}/runs/${run.id}`}
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", border: "1px solid #ddd", borderRadius: 4, textDecoration: "none", color: "inherit" }}
                  >
                    <div>
                      <span style={{ fontSize: 13, color: "#333" }}>{new Date(run.createdAt).toLocaleString("ko-KR")}</span>
                      <div style={{ marginTop: 4, display: "flex", gap: 8 }}>
                        {results.map((r) => (
                          <span key={r.id} style={{ fontSize: 11, fontWeight: "bold", color: RUN_STATUS_COLOR[r.status as RunStatus] }}>
                            ●
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: 12 }}>
                      {run.status === "RUNNING" ? (
                        <span style={{ color: "#a60" }}>⏳ 실행 중</span>
                      ) : (
                        <span>
                          <span style={{ color: "#090" }}>PASS {passCount}</span>
                          {" / "}
                          <span style={{ color: "#e00" }}>FAIL {failCount}</span>
                          {" / "}
                          <span style={{ color: "#888" }}>전체 {total}</span>
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
