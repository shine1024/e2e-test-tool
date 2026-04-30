# E2E Test Tool

웹 기반 E2E 테스트 시나리오 관리·녹화·재실행 시스템.

PM/개발자가 브라우저 행동을 녹화해 시나리오로 저장하고, 등록된 시나리오를 Playwright로 반복 실행하며 결과를 기록·분석한다.

---

## 기술 스택

| 영역 | 기술 |
|---|---|
| Backend | Node.js + TypeScript (ESM), Fastify, Prisma 7, PostgreSQL 16 |
| Frontend | React 19, Vite, TanStack Query, React Router, Axios |
| 녹화 | Chrome Extension (Manifest v3) |
| 재실행 | Playwright (Chromium) |
| 인프라 | Docker Compose |

---

## 시작하기

### 사전 요구사항
- Node.js 20+
- Docker Desktop

### 1. DB 실행

```bash
docker compose up -d
```

### 2. 백엔드 실행 (포트 3001)

```bash
cd backend
npm install
npm run dev
```

### 3. 프론트엔드 실행 (포트 5173)

```bash
cd frontend
npm install
npm run dev
```

브라우저에서 `http://localhost:5173` 접속.

---

## Chrome Extension 설치

1. `chrome://extensions` 접속
2. 우측 상단 **개발자 모드** 활성화
3. **압축 해제된 확장 프로그램 로드** 클릭
4. `extension/` 폴더 선택

---

## 사용 흐름

```
프로젝트 생성
    └── 테스트 케이스 생성
            └── Chrome Extension으로 녹화
                    └── 녹화 저장
                            └── 실행 (Playwright)
                                    └── 결과 확인 (PASS / FAIL)
```

---

## 프로젝트 구조

```
e2e-test-tool/
├── docker-compose.yml
├── CHANGES.md
├── backend/
│   ├── prisma/schema.prisma
│   └── src/
│       ├── lib/          # prisma 클라이언트, 에러 헬퍼
│       ├── routes/       # projects, testCases, testRuns, recordings
│       ├── services/     # runner.ts (Playwright 실행 엔진)
│       └── server.ts
├── extension/            # Chrome Extension
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   ├── popup.html
│   └── popup.js
├── frontend/
│   └── src/
│       ├── lib/api.ts
│       └── pages/
│           ├── ProjectListPage.tsx
│           ├── ProjectDetailPage.tsx
│           ├── TestCaseDetailPage.tsx
│           └── TestRunDetailPage.tsx
└── docs/
    └── PROGRESS.md
```

---

## API 목록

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
| GET | /api/projects/:id/cases/:caseId/recordings | 녹화 목록 |
| POST | /api/projects/:id/cases/:caseId/recordings | 녹화 저장 |
| DELETE | /api/projects/:id/cases/:caseId/recordings/:recId | 녹화 삭제 |
| GET | /api/projects/:id/runs | 실행 이력 |
| POST | /api/projects/:id/runs | 실행 생성 |
| GET | /api/projects/:id/runs/:runId | 실행 상세 |
| POST | /api/projects/:id/runs/:runId/cancel | 실행 취소 |
| PATCH | /api/projects/:id/runs/:runId/results/:resultId | 결과 수동 업데이트 |

---

## 로드맵

### Phase 1 — MVP (현재)
- [x] 프로젝트 / 테스트 케이스 CRUD
- [x] Chrome Extension 녹화
- [x] Playwright 재실행 + 결과 기록

### Phase 2 — 협업
- [ ] 사용자 인증 / 역할 분리 (PM / Developer)
- [ ] 리뷰·승인 워크플로우
- [ ] 대시보드 / 통계 / 실패율 추이

### Phase 3 — AI 연동
- [ ] API → MCP 서버 노출
- [ ] Claude에서 시나리오 실행 ("TC-001 실행해줘")
- [ ] 자연어 ↔ 시나리오 변환 보조
