let selectedDevice = null;
let bookingsCache = [];
let activeStudentSection = "devices";
let studentNavVersion = 0;
let lastDeviceId = null;
let deviceController;
let slotController;
let bookingBusy = false;
let repairBusy = false;
let composingDeviceSearch = false;

const nav = elementById("studentNav");
const deviceList = elementById("deviceList");
const deviceResult = elementById("deviceResultCount");
const deviceLoading = elementById("deviceLoading");
const devicesRetry = elementById("retryDevices");
const filterForm = elementById("deviceFilters");
const searchInput = elementById("searchInput");
const mobileFilters = matchMedia("(max-width:550px)");
const filterToggle = elementById("mobileFiltersToggle");
const filterOptions = elementById("studentFilterOptions");
const filterCount = elementById("filterActiveCount");
let filtersExpanded = false;

function syncMobileFilters(animate = false) {
  const mobile = mobileFilters.matches;
  filterToggle.hidden = !mobile;
  filterOptions.hidden = mobile && !filtersExpanded;
  filterToggle.setAttribute("aria-expanded", String(mobile && filtersExpanded));
  if (animate && !filterOptions.hidden) replayWorkMotion(filterOptions, "enter-section");
}

function showActiveFilterCount() {
  const count = [
    elementById("statusFilter").value !== "all",
    Boolean(elementById("roomFilter").value),
    Boolean(elementById("typeFilter").value)
  ].filter(Boolean).length;
  filterCount.textContent = count || "";
  filterCount.hidden = count === 0;
}

filterToggle.addEventListener("click", () => {
  filtersExpanded = !filtersExpanded;
  syncMobileFilters(true);
});
filterOptions.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && mobileFilters.matches) {
    event.preventDefault();
    filtersExpanded = false;
    syncMobileFilters();
    filterToggle.focus();
  }
});
mobileFilters.addEventListener("change", () => {
  const focusOnToggle = document.activeElement === filterToggle;
  if (mobileFilters.matches && filterOptions.contains(document.activeElement)) filtersExpanded = true;
  syncMobileFilters();
  if (!mobileFilters.matches && focusOnToggle) searchInput.focus();
});
syncMobileFilters();
const dateField = elementById("bookDate");
const startField = elementById("bookStart");
const endField = elementById("bookEnd");
const bookingButton = elementById("submitBookingButton");
const repairButton = elementById("submitRepairButton");
const bookingError = elementById("bookingError");
const repairError = elementById("repairError");
const repairPhotos = elementById("repairPhotos");
const bookingList = elementById("bookingList");
const repairList = elementById("repairList");

function minutesOf(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function timeOf(minutes) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function prepareTimeSelects() {
  [startField, endField].forEach((select, index) => {
    const from = 8 * 60 + index * 30;
    const to = 22 * 60 - (1 - index) * 30;
    for (let minutes = from; minutes <= to; minutes += 30) {
      const value = timeOf(minutes);
      select.add(new Option(value, value));
    }
  });
  const now = new Date();
  const nextStart = Math.max(8 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes() + 10) / 30) * 30);
  const todayAvailable = nextStart + 60 <= 22 * 60;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  dateField.min = dateKey(now);
  dateField.value = dateKey(todayAvailable ? now : tomorrow);
  startField.value = todayAvailable ? timeOf(nextStart) : "09:00";
  endField.value = todayAvailable ? timeOf(nextStart + 60) : "10:00";
}

function setFilterOptions(selectId, values, emptyLabel) {
  const select = elementById(selectId);
  const current = select.value;
  const oldOptions = Array.from(select.options, (option) => option.value);
  if (oldOptions.length === values.length + 1 && values.every((value, index) => value === oldOptions[index + 1])) return;
  select.replaceChildren(new Option(emptyLabel, ""), ...values.map((value) => new Option(value, value)));
  select.value = values.includes(current) ? current : "";
}

async function refreshPendingCount() {
  try {
    const data = await api("/reservations?pageSize=1");
    elementById("studentPending").textContent = data.summary.pending || 0;
  } catch (error) {
    if (error.status !== 401 && !elementById("studentPending").textContent) elementById("studentPending").textContent = "—";
  }
}

