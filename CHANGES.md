# CHANGES

## 2026-04-30 (4) — Playwright 재실행 엔진

### 추가
- `backend/src/services/runner.ts` — Playwright 기반 재실행 엔진
  - Recording 액션(NAVIGATE / CLICK / INPUT / SELECT / SCROLL / WAIT) → Playwright 명령 변환
  - 액션별 딜레이 차등 적용 (CLICK 800ms / INPUT 100ms 등)
  - NAVIGATE: `load` + `networkidle` 조합으로 페이지 완전 로드 대기 (5초 타임아웃 후 진행)
  - CLICK 후 `networkidle` 3초 대기
  - `slowMo: 100` 으로 자연스러운 실행 속도
  - 실행 완료 즉시 결과 DB 저장, 브라우저는 유지 (사용자가 닫거나 5분 후 자동 종료)
  - dialog(alert/confirm) 자동 accept + 로그 기록
- `frontend/src/pages/TestRunDetailPage.tsx` — 실행 결과 페이지
  - 실행 중 2초마다 자동 폴링
  - RUNNING / DONE / CANCELLED 상태 표시
  - 케이스별 PASS / FAIL / SKIPPED + 실행 로그
  - 취소 버튼 (실행 중일 때만 표시)
- `frontend/src/pages/ProjectDetailPage.tsx` — 케이스 체크박스 선택 + 전체/선택 실행 버튼, 실행 이력 목록
- `POST /api/projects/:id/runs/:runId/cancel` — 실행 취소 API

### 변경
- `TestRun` 모델에 `status(RUNNING/DONE/CANCELLED)`, `completedAt` 필드 추가
- TestRun POST API: 생성 즉시 201 반환 후 Playwright 비동기 실행
- 취소 요청 시 실행 중인 브라우저 즉시 강제 종료

---

## 2026-04-30 (3) — Chrome Extension 녹화

### 추가
- `extension/` — Chrome Extension (Manifest v3)
  - `manifest.json`
  - `content.js` — CLICK / INPUT / SELECT / NAVIGATE 캡처, 셀렉터 전략 적용, 중복 주입 방지
  - `background.js` — 상태 관리, 백엔드 API 통신, content script 주입
  - `popup.html` / `popup.js` — 프로젝트·케이스 선택, 녹화 시작/중지/저장/버리기 UI
- `backend/src/routes/recordings.ts` — Recording CRUD API
- `frontend/src/pages/TestCaseDetailPage.tsx` — 녹화 목록, 액션 펼쳐보기, 삭제

### 변경
- CORS 설정: `chrome-extension://` origin 허용

### 버그 수정
- Recording Zod 스키마 `null` 허용 (`z.string().nullish()`)
- 버리기 후 팝업 프로젝트 목록 재로드

---

## 2026-04-30 (2) — 본체 기능 확장

### 추가
- 데이터 모델: `TestStep`, `Recording`, `TestRun`, `TestRunResult`, `User` + Enum 4개
- `backend/src/routes/projects.ts` — Project 전체 CRUD
- `backend/src/routes/testCases.ts` — TestCase 전체 CRUD
- `backend/src/routes/testRuns.ts` — TestRun 생성/조회, Result 상태 업데이트
- `backend/src/lib/errors.ts` — Zod 에러 처리 + 일관된 에러 응답 포맷
- `frontend/src/pages/ProjectListPage.tsx`
- `frontend/src/pages/ProjectDetailPage.tsx`
- `frontend/src/pages/TestCaseDetailPage.tsx`
- React Router 도입

### 변경
- `server.ts`: 라우트를 Fastify plugin 패턴으로 분리

### 버그 수정
- `@fastify/cors` 기본값에 DELETE / PUT 누락 → 프론트 삭제 불가 문제 수정

---

## 2026-04-28 (1) — 초기 환경 구축

### 추가
- Docker Compose + PostgreSQL 16
- Backend: Node.js + TypeScript (ESM) + Fastify + Prisma 7 + `@prisma/adapter-pg`
- Frontend: Vite + React 19 + TanStack Query + Axios
- 기본 데이터 모델: `Project`, `TestCase`
- API: `GET /health`, `GET /api/projects`, `POST /api/projects`
- 프론트: 프로젝트 목록 조회 + 생성 UI
