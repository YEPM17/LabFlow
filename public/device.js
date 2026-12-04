const params = new URLSearchParams(location.search);
const requestedId = Number(params.get("device"));
const codeParam = (params.get("code") || "").trim().toUpperCase();
const hasDeviceId = Number.isSafeInteger(requestedId) && requestedId > 0;
const devicePanel = elementById("devicePanel");
const loadingPanel = elementById("publicLoading");
const errorPanel = elementById("errorBox");
const retryButton = elementById("retryPublic");
const codeInput = elementById("codeInput");
const codeError = elementById("codeError");
const bookButton = elementById("bookButton");
const actionError = elementById("publicActionError");
const copyButton = elementById("copyCode");
const qrDetails = elementById("publicShare");
const qrImage = elementById("publicQrImage");
const lookupTitle = elementById("publicLookupTitle");
let currentDevice;
let loading = false;
let composingCode = false;
const progress = elementById("publicSteps");
const progressSteps = Array.from(progress.querySelectorAll("li"));

function markProgress(phase) {
  progress.dataset.phase = phase;
  const deviceReady = phase !== "loading";
  const accountReady = phase === "slot";
  [deviceReady, accountReady, false].forEach((done, index) => {
    const step = progressSteps[index];
    step.classList.toggle("step-done", done);
    const current = phase === ["loading", "account", "slot"][index];
    if (current) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
    step.querySelector(".step-node").innerHTML = done ? workIcon("check") : String(index + 1);
    step.querySelector(".step-node").setAttribute("aria-hidden", "true");
  });
}

if (codeParam) codeInput.value = codeParam;
if (!hasDeviceId && !codeParam) {
  const heading = document.createElement("h1");
  heading.id = lookupTitle.id;
  heading.textContent = lookupTitle.textContent;
  lookupTitle.replaceWith(heading);
}

codeInput.addEventListener("compositionstart", () => { composingCode = true; });
codeInput.addEventListener("compositionend", () => { composingCode = false; });
codeInput.addEventListener("input", () => {
  if (composingCode) return;
  markFieldReady(codeInput);
  setFormMessage(codeError, "");
});
codeInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (composingCode || event.isComposing)) event.preventDefault();
});
elementById("publicLookupForm").addEventListener("submit", (event) => {
  if (composingCode) {
    event.preventDefault();
    return;
  }
  const code = codeInput.value.trim().toUpperCase();
  if (!/^LF-[A-Z0-9]{6}$/.test(code)) {
    event.preventDefault();
    setFormMessage(codeError, code ? "编号格式应为 LF- 加 6 位字母或数字。" : "请先输入设备贴纸上的预约编号。", codeInput);
    return;
  }
  codeInput.value = code;
  const button = elementById("codeButton");
  queueMicrotask(() => actionBusy(button, "正在查询…"));
});
addEventListener("pageshow", (event) => {
  if (event.persisted) {
    const button = elementById("codeButton");
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.innerHTML = `查询设备 ${workIcon("arrow-right")}`;
    if (currentDevice && currentDevice.status !== "maintenance") {
      bookButton.disabled = false;
      bookButton.removeAttribute("aria-busy");
      bookButton.innerHTML = `${workIcon("arrow-right")}预约这台设备`;
    }
  }
});

function renderPublicDevice(device) {
  currentDevice = device;
  elementById("deviceName").textContent = device.name;
  elementById("deviceMeta").textContent = [device.type || "实验设备", device.model].filter(Boolean).join(" · ");
  elementById("publicRoom").textContent = device.room;
  elementById("deviceDescription").textContent = device.description || "暂无设备说明。";
  const status = elementById("deviceStatus");
  status.textContent = getStatusText(device.status);
  status.className = `status ${statusClass(device.status)}`;
  elementById("deviceCode").textContent = device.code || `No.${device.id}`;
  copyButton.hidden = !device.code;
  const { kind, icon } = deviceArtwork(device.type);
  const art = elementById("publicArt");
  art.parentElement.dataset.kind = kind;
  if (device.imageUrl) {
    art.classList.add("public-art-photo");
    art.innerHTML = `<img src="${escapeHTML(device.imageUrl)}" alt="${escapeHTML(device.name)} 实拍图" decoding="async">`;
  } else {
    art.classList.remove("public-art-photo");
    art.innerHTML = workIcon(icon);
  }
  document.title = `${device.name} · LabFlow`;
  elementById("publicQrLink").href = `/api/devices/${encodeURIComponent(device.id)}/qr.svg`;
  const maintenance = device.status === "maintenance";
  bookButton.disabled = maintenance;
  bookButton.innerHTML = maintenance
    ? `${workIcon("wrench")}维修中，暂不可预约`
    : `${workIcon("arrow-right")}预约这台设备`;
  elementById("publicBookingHint").textContent = maintenance
    ? "目前只能查看设备信息。"
    : "用学生账号登录后，会回到这台设备选择实验时段。";
  elementById("publicLookupTitle").textContent = "查询其他设备";
  errorPanel.hidden = true;
  devicePanel.hidden = false;
  markProgress("ready");
  replayWorkMotion(devicePanel, "enter-section");
  replayWorkMotion(art.parentElement, "wave-entry");
}

