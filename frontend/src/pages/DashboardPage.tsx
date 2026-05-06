import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { statsApi, type ProjectStats, type RecentFailure } from "../lib/api";

export default function DashboardPage() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") ?? "{}");

  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: statsApi.dashboard,
    refetchInterval: 30_000,
  });

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  }

  if (isLoading) return <p style={{ padding: "2rem" }}>로딩 중...</p>;
  if (error) return <p style={{ padding: "2rem", color: "red" }}>데이터를 불러오지 못했습니다.</p>;

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "1.5rem" }}>
      {/* 헤더 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1.5rem", alignItems: "center" }}>
          <h1 style={{ margin: 0, fontSize: "1.5rem" }}>대시보드</h1>
          <Link to="/projects" style={{ color: "#3182ce", textDecoration: "none", fontSize: "0.9rem" }}>
            프로젝트 목록
          </Link>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <span style={{ fontSize: "0.875rem", color: "#555" }}>
            {user.name} ({user.role})
          </span>
          <button onClick={logout} style={outlineBtn}>로그아웃</button>
        </div>
      </div>

      {/* 프로젝트별 PASS/FAIL 추이 */}
      <section style={{ marginBottom: "2.5rem" }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>프로젝트별 실행 추이</h2>
        {data!.projects.length === 0 ? (
          <p style={{ color: "#888" }}>프로젝트가 없습니다.</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "1rem" }}>
            {data!.projects.map((p) => <ProjectCard key={p.id} project={p} />)}
          </div>
        )}
      </section>

      {/* 최근 실패 목록 */}
      <section>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>
          최근 실패 <span style={{ fontSize: "0.875rem", color: "#888", fontWeight: 400 }}>(최대 20건)</span>
        </h2>
        {data!.recentFailures.length === 0 ? (
          <p style={{ color: "#888" }}>최근 실패 내역이 없습니다.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {data!.recentFailures.map((f) => <FailureRow key={f.id} failure={f} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function ProjectCard({ project }: { project: ProjectStats }) {
  const runs = project.recentRuns;
  const lastRun = runs[runs.length - 1];
  const totalPass = runs.reduce((s, r) => s + r.passCount, 0);
  const totalFail = runs.reduce((s, r) => s + r.failCount, 0);
  const total = totalPass + totalFail;
  const passRate = total > 0 ? Math.round((totalPass / total) * 100) : null;

  return (
    <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "1rem", background: "#fff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.75rem" }}>
        <Link to={`/projects/${project.id}`} style={{ fontWeight: 600, color: "#2d3748", textDecoration: "none" }}>
          {project.name}
        </Link>
        {passRate !== null && (
          <span style={{ fontSize: "0.8rem", fontWeight: 700, color: passRate >= 80 ? "#38a169" : passRate >= 50 ? "#d69e2e" : "#e53e3e" }}>
            {passRate}% PASS
          </span>
        )}
      </div>

      {runs.length === 0 ? (
        <p style={{ fontSize: "0.8rem", color: "#aaa", margin: 0 }}>실행 이력 없음</p>
      ) : (
        <>
          {/* 막대 차트 */}
          <div style={{ display: "flex", alignItems: "flex-end", gap: "3px", height: "48px", marginBottom: "0.5rem" }}>
            {runs.map((run) => {
              const total = run.passCount + run.failCount;
              const passH = total > 0 ? Math.round((run.passCount / total) * 44) : 0;
              const failH = total > 0 ? Math.round((run.failCount / total) * 44) : 4;
              return (
                <div key={run.id} title={`${new Date(run.createdAt).toLocaleDateString()} PASS:${run.passCount} FAIL:${run.failCount}`}
                  style={{ display: "flex", flexDirection: "column", flex: 1, gap: "1px", cursor: "default" }}>
                  {run.failCount > 0 && <div style={{ height: `${failH}px`, background: "#fc8181", borderRadius: "2px 2px 0 0" }} />}
                  {run.passCount > 0 && <div style={{ height: `${passH}px`, background: "#68d391", borderRadius: run.failCount > 0 ? "0" : "2px 2px 0 0" }} />}
                  {total === 0 && <div style={{ height: "4px", background: "#e2e8f0", borderRadius: "2px" }} />}
                </div>
              );
            })}
          </div>

          {/* 마지막 실행 요약 */}
          {lastRun && (
            <p style={{ fontSize: "0.75rem", color: "#718096", margin: 0 }}>
              마지막 실행: {new Date(lastRun.createdAt).toLocaleString()} &nbsp;
              <span style={{ color: "#38a169" }}>✓{lastRun.passCount}</span>{" "}
              <span style={{ color: "#e53e3e" }}>✗{lastRun.failCount}</span>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function FailureRow({ failure }: { failure: RecentFailure }) {
  const firstLine = failure.log?.split("\n").find((l) => l.startsWith("✗")) ?? failure.log?.split("\n")[0] ?? "";

  return (
    <div style={{ border: "1px solid #fed7d7", borderRadius: "6px", padding: "0.75rem 1rem", background: "#fff5f5", display: "flex", gap: "1rem", alignItems: "flex-start" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.25rem", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600, fontSize: "0.875rem", color: "#2d3748" }}>{failure.testCase.title}</span>
          <span style={{ fontSize: "0.75rem", color: "#718096" }}>— {failure.testRun.project.name}</span>
        </div>
        {firstLine && (
          <p style={{ fontSize: "0.8rem", color: "#e53e3e", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {firstLine}
          </p>
        )}
      </div>
      <span style={{ fontSize: "0.75rem", color: "#a0aec0", whiteSpace: "nowrap", flexShrink: 0 }}>
        {new Date(failure.createdAt).toLocaleString()}
      </span>
    </div>
  );
}

const outlineBtn: React.CSSProperties = {
  padding: "0.3rem 0.75rem",
  border: "1px solid #cbd5e0",
  borderRadius: "4px",
  background: "#fff",
  cursor: "pointer",
  fontSize: "0.875rem",
};
