const teacherNav = elementById("teacherNav");
const bookingFilters = elementById("bookingFilters");
const bookingTable = elementById("bookingTable");
const queueResult = elementById("queueResult");
const teacherRepairs = elementById("teacherRepairList");
const equipmentTable = elementById("equipmentTable");
const deviceDialog = elementById("addDeviceForm");
const deviceForm = elementById("deviceEditForm");
const deviceFormError = elementById("deviceFormError");
const saveButton = elementById("deviceSaveButton");
let activeTeacherPage = "overview";
let bookingFilter = "all";
let bookingCache = [];
let deviceCache = [];
let repairCache = [];
let bookingCount = 0;
let bookingsLoaded = false;
let equipmentLoaded = false;
const queueRetry = elementById("queueRetry");
const equipmentResult = elementById("equipmentResult");
const equipmentRetry = elementById("equipmentRetry");
[queueRetry, equipmentRetry].forEach((button) => button.addEventListener("click", () => renderTeacherData({ fresh: true })));
let teacherLoad;
let loadVersion = 0;
const busyRecords = new Set();

function renderTeacherData({ fresh = false } = {}) {
  if (teacherLoad && !fresh) return teacherLoad;
  const version = ++loadVersion;
  teacherLoad = Promise.all([
    renderOverview(version), loadBookings(version), renderTeacherRepairs(version), renderEquipment(version)
  ]).finally(() => {
    if (version === loadVersion) teacherLoad = null;
  });
  return teacherLoad;
}

