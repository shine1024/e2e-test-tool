import { Routes, Route, Navigate } from "react-router-dom";
import ProjectListPage from "./pages/ProjectListPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import TestCaseDetailPage from "./pages/TestCaseDetailPage";
import TestRunDetailPage from "./pages/TestRunDetailPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/projects" replace />} />
      <Route path="/projects" element={<ProjectListPage />} />
      <Route path="/projects/:id" element={<ProjectDetailPage />} />
      <Route path="/projects/:id/cases/:caseId" element={<TestCaseDetailPage />} />
      <Route path="/projects/:id/runs/:runId" element={<TestRunDetailPage />} />
    </Routes>
  );
}