function showPublicError(message, retryable) {
  devicePanel.hidden = true;
  errorPanel.hidden = false;
  elementById("deviceErrorText").textContent = message;
  retryButton.hidden = !retryable;
  replayWorkMotion(errorPanel, "enter-section");
}

async function loadPublicDevice() {
  if (loading || (!hasDeviceId && !codeParam)) return;
  loading = true;
  const focusedRetry = document.activeElement === retryButton;
  const restore = actionBusy(retryButton, "正在加载…");
  loadingPanel.hidden = false;
  try {
    if (codeParam) {
      const data = await api(`/public/devices/code/${encodeURIComponent(codeParam)}`, { redirectOn401: false });
      renderPublicDevice(data.device);
    } else {
      const data = await api("/public/devices", { redirectOn401: false });
      const device = data.devices.find((item) => item.id === requestedId);
      if (device) renderPublicDevice(device);
      else showPublicError("未找到该设备，可能已被删除。", false);
    }
    if (focusedRetry && !devicePanel.hidden && [retryButton, document.body].includes(document.activeElement)) {
      const title = elementById("deviceName");
      title.tabIndex = -1;
      title.focus();
    }
  } catch (error) {
    showPublicError(error.message || "设备信息加载失败，请稍后重试。", error.status !== 404);
  } finally {
    restore();
    loadingPanel.hidden = true;
    loading = false;
  }
}

retryButton.addEventListener("click", loadPublicDevice);

copyButton.addEventListener("click", async () => {
  if (!currentDevice?.code) return;
  const hint = elementById("copyHint");
  try {
    await navigator.clipboard.writeText(currentDevice.code);
    hint.textContent = "已复制预约编号。";
    replayWorkMotion(hint, "slot-feedback");
  } catch {
    hint.textContent = "请选中或长按编号后复制。";
  }
});

qrDetails.addEventListener("toggle", () => {
  if (!qrDetails.open || qrImage.hasAttribute("src") || !currentDevice) return;
  const url = elementById("publicQrLink").href;
  const result = elementById("qrImageResult");
  result.textContent = "正在读取二维码…";
  qrImage.addEventListener("load", () => {
    qrImage.hidden = false;
    result.textContent = "";
    replayWorkMotion(qrImage, "enter-section");
  }, { once: true });
  qrImage.addEventListener("error", () => {
    result.textContent = "二维码预览无法加载，可以打开原图重试。";
  }, { once: true });
  qrImage.src = url;
});

bookButton.addEventListener("click", async () => {
  if (bookButton.disabled || !currentDevice) return;
  setFormMessage(actionError, "");
  const restore = actionBusy(bookButton, "正在确认登录…");
  markProgress("account");
  const next = `/student.html?device=${encodeURIComponent(currentDevice.id)}`;
  let navigating = false;
  try {
    const me = await api("/auth/me", { redirectOn401: false });
    if (me.user.role === "student") {
      markProgress("slot");
      navigating = true;
      location.href = next;
    } else {
      setFormMessage(actionError, "当前登录的是教师或管理员账号，请使用学生账号预约。");
    }
  } catch (error) {
    if (error.status === 401) {
      navigating = true;
      location.href = `login.html?next=${encodeURIComponent(next)}`;
    } else {
      setFormMessage(actionError, error.message);
    }
  } finally {
    if (!navigating) {
      restore();
      markProgress("ready");
    }
  }
});
loadPublicDevice();
