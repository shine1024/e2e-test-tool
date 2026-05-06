# 진행 상황

---

## 다음 세션 컨텍스트 (2026-05-07 기준)

> 이 섹션은 매 세션 종료 시 업데이트. 다음 세션 시작 시 여기부터 읽으면 됨.

### 현재 완료된 Phase
- **Phase 1 완성**: 프로젝트·케이스 CRUD / Chrome Extension 녹화 / Playwright 재실행 / 결과 기록 / Persistent Browser Context / 셀렉터 fallback
- **Phase 2 완성**: 사용자 인증(JWT) / 대시보드 / 리뷰·승인 워크플로우

### 알려진 이슈
- 없음 (Phase 1 이슈 모두 해결)

### 다음 작업 (Phase 3)
1. **MCP 서버 노출** — Claude Code/Desktop에서 API 호출 가능 (`GET /api/projects`, `POST /api/.../runs` 등)
2. **자연어 → 시나리오 변환** — Claude API 연동
3. **OpenAPI 문서화** — 외부 클라이언트용

### 서버 실행 방법
```bash
docker compose up -d                  # DB
cd backend && npm run dev             # 백엔드 :3001
cd frontend && npm run dev            # 프론트 :5173
```

### 개발 태스크 상세
`docs/TASKS.md` 참고 — Phase별 완료/예정 항목 전체 기록됨

---

## 2026-05-07 — Session 5: Phase 1 마무리 + Phase 2 완성

### 한 일

#### Phase 1 마무리
- [x] **Persistent Browser Context** — `chromium.launchPersistentContext()` 도입, `~/.e2e-test-tool/browser-profile`에 세션 저장. 런 전체에서 컨텍스트 하나 공유 → 케이스 간 로그인 세션 유지. RequireJS 오류 해결
- [x] **셀렉터 fallback 전략** — `content.js`: `getSelectors()` 도입(ID → data-testid → name → aria-label → text → CSS, 최대 6개). `runner.ts`: `resolveLocator()` 헬퍼 추가, 각 후보 2초 타임아웃 순차 시도

#### Phase 2 완성
- [x] **사용자 인증(JWT)** — `@fastify/jwt` + `bcryptjs` 도입. POST /api/auth/register, /login, GET /me. 프론트 로그인 페이지 + `ProtectedRoute` + 토큰 자동 첨부 인터셉터 + 401 리다이렉트
- [x] **대시보드** — GET /api/stats/dashboard (프로젝트별 최근 10회 집계 + 전체 FAIL 20건). 프론트 막대 차트 추이 카드 + 실패 목록 UI. 30초마다 자동 갱신
- [x] **리뷰·승인 워크플로우** — `TestCaseStatus` enum (DRAFT/IN_REVIEW/APPROVED). PATCH /:id/status, 전환 규칙 서버 검증(PM만 APPROVED 가능). `StatusBadge` 컴포넌트, 프로젝트 상세에 리뷰 요청/승인/취소/재작업 버튼

#### 관리 체계
- [x] `docs/TASKS.md` 신규 생성 — Phase별 태스크 추적 (✅/🔄/⏳)
- [x] `CLAUDE.md`에 TASKS.md 참조 지침 추가

### 커밋 목록
- `feat: Persistent Browser Context + 셀렉터 fallback 전략 적용`
- `feat: 사용자 인증 (JWT) 구현`
- `feat: 대시보드 구현 (PASS/FAIL 추이 + 최근 실패 목록)`
- `feat: 리뷰·승인 워크플로우 구현 (DRAFT → IN_REVIEW → APPROVED)`

---

## 2026-04-28 — Session 1: 로컬 개발 환경 구축

### 한 일

- [x] 프로젝트 비전 / Phase 설계
- [x] 기술 스택 결정
- [x] Docker Compose + PostgreSQL 16 구성
- [x] 백엔드 부트스트랩 (Fastify + Prisma 7)
- [x] 프론트엔드 부트스트랩 (Vite + React + TanStack Query)
- [x] 최소 모델(Project, TestCase) 마이그레이션
- [x] Project CRUD 일부 구현 (목록, 생성)
- [x] 프론트 ↔ 백엔드 ↔ DB 연결 확인

### 막혔던 곳

- Prisma 7 신규 변경사항 (schema에서 url 분리, adapter 필수, output 경로)
- macOS ESM에서 import 경로에 `.js` 확장자 필요

### 방향 결정

- Sheet/Claude Code 단독 운영 검토 → **기각** (녹화 요건 / 자동화 수준 미달)
- **별도 시스템 구축으로 확정**. 향후 API를 Claude가 호출하는 형태로 진화

---

## 2026-04-30 — Session 2: 본체 기능 확장

### 한 일

