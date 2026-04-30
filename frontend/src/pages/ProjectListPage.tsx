import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { projectApi } from "../lib/api";

export default function ProjectListPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const { data: projects, isLoading, error } = useQuery({
    queryKey: ["projects"],
    queryFn: projectApi.list,
  });

  const createMutation = useMutation({
    mutationFn: projectApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setName("");
      setDescription("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: projectApi.remove,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate({ name, description: description || undefined });
  };

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px", fontFamily: "system-ui" }}>
      <h1>E2E Test Tool</h1>

      <section style={{ marginTop: 32 }}>
        <h2>새 프로젝트</h2>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <input
            type="text"
            placeholder="프로젝트 이름"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ padding: 8, fontSize: 14 }}
          />
          <input
            type="text"
            placeholder="설명 (선택)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ padding: 8, fontSize: 14 }}
          />
          <button type="submit" disabled={createMutation.isPending || !name.trim()} style={{ padding: 8, fontSize: 14, cursor: "pointer" }}>
            {createMutation.isPending ? "생성 중..." : "생성"}
          </button>
          {createMutation.isError && (
            <p style={{ color: "red" }}>에러: {(createMutation.error as Error).message}</p>
          )}
        </form>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2>프로젝트 목록</h2>
        {isLoading && <p>로딩 중...</p>}
        {error && <p style={{ color: "red" }}>에러: {(error as Error).message}</p>}
        {projects?.length === 0 && <p style={{ color: "#999" }}>아직 프로젝트가 없습니다.</p>}
        <ul style={{ listStyle: "none", padding: 0 }}>
          {projects?.map((p) => (
            <li
              key={p.id}
              style={{ padding: 12, border: "1px solid #ddd", borderRadius: 4, marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}
            >
              <div>
                <Link to={`/projects/${p.id}`} style={{ fontWeight: "bold", fontSize: 16 }}>
                  {p.name}
                </Link>
                {p.description && <p style={{ margin: "4px 0", color: "#666" }}>{p.description}</p>}
                <small style={{ color: "#999" }}>
                  테스트 케이스 {p._count?.testCases ?? 0}개 · 생성 {new Date(p.createdAt).toLocaleDateString("ko-KR")}
                </small>
              </div>
              <button
                onClick={() => { if (confirm(`"${p.name}" 프로젝트를 삭제할까요?`)) deleteMutation.mutate(p.id); }}
                style={{ padding: "4px 10px", fontSize: 12, color: "#e00", border: "1px solid #e00", borderRadius: 4, cursor: "pointer", background: "none" }}
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