function weeklyGraphMarkup(daily) {
  if (!daily.length) return '<p class="empty-state">暂无每日预约数据。</p>';
  const count = (item) => Math.max(0, Number(item.reservationCount) || 0);
  const max = Math.max(1, ...daily.map(count));
  const points = daily.map((item, index) => [(index + .5) * 700 / daily.length, 130 - count(item) * 111 / max]);
  const pointList = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`);
  const line = "M" + pointList.join(" L");
  const area = `${line} L${points.at(-1)[0]},130 L${points[0][0]},130 Z`;
  return `
    <svg class="weekly-plot" viewBox="0 0 700 144" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs><linearGradient id="weeklyAreaFade" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#c57b9f" stop-opacity=".31"/><stop offset="1" stop-color="#c57b9f" stop-opacity=".025"/></linearGradient></defs>
      <path class="plot-guide" d="M0 21H700 M0 59H700 M0 96H700 M0 130H700"></path>
      <path class="plot-area" fill="url(#weeklyAreaFade)" d="${area}"></path>
      <path class="plot-line" pathLength="1" d="${line}"></path>
      ${points.map(([x, y]) => `<circle class="plot-dot" cx="${x}" cy="${y}" r="4.5"></circle>`).join("")}
    </svg>
    <ol class="weekly-labels" style="--day-count:${daily.length}">${daily.map((item) => `
      <li><time datetime="${escapeHTML(item.date)}">${escapeHTML(item.date.slice(5))}</time><strong>${count(item)}<span class="visually-hidden"> 次预约</span></strong></li>
    `).join("")}</ol>`;
}

async function renderOverview(version) {
  const overview = elementById("overview");
  overview.setAttribute("aria-busy", "true");
  try {
    const stats = await api("/stats/overview?days=7");
    if (version !== loadVersion) return;
    elementById("totalDevices").textContent = stats.devices.total;
    const pending = stats.reservations.pending || 0;
    elementById("pendingBookings").textContent = pending;
    elementById("navPending").textContent = pending > 99 ? "99+" : pending;
    elementById("navPending").hidden = pending === 0;
    elementById("pendingRepairs").textContent = stats.repairs.pending || 0;
    elementById("approvedBookings").textContent = stats.reservations.approved || 0;
    const total = stats.reservations.total || 0;
    const groups = [
      ["待审核", stats.reservations.pending || 0], ["已通过", stats.reservations.approved || 0],
      ["已拒绝", stats.reservations.rejected || 0], ["已取消", stats.reservations.cancelled || 0]
    ];
    const chart = elementById("usageChart");
    const groupsMarkup = groups.map(([name, count]) => {
      const amount = total ? count / total * 100 : 0;
      return `<div class="chart-row"><span>${name}</span>
        <div class="chart-track" aria-hidden="true"><div class="chart-fill" style="--bar-amount:${amount}%"></div></div>
        <strong>${count}</strong></div>`;
    }).join("");
    const weekly = stats.weekly;
    elementById("weeklyReservations").textContent = weekly.reservationCount;
    elementById("weeklyHours").textContent = `${weekly.approvedHours}h`;
    elementById("weeklyUtilization").textContent = `${weekly.utilizationRate}%`;
    elementById("peakHours").textContent = weekly.peakHours.length
      ? `高峰时段：${weekly.peakHours.map((item) => `${item.label}（${item.count} 次）`).join("、")}`
      : "高峰时段：暂无预约数据";
    const daysMarkup = weeklyGraphMarkup(weekly.daily);
    const chartChanged = replaceWorkList(chart, groupsMarkup);
    const daysChanged = replaceWorkList(elementById("weeklyChart"), daysMarkup);
    if ((chartChanged || daysChanged) && activeTeacherPage === "overview") replayWorkMotion(overview, "chart-entry");
  } catch (error) {
    if (version === loadVersion && error.status !== 401) {
      elementById("peakHours").textContent = error.message;
      replaceWorkList(elementById("usageChart"), `<p class="field-note">${escapeHTML(error.message)}</p>`);
    }
  } finally {
    if (version === loadVersion) overview.removeAttribute("aria-busy");
  }
}

function tableCell(label, content) {
  return `<td role="cell"><span class="cell-label" aria-hidden="true">${label}</span>${content}</td>`;
}

function emptyTable(message) {
  return `<tr data-table-empty role="row"><td colspan="6" role="cell">${escapeHTML(message)}</td></tr>`;
}

function showTableLoading(container, live) {
  live.textContent = "正在读取记录…";
  replaceWorkList(container, `<tr data-table-empty role="row"><td colspan="6" role="cell">
    <div class="table-skeleton" aria-hidden="true"><span></span><span></span><span></span></div>
  </td></tr>`, live);
}

async function loadBookings(version) {
  const retryFocused = document.activeElement === queueRetry;
  queueRetry.disabled = true;
  bookingTable.setAttribute("aria-busy", "true");
  if (!bookingsLoaded) showTableLoading(bookingTable, queueResult);
  try {
    const data = await api("/reservations?pageSize=200");
    if (version !== loadVersion) return;
    bookingCache = data.items;
    bookingCount = data.total;
    bookingsLoaded = true;
    queueRetry.hidden = true;
    if (retryFocused && [document.body, queueRetry].includes(document.activeElement)) queueResult.focus();
    elementById("queuePending").textContent = data.summary.pending || 0;
    moveRailIndicator(bookingFilters);
    renderTeacherBookings(activeTeacherPage === "bookings");
  } catch (error) {
    if (version === loadVersion && error.status !== 401) {
      queueRetry.hidden = false;
      queueResult.textContent = bookingsLoaded ? "刷新失败，正在显示上次加载的申请。" : error.message;
      if (!bookingsLoaded) replaceWorkList(bookingTable, emptyTable("预约申请加载失败。"), queueResult);
    }
  } finally {
    if (version === loadVersion) {
      bookingTable.removeAttribute("aria-busy");
      queueRetry.disabled = false;
    }
  }
}

function matchesBookingFilter(reservation) {
  if (bookingFilter === "all") return true;
  if (bookingFilter === "pending") return reservation.status === "pending";
  if (bookingFilter === "active") return reservation.status === "checked_in";
  if (bookingFilter === "noshow") return reservation.status === "no_show";
  return !["pending", "checked_in", "no_show"].includes(reservation.status);
}

function renderTeacherBookings(animate = false) {
  if (!bookingsLoaded) return;
  const items = bookingCache.filter(matchesBookingFilter);
  queueResult.textContent = bookingCount > bookingCache.length
    ? `当前加载的记录中有 ${items.length} 条符合条件`
    : `共 ${items.length} 条申请`;
  const markup = items.map((reservation) => {
    const user = `<strong>${escapeHTML(reservation.studentName)}</strong><small class="table-secondary">@${escapeHTML(reservation.studentUsername)}</small>`;
    const status = statusMarkup(reservation.status)
      + (reservation.rejectReason ? `<small class="table-secondary">${escapeHTML(reservation.rejectReason)}</small>` : "")
      + (reservation.checkedInAt ? `<small class="table-secondary">签到 ${escapeHTML(formatShortTime(reservation.checkedInAt))}</small>` : "");
    let actions;
    if (reservation.status === "pending") {
      actions = `<div class="table-actions">
        <button class="button button-primary" type="button" data-action="approved">通过</button>
        <button class="button button-danger" type="button" data-action="rejected">拒绝</button>
      </div>`;
    } else if (reservation.status === "approved" && reservation.canMarkNoShow) {
      actions = `<div class="table-actions">
        <span class="field-note">等待学生签到</span>
        <button class="button button-quiet" type="button" data-action="no-show">标记爽约</button>
      </div>`;
    } else if (reservation.status === "checked_in") {
      actions = '<span class="field-note">使用中，待归还</span>';
    } else {
      actions = '<span class="field-note">已处理</span>';
    }
    const deviceCell = `<strong>${escapeHTML(reservation.deviceName)}</strong>`
      + (reservation.deviceModel ? `<small class="table-secondary">型号 ${escapeHTML(reservation.deviceModel)}</small>` : "");
    return `<tr data-record-id="${escapeHTML(reservation.id)}" role="row" tabindex="-1">
      ${tableCell("学生", user)}
      ${tableCell("设备", deviceCell)}
      ${tableCell("日期", escapeHTML(reservation.date))}
      ${tableCell("时段", `${escapeHTML(reservation.start)} – ${escapeHTML(reservation.end)}`)}
      ${tableCell("状态", status)}
      ${tableCell("操作", actions)}
    </tr>`;
  }).join("") || emptyTable(bookingFilter === "pending" ? "暂无待审核申请。" : "暂无匹配的预约申请。");
  refreshAnimatedRecords(bookingTable, markup, queueResult, { animate: activeTeacherPage === "bookings" && animate });
}

function selectBookingFilter(filter) {
  bookingFilter = filter;
  bookingFilters.querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
  });
  moveRailIndicator(bookingFilters);
  renderTeacherBookings(true);
}

bookingFilters.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-filter]");
  if (button) selectBookingFilter(button.dataset.filter);
});

function openPendingBookings() {
  selectBookingFilter("pending");
  showTeacherPage("bookings");
}

async function performTeacherAction(button, { key, path, method = "POST", body, pending, result, container, id }) {
  if (busyRecords.has(key)) return;
  busyRecords.add(key);
  const restore = actionBusy(button, pending);
  const section = button.closest(".work-section");
  try {
    await api(path, { method, body });
    workToast(result);
    await renderTeacherData({ fresh: true });
    const shouldFocus = !section?.hidden && document.activeElement === document.body;
    if (!markWorkRecord(container, id, shouldFocus) && shouldFocus) {
      section.querySelector("h1")?.focus();
    }
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  } finally {
    restore();
    busyRecords.delete(key);
  }
}

async function reviewBooking(id, status, button) {
  const booking = bookingCache.find((item) => item.id === id);
  if (!booking || busyRecords.has("booking:" + id)) return;
  const rejected = status === "rejected";
  const label = rejected ? "拒绝" : "通过";
  const decision = await confirmAction(
    `确定${label}「${booking.deviceName}」${booking.date} ${booking.start}–${booking.end} 的预约吗？`,
    { title: `${label}预约申请`, label: `确认${label}`, reason: rejected, destructive: rejected }
  );
  if (!decision) return;
  await performTeacherAction(button, {
    key: "booking:" + id, id, container: bookingTable,
    path: `/reservations/${encodeURIComponent(id)}/review`,
    body: { decision: status, rejectReason: decision.reason },
    pending: "正在处理…", result: rejected ? "预约已拒绝。" : "预约已通过。"
  });
}

bookingTable.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.closest("[data-record-id]").dataset.recordId;
  if (button.dataset.action === "no-show") {
    markBookingNoShow(id, button);
    return;
  }
  reviewBooking(id, button.dataset.action, button);
});

async function markBookingNoShow(id, button) {
  const booking = bookingCache.find((item) => item.id === id);
  if (!booking || busyRecords.has("booking:" + id)) return;
  const confirmed = await confirmAction(
    `确认把「${booking.deviceName}」${booking.date} ${booking.start}–${booking.end} 记为爽约吗？学生将收到爽约通知。`,
    { title: "标记爽约", label: "确认爽约", destructive: true }
  );
  if (!confirmed) return;
  await performTeacherAction(button, {
    key: "booking:" + id, id, container: bookingTable,
    path: `/reservations/${encodeURIComponent(id)}/no-show`,
    pending: "正在标记…", result: "已记为爽约，设备时段已释放。"
  });
}

async function renderTeacherRepairs(version) {
  teacherRepairs.setAttribute("aria-busy", "true");
  try {
    const data = await api("/repairs?pageSize=200");
    if (version !== loadVersion) return;
    repairCache = data.items;
    const markup = data.items.map((repair) => `
      <article class="record-card" data-record-id="${escapeHTML(repair.id)}" tabindex="-1">
        <div class="record-main">
          <h3>${escapeHTML(repair.title)}</h3>
          <div class="record-meta"><span class="icon-text">${workIcon("monitor")}${escapeHTML(repair.deviceName)}</span>
          <span>报修学生：${escapeHTML(repair.studentName)}</span></div>
          <p>${escapeHTML(repair.description)}</p>
          <p>提交时间：${escapeHTML(repair.createdAt)}</p>
          ${photoMarkup(repair.photos)}
        </div>
        <div class="record-actions">${statusMarkup(repair.status)}
          ${repair.status === "pending" ? '<button class="button button-primary" type="button" data-action="start">开始维修</button>' : ""}
          ${repair.status === "processing" ? '<button class="button button-primary" type="button" data-action="complete">维修完成</button>' : ""}
        </div>
      </article>`).join("") || '<p class="empty-state">暂无报修记录。</p>';
    replaceWorkList(teacherRepairs, markup, elementById("teacherRepairsHeading"));
  } catch (error) {
    if (version === loadVersion && error.status !== 401 && !repairCache.length) {
      replaceWorkList(teacherRepairs, `<p class="empty-state">${escapeHTML(error.message)}</p>`, elementById("teacherRepairsHeading"));
    }
  } finally {
    if (version === loadVersion) teacherRepairs.removeAttribute("aria-busy");
  }
}

async function updateRepair(id, action, button) {
  const repair = repairCache.find((item) => item.id === id);
  if (!repair || busyRecords.has("repair:" + id)) return;
  const start = action === "start";
  const message = start ? `开始维修「${repair.deviceName}」？设备将切换为维修中。`
    : `确认「${repair.deviceName}」维修完成？设备将恢复为空闲。`;
  const label = start ? "开始维修" : "确认完成";
  if (!await confirmAction(message, { title: label, label })) return;
  await performTeacherAction(button, {
    key: "repair:" + id, id, container: teacherRepairs, path: `/repairs/${encodeURIComponent(id)}/${action}`,
    pending: "正在更新…", result: "报修状态已更新。"
  });
}
teacherRepairs.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (button) updateRepair(button.closest("[data-record-id]").dataset.recordId, button.dataset.action, button);
});

async function renderEquipment(version) {
  const retryFocused = document.activeElement === equipmentRetry;
  equipmentRetry.disabled = true;
  equipmentTable.setAttribute("aria-busy", "true");
  if (!equipmentLoaded) showTableLoading(equipmentTable, equipmentResult);
  try {
    const data = await api("/devices?pageSize=200");
    if (version !== loadVersion) return;
    deviceCache = data.items;
    equipmentLoaded = true;
    equipmentRetry.hidden = true;
    equipmentResult.textContent = data.total > data.items.length
      ? `已加载 ${data.items.length} 台 · 共 ${data.total} 台`
      : `共 ${data.total} 台设备`;
    if (retryFocused && [document.body, equipmentRetry].includes(document.activeElement)) equipmentResult.focus();
    const markup = data.items.map((device) => {
      const code = `<code>${escapeHTML(device.code || `No.${device.id}`)}</code>
        ${device.code ? `<small class="table-secondary">ID ${escapeHTML(device.id)}</small>` : ""}`;
      const thumb = device.imageUrl
        ? `<img class="table-thumb" src="${escapeHTML(device.imageUrl)}" alt="" loading="lazy" decoding="async">`
        : '<span class="table-thumb table-thumb-empty" aria-hidden="true">' + workIcon("monitor") + "</span>";
      const model = device.model
        ? `<small class="table-secondary">型号 ${escapeHTML(device.model)}</small>`
        : '<small class="table-secondary">型号未填写</small>';
      const actions = `<div class="table-actions">
        <button class="button button-outline" type="button" data-action="edit">编辑</button>
        <button class="button button-quiet" type="button" data-action="qr" aria-label="查看${escapeHTML(device.name)}的二维码">${workIcon("qr-code")}二维码</button>
        <button class="button button-quiet" type="button" data-action="available">设为空闲</button>
        <button class="button button-quiet" type="button" data-action="maintenance">设为维修</button>
        <button class="button button-danger" type="button" data-action="delete">删除</button>
      </div>`;
      return `<tr data-record-id="${escapeHTML(device.id)}" role="row" tabindex="-1">
        ${tableCell("设备编号", code)}
        ${tableCell("设备名称", `<span class="table-device"><span class="table-device-copy"><strong>${escapeHTML(device.name)}</strong>${model}</span>${thumb}</span>`)}
        ${tableCell("实验室", escapeHTML(device.room))}
        ${tableCell("设备类型", escapeHTML(device.type))}
        ${tableCell("状态", statusMarkup(device.status))}
        ${tableCell("操作", actions)}
      </tr>`;
    }).join("") || emptyTable("暂无设备。");
    replaceWorkList(equipmentTable, markup, elementById("equipmentHeading"));
  } catch (error) {
    if (version === loadVersion && error.status !== 401) {
      equipmentRetry.hidden = false;
      equipmentResult.textContent = equipmentLoaded ? "刷新失败，正在显示上次加载的设备。" : error.message;
      if (!equipmentLoaded) replaceWorkList(equipmentTable, emptyTable("设备加载失败。"), equipmentResult);
    }
  } finally {
    if (version === loadVersion) {
      equipmentTable.removeAttribute("aria-busy");
      equipmentRetry.disabled = false;
    }
  }
}

const deviceFields = [
  ["name", elementById("newDeviceName")], ["model", elementById("newDeviceModel")],
  ["room", elementById("newDeviceRoom")],
  ["type", elementById("newDeviceType")], ["description", elementById("newDeviceDesc")]
];
const requiredDeviceFields = deviceFields.filter(([key]) => key !== "model");
deviceFields.forEach(([,input]) => input.addEventListener("input", () => {
  markFieldReady(input);
  setFormMessage(deviceFormError, "");
}));
wireDialogDismiss(deviceDialog, "[data-close-device]");

const teacherQrDialog = elementById("teacherQrDialog");
const teacherQrImage = elementById("teacherQrImage");
const teacherQrName = elementById("teacherQrName");
const teacherQrCode = elementById("teacherQrCode");
const teacherQrDetail = elementById("teacherQrDetail");
wireDialogDismiss(teacherQrDialog, "[data-close-qr]");

function openTeacherQr(device, opener) {
  const qrUrl = `/api/devices/${encodeURIComponent(device.id)}/qr.svg`;
  teacherQrName.textContent = device.name;
  teacherQrCode.textContent = device.code || `设备 ID ${device.id}`;
  teacherQrImage.src = qrUrl;
  teacherQrImage.alt = `${device.name}的预约二维码`;
  teacherQrDetail.href = `device.html?device=${encodeURIComponent(device.id)}`;
  openWorkDialog(teacherQrDialog, {
    focus: teacherQrDialog.querySelector("[data-close-qr]"),
    fallback: opener || elementById("equipmentHeading")
  });
}

const deviceImageInput = elementById("deviceImageInput");
const deviceImagePreview = elementById("deviceImagePreview");
const deviceImageThumb = elementById("deviceImageThumb");
const deviceImageClear = elementById("deviceImageClear");
let pendingDeviceImage = null;
let pendingImageRemoved = false;

function setDeviceImagePreview(url) {
  deviceImagePreview.hidden = !url;
  deviceImageClear.hidden = !url;
  if (url) deviceImageThumb.src = url;
  else deviceImageThumb.removeAttribute("src");
}

deviceImageInput.addEventListener("change", () => {
  const file = deviceImageInput.files[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    setFormMessage(deviceFormError, "设备图片仅支持 JPG、PNG、WebP。", deviceImageInput);
    deviceImageInput.value = "";
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    setFormMessage(deviceFormError, "设备图片不能超过 2 MB。", deviceImageInput);
    deviceImageInput.value = "";
    return;
  }
  pendingDeviceImage = file;
  pendingImageRemoved = false;
  setFormMessage(deviceFormError, "");
  setDeviceImagePreview(URL.createObjectURL(file));
});
deviceImageClear.addEventListener("click", () => {
  pendingDeviceImage = null;
  pendingImageRemoved = true;
  deviceImageInput.value = "";
  setDeviceImagePreview(null);
});

function openDeviceForm(device) {
  if (deviceDialog.open) return;
  deviceForm.reset();
  deviceFields.forEach(([key, field]) => {
    field.value = device?.[key] || "";
    markFieldReady(field);
  });
  elementById("editingDeviceId").value = device?.id || "";
  elementById("deviceFormTitle").textContent = device ? `编辑设备 · ${device.name}` : "新增设备";
  saveButton.innerHTML = workIcon("check") + (device ? "保存修改" : "保存设备");
  setFormMessage(deviceFormError, "");
  pendingDeviceImage = null;
  pendingImageRemoved = false;
  deviceImageInput.value = "";
  setDeviceImagePreview(device?.imageUrl || null);
  openWorkDialog(deviceDialog, { focus: deviceFields[0][1], fallback: elementById("addDeviceTrigger") });
}

function toggleAddDevice() {
  openDeviceForm(null);
}

async function uploadDeviceImage(deviceId) {
  if (pendingDeviceImage) {
    const data = await fileToDataURL(pendingDeviceImage);
    await api(`/devices/${encodeURIComponent(deviceId)}/image`, {
      method: "POST",
      body: { data, name: pendingDeviceImage.name }
    });
    return true;
  }
  if (pendingImageRemoved) {
    await api(`/devices/${encodeURIComponent(deviceId)}/image`, { method: "DELETE" });
    return true;
  }
  return false;
}

deviceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saveButton.disabled || deviceDialog.classList.contains("is-closing")) return;
  const missing = requiredDeviceFields.find(([, field]) => !field.value.trim());
  if (missing) {
    setFormMessage(deviceFormError, "请完整填写设备名称、实验室、类型和描述。", missing[1]);
    return;
  }
  setFormMessage(deviceFormError, "");
  const editingId = elementById("editingDeviceId").value;
  const values = Object.fromEntries(deviceFields.map(([key, field]) => [key, field.value.trim()]));
  const restore = actionBusy(saveButton, "正在保存设备…");
  deviceDialog.setAttribute("aria-busy", "true");
  try {
    const data = await api(editingId ? `/devices/${encodeURIComponent(editingId)}` : "/devices", {
      method: editingId ? "PATCH" : "POST", body: editingId ? values : { ...values, status: "available" }
    });
    let imageChanged = false;
    try {
      imageChanged = await uploadDeviceImage(data.device.id);
    } catch (error) {
      if (error.status !== 401) {
        setFormMessage(deviceFormError, `设备资料已保存，但图片上传失败：${error.message}`);
        await renderTeacherData({ fresh: true });
        return;
      }
      throw error;
    }
    await closeWorkDialog(deviceDialog, "saved");
    workToast(editingId
      ? `设备信息已更新${imageChanged ? "，图片已同步" : ""}。`
      : "设备已添加。");
    await renderTeacherData({ fresh: true });
    markWorkRecord(equipmentTable, data.device.id);
  } catch (error) {
    if (error.status !== 401) setFormMessage(deviceFormError, error.message);
  } finally {
    deviceDialog.removeAttribute("aria-busy");
    restore();
  }
});

async function handleEquipmentAction(id, action, button) {
  const device = deviceCache.find((item) => String(item.id) === id);
  if (!device || busyRecords.has("device:" + id)) return;
  if (action === "edit") {
    openDeviceForm(device);
    return;
  }
  if (action === "qr") {
    openTeacherQr(device, button);
    return;
  }
  const deleting = action === "delete";
  if (deleting && !await confirmAction(`确定删除设备「${device.name}」吗？该操作不可恢复。`, {
    title: "删除设备", label: "确认删除", destructive: true
  })) return;
  await performTeacherAction(button, {
    key: "device:" + id, id, container: equipmentTable,
    path: `/devices/${encodeURIComponent(id)}`, method: deleting ? "DELETE" : "PATCH",
    body: deleting ? undefined : { status: action },
    pending: deleting ? "正在删除…" : "正在更新…",
    result: deleting ? "设备已删除。" : "设备状态已更新。"
  });
}
equipmentTable.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (button) handleEquipmentAction(button.closest("[data-record-id]").dataset.recordId, button.dataset.action, button);
});

function showTeacherPage(id, trigger) {
  const target = elementById(id);
  const changed = id !== activeTeacherPage;
  activeTeacherPage = id;
  document.querySelectorAll(".work-section").forEach((section) => { section.hidden = section !== target; });
  teacherNav.querySelectorAll("button[data-section]").forEach((button) => {
    if (button.dataset.section === id) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (changed) {
    replayWorkMotion(target, "enter-section");
    if (!teacherNav.contains(trigger)) target.querySelector("h1").focus();
    if (id === "overview") replayWorkMotion(target, "chart-entry");
  }
  if (id === "bookings") moveRailIndicator(bookingFilters);
  return renderTeacherData();
}

(async function initTeacher() {
  setupRailIndicator(bookingFilters);
  try {
    const me = await getCurrentUser(["teacher", "admin"]);
    if (!me) return;
    elementById("teacherName").textContent = me.user.displayName;
    elementById("teacherRoleLabel").textContent = me.user.role === "admin" ? "系统管理员" : "实验室管理员";
    setupAccountMenu(me.user);
    setupNotifications();
    await renderTeacherData();
    const refresh = () => { if (!document.hidden) renderTeacherData(); };
    setInterval(refresh, 60000);
    addEventListener("focus", refresh);
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  }
})();
