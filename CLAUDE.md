# E2E Test Tool

웹 기반 테스트 시나리오 관리·실행 시스템. 사용자(PM/개발자)가 브라우저 행동을 녹화해 시나리오로 저장하고, 등록된 시나리오를 반복 실행하며 결과를 기록·분석한다. 향후 Claude 같은 AI 클라이언트가 시스템을 호출할 수 있도록 API를 노출하는 것이 최종 목표.

## 핵심 가치 / 설계 원칙

1. **시스템이 source of truth**: 모든 시나리오·실행 이력이 시스템에 영속화. UI든 API든 같은 데이터를 본다.
2. **API 우선 설계**: 모든 기능은 REST API로 노출되며, 웹 UI는 그 API의 한 클라이언트일 뿐. 향후 Claude/CLI/모바일 등 다른 클라이언트도 같은 API 사용.
3. **녹화가 핵심**: 자연어 작성보다 실제 행동 녹화를 우선. 추측이 아닌 사실 기반 시나리오.
4. **단계적 진행**: 한 번에 큰 기능 만들지 않기. 녹화 → 재실행 → 관리 → 통계 순으로 점진적으로.

## Phase 진화

### Phase 1 (지금 작업): MVP — 시나리오 관리 + 녹화 + 재실행

- 프로젝트 / 테스트 시나리오 CRUD
- 브라우저 행동 녹화 (Chrome Extension 방식 검토)
- 녹화된 시나리오 재실행 (Playwright)
- 실행 결과 기록 (Pass/Fail + 로그)

### Phase 2: 협업 / 워크플로우

- 사용자 인증, 역할 분리 (PM / Developer)
- 리뷰·승인 워크플로우
- 대시보드 / 통계 / 실패율 추이

### Phase 3: AI 클라이언트 연동

- API → MCP 서버로 노출
- Claude(Code/Desktop)가 시스템 호출 가능
  - "TC-001 실행해줘" → 시스템 API 호출 → 결과 가져옴
  - "최근 실패 시나리오 알려줘" → 시스템 통계 API 호출
- 자연어 ↔ 시나리오 변환 보조 (Claude API로 백엔드에서 호출)

## 기술 스택

### Backend (`/backend`)

- Node.js + TypeScript (ESM)
- Fastify (웹 프레임워크)
- Prisma 7 + `@prisma/adapter-pg` (driver adapter 필수)
- PostgreSQL 16 (Docker)

### Frontend (`/frontend`)

- React 19 + TypeScript
- Vite
- TanStack Query (서버 상태 관리)
- Axios

### Infrastructure

- Docker Compose로 PostgreSQL 로컬 실행

### 향후 예정

- Playwright (녹화 재실행 엔진)
- Chrome Extension (녹화 캡처)
- Zod (입력 검증)
- React Router (프론트 라우팅)

## 프로젝트 구조

e2e-test-tool/
├── docker-compose.yml
├── backend/
│ ├── prisma/
│ │ ├── schema.prisma
│ │ └── migrations/
│ ├── prisma.config.ts # Prisma 7: DB URL은 여기에
│ ├── src/
│ │ ├── lib/prisma.ts # PrismaClient 싱글턴 + adapter
│ │ ├── generated/prisma/ # gitignored
│ │ ├── routes/ # 도메인별 라우터 (예정)
│ │ └── server.ts
│ └── .env
└── frontend/
└── src/
├── lib/api.ts
├── main.tsx
└── App.tsx

## 개발 환경 실행

```bash
# 1. DB 컨테이너
docker compose up -d

# 2. 백엔드 (포트 3001)
cd backend && npm run dev

# 3. 프론트엔드 (포트 5173) - 새 터미널
cd frontend && npm run dev
```

## Prisma 7 주의사항

Prisma 7 (2025-11 출시)부터 큰 변경:

1. `schema.prisma`에 `url` 못 씀 → `prisma.config.ts`로 이동
2. `@prisma/client`에서 직접 import 안 됨 → `output` 경로 명시 + 거기서 import
3. `new PrismaClient()` 단독 호출 불가 → driver adapter 필수 (PG는 `@prisma/adapter-pg`)
4. generator provider: `prisma-client-js` → `prisma-client`

`backend/src/lib/prisma.ts`가 표준 예시.

## 데이터 모델 현황

현재 MVP 최소 모델:

```prisma
model Project {
  id, name, description, createdAt, updatedAt
  testCases: TestCase[]
}

model TestCase {
  id, title, precondition, expectedResult, priority
  projectId → Project
}
```

Phase 1 완성을 위해 추가 예정: TestStep, Recording (녹화 데이터), TestRun, TestRunResult, User

## API 엔드포인트 현황

- `GET /health`
- `GET /api/projects`
- `POST /api/projects`

> 모든 라우트가 `server.ts`에 있음. 다음 세션에서 `routes/` 분리 예정.

## API 설계 원칙

1. **RESTful**: 자원 중심 URL, 표준 HTTP 메서드
2. **일관된 응답 형식**: 성공/에러 응답 구조 통일
3. **Zod 검증**: 모든 입력은 스키마 검증 (예정)
4. **OpenAPI 문서화**: 향후 Claude 등 외부 클라이언트가 사용할 수 있게 (Phase 3)

## 코딩 원칙

- **명확하고 읽기 쉬운 코드**: 영리함보다 가독성
- **확장·유지보수 용이성**: Phase 2, 3로 자연스럽게 확장 가능
- **단계적 구현**: 동작 확인 → 다음 단계
- **모델 최소 시작**: 필요해질 때 추가

## 개발 태스크 관리

세션 시작 시 `docs/TASKS.md`를 먼저 확인할 것. Phase별 완료/진행중/예정 항목과 알려진 버그가 모두 기록되어 있음.

- 작업 시작 시: 해당 항목 상태를 `🔄 진행중`으로 변경
- 작업 완료 시: `✅ 완료` + 완료일 기입
- 새 작업 추가 시: 해당 Phase 테이블에 행 추가

## 커밋 컨벤션

```
<type>: <무엇을 했는지>
```

| type | 용도 |
|---|---|
| `feat` | 새 기능 추가 |
| `fix` | 버그 수정 |
| `refactor` | 기능 변경 없는 코드 개선 |
| `chore` | 설정, 패키지, 문서 등 기타 |

**예시**
```
feat: TestCase 전체 CRUD API 추가
fix: CORS DELETE 메서드 누락 수정
refactor: server.ts 라우터 plugin 패턴으로 분리
chore: CHANGES.md 업데이트
```

## 사용자 컨텍스트

- IT 회사 Team Leader, 10년차
- 주 사용 언어: JavaScript, Java, React, React Native
- 한국어로 소통
- 명확하고 확장 가능한 코드 선호
