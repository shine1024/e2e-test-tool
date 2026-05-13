if (window.__e2eRecorderLoaded) {
  // 재주입 시 툴바 상태를 background와 동기화
  chrome.runtime.sendMessage({ type: "GET_STATE" }, (state) => {
    if (!state) return;
    if (state.isRecording) {
      window.__e2eSetState && window.__e2eSetState("RECORDING");
    } else if (!state.isRecording && state.actions.length > 0) {
      window.__e2eSetState && window.__e2eSetState("SAVING", state.actions.length);
    }
  });
} else {
  window.__e2eRecorderLoaded = true;

  let isRecording = false;
  let lastUrl = location.href;
  let timerHandle = null;
  let startTime = null;

  // ── 셀렉터 수집 ──────────────────────────────────────────────────
  function getSelectors(el) {
    if (!el || el === document.body) return ["body"];
    const selectors = [];
    if (el.id) selectors.push(`#${CSS.escape(el.id)}`);
    if (el.dataset.testid) selectors.push(`[data-testid="${el.dataset.testid}"]`);
    if (el.name) selectors.push(`[name="${el.name}"]`);
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) selectors.push(`[aria-label="${ariaLabel}"]`);
    if (["BUTTON", "A"].includes(el.tagName)) {
      const text = el.innerText?.trim().slice(0, 50);
      if (text) selectors.push(`text="${text}"`);
    }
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
      if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      parts.unshift(part);
      current = current.parentElement;
    }
    if (parts.length > 0) selectors.push(parts.join(" > "));
    return selectors.length > 0 ? selectors : ["body"];
  }

  // ── 액션 캡처 ────────────────────────────────────────────────────
  function sendAction(action) {
    chrome.runtime.sendMessage({ type: "RECORD_ACTION", action });
  }

  function isToolbarEl(el) {
    return el && el.closest && el.closest("#__e2e_tb__");
  }

  function onMouseDown(e) {
    if (!isRecording || isToolbarEl(e.target)) return;
    const el = e.target;
    if (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return;
    sendAction({ type: "CLICK", selector: getSelectors(el), value: el.innerText?.slice(0, 100) || null, url: location.href, timestamp: Date.now() });
  }

  function onInput(e) {
    if (!isRecording || isToolbarEl(e.target)) return;
    const el = e.target;
    sendAction({ type: "INPUT", selector: getSelectors(el), value: el.value, url: location.href, timestamp: Date.now() });
  }

  function onChange(e) {
    if (!isRecording || isToolbarEl(e.target)) return;
    const el = e.target;
    if (el.tagName !== "SELECT") return;
    sendAction({ type: "SELECT", selector: getSelectors(el), value: el.value, url: location.href, timestamp: Date.now() });
  }

  function checkNavigation() {
    if (!isRecording) return;
    if (location.href !== lastUrl) {
      sendAction({ type: "NAVIGATE", selector: null, value: null, url: location.href, timestamp: Date.now() });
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

  // ── 플로팅 툴바 ──────────────────────────────────────────────────
  const TB_ID = "__e2e_tb__";

  function el(id) { return document.getElementById(id); }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function injectStyles() {
    if (el("__e2e_style__")) return;
    const style = document.createElement("style");
    style.id = "__e2e_style__";
    style.textContent = `
      @keyframes e2e-pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.4;transform:scale(.75)} }
      #${TB_ID} * { box-sizing: border-box; font-family: system-ui,-apple-system,sans-serif; }
      #${TB_ID} select:focus, #${TB_ID} button:focus { outline: 2px solid #63b3ed; }
      #${TB_ID} button:hover:not(:disabled) { filter: brightness(1.15); }
      #${TB_ID} button:disabled { opacity: .5; cursor: not-allowed !important; }
    `;
    document.head.appendChild(style);
  }

  function createToolbar() {
    if (el(TB_ID)) return;
    injectStyles();

    const tb = document.createElement("div");
    tb.id = TB_ID;
    Object.assign(tb.style, {
      position: "fixed", bottom: "20px", right: "20px",
      zIndex: "2147483647",
      background: "#1a1a2e",
      borderRadius: "12px", padding: "10px 14px",
      boxShadow: "0 4px 24px rgba(0,0,0,.45)",
      display: "flex", flexDirection: "column",
      userSelect: "none", lineHeight: "1",
    });

    tb.innerHTML = `
      <!-- IDLE -->
      <div id="__e2e_idle__" style="display:flex;align-items:center;gap:8px;">
        <span style="font-size:10px;color:#718096;letter-spacing:.8px;font-weight:700;">E2E</span>
        <button id="__e2e_btn_start__" style="
          background:#e53e3e;color:#fff;border:none;border-radius:6px;
          padding:6px 13px;font-size:12px;font-weight:600;cursor:pointer;
          display:flex;align-items:center;gap:5px;white-space:nowrap;
        ">⏺ 녹화 시작</button>
      </div>

      <!-- RECORDING -->
      <div id="__e2e_rec__" style="display:none;align-items:center;gap:8px;">
        <span style="width:9px;height:9px;border-radius:50%;background:#e53e3e;flex-shrink:0;animation:e2e-pulse 1s infinite;"></span>
        <span id="__e2e_timer__" style="color:#fff;font-size:13px;font-variant-numeric:tabular-nums;min-width:36px;">00:00</span>
        <button id="__e2e_btn_stop__" style="
          background:#edf2f7;color:#1a1a2e;border:none;border-radius:6px;
          padding:6px 13px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;
        ">⏹ 정지</button>
      </div>

      <!-- SAVING -->
      <div id="__e2e_save__" style="display:none;flex-direction:column;gap:7px;min-width:220px;">
        <div id="__e2e_count__" style="color:#68d391;font-size:12px;font-weight:600;"></div>
        <select id="__e2e_proj__" style="
          padding:5px 7px;border-radius:6px;border:none;font-size:12px;
          background:#2d3748;color:#e2e8f0;cursor:pointer;width:100%;
        ">
          <option value="">프로젝트 선택...</option>
        </select>
        <select id="__e2e_case__" style="
          padding:5px 7px;border-radius:6px;border:none;font-size:12px;
          background:#2d3748;color:#e2e8f0;cursor:pointer;width:100%;
        " disabled>
          <option value="">테스트 케이스 선택...</option>
        </select>
        <div style="display:flex;gap:6px;">
          <button id="__e2e_btn_save__" style="
            flex:1;background:#38a169;color:#fff;border:none;border-radius:6px;
            padding:6px 0;font-size:12px;font-weight:600;cursor:pointer;
          " disabled>💾 저장</button>
          <button id="__e2e_btn_discard__" style="
            flex:1;background:#4a5568;color:#fff;border:none;border-radius:6px;
            padding:6px 0;font-size:12px;font-weight:600;cursor:pointer;
          ">🗑 버리기</button>
        </div>
        <div id="__e2e_status__" style="font-size:11px;min-height:13px;"></div>
      </div>
    `;

    document.body.appendChild(tb);
    bindEvents();
    syncState();
  }

  // 현재 상태를 툴바에 반영
  function setState(mode, actionCount) {
    el("__e2e_idle__").style.display = mode === "IDLE"      ? "flex" : "none";
    el("__e2e_rec__").style.display  = mode === "RECORDING" ? "flex" : "none";
    el("__e2e_save__").style.display = mode === "SAVING"    ? "flex" : "none";

    if (mode === "RECORDING") {
      // startTime이 이미 설정된 경우(페이지 이동 복원) 재설정하지 않음
      if (!startTime) startTime = Date.now();
      if (timerHandle) clearInterval(timerHandle);
      timerHandle = setInterval(() => {
        if (el("__e2e_timer__")) el("__e2e_timer__").textContent = formatTime(Date.now() - startTime);
      }, 500);
    } else {
      if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
      if (mode === "IDLE") startTime = null;
    }

    if (mode === "SAVING") {
      el("__e2e_count__").textContent = `✅ ${actionCount ?? 0}개 액션 녹화 완료`;
      el("__e2e_status__").textContent = "";
      loadProjects();
    }
  }

  // background와 상태 동기화 (페이지 이동 후 재주입 시)
  function syncState() {
    chrome.runtime.sendMessage({ type: "GET_STATE" }, (bgState) => {
      if (!bgState) return;
      if (bgState.isRecording) {
        isRecording = true;
        // 원래 녹화 시작 시각 복원 → 타이머가 연속됨
        startTime = bgState.recordingStartTime || Date.now();
        startListeners();
        // 현재 페이지로 이동한 것을 NAVIGATE 액션으로 기록
        sendAction({ type: "NAVIGATE", selector: null, value: null, url: location.href, timestamp: Date.now() });
        setState("RECORDING");
      } else if (bgState.actions.length > 0) {
        setState("SAVING", bgState.actions.length);
      }
    });
  }

  window.__e2eSetState = setState;

  function loadProjects() {
    const projSel = el("__e2e_proj__");
    projSel.innerHTML = '<option value="">로딩 중...</option>';
    chrome.runtime.sendMessage({ type: "FETCH_PROJECTS" }, (res) => {
      projSel.innerHTML = '<option value="">프로젝트 선택...</option>';
      if (res?.ok) {
        (res.projects || []).forEach((p) => {
          const o = document.createElement("option");
          o.value = p.id; o.textContent = p.name;
          projSel.appendChild(o);
        });
      }
    });
  }

  function bindEvents() {
    // 녹화 시작
    el("__e2e_btn_start__").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "START_RECORDING_TOOLBAR" }, () => {
        isRecording = true;
        startListeners();
        sendAction({ type: "NAVIGATE", selector: null, value: null, url: location.href, timestamp: Date.now() });
        setState("RECORDING");
      });
    });

    // 정지
    el("__e2e_btn_stop__").addEventListener("click", () => {
      isRecording = false;
      stopListeners();
      chrome.runtime.sendMessage({ type: "STOP_RECORDING_TOOLBAR" }, (res) => {
        setState("SAVING", res?.actions?.length ?? 0);
      });
    });

    // 프로젝트 선택 → 케이스 로드
    el("__e2e_proj__").addEventListener("change", (e) => {
      const projId = e.target.value;
      const caseSel = el("__e2e_case__");
      caseSel.innerHTML = '<option value="">테스트 케이스 선택...</option>';
      caseSel.disabled = true;
      el("__e2e_btn_save__").disabled = true;
      if (!projId) return;

      caseSel.innerHTML = '<option value="">로딩 중...</option>';
      chrome.runtime.sendMessage({ type: "FETCH_CASES", projectId: projId }, (res) => {
        caseSel.innerHTML = '<option value="">테스트 케이스 선택...</option>';
        if (res?.ok) {
          (res.cases || []).forEach((c) => {
            const o = document.createElement("option");
            o.value = c.id; o.textContent = c.title;
            caseSel.appendChild(o);
          });
        }
        caseSel.disabled = false;
      });
    });

    // 케이스 선택 → 저장 버튼 활성화
    el("__e2e_case__").addEventListener("change", (e) => {
      el("__e2e_btn_save__").disabled = !e.target.value;
    });

    // 저장
    el("__e2e_btn_save__").addEventListener("click", () => {
      const projectId = el("__e2e_proj__").value;
      const caseId    = el("__e2e_case__").value;
      const saveBtn   = el("__e2e_btn_save__");
      const statusEl  = el("__e2e_status__");

      saveBtn.disabled = true;
      saveBtn.textContent = "저장 중...";
      statusEl.style.color = "#a0aec0";
      statusEl.textContent = "";

      chrome.runtime.sendMessage({ type: "SAVE_RECORDING", projectId, caseId }, (res) => {
        if (res?.ok) {
          statusEl.style.color = "#68d391";
          statusEl.textContent = "✅ 저장 완료!";
          setTimeout(() => setState("IDLE"), 1500);
        } else {
          statusEl.style.color = "#fc8181";
          statusEl.textContent = `저장 실패: ${res?.error ?? "알 수 없는 오류"}`;
          saveBtn.disabled = false;
          saveBtn.textContent = "💾 저장";
        }
      });
    });

    // 버리기
    el("__e2e_btn_discard__").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "DISCARD_RECORDING" }, () => setState("IDLE"));
    });
  }

  // 툴바 주입
  if (document.body) {
    createToolbar();
  } else {
    document.addEventListener("DOMContentLoaded", createToolbar);
  }

  // 팝업에서 오는 메시지도 계속 지원
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "START_RECORDING") {
      isRecording = true;
      startListeners();
      sendAction({ type: "NAVIGATE", selector: null, value: null, url: location.href, timestamp: Date.now() });
      setState("RECORDING");
      sendResponse({ ok: true });
    } else if (msg.type === "STOP_RECORDING") {
      isRecording = false;
      stopListeners();
      setState("IDLE");
      sendResponse({ ok: true });
    }
  });
}