function deviceArtMarkup(device, { large = false } = {}) {
  const { kind, icon } = deviceArtwork(device.type);
  const classes = `device-art${large ? " detail-art" : ""}${device.imageUrl ? " device-art-photo" : ""}`;
  const inner = device.imageUrl
    ? `<img src="${escapeHTML(device.imageUrl)}" alt="${escapeHTML(device.name)} 实拍图" loading="lazy" decoding="async">`
    : workIcon(icon);
  return `<span class="${classes}" data-kind="${kind}">${inner}</span>`;
}

function deviceCardMarkup(device) {
  return `
    <article class="device-card" data-record-id="${escapeHTML(device.id)}" tabindex="-1">
      <div class="card-top">${deviceArtMarkup(device)}${statusMarkup(device.status)}</div>
      <div class="card-title"><p class="card-type">${escapeHTML(device.type)}</p><h3>${escapeHTML(device.name)}</h3>
        ${device.model ? `<p class="card-model">型号 ${escapeHTML(device.model)}</p>` : ""}
        <p class="icon-text card-location">${workIcon("map-pin")}${escapeHTML(device.room)}</p></div>
      <div class="card-footer"><code>${escapeHTML(device.code || `No.${device.id}`)}</code><button class="button button-quiet" type="button"
        data-action="detail" aria-label="查看${escapeHTML(device.name)}详情">查看详情 ${workIcon("arrow-right")}</button></div>
    </article>`;
}

