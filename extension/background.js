const API_BASE = "http://localhost:3001";

let state = {
  isRecording: false,
  projectId: null,
  caseId: null,
  actions: [],
};

function sendToContentScript(tabId, message, callback) {
  // 기존 content script에 먼저 시도
  chrome.tabs.sendMessage(tabId, message, (response) => {
    if (chrome.runtime.lastError) {
      // content script 없음 → 주입 후 재시도
      chrome.scripting.executeScript(
        { target: { tabId }, files: ["content.js"] },
        () => {
          if (chrome.runtime.lastError) {
            // chrome:// 등 주입 불가 페이지
            if (callback) callback({ ok: false, error: "주입 불가 페이지" });
            return;
          }
          setTimeout(() => {
            chrome.tabs.sendMessage(tabId, message, () => {
              chrome.runtime.lastError; // 무시
              if (callback) callback({ ok: true });
            });
          }, 50);
        }
      );
    } else {
      if (callback) callback(response || { ok: true });
    }
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  switch (msg.type) {
    case "GET_STATE":
      sendResponse(state);
      break;

    case "START_RECORDING": {
      state = { isRecording: true, projectId: msg.projectId, caseId: msg.caseId, actions: [], recordingStartTime: Date.now() };
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tabId = tabs[0]?.id;
        if (tabId) sendToContentScript(tabId, { type: "START_RECORDING" });
      });
      sendResponse({ ok: true });
      break;
    }

    // 툴바에서 직접 시작 — 프로젝트/케이스 없이 시작
    case "START_RECORDING_TOOLBAR": {
      state = { isRecording: true, projectId: null, caseId: null, actions: [], recordingStartTime: Date.now() };
      sendResponse({ ok: true });
      break;
    }

    // 툴바에서 정지 — content script로 역전송 없이 state만 업데이트
    case "STOP_RECORDING_TOOLBAR": {
      state.isRecording = false;
      sendResponse({ ok: true, actions: state.actions });
      break;
    }

    case "STOP_RECORDING": {
      state.isRecording = false;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tabId = tabs[0]?.id;
        if (tabId) sendToContentScript(tabId, { type: "STOP_RECORDING" });
      });
      sendResponse({ ok: true, actions: state.actions });
      break;
    }

    case "RECORD_ACTION":
      if (state.isRecording) {
        state.actions.push(msg.action);
      }
      break;

    case "SAVE_RECORDING": {
      // 툴바에서 저장 시 message에 projectId/caseId 포함 → state보다 우선
      const projectId = msg.projectId || state.projectId;
      const caseId    = msg.caseId    || state.caseId;
      const { actions } = state;
      if (!projectId || !caseId || actions.length === 0) {
        sendResponse({ ok: false, error: "저장할 데이터가 없습니다." });
        break;
      }
      fetch(`${API_BASE}/api/projects/${projectId}/cases/${caseId}/recordings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actions }),
      })
        .then((res) => {
          if (!res.ok) return res.json().then((e) => Promise.reject(e));
          return res.json();
        })
        .then((data) => {
          state.actions = [];
          state.isRecording = false;
          sendResponse({ ok: true, recording: data.recording });
        })
        .catch((err) => sendResponse({ ok: false, error: err?.error?.message ?? err?.message ?? "저장 실패" }));
      return true;
    }

    case "DISCARD_RECORDING":
      state.actions = [];
      sendResponse({ ok: true });
      break;

    case "FETCH_PROJECTS": {
      fetch(`${API_BASE}/api/projects`)
        .then((res) => res.json())
        .then((data) => sendResponse({ ok: true, projects: data.projects }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }

    case "FETCH_CASES": {
      fetch(`${API_BASE}/api/projects/${msg.projectId}/cases`)
        .then((res) => res.json())
        .then((data) => sendResponse({ ok: true, cases: data.testCases }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
  }
});
