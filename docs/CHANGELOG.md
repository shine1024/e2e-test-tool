# Changelog

변경 사항을 날짜 역순(최신이 위)으로 기록합니다.

---

## [2026-05-10] (2)

### 기능 개선

- **Chrome Extension 플로팅 툴바**: 확장프로그램 아이콘을 누르지 않아도 웹페이지 우하단에 녹화 툴바 자동 표시
  - IDLE → 녹화 시작 버튼
  - RECORDING → 경과 타이머 + 정지 버튼
  - SAVING → 프로젝트·케이스 선택 드롭다운 + 저장/버리기 버튼
  - 페이지 이동(풀 리로드) 후에도 background 상태와 자동 동기화
  - 팝업 방식도 병행 지원

### 버그 수정

- **테스트 실행 시 about:blank 빈 탭 표시**: Playwright `launchPersistentContext` 최초 실행 시 생성되는 빈 탭을 재사용하도록 수정 (`runner.ts`)

---

## [2026-05-10]

### 버그 수정

- **대시보드 흰 화면**: `stats.ts` 응답 스키마에 `recentFailures` 항목의 `testCase`, `testRun` 필드 누락 → Fastify 직렬화 시 빈 객체 반환되던 문제 수정
- **프로젝트 상세 흰 화면**: `projects.ts`의 `GET /:id` 응답 스키마에 `testCases` 배열 누락 → `ProjectWithCasesObj` 추가
- **테스트 케이스 상세 흰 화면**: `testCases.ts`의 `GET /:id` 응답 스키마에 `steps` 배열 누락 → `TestCaseWithStepsObj` 추가
- **녹화 저장 실패** (`body/actions/1/selector must be string`): `recordings.ts` Zod·Fastify 스키마가 `selector: string`만 허용 → 배열(`string[]`)도 허용하도록 수정. Extension의 fallback 셀렉터 배열이 정상 저장됨

### 문서 추가

- `docs/GUIDE.md`: 시스템 전체 화면·메뉴·기능 정의서 작성
- `docs/CHANGELOG.md`: 변경 이력 관리 파일 생성

---

<!-- 아래에 새 변경 사항을 추가하세요 -->
<!-- 형식: ## [YYYY-MM-DD] -->