async function renderDevices({ passive = false } = {}) {
  if (passive && deviceController) return;
  deviceController?.abort();
  const controller = new AbortController();
  deviceController = controller;
  const params = new URLSearchParams({ pageSize: "200" });
  const keyword = searchInput.value.trim();
  const status = elementById("statusFilter").value;
  const room = elementById("roomFilter").value;
  const type = elementById("typeFilter").value;
  if (keyword) params.set("q", keyword);
  if (status !== "all") params.set("status", status);
  if (room) params.set("room", room);
  if (type) params.set("type", type);
  showActiveFilterCount();
  deviceList.setAttribute("aria-busy", "true");
  deviceLoading.hidden = Boolean(deviceList.children.length);
  if (!passive) deviceResult.textContent = deviceLoading.hidden ? "正在更新设备目录…" : "正在读取设备目录…";
  const retryHadFocus = document.activeElement === devicesRetry;
  devicesRetry.disabled = true;
  try {
    const data = await api(`/devices?${params}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    setFilterOptions("roomFilter", data.filters.rooms, "全部实验室");
    setFilterOptions("typeFilter", data.filters.types, "全部类型");
    showActiveFilterCount();
    elementById("studentAvailable").textContent = data.summary.available;
    deviceResult.textContent = `共找到 ${data.total} 台设备`;
    const markup = data.items.map(deviceCardMarkup).join("") || '<p class="empty-state">没有找到符合条件的设备。</p>';
    refreshAnimatedRecords(deviceList, markup, deviceResult, { animate: !passive && activeStudentSection === "devices" });
    devicesRetry.hidden = true;
    if (retryHadFocus && [devicesRetry, document.body].includes(document.activeElement)) deviceResult.focus();
  } catch (error) {
    if (controller.signal.aborted || error.status === 401) return;
    deviceResult.textContent = deviceList.querySelector(".device-card")
      ? "更新失败，正在显示上次读取的设备。"
      : "无法读取设备目录。";
    if (!deviceList.querySelector(".device-card")) {
      replaceWorkList(deviceList, `<p class="empty-state">${escapeHTML(error.message)}</p>`, deviceResult);
    }
    devicesRetry.hidden = false;
  } finally {
    if (deviceController === controller) {
      deviceController = null;
      deviceList.removeAttribute("aria-busy");
      deviceLoading.hidden = true;
      devicesRetry.disabled = false;
    }
  }
}

const searchAfterTyping = debounce(() => {
  if (!composingDeviceSearch) renderDevices();
}, 240);
searchInput.addEventListener("compositionstart", () => { composingDeviceSearch = true; });
searchInput.addEventListener("compositionend", () => { composingDeviceSearch = false; searchAfterTyping(); });
searchInput.addEventListener("input", () => { if (!composingDeviceSearch) searchAfterTyping(); });
filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!composingDeviceSearch) searchAfterTyping();
});
filterForm.querySelectorAll("select").forEach((select) => select.addEventListener("change", () => renderDevices()));
elementById("filterReset").addEventListener("click", () => {
  searchInput.value = "";
  elementById("statusFilter").value = "all";
  elementById("roomFilter").value = "";
  elementById("typeFilter").value = "";
  renderDevices();
  searchInput.focus();
});
devicesRetry.addEventListener("click", () => renderDevices());

async function showSection(id, trigger) {
  studentNavVersion += 1;
  const changed = id !== activeStudentSection;
  activeStudentSection = id;
  elementById("studentIntro").hidden = id !== "devices";
  if (id !== "detail") slotController?.abort();
  const target = elementById(id);
  document.querySelectorAll(".work-section").forEach((section) => { section.hidden = section !== target; });
  nav.querySelectorAll("button").forEach((button) => {
    if (button.dataset.section === (id === "detail" ? "devices" : id)) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  moveRailIndicator(nav);
  if (changed) {
    replayWorkMotion(target, "enter-section");
    if (!nav.contains(trigger)) target.querySelector("h1, h2").focus();
  }
  if (id === "devices") await renderDevices();
  if (id === "myBookings") await renderBookings();
  if (id === "myRepairs") await renderRepairs();
}

function displayDevice(device) {
  selectedDevice = device;
  lastDeviceId = device.id;
  elementById("detailName").textContent = device.name;
  elementById("detailRoom").textContent = device.room;
  elementById("detailType").textContent = device.type;
  elementById("detailModel").textContent = device.model ? `型号 ${device.model}` : "";
  elementById("detailModel").hidden = !device.model;
  elementById("detailCode").textContent = device.code || `No.${device.id}`;
  elementById("detailDescription").textContent = device.description || "暂无设备说明。";
  const status = elementById("detailStatus");
  status.textContent = getStatusText(device.status);
  status.className = `status ${statusClass(device.status)}`;
  const art = elementById("detailArt");
  const { kind, icon } = deviceArtwork(device.type);
  art.className = `device-art detail-art${device.imageUrl ? " device-art-photo" : ""}`;
  art.dataset.kind = kind;
  art.innerHTML = device.imageUrl
    ? `<img src="${escapeHTML(device.imageUrl)}" alt="${escapeHTML(device.name)} 实拍图" decoding="async">`
    : workIcon(icon);
  elementById("repairForm").reset();
  elementById("repairDisclosure").open = false;
  elementById("repairFileList").textContent = "";
  setFormMessage(bookingError, "");
  setFormMessage(repairError, "");
  document.querySelectorAll("#detail [aria-invalid]").forEach(markFieldReady);
  if (!bookingBusy) setBookingAvailability();
}

async function openDevice(id, trigger) {
  if (trigger?.disabled) return;
  const version = ++studentNavVersion;
  const restore = trigger && actionBusy(trigger, "打开中…");
  try {
    const data = await api(`/devices/${encodeURIComponent(id)}`);
    if (version !== studentNavVersion) return;
    displayDevice(data.device);
    await showSection("detail");
    await renderSlots();
  } catch (error) {
    if (error.status !== 401 && version === studentNavVersion) workToast(error.message, "error");
  } finally {
    restore?.();
  }
}

deviceList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action=detail]");
  if (button) openDevice(button.closest("[data-record-id]").dataset.recordId, button);
});
elementById("backToDevices").addEventListener("click", async () => {
  await showSection("devices");
  if (activeStudentSection !== "devices") return;
  const origin = Array.from(deviceList.querySelectorAll("[data-record-id]"))
    .find((item) => item.dataset.recordId === String(lastDeviceId));
  origin?.querySelector("button")?.focus();
});

const slotResult = elementById("slotResult");
const slotMessage = elementById("slotMessage");
const slotIcon = elementById("slotIcon");
const durationControls = document.querySelector(".duration-controls");
function slotFeedback(state, message) {
  const changed = slotResult.dataset.state !== state || slotMessage.textContent !== message;
  slotResult.dataset.state = state;
  slotMessage.textContent = message;
  slotIcon.innerHTML = state === "loading"
    ? '<span class="spinner-border"></span>'
    : workIcon(state === "ok" ? "check" : "circle-alert");
  if (changed && state !== "loading") replayWorkMotion(slotResult, "slot-feedback");
}

function setBookingAvailability() {
  const maintenance = selectedDevice?.status === "maintenance";
  bookingButton.disabled = maintenance;
  bookingButton.innerHTML = maintenance
    ? "维修中，暂不可预约"
    : workIcon("arrow-right") + "提交预约申请";
}

async function renderSlots() {
  slotController?.abort();
  if (!selectedDevice || activeStudentSection !== "detail") return;
  const date = dateField.value;
  const start = startField.value;
  const end = endField.value;
  const minutes = minutesOf(end) - minutesOf(start);
  elementById("slotSummary").textContent = date && start && end ? `${date} · ${start}–${end}` : "预约时段";
  durationControls.querySelectorAll("button").forEach((button) => {
    const targetEnd = minutesOf(start) + Number(button.dataset.minutes);
    button.disabled = !start || targetEnd > 22 * 60;
    button.setAttribute("aria-pressed", String(minutes === Number(button.dataset.minutes)));
  });
  if (selectedDevice.status === "maintenance") {
    slotFeedback("warn", "设备维修中，当前无法提交预约。");
    return;
  }
  if (!date || !start || !end || start >= end) {
    slotFeedback("warn", "请选择正确的日期、开始和结束时间。");
    return;
  }
  const controller = new AbortController();
  slotController = controller;
  slotFeedback("loading", "正在向服务器检查这段时间…");
  try {
    const params = new URLSearchParams({ date, start, end });
    const result = await api(`/devices/${encodeURIComponent(selectedDevice.id)}/availability?${params}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    slotFeedback(result.available ? "ok" : "warn", result.message);
  } catch (error) {
    if (!controller.signal.aborted && error.status !== 401) slotFeedback("warn", error.message);
  }
}

durationControls.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-minutes]");
  if (!button || button.disabled) return;
  endField.value = timeOf(minutesOf(startField.value) + Number(button.dataset.minutes));
  setFormMessage(bookingError, "");
  markFieldReady(endField);
  renderSlots();
});
[dateField, startField, endField].forEach((field) => field.addEventListener("change", () => {
  setFormMessage(bookingError, "");
  [dateField, startField, endField].forEach(markFieldReady);
  renderSlots();
}));

