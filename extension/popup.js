const $ = (id) => document.getElementById(id);

const projectSelect = $("project-select");
const caseSelect    = $("case-select");
const startBtn      = $("start-btn");
const stopBtn       = $("stop-btn");
const saveBtn       = $("save-btn");
const discardBtn    = $("discard-btn");
const errorMsg      = $("error-msg");

function showError(msg) { errorMsg.textContent = msg; }
function clearError()   { errorMsg.textContent = ""; }

function actionBadge(type) {
  return `<span class="badge ${type}">${type}</span>`;
}

function renderActions(actions, containerId) {
  const el = $(containerId);
  el.innerHTML = actions.map((a) => `
    <div class="action-item">
      ${actionBadge(a.type)}
      <span style="color:#333;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        ${a.selector ? a.selector : ""}${a.url && a.type === "NAVIGATE" ? a.url : ""}${a.value ? ` = "${a.value.slice(0, 40)}"` : ""}
      </span>
    </div>
  `).join("");
}

function msg(type, data = {}) {
  return new Promise((resolve) =>
    chrome.runtime.sendMessage({ type, ...data }, resolve)
  );
}

// 초기화: 상태 복원 + 프로젝트 목록 로드
async function init() {
  const state = await msg("GET_STATE");

  if (state.isRecording) {
    showRecordingUI(state.actions);
    return;
  }
  if (!state.isRecording && state.actions.length > 0) {
    showDoneUI(state.actions);
    return;
  }

  // 프로젝트 목록 로드
  const res = await msg("FETCH_PROJECTS");
  if (!res.ok) { showError("백엔드 연결 실패: " + res.error); return; }

  res.projects.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    projectSelect.appendChild(opt);
  });
}

projectSelect.addEventListener("change", async () => {
  caseSelect.innerHTML = '<option value="">— 테스트 케이스 선택 —</option>';
  caseSelect.disabled = true;
  startBtn.disabled = true;
  clearError();

  const projectId = projectSelect.value;
  if (!projectId) return;

  const res = await msg("FETCH_CASES", { projectId });
  if (!res.ok) { showError("케이스 로드 실패: " + res.error); return; }

  res.cases.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.title;
    caseSelect.appendChild(opt);
  });
  caseSelect.disabled = false;
});

caseSelect.addEventListener("change", () => {
  startBtn.disabled = !caseSelect.value;
});

startBtn.addEventListener("click", async () => {
  clearError();
  const projectId = projectSelect.value;
  const caseId    = caseSelect.value;
  if (!projectId || !caseId) return;

  await msg("START_RECORDING", { projectId, caseId });
  showRecordingUI([]);
});

// 녹화 중 UI 갱신 (0.5초마다 액션 수 업데이트)
let pollTimer = null;
function showRecordingUI(actions) {
  $("setup").style.display       = "none";
  $("recording-ui").style.display = "";
  $("done-ui").style.display     = "none";

  const updateCount = async () => {
    const state = await msg("GET_STATE");
    $("action-count").textContent = state.actions.length;
    renderActions(state.actions.slice(-10), "action-list");
  };
  updateCount();
  pollTimer = setInterval(updateCount, 500);
}

stopBtn.addEventListener("click", async () => {
  clearInterval(pollTimer);
  const res = await msg("STOP_RECORDING");
  showDoneUI(res.actions);
});

function showDoneUI(actions) {
  $("setup").style.display       = "none";
  $("recording-ui").style.display = "none";
  $("done-ui").style.display     = "";
  $("done-count").textContent    = actions.length;
  renderActions(actions, "done-action-list");
}

saveBtn.addEventListener("click", async () => {
  clearError();
  saveBtn.disabled = true;
  saveBtn.textContent = "저장 중...";

  const res = await msg("SAVE_RECORDING");
  if (res.ok) {
    await msg("DISCARD_RECORDING");
    saveBtn.textContent = "저장됨 ✓";
    setTimeout(() => resetToSetup(), 1200);
  } else {
    showError("저장 실패: " + res.error);
    saveBtn.disabled = false;
    saveBtn.textContent = "저장";
  }
});

discardBtn.addEventListener("click", async () => {
  await msg("DISCARD_RECORDING");
  resetToSetup();
});

async function resetToSetup() {
  $("setup").style.display        = "";
  $("recording-ui").style.display = "none";
  $("done-ui").style.display      = "none";
  clearError();

  // 프로젝트·케이스 선택 전체 초기화 후 재로드
  projectSelect.innerHTML = '<option value="">— 프로젝트 선택 —</option>';
  caseSelect.innerHTML    = '<option value="">— 테스트 케이스 선택 —</option>';
  caseSelect.disabled = true;
  startBtn.disabled   = true;

  const res = await msg("FETCH_PROJECTS");
  if (res.ok) {
    res.projects.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.name;
      projectSelect.appendChild(opt);
    });
  }
}

init();
