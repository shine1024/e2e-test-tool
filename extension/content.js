// 중복 주입 방지
if (window.__e2eRecorderLoaded) {
  // 이미 로드됨 — 아무것도 하지 않음
} else {
  window.__e2eRecorderLoaded = true;

  let isRecording = false;
  let lastUrl = location.href;

  // 안정성 순서대로 셀렉터를 최대 6개 수집
  // runner.ts에서 앞에서부터 순차 시도하고 찾으면 중단
  function getSelectors(el) {
    if (!el || el === document.body) return ["body"];

    const selectors = [];

    // 1. ID (가장 안정적)
    if (el.id) selectors.push(`#${CSS.escape(el.id)}`);

    // 2. data-testid
    if (el.dataset.testid) selectors.push(`[data-testid="${el.dataset.testid}"]`);

    // 3. name 속성
    if (el.name) selectors.push(`[name="${el.name}"]`);

    // 4. aria-label
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) selectors.push(`[aria-label="${ariaLabel}"]`);

    // 5. 텍스트 기반 (버튼·링크 한정, Playwright text= 셀렉터)
    if (["BUTTON", "A"].includes(el.tagName)) {
      const text = el.innerText?.trim().slice(0, 50);
      if (text) selectors.push(`text="${text}"`);
    }

    // 6. CSS path (최후 수단, 최대 4단계)
    const parts = [];
    let current = el;
    for (let i = 0; i < 4 && current && current !== document.body; i++) {
      let part = current.tagName.toLowerCase();
      if (current.className) {
        const cls = [...current.classList].slice(0, 2).join(".");
        if (cls) part += `.${cls}`;
      }
      const siblings = current.parentElement
        ? [...current.parentElement.children].filter((c) => c.tagName === current.tagName)
        : [];
      if (siblings.length > 1) {
        part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
      parts.unshift(part);
      current = current.parentElement;
    }
    if (parts.length > 0) selectors.push(parts.join(" > "));

    return selectors.length > 0 ? selectors : ["body"];
  }

  function sendAction(action) {
    chrome.runtime.sendMessage({ type: "RECORD_ACTION", action });
  }

  function onMouseDown(e) {
    if (!isRecording) return;
    const el = e.target;
    if (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return;
    sendAction({
      type: "CLICK",
      selector: getSelectors(el),
      value: el.innerText?.slice(0, 100) || null,
      url: location.href,
      timestamp: Date.now(),
    });
  }

  function onInput(e) {
    if (!isRecording) return;
    const el = e.target;
    sendAction({
      type: "INPUT",
      selector: getSelectors(el),
      value: el.value,
      url: location.href,
      timestamp: Date.now(),
    });
  }

  function onChange(e) {
    if (!isRecording) return;
    const el = e.target;
    if (el.tagName !== "SELECT") return;
    sendAction({
      type: "SELECT",
      selector: getSelectors(el),
      value: el.value,
      url: location.href,
      timestamp: Date.now(),
    });
  }

  function checkNavigation() {
    if (!isRecording) return;
    if (location.href !== lastUrl) {
      sendAction({
        type: "NAVIGATE",
        selector: null,
        value: null,
        url: location.href,
        timestamp: Date.now(),
      });
      lastUrl = location.href;
    }
  }

  const navObserver = new MutationObserver(checkNavigation);

  function startListeners() {
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("change", onChange, true);
    navObserver.observe(document.body, { childList: true, subtree: true });
    lastUrl = location.href;
  }

  function stopListeners() {
    document.removeEventListener("mousedown", onMouseDown, true);
    document.removeEventListener("input", onInput, true);
    document.removeEventListener("change", onChange, true);
    navObserver.disconnect();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "START_RECORDING") {
      isRecording = true;
      startListeners();
      sendAction({ type: "NAVIGATE", selector: null, value: null, url: location.href, timestamp: Date.now() });
      sendResponse({ ok: true });
    } else if (msg.type === "STOP_RECORDING") {
      isRecording = false;
      stopListeners();
      sendResponse({ ok: true });
    }
  });
}