async function submitBooking(event) {
  event.preventDefault();
  if (bookingBusy || !selectedDevice || selectedDevice.status === "maintenance") return;
  if (!dateField.value || !startField.value || !endField.value || startField.value >= endField.value) {
    setFormMessage(bookingError, "请选择有效的预约日期和时间。", dateField.value ? endField : dateField);
    return;
  }
  setFormMessage(bookingError, "");
  bookingBusy = true;
  const deviceId = selectedDevice.id;
  const restore = actionBusy(bookingButton, "正在提交预约…");
  const payload = { deviceId, date: dateField.value, start: startField.value, end: endField.value };
  try {
    const data = await api("/reservations", { method: "POST", body: payload });
    workToast("预约申请已提交，等待教师审核。");
    if (activeStudentSection === "detail" && selectedDevice.id === deviceId) {
      await showSection("myBookings");
      markWorkRecord(bookingList, data.reservation.id);
    } else {
      refreshPendingCount();
      if (activeStudentSection === "myBookings") await renderBookings();
    }
  } catch (error) {
    if (error.status !== 401) {
      if (activeStudentSection === "detail" && selectedDevice.id === deviceId) setFormMessage(bookingError, error.message);
      else workToast(error.message, "error");
    }
  } finally {
    bookingBusy = false;
    restore();
    setBookingAvailability();
  }
}
elementById("bookingForm").addEventListener("submit", submitBooking);

