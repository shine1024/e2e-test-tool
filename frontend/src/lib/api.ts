import axios from "axios";

export const api = axios.create({
  baseURL: "http://localhost:3001",
  headers: { "Content-Type": "application/json" },
});

// 요청마다 localStorage의 토큰을 Authorization 헤더에 자동 첨부
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 401 응답 시 토큰 삭제 후 로그인 페이지로 이동
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

// --- Auth ---

export type UserRole = "PM" | "DEVELOPER";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
};

export const authApi = {
  register: async (input: { email: string; name: string; password: string; role?: UserRole }) => {
    const { data } = await api.post<{ token: string; user: AuthUser }>("/api/auth/register", input);
    return data;
  },
  login: async (input: { email: string; password: string }) => {
    const { data } = await api.post<{ token: string; user: AuthUser }>("/api/auth/login", input);
    return data;
  },
  me: async (): Promise<AuthUser> => {
    const { data } = await api.get("/api/auth/me");
    return data;
  },
};

// --- Types ---

export type Priority = "LOW" | "MEDIUM" | "HIGH";
export type RunStatus = "PASS" | "FAIL" | "BLOCKED" | "SKIPPED";
export type TestCaseStatus = "DRAFT" | "IN_REVIEW" | "APPROVED";

export type Project = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { testCases: number };
};

export type TestCase = {
  id: string;
  title: string;
  precondition: string | null;
  expectedResult: string | null;
  priority: Priority;
  status: TestCaseStatus;
  projectId: string;
  createdAt: string;
  updatedAt: string;
  _count?: { steps: number };
};

export type TestStep = {
  id: string;
  order: number;
  actionType: string;
  target: string | null;
  value: string | null;
  testCaseId: string;
  createdAt: string;
};

export type TestRunResult = {
  id: string;
  status: RunStatus;
  log: string | null;
  testCaseId: string;
  testCase?: Pick<TestCase, "id" | "title" | "priority">;
  createdAt: string;
};

export type TestRunStatus = "RUNNING" | "DONE" | "CANCELLED";

export type TestRun = {
  id: string;
  status: TestRunStatus;
  projectId: string;
  createdAt: string;
  completedAt: string | null;
  _count?: { results: number };
  results?: TestRunResult[];
};

// --- Project API ---

export const projectApi = {
  list: async (): Promise<Project[]> => {
    const { data } = await api.get<{ projects: Project[] }>("/api/projects");
    return data.projects;
  },
  get: async (id: string): Promise<Project & { testCases: TestCase[] }> => {
    const { data } = await api.get(`/api/projects/${id}`);
    return data.project;
  },
  create: async (input: { name: string; description?: string }): Promise<Project> => {
    const { data } = await api.post<{ project: Project }>("/api/projects", input);
    return data.project;
  },
  update: async (id: string, input: { name?: string; description?: string }): Promise<Project> => {
    const { data } = await api.put<{ project: Project }>(`/api/projects/${id}`, input);
    return data.project;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/api/projects/${id}`);
  },
};

// --- TestCase API ---

export const testCaseApi = {
  list: async (projectId: string): Promise<TestCase[]> => {
    const { data } = await api.get(`/api/projects/${projectId}/cases`);
    return data.testCases;
  },
  get: async (projectId: string, id: string): Promise<TestCase & { steps: TestStep[] }> => {
    const { data } = await api.get(`/api/projects/${projectId}/cases/${id}`);
    return data.testCase;
  },
  create: async (
    projectId: string,
    input: { title: string; precondition?: string; expectedResult?: string; priority?: Priority }
  ): Promise<TestCase> => {
    const { data } = await api.post(`/api/projects/${projectId}/cases`, input);
    return data.testCase;
  },
  update: async (
    projectId: string,
    id: string,
    input: { title?: string; precondition?: string; expectedResult?: string; priority?: Priority }
  ): Promise<TestCase> => {
    const { data } = await api.put(`/api/projects/${projectId}/cases/${id}`, input);
    return data.testCase;
  },
  remove: async (projectId: string, id: string): Promise<void> => {
    await api.delete(`/api/projects/${projectId}/cases/${id}`);
  },
  updateStatus: async (projectId: string, id: string, status: TestCaseStatus): Promise<TestCase> => {
    const { data } = await api.patch(`/api/projects/${projectId}/cases/${id}/status`, { status });
    return data.testCase;
  },
};

// --- Recording API ---

export type RecordingAction = {
  type: "CLICK" | "INPUT" | "NAVIGATE" | "WAIT" | "SELECT" | "SCROLL";
  selector: string | null;
  value: string | null;
  url: string | null;
  timestamp: number;
};

export type Recording = {
  id: string;
  testCaseId: string;
  data: { actions: RecordingAction[] };
  createdAt: string;
};

export const recordingApi = {
  list: async (projectId: string, caseId: string): Promise<Recording[]> => {
    const { data } = await api.get(`/api/projects/${projectId}/cases/${caseId}/recordings`);
    return data.recordings;
  },
  remove: async (projectId: string, caseId: string, id: string): Promise<void> => {
    await api.delete(`/api/projects/${projectId}/cases/${caseId}/recordings/${id}`);
  },
};

// --- Stats API ---

export type RunSummary = {
  id: string;
  createdAt: string;
  status: string;
  passCount: number;
  failCount: number;
  totalCount: number;
};

export type ProjectStats = {
  id: string;
  name: string;
  recentRuns: RunSummary[];
};

export type RecentFailure = {
  id: string;
  status: string;
  log: string | null;
  createdAt: string;
  testCase: { id: string; title: string };
  testRun: { id: string; createdAt: string; project: { id: string; name: string } };
};

export const statsApi = {
  dashboard: async (): Promise<{ projects: ProjectStats[]; recentFailures: RecentFailure[] }> => {
    const { data } = await api.get("/api/stats/dashboard");
    return data;
  },
};

// --- TestRun API ---

export const testRunApi = {
  list: async (projectId: string): Promise<TestRun[]> => {
    const { data } = await api.get(`/api/projects/${projectId}/runs`);
    return data.testRuns;
  },
  get: async (projectId: string, id: string): Promise<TestRun & { results: TestRunResult[] }> => {
    const { data } = await api.get(`/api/projects/${projectId}/runs/${id}`);
    return data.testRun;
  },
  create: async (projectId: string, testCaseIds: string[]): Promise<TestRun> => {
    const { data } = await api.post(`/api/projects/${projectId}/runs`, { testCaseIds });
    return data.testRun;
  },
  cancel: async (projectId: string, runId: string): Promise<void> => {
    await api.post(`/api/projects/${projectId}/runs/${runId}/cancel`);
  },
  updateResult: async (
    projectId: string,
    runId: string,
    resultId: string,
    input: { status: RunStatus; log?: string }
  ): Promise<TestRunResult> => {
    const { data } = await api.patch(
      `/api/projects/${projectId}/runs/${runId}/results/${resultId}`,
      input
    );
    return data.result;
  },
};
