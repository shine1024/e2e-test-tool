import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const API_URL = process.env.E2E_API_URL ?? "http://localhost:3001";
let token = process.env.E2E_API_TOKEN ?? "";

async function api(path: string, options?: RequestInit) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const text = await res.text();
  try {
    return { status: res.status, data: JSON.parse(text) };
  } catch {
    return { status: res.status, data: text };
  }
}

function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

function err(message: string) {
  return { content: [{ type: "text" as const, text: `오류: ${message}` }], isError: true };
}

const server = new Server(
  { name: "e2e-test-tool", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "login",
      description: "이메일과 비밀번호로 로그인합니다. 이후 인증이 필요한 도구를 사용하려면 먼저 이 도구를 호출하세요.",
      inputSchema: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", description: "이메일 주소" },
          password: { type: "string", description: "비밀번호" },
        },
      },
    },
    {
      name: "list_projects",
      description: "등록된 모든 프로젝트 목록을 조회합니다.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "create_project",
      description: "새 프로젝트를 생성합니다.",
      inputSchema: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", description: "프로젝트 이름" },
          description: { type: "string", description: "프로젝트 설명 (선택)" },
        },
      },
    },
    {
      name: "get_project",
      description: "프로젝트 상세 정보와 소속 테스트 케이스 목록을 조회합니다.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: {
          projectId: { type: "string", description: "프로젝트 ID" },
        },
      },
    },
    {
      name: "list_test_cases",
      description: "프로젝트의 테스트 케이스 목록을 조회합니다.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: {
          projectId: { type: "string", description: "프로젝트 ID" },
        },
      },
    },
    {
      name: "create_test_case",
      description: "테스트 케이스를 새로 생성합니다.",
      inputSchema: {
        type: "object",
        required: ["projectId", "title"],
        properties: {
          projectId: { type: "string", description: "프로젝트 ID" },
          title: { type: "string", description: "테스트 케이스 제목" },
          precondition: { type: "string", description: "사전 조건 (선택)" },
          expectedResult: { type: "string", description: "기대 결과 (선택)" },
          priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH"], description: "우선순위 (기본값: MEDIUM)" },
        },
      },
    },
    {
      name: "run_tests",
      description: "선택한 테스트 케이스들을 Playwright로 실행합니다. 비동기로 시작되며 run ID를 반환합니다.",
      inputSchema: {
        type: "object",
        required: ["projectId", "testCaseIds"],
        properties: {
          projectId: { type: "string", description: "프로젝트 ID" },
          testCaseIds: {
            type: "array",
            items: { type: "string" },
            description: "실행할 테스트 케이스 ID 배열",
          },
        },
      },
    },
    {
      name: "get_run_status",
      description: "테스트 실행 결과를 조회합니다. 각 케이스의 PASS/FAIL 여부와 로그를 확인할 수 있습니다.",
      inputSchema: {
        type: "object",
        required: ["projectId", "runId"],
        properties: {
          projectId: { type: "string", description: "프로젝트 ID" },
          runId: { type: "string", description: "TestRun ID (run_tests 반환값)" },
        },
      },
    },
    {
      name: "list_runs",
      description: "프로젝트의 테스트 실행 이력 목록을 조회합니다.",
      inputSchema: {
        type: "object",
        required: ["projectId"],
        properties: {
          projectId: { type: "string", description: "프로젝트 ID" },
        },
      },
    },
    {
      name: "get_dashboard",
      description: "대시보드 통계를 조회합니다. 프로젝트별 PASS/FAIL 추이와 최근 실패 목록을 반환합니다. 로그인 필요.",
      inputSchema: { type: "object", properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const a = (args ?? {}) as Record<string, unknown>;

  try {
    switch (name) {
      case "login": {
        const res = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: a.email, password: a.password }),
        });
        if (res.status !== 200) return err(res.data?.error?.message ?? "로그인 실패");
        token = res.data.token;
        return ok({ message: "로그인 성공", user: res.data.user });
      }

      case "list_projects": {
        const res = await api("/api/projects");
        if (res.status !== 200) return err("프로젝트 목록 조회 실패");
        return ok(res.data);
      }

      case "create_project": {
        const res = await api("/api/projects", {
          method: "POST",
          body: JSON.stringify({ name: a.name, description: a.description }),
        });
        if (res.status !== 201) return err(res.data?.error?.message ?? "프로젝트 생성 실패");
        return ok(res.data);
      }

      case "get_project": {
        const res = await api(`/api/projects/${a.projectId}`);
        if (res.status === 404) return err("프로젝트를 찾을 수 없습니다");
        if (res.status !== 200) return err("프로젝트 조회 실패");
        return ok(res.data);
      }

      case "list_test_cases": {
        const res = await api(`/api/projects/${a.projectId}/cases`);
        if (res.status === 404) return err("프로젝트를 찾을 수 없습니다");
        if (res.status !== 200) return err("테스트 케이스 조회 실패");
        return ok(res.data);
      }

      case "create_test_case": {
        const res = await api(`/api/projects/${a.projectId}/cases`, {
          method: "POST",
          body: JSON.stringify({
            title: a.title,
            precondition: a.precondition,
            expectedResult: a.expectedResult,
            priority: a.priority ?? "MEDIUM",
          }),
        });
        if (res.status !== 201) return err(res.data?.error?.message ?? "테스트 케이스 생성 실패");
        return ok(res.data);
      }

      case "run_tests": {
        const res = await api(`/api/projects/${a.projectId}/runs`, {
          method: "POST",
          body: JSON.stringify({ testCaseIds: a.testCaseIds }),
        });
        if (res.status !== 201) return err(res.data?.error?.message ?? "테스트 실행 시작 실패");
        return ok({ ...res.data, message: "테스트 실행이 시작되었습니다. get_run_status로 결과를 확인하세요." });
      }

      case "get_run_status": {
        const res = await api(`/api/projects/${a.projectId}/runs/${a.runId}`);
        if (res.status === 404) return err("실행 기록을 찾을 수 없습니다");
        if (res.status !== 200) return err("실행 상태 조회 실패");
        return ok(res.data);
      }

      case "list_runs": {
        const res = await api(`/api/projects/${a.projectId}/runs`);
        if (res.status === 404) return err("프로젝트를 찾을 수 없습니다");
        if (res.status !== 200) return err("실행 이력 조회 실패");
        return ok(res.data);
      }

      case "get_dashboard": {
        const res = await api("/api/stats/dashboard");
        if (res.status === 401) return err("로그인이 필요합니다. login 도구를 먼저 호출하세요.");
        if (res.status !== 200) return err("대시보드 조회 실패");
        return ok(res.data);
      }

      default:
        return err(`알 수 없는 도구: ${name}`);
    }
  } catch (e) {
    return err(`요청 중 오류 발생: ${e instanceof Error ? e.message : String(e)}`);
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