let bookingListRequest = 0;
async function renderBookings() {
  const request = ++bookingListRequest;
  bookingList.setAttribute("aria-busy", "true");
  try {
    const data = await api("/reservations?pageSize=200");
    if (request !== bookingListRequest) return;
    bookingsCache = data.items;
    elementById("studentPending").textContent = data.summary.pending || 0;
    const markup = data.items.map((reservation) => `
      <article class="record-card" data-record-id="${escapeHTML(reservation.id)}" tabindex="-1">
        <div class="record-main">
          <h3>${escapeHTML(reservation.deviceName)}</h3>
          ${reservation.deviceModel ? `<p class="record-model">型号 ${escapeHTML(reservation.deviceModel)}</p>` : ""}
          <div class="record-meta"><span class="icon-text">${workIcon("calendar-days")}${escapeHTML(reservation.date)}</span><span class="icon-text">${workIcon("clock-3")}${escapeHTML(reservation.start)} – ${escapeHTML(reservation.end)}</span></div>
          ${reservation.checkedInAt ? `<p class="record-note record-note-ok">签到时间：${escapeHTML(formatShortTime(reservation.checkedInAt))}</p>` : ""}
          ${reservation.rejectReason ? `<p class="record-note">拒绝原因：${escapeHTML(reservation.rejectReason)}</p>` : ""}
          ${!reservation.canCancel && reservation.cancelBlockedReason ? `<p class="record-note">${escapeHTML(reservation.cancelBlockedReason)}</p>` : ""}
          ${reservation.checkInBlockedReason && reservation.status === "approved" ? `<p class="record-note">${escapeHTML(reservation.checkInBlockedReason)}</p>` : ""}
          ${reservation.status === "no_show" ? '<p class="record-note">本次未按时签到，已计入爽约记录。</p>' : ""}
        </div>
        <div class="record-actions">${statusMarkup(reservation.status)}
          ${reservation.canCheckIn ? '<button class="button button-primary" type="button" data-action="checkin">签到使用</button>' : ""}
          ${reservation.canReturn ? '<button class="button button-outline" type="button" data-action="return">归还设备</button>' : ""}
          ${reservation.canCancel ? '<button class="button button-danger" type="button" data-action="cancel">取消预约</button>' : ""}
        </div>
      </article>`).join("") || '<p class="empty-state">暂无预约记录。可以先去设备目录选择一台设备。</p>';
    const notice = elementById("noShowNotice");
    if (data.noShow && data.noShow.count > 0) {
      notice.hidden = false;
      notice.textContent = `近 ${data.noShow.windowDays} 天已有 ${data.noShow.count} 次爽约记录，累计 ${data.noShow.limit} 次将暂停预约资格。`;
    } else {
      notice.hidden = true;
    }
    replaceWorkList(bookingList, markup, elementById("bookingListHeading"));
  } catch (error) {
    if (request === bookingListRequest && error.status !== 401) {
      replaceWorkList(bookingList, `<p class="empty-state">${escapeHTML(error.message)}</p>`, elementById("bookingListHeading"));
    }
  } finally {
    if (request === bookingListRequest) bookingList.removeAttribute("aria-busy");
  }
}

const cancelling = new Set();

async function checkInBooking(id, button) {
  const booking = bookingsCache.find((item) => item.id === id);
  if (!booking || cancelling.has(id)) return;
  if (!await confirmAction(`确认已到达实验室并使用「${booking.deviceName}」？签到后计时开始。`, {
    title: "签到使用", label: "确认签到"
  })) return;
  cancelling.add(id);
  const restore = actionBusy(button, "正在签到…");
  try {
    await api(`/reservations/${encodeURIComponent(id)}/checkin`, { method: "POST" });
    workToast("签到成功，设备已计入使用中。");
    await renderBookings();
    markWorkRecord(bookingList, id, activeStudentSection === "myBookings" && document.activeElement === document.body);
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  } finally {
    restore();
    cancelling.delete(id);
  }
}

