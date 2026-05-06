import type { TestCaseStatus } from "../lib/api";

const CONFIG: Record<TestCaseStatus, { label: string; bg: string; color: string }> = {
  DRAFT:     { label: "초안",      bg: "#edf2f7", color: "#4a5568" },
  IN_REVIEW: { label: "리뷰 중",   bg: "#ebf8ff", color: "#2b6cb0" },
  APPROVED:  { label: "승인됨",    bg: "#f0fff4", color: "#276749" },
};

export default function StatusBadge({ status }: { status: TestCaseStatus }) {
  const { label, bg, color } = CONFIG[status];
  return (
    <span style={{ fontSize: "0.75rem", fontWeight: 600, padding: "2px 8px", borderRadius: "9999px", background: bg, color }}>
      {label}
    </span>
  );
}
