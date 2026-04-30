// 중복 주입 방지
if (window.__e2eRecorderLoaded) {
  // 이미 로드됨 — 아무것도 하지 않음
} else {
  window.__e2eRecorderLoaded = true;

  let isRecording = false;
  let lastUrl = location.href;

  function getSelector(el) {
    if (!el || el === document.body) return "body";
    if (el.id) return `#${el.id}`;
    if (el.dataset.testid) return `[data-testid="${el.dataset.testid}"]`;
    if (el.name) return `[name="${el.name}"]`;

    const parts = [];
    let current = el;
    for (let i = 0; i < 3 && current && current !== document.body; i++) {
      let selector = current.tagName.toLowerCase();
      if (current.className) {
        const cls = [...current.classList].slice(0, 2).join(".");
        if (cls) selector += `.${cls}`;
      }
      const siblings = current.parentElement
        ? [...current.parentElement.children].filter((c) => c.tagName === current.tagName)
        : [];
      if (siblings.length > 1) {
        selector += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
      parts.unshift(selector);
      current = current.parentElement;
    }
    return parts.join(" > ");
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
      selector: getSelector(el),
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
      selector: getSelector(el),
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
      selector: getSelector(el),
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