async function returnBooking(id, button) {
  const booking = bookingsCache.find((item) => item.id === id);
  if (!booking || cancelling.has(id)) return;
  if (!await confirmAction(`确认已归还「${booking.deviceName}」？归还后时段结束，设备重新可预约。`, {
    title: "归还设备", label: "确认归还"
  })) return;
  cancelling.add(id);
  const restore = actionBusy(button, "正在归还…");
  try {
    await api(`/reservations/${encodeURIComponent(id)}/return`, { method: "POST" });
    workToast("设备已归还。");
    await renderBookings();
    markWorkRecord(bookingList, id, activeStudentSection === "myBookings" && document.activeElement === document.body);
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  } finally {
    restore();
    cancelling.delete(id);
  }
}

async function cancelBooking(id, button) {
  const booking = bookingsCache.find((item) => item.id === id);
  if (!booking || cancelling.has(id)) return;
  if (!await confirmAction(`确定取消「${booking.deviceName}」${booking.date} 的预约吗？`, {
    title: "取消预约", label: "确认取消", destructive: true
  })) return;
  cancelling.add(id);
  const restore = actionBusy(button, "正在取消…");
  try {
    await api(`/reservations/${encodeURIComponent(id)}/cancel`, { method: "POST" });
    workToast("预约已取消，时段已释放。");
    await renderBookings();
    markWorkRecord(bookingList, id, activeStudentSection === "myBookings" && document.activeElement === document.body);
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  } finally {
    restore();
    cancelling.delete(id);
  }
}
bookingList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.closest("[data-record-id]").dataset.recordId;
  if (button.dataset.action === "cancel") cancelBooking(id, button);
  if (button.dataset.action === "checkin") checkInBooking(id, button);
  if (button.dataset.action === "return") returnBooking(id, button);
});

const repairTitle = elementById("repairTitle");
const repairDescription = elementById("repairDescription");
[repairTitle, repairDescription].forEach((field) => field.addEventListener("input", () => {
  markFieldReady(field);
  setFormMessage(repairError, "");
}));
repairPhotos.addEventListener("change", () => {
  markFieldReady(repairPhotos);
  setFormMessage(repairError, "");
  const names = Array.from(repairPhotos.files, (file) => file.name);
  elementById("repairFileList").textContent = names.length ? `已选择 ${names.length} 张：${names.join("、")}` : "";
});

async function submitRepair(event) {
  event.preventDefault();
  if (repairBusy || !selectedDevice) return;
  const title = repairTitle.value.trim();
  const description = repairDescription.value.trim();
  const files = Array.from(repairPhotos.files);
  if (!title || !description) {
    setFormMessage(repairError, "请填写故障标题和故障描述。", title ? repairDescription : repairTitle);
    return;
  }
  if (files.length > 3) {
    setFormMessage(repairError, "最多上传 3 张故障照片。", repairPhotos);
    return;
  }
  const invalidPhoto = files.find((file) => !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size > 2 * 1024 * 1024);
  if (invalidPhoto) {
    setFormMessage(repairError, `照片「${invalidPhoto.name}」格式不支持或超过 2 MB。`, repairPhotos);
    return;
  }
  setFormMessage(repairError, "");
  repairBusy = true;
  const deviceId = selectedDevice.id;
  const restore = actionBusy(repairButton, "正在提交报修…");
  try {
    const photos = await Promise.all(files.map(async (file) => ({
      name: file.name,
      type: file.type,
      data: await fileToDataURL(file)
    })));
    const data = await api("/repairs", { method: "POST", body: { deviceId, title, description, photos } });
    workToast("报修已提交，可在报修进度查看。");
    if (activeStudentSection === "detail" && selectedDevice.id === deviceId) {
      elementById("repairForm").reset();
      elementById("repairFileList").textContent = "";
      await showSection("myRepairs");
      markWorkRecord(repairList, data.repair.id);
    } else if (activeStudentSection === "myRepairs") {
      await renderRepairs();
    }
  } catch (error) {
    if (error.status !== 401) {
      if (activeStudentSection === "detail" && selectedDevice.id === deviceId) setFormMessage(repairError, error.message);
      else workToast(error.message, "error");
    }
  } finally {
    repairBusy = false;
    restore();
  }
}
elementById("repairForm").addEventListener("submit", submitRepair);

