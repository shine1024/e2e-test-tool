# 녹화 / 재실행 아키텍처 상세 설계

## 1. 녹화 도구가 Chrome Extension인 이유

### 검토했던 옵션과 탈락 사유

| 옵션                             | 가능성 | 사유                                                                     |
| -------------------------------- | ------ | ------------------------------------------------------------------------ |
| 시스템 웹앱 자체 페이지에서 캡처 | ❌     | 자기 자신만 테스트 가능                                                  |
| iframe으로 대상 사이트 띄움      | ❌     | X-Frame-Options/CSP로 대부분 사이트 거부. same-origin 제약으로 캡처 불가 |
| **Chrome Extension**             | ✅     | 어떤 사이트든 코드 주입 가능. 사용자 자연스러움                          |
| Electron 데스크톱 앱             | △      | 가능하지만 무거움. 웹앱 요건과 충돌                                      |
| 백엔드 헤드리스 + 화면 스트리밍  | △      | 기술 복잡도·서버 비용 큼. Phase 3 검토                                   |

### 상용 도구도 모두 Extension 방식

Selenium IDE, Katalon Recorder, Chrome DevTools Recorder 등 모두 동일.

## 2. Chrome Extension 구조

### 폴더 위치

e2e-test-tool/
└── extension/
├── manifest.json
├── content.js # 페이지 주입 스크립트 (이벤트 캡처)
├── background.js # 백그라운드 service worker
├── popup.html # 확장 아이콘 클릭 시 UI
└── popup.js

### Manifest v3 기본 구조

```json
{
  "manifest_version": 3,
  "name": "E2E Test Recorder",
  "version": "0.1.0",
  "permissions": ["activeTab", "storage"],
  "host_permissions": ["<all_urls>"],
  "background": { "service_worker": "background.js" },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content.js"]
    }
  ],
  "action": { "default_popup": "popup.html" }
}
```

### 컴포넌트별 역할

- **Content Script**: 모든 페이지에 주입. 이벤트 listen, 셀렉터 추출, 백엔드로 전송
- **Background**: 녹화 상태 관리, 메시지 라우팅
- **Popup**: 사용자 UI (녹화 시작/정지)

### 컨텍스트 간 통신

세 컨텍스트는 격리되어 있고 `chrome.runtime.sendMessage` / `chrome.tabs.sendMessage`로 통신.

## 3. 셀렉터 추출 전략

### 우선순위 (안정성 순)

1. `[data-testid="..."]` — 테스트 전용 속성. 가장 안정적
2. `#id` — 명시적 ID
3. `[name="..."]` — form 요소
4. `[aria-label="..."]` — 접근성 속성
5. `tagName:has-text("...")` — 텍스트 기반
6. CSS 경로 (최후 수단)

### 피해야 할 셀렉터

- `nth-child` 기반 → DOM 구조 변경 시 깨짐
- 자동 생성된 클래스 (`css-1a2b3c4`) → 빌드마다 바뀜
- 절대 경로 XPath → 매우 취약

### 다중 셀렉터 저장

하나만 저장하지 말고, 추출 가능한 셀렉터 모두 우선순위대로 저장:

```typescript
target: {
  selector: '[data-testid="login-button"]',  // primary
  fallbacks: [
    '#login-btn',
    'button[name="login"]',
    'button:has-text("로그인")'
  ]
}
```

재실행 시 primary 실패하면 fallback 차례로 시도.

## 4. 액션 타입과 캡처 방법

### 기본 액션 (Phase 1)

```typescript
type Action =
  | { type: "navigate"; url: string; timestamp: number }
  | { type: "click"; target: Target; timestamp: number }
  | { type: "input"; target: Target; value: string; timestamp: number };
```

### 캡처 코드 패턴

```javascript
document.addEventListener(
  "click",
  (e) => {
    if (!isRecording) return;
    recordedActions.push({
      type: "click",
      target: extractSelectors(e.target),
      timestamp: Date.now(),
    });
  },
  true,
); // capture phase로 등록 (stopPropagation 회피)

document.addEventListener(
  "change",
  (e) => {
    if (!isRecording) return;
    if (e.target.matches("input, textarea, select")) {
      recordedActions.push({
        type: "input",
        target: extractSelectors(e.target),
        value: e.target.type === "password" ? "***MASKED***" : e.target.value,
        timestamp: Date.now(),
      });
    }
  },
  true,
);
```

### 확장 액션 (Phase 1 후반 / Phase 2)