- [x] 데이터 모델 확장
  - `TestStep`: order, actionType, target, value
  - `Recording`: JSON 원본 저장
  - `TestRun`: 실행 회차
  - `TestRunResult`: PASS/FAIL/BLOCKED/SKIPPED
  - `User`: PM/Developer 역할 구분
  - Priority, ActionType, RunStatus, UserRole enum
- [x] Prisma migration 적용 (`20260430131817_session2_expand_models`)
- [x] 백엔드 라우터 분리 (Fastify plugin 패턴)
  - `src/routes/projects.ts` — Project 전체 CRUD
  - `src/routes/testCases.ts` — TestCase 전체 CRUD
  - `src/routes/testRuns.ts` — TestRun 생성/조회, Result 업데이트
- [x] Zod 입력 검증 + 일관된 에러 응답 (`src/lib/errors.ts`)
- [x] 프론트 React Router 도입
  - `/projects` → 프로젝트 목록/생성/삭제
  - `/projects/:id` → 프로젝트 상세 + 테스트 케이스 CRUD
  - `/projects/:id/cases/:caseId` → 테스트 케이스 상세 + 스텝 목록

### API 엔드포인트 현황

| Method | Path | 설명 |
|---|---|---|
| GET | /health | 서버 상태 |
| GET | /api/projects | 프로젝트 목록 |
| POST | /api/projects | 프로젝트 생성 |
| GET | /api/projects/:id | 프로젝트 상세 |
| PUT | /api/projects/:id | 프로젝트 수정 |
| DELETE | /api/projects/:id | 프로젝트 삭제 |
| GET | /api/projects/:id/cases | 테스트 케이스 목록 |
| POST | /api/projects/:id/cases | 테스트 케이스 생성 |
| GET | /api/projects/:id/cases/:caseId | 테스트 케이스 상세 |
| PUT | /api/projects/:id/cases/:caseId | 테스트 케이스 수정 |
| DELETE | /api/projects/:id/cases/:caseId | 테스트 케이스 삭제 |
| GET | /api/projects/:id/runs | 실행 목록 |
| POST | /api/projects/:id/runs | 실행 생성 |
| GET | /api/projects/:id/runs/:runId | 실행 상세 |
| PATCH | /api/projects/:id/runs/:runId/results/:resultId | 결과 업데이트 |

| GET | /api/projects/:id/cases/:caseId/recordings | 녹화 목록 |
| POST | /api/projects/:id/cases/:caseId/recordings | 녹화 저장 |
| DELETE | /api/projects/:id/cases/:caseId/recordings/:id | 녹화 삭제 |

---

## 2026-04-30 — Session 4: Playwright 재실행 엔진

### 한 일

- [x] Playwright 설치 + Chromium 브라우저 설치
- [x] `src/services/runner.ts` — 녹화 액션을 Playwright 명령으로 변환·실행
  - NAVIGATE → `page.goto()`
  - CLICK → `page.locator().click()`
  - INPUT → `page.locator().fill()`
  - SELECT → `page.locator().selectOption()`
  - SCROLL / WAIT 지원
- [x] TestRun 비동기 실행 (HTTP 응답을 막지 않고 백그라운드 실행)
- [x] TestRun 상태 필드 추가 (`RUNNING` / `DONE`) + migration
- [x] 프론트 ProjectDetailPage — 케이스 선택(체크박스) + 전체/선택 실행 버튼
- [x] 프론트 TestRunDetailPage — 실행 중 2초마다 자동 폴링, 결과(PASS/FAIL/SKIPPED) 표시

---

## Session 3 (완료): 녹화 기능 (핵심)

### 목표

- Chrome Extension 프로토타입 (녹화 캡처)
- 녹화 데이터를 백엔드로 전송 → `Recording` 저장
- 시스템에서 녹화 조회 / 시나리오로 변환

### 검토할 것

- Chrome Extension manifest v3 구조
- 어떤 액션을 캡처할지 (click, input, navigate, wait, ...)
- 셀렉터 전략 (id > data-testid > xpath fallback)
- 보안 (어느 도메인에서 녹화 허용할지)

---

## Session 4 (예정): 재실행 엔진

### 목표

- 저장된 시나리오를 Playwright로 재실행
- 백엔드에서 Playwright 인스턴스 관리
- 실행 결과를 `TestRun`/`TestRunResult`로 기록

---

## Phase 3 (먼 미래): AI 클라이언트 연동

### 목표

- 시스템 API를 MCP 서버로 노출
- Claude (Code/Desktop)에서 시스템 조작 가능
  - "TC-001 실행해줘"
  - "최근 fail 많은 시나리오 알려줘"
- 백엔드에서 Claude API 호출 (자연어 ↔ 시나리오 변환 보조)
