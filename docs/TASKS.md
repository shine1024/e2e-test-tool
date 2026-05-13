# 개발 태스크 관리

> 상태: ✅ 완료 | 🔄 진행중 | ⏳ 예정 | ❌ 보류

---

## Phase 1 — MVP (시나리오 관리 + 녹화 + 재실행)

### 인프라 / 환경

| 상태 | 항목 | 완료일 |
|---|---|---|
| ✅ | Docker Compose + PostgreSQL 16 구성 | 2026-04-28 |
| ✅ | 백엔드 부트스트랩 (Fastify + Prisma 7 + TypeScript ESM) | 2026-04-28 |
| ✅ | 프론트엔드 부트스트랩 (Vite + React 19 + TanStack Query) | 2026-04-28 |
| ✅ | Playwright 설치 + Chromium 브라우저 설치 | 2026-04-30 |

### 데이터 모델

| 상태 | 항목 | 완료일 |
|---|---|---|
| ✅ | Project, TestCase 기본 모델 | 2026-04-28 |
| ✅ | TestStep, Recording, TestRun, TestRunResult, User 모델 추가 | 2026-04-30 |
| ✅ | 관련 Enum (Priority, ActionType, RunStatus, TestRunStatus, UserRole) | 2026-04-30 |
| ✅ | TestRun status 필드 (RUNNING / DONE / CANCELLED) migration | 2026-04-30 |

### 백엔드 API

| 상태 | 항목 | 완료일 |
|---|---|---|
| ✅ | Project 전체 CRUD (`/api/projects`) | 2026-04-30 |
| ✅ | TestCase 전체 CRUD (`/api/projects/:id/cases`) | 2026-04-30 |
| ✅ | TestRun 생성/조회/취소, Result 업데이트 | 2026-04-30 |
| ✅ | Recording 저장/조회/삭제 | 2026-04-30 |
| ✅ | Zod 입력 검증 + 일관된 에러 응답 | 2026-04-30 |
| ✅ | Fastify plugin 패턴으로 라우터 분리 | 2026-04-30 |

### Playwright 재실행 엔진

| 상태 | 항목 | 완료일 |
|---|---|---|
| ✅ | `runner.ts` — 녹화 액션 → Playwright 명령 변환 | 2026-04-30 |
| ✅ | 지원 액션: NAVIGATE, CLICK, INPUT, SELECT, SCROLL, WAIT | 2026-04-30 |
| ✅ | TestRun 비동기 실행 (HTTP 응답 블로킹 없음) | 2026-04-30 |
| ✅ | 실행 취소 기능 (`/runs/:id/cancel`) | 2026-04-30 |
| ✅ | **Persistent Browser Context** — 로그인 세션·캐시 유지, RequireJS 오류 해결 | 2026-05-07 |
| ✅ | **셀렉터 fallback 전략** — 다중 셀렉터 순차 시도 (ID → data-testid → XPath → CSS) | 2026-05-07 |

### Chrome Extension (녹화)

| 상태 | 항목 | 완료일 |
|---|---|---|
| ✅ | Manifest V3 기반 구조 | 2026-04-30 |
| ✅ | `content.js` — 이벤트 캡처 (CLICK / INPUT / SELECT / NAVIGATE / SCROLL) | 2026-04-30 |
| ✅ | `background.js` — 녹화 상태 관리 + API 저장 | 2026-04-30 |
| ✅ | `popup.html/js` — 프로젝트·케이스 선택, 시작/정지/저장 UI | 2026-04-30 |
| ✅ | **셀렉터 다중 저장** — 녹화 시 fallback 셀렉터 함께 저장 | 2026-05-07 |

### 프론트엔드

| 상태 | 항목 | 완료일 |
|---|---|---|
| ✅ | React Router 도입 | 2026-04-30 |
| ✅ | ProjectListPage — 목록/생성/삭제 | 2026-04-30 |
| ✅ | ProjectDetailPage — 케이스 체크박스 선택 + 전체/선택 실행 | 2026-04-30 |
| ✅ | TestCaseDetailPage — 스텝·녹화 목록 | 2026-04-30 |
| ✅ | TestRunDetailPage — 2초 폴링, PASS/FAIL/SKIPPED 표시 | 2026-04-30 |

---

## Phase 2 — 협업 / 워크플로우

| 상태 | 항목 | 비고 |
|---|---|---|
| ✅ | 사용자 인증 (JWT) — register / login / me API + 프론트 로그인 페이지 | 2026-05-07 |
| ✅ | 역할 분리 (PM / Developer) — UserRole enum + JWT payload에 role 포함 | 2026-05-07 |
| ✅ | 대시보드 — 프로젝트별 PASS/FAIL 추이 (막대 차트) | 2026-05-07 |
| ✅ | 대시보드 — 최근 실패 목록 (최대 20건) | 2026-05-07 |
| ✅ | 리뷰·승인 워크플로우 — TestCase 상태 (DRAFT→IN_REVIEW→APPROVED), PM만 승인 | 2026-05-07 |

---

## Phase 3 — AI 클라이언트 연동

| 상태 | 항목 | 비고 |
|---|---|---|
| ✅ | OpenAPI 문서화 — Swagger UI (`/docs`) | 2026-05-07 |
| ✅ | MCP 서버 노출 — Claude Code에서 10개 도구로 API 호출 가능 | 2026-05-07 |
| ⏳ | 자연어 → 시나리오 변환 (Claude API 연동) | |

---

## 알려진 버그 / 이슈

| 우선순위 | 증상 | 원인 | 해결 방향 |
|---|---|---|---|
| ✅ 해결 | Playwright 실행 시 RequireJS 오류 | 캐시 없는 새 컨텍스트로 시작 | Persistent Browser Context 적용 (2026-05-07) |
| ✅ 해결 | 셀렉터 불안정 — 재실행 시 요소 못 찾음 | CSS path 단일 셀렉터 의존 | fallback 셀렉터 다중 저장 (2026-05-07) |

---

## 업데이트 규칙

- 작업 시작 시: 상태를 `🔄 진행중`으로 변경
- 작업 완료 시: 상태를 `✅ 완료`로 변경 + 완료일 기입
- 새 작업 추가 시: 해당 Phase 테이블에 행 추가
- 버그 발견 시: 알려진 버그 테이블에 추가