- `wait_for`: 특정 요소가 나타날 때까지 대기
- `assert`: 검증 (텍스트 포함, 가시성, 개수 등)
- `scroll`: 스크롤
- `hover`: 마우스 오버
- `keypress`: 특수 키 (Enter, Escape 등)

### 비밀번호 / 민감 정보

- `<input type="password">`는 자동 마스킹
- 재실행 시 환경변수 또는 별도 secrets에서 주입

## 5. Recording DB 모델

```prisma
model Recording {
  id          String   @id @default(cuid())
  testCaseId  String
  testCase    TestCase @relation(fields: [testCaseId], references: [id], onDelete: Cascade)

  startUrl    String
  duration    Int       // ms
  rawData     Json      // 액션 배열 전체

  recordedBy  String?   // 사용자 ID (Phase 2)
  createdAt   DateTime  @default(now())
}
```

`rawData`는 통째로 JSON. 정제·편집이 필요해질 때 `TestStep` 모델로 분리.

## 6. 재실행 엔진

### 도구: Playwright

- E2E 테스트 업계 표준
- Chromium, Firefox, WebKit 모두 지원
- 헤드리스/헤드 모드 모두 가능
- API가 직관적

### 실행 흐름

```typescript
async function executeRecording(recording: Recording) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const results: StepResult[] = [];

  for (const action of recording.rawData.actions) {
    const result = await executeAction(page, action);
    results.push(result);
    if (result.status === "FAIL" && options.stopOnFailure) break;
  }

  await browser.close();
  return results;
}
```

### 액션 타입별 변환

| Action Type   | Playwright 명령                                       |
| ------------- | ----------------------------------------------------- |
| navigate      | `page.goto(url)`                                      |
| click         | `page.click(selector)`                                |
| input         | `page.fill(selector, value)`                          |
| wait_for      | `page.waitForSelector(selector, { timeout })`         |
| assert (text) | `expect(page.locator(selector)).toContainText(value)` |

### 셀렉터 fallback 처리

```typescript
async function findWorkingSelector(page, target) {
  if ((await page.locator(target.selector).count()) > 0) {
    return target.selector;
  }
  for (const fb of target.fallbacks) {
    if ((await page.locator(fb).count()) > 0) {
      console.warn(`Used fallback: ${fb}`);
      return fb;
    }
  }
  throw new Error(
    `Element not found. Tried: ${[target.selector, ...target.fallbacks].join(", ")}`,
  );
}
```

### 실행 환경

- 백엔드 서버 안에서 Playwright 인스턴스 생성
- 사용자 PC가 아니라 백엔드에서 실행됨 (CI/스케줄링과 동일 환경)
- 옵션: 화면 스트리밍 (Phase 3, noVNC 등)

## 7. 알려진 챌린지 (Phase별 대응)

### Phase 1에서 단순화

- 셀렉터: data-testid > id > name까지만
- 액션: navigate, click, input 3개만
- 단일 페이지/도메인 가정

### Phase 2에서 다룰 것

- **타이밍 이슈**: 자동 wait_for 삽입, smart waiting
- **동적 데이터**: 변수화 (`{{today}}`, `{{random_email}}`)
- **인증/세션**: Playwright `storageState`로 로그인 상태 재사용
- **assertion 다양화**: 텍스트, 가시성, URL, 개수 등

### Phase 3에서 다룰 것

- **AI 셀렉터 보정**: 셀렉터 깨졌을 때 Claude API로 의미 기반 매칭
- **녹화 정제**: 불필요한 액션 자동 제거 (의미 없는 클릭 등)
- **자연어 변환**: 녹화 → 자연어 시나리오 자동 생성

## 8. Phase 1 MVP 최소 기능

이 정도면 동작 검증 가능:

### Extension

- 녹화 시작/정지 토글
- click, input 캡처
- 셀렉터: data-testid, id, name 기반
- 백엔드 API로 POST

### Backend

- `POST /api/recordings` — 녹화 데이터 저장
- `POST /api/test-runs` — 재실행 트리거
- Playwright로 단순 재실행 (3가지 액션 타입만)
- 결과 저장

### Frontend

- TestCase 페이지에 "녹화 시작" 버튼 → Extension에 메시지 전송
- 녹화 완료된 시나리오 목록
- "재실행" 버튼 → 결과 표시

이걸 먼저 동작시키고, 그 다음에 액션 타입·셀렉터·assertion을 점진적으로 확장.