let repairListRequest = 0;
async function renderRepairs() {
  const request = ++repairListRequest;
  repairList.setAttribute("aria-busy", "true");
  try {
    const data = await api("/repairs?pageSize=200");
    if (request !== repairListRequest) return;
    const markup = data.items.map((repair) => `
      <article class="record-card" data-record-id="${escapeHTML(repair.id)}" tabindex="-1">
        <div class="record-main">
          <h3>${escapeHTML(repair.title)}</h3>
          <p class="icon-text">${workIcon("monitor")}${escapeHTML(repair.deviceName)}</p>
          <p>${escapeHTML(repair.description)}</p>
          <p>提交时间：${escapeHTML(repair.createdAt)}</p>
          ${photoMarkup(repair.photos)}
        </div>
        <div class="record-actions">${statusMarkup(repair.status)}</div>
      </article>`).join("") || '<p class="empty-state">暂无报修记录。</p>';
    replaceWorkList(repairList, markup, elementById("repairListHeading"));
  } catch (error) {
    if (request === repairListRequest && error.status !== 401) {
      replaceWorkList(repairList, `<p class="empty-state">${escapeHTML(error.message)}</p>`, elementById("repairListHeading"));
    }
  } finally {
    if (request === repairListRequest) repairList.removeAttribute("aria-busy");
  }
}

const lookupDialog = elementById("studentLookup");
const lookupInput = elementById("studentLookupInput");
const lookupError = elementById("studentLookupError");
const lookupButton = elementById("studentLookupButton");
let lookupComposing = false;
wireDialogDismiss(lookupDialog, "[data-close-lookup]");
elementById("scanTrigger").addEventListener("click", () => {
  lookupInput.value = "";
  setFormMessage(lookupError, "");
  markFieldReady(lookupInput);
  openWorkDialog(lookupDialog, { focus: lookupInput, fallback: elementById("scanTrigger") });
});
lookupInput.addEventListener("compositionstart", () => { lookupComposing = true; });
lookupInput.addEventListener("compositionend", () => { lookupComposing = false; });
lookupInput.addEventListener("input", () => {
  markFieldReady(lookupInput);
  setFormMessage(lookupError, "");
});
lookupInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (lookupComposing || event.isComposing)) event.preventDefault();
});
elementById("studentLookupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (lookupComposing || lookupButton.disabled) return;
  const input = lookupInput.value.trim().toUpperCase();
  const numericId = /^\d+$/.test(input) && Number.isSafeInteger(Number(input)) && Number(input) > 0;
  if (!numericId && !/^LF-[A-Z0-9]{6}$/.test(input)) {
    setFormMessage(lookupError, "请输入有效的数字编号，或 LF- 加 6 位字母或数字。", lookupInput);
    return;
  }
  const restore = actionBusy(lookupButton, "正在查找…");
  lookupDialog.setAttribute("aria-busy", "true");
  try {
    const id = numericId ? Number(input) : (await api(`/public/devices/code/${encodeURIComponent(input)}`)).device.id;
    const data = await api(`/devices/${encodeURIComponent(id)}`);
    await closeWorkDialog(lookupDialog);
    displayDevice(data.device);
    await showSection("detail");
    await renderSlots();
  } catch (error) {
    if (error.status !== 401) setFormMessage(lookupError, error.status === 404
      ? "未找到该编号对应的设备，请核对后重试。"
      : error.message, lookupInput);
  } finally {
    lookupDialog.removeAttribute("aria-busy");
    restore();
  }
});

function refreshStudentPage() {
  if (document.hidden) return;
  if (activeStudentSection === "devices") renderDevices({ passive: true });
  if (activeStudentSection === "myBookings") renderBookings();
  if (activeStudentSection === "myRepairs") renderRepairs();
}

(async function initStudent() {
  setupRailIndicator(nav);
  try {
    const me = await getCurrentUser(["student"]);
    if (!me) return;
    elementById("studentName").textContent = me.user.displayName;
    setupAccountMenu(me.user);
    prepareTimeSelects();
    setupNotifications();
    renderDevices();
    refreshPendingCount();
    const id = Number(new URLSearchParams(location.search).get("device"));
    if (Number.isSafeInteger(id) && id > 0) await openDevice(id);
    setInterval(refreshStudentPage, 60000);
    document.addEventListener("visibilitychange", refreshStudentPage);
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  }
})();
