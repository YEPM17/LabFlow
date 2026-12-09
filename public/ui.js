const reducedWorkMotion = matchMedia("(prefers-reduced-motion: reduce)");
const workIcons = new Set([
  "activity", "arrow-down", "arrow-left", "arrow-right", "bell", "calendar-days", "check",
  "chevron-down", "circle-alert", "clipboard-list", "clock-3", "copy", "flask-conical",
  "hash", "layout-dashboard", "log-out", "map-pin", "microscope", "monitor", "plus",
  "qr-code", "search", "settings-2", "wrench", "x", "zap"
]);
const statusNames = new Set([
  "available", "reserved", "maintenance", "pending", "approved", "checked_in", "rejected",
  "cancelled", "no_show", "processing", "completed"
]);

const elementById = (id) => document.getElementById(id);

reducedWorkMotion.addEventListener("change", () => {
  if (reducedWorkMotion.matches) {
    document.querySelectorAll("[data-record-id]").forEach((node) => node.workLayoutAnimation?.cancel());
  }
});

function workIcon(name, extraClass = "") {
  if (!workIcons.has(name)) return "";
  return `<svg class="glyph ${extraClass}" aria-hidden="true" focusable="false"><use href="assets/workspace-icons.svg#${name}"></use></svg>`;
}

function setupAccountMenu(user, mountId = "accountMenuMount") {
  const mount = elementById(mountId);
  if (!mount || !user) return;
  const roleLabels = { student: "学生用户", teacher: "实验室管理员", admin: "系统管理员" };
  const displayName = user.displayName || user.username || "LabFlow 用户";
  const initial = Array.from(displayName.trim())[0]?.toUpperCase() || "L";
  const panelId = `${mountId}Panel`;

  mount.className = "account-menu";
  mount.innerHTML = `
    <button class="account-trigger" type="button" aria-expanded="false" aria-controls="${panelId}" aria-haspopup="true">
      <span class="account-avatar" aria-hidden="true">${escapeHTML(initial)}</span>
      <span class="account-trigger-copy"><strong>${escapeHTML(displayName)}</strong><small>${escapeHTML(roleLabels[user.role] || "用户")}</small></span>
    </button>
    <div class="account-panel" id="${panelId}" hidden>
      <a class="account-summary account-summary-link" href="account.html" aria-label="打开账号设置">
        <span class="account-avatar account-avatar-large" aria-hidden="true">${escapeHTML(initial)}</span>
        <div><strong>${escapeHTML(displayName)}</strong><span>@${escapeHTML(user.username || "labflow")}</span><em>${escapeHTML(roleLabels[user.role] || "用户")}</em></div>
        <span class="account-summary-hint">账号设置 ${workIcon("arrow-right")}</span>
      </a>
      <dl class="account-meta">
        <div><dt>版本</dt><dd>LabFlow 1.5.1 Workspace</dd></div>
        <div><dt>团队</dt><dd>LabFlow Team</dd></div>
      </dl>
      <a class="account-action account-about" href="about.html">
        <svg class="glyph" aria-hidden="true" focusable="false"><use href="assets/workspace-icons.svg#flask-conical"></use></svg>
        <span><strong>关于 LabFlow</strong><small>打开登录后的项目信息页</small></span>
      </a>
      <button class="account-action account-logout" type="button">
        <svg class="glyph" aria-hidden="true" focusable="false"><use href="assets/workspace-icons.svg#log-out"></use></svg>
        <span><strong>退出登录</strong><small>安全结束当前会话</small></span>
      </button>
    </div>`;

  const trigger = mount.querySelector(".account-trigger");
  const panel = mount.querySelector(".account-panel");
  const setOpen = (open, restoreFocus = false) => {
    trigger.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
    mount.classList.toggle("is-open", open);
    if (restoreFocus) trigger.focus();
  };

  trigger.addEventListener("click", () => setOpen(panel.hidden));
  mount.querySelector(".account-logout").addEventListener("click", async () => {
    setOpen(false);
    await logout();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!panel.hidden && !mount.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) setOpen(false, true);
  });
}

function deviceArtwork(type) {
  if (/电源/.test(type)) return { kind: "power", icon: "zap" };
  if (/信号/.test(type)) return { kind: "signal", icon: "activity" };
  if (/焊接|工具/.test(type)) return { kind: "tool", icon: "wrench" };
  return { kind: "instrument", icon: "monitor" };
}

function statusClass(status) {
  return statusNames.has(status) ? status : "unknown";
}

function statusMarkup(status) {
  return `<span class="status ${statusClass(status)}">${escapeHTML(getStatusText(status) || "状态未知")}</span>`;
}

function replayWorkMotion(node, className) {
  if (!node || reducedWorkMotion.matches) return;
  if (node.classList.contains(className)) {
    node.classList.remove(className);
    void node.offsetWidth;
  }
  node.classList.add(className);
}

function markWorkRecord(container, id, focus = false) {
  const record = Array.from(container.querySelectorAll("[data-record-id]"))
    .find((item) => item.dataset.recordId === String(id));
  replayWorkMotion(record, "changed-item");
  if (focus && record) record.focus();
  return Boolean(record);
}

function moveRailIndicator(rail) {
  const button = rail.querySelector("button[aria-current=page], button[aria-pressed=true]");
  if (!button || !button.offsetWidth) return;
  rail.style.setProperty("--rail-width", `${button.offsetWidth}px`);
  rail.style.setProperty("--rail-x", `${button.offsetLeft}px`);
  if (!rail.classList.contains("indicator-ready")) {
    rail.classList.add("indicator-ready");
    requestAnimationFrame(() => rail.classList.add("indicator-animate"));
  }
}

function setupRailIndicator(rail) {
  if (!rail) return;
  const measure = () => moveRailIndicator(rail);
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(rail);
  rail.querySelectorAll("button").forEach((button) => observer.observe(button));
}

function actionBusy(button, label) {
  const content = Array.from(button.childNodes);
  const wasDisabled = button.disabled;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  const spinner = document.createElement("span");
  spinner.className = "spinner-border";
  spinner.setAttribute("aria-hidden", "true");
  button.replaceChildren(spinner, document.createTextNode(label));
  return () => {
    button.replaceChildren(...content);
    button.disabled = wasDisabled;
    button.removeAttribute("aria-busy");
  };
}

function setFormMessage(region, message, field) {
  region.hidden = !message;
  region.textContent = message;
  if (field) {
    field.setAttribute("aria-invalid", "true");
    field.focus();
  }
}

function markFieldReady(field) {
  field.removeAttribute("aria-invalid");
}

function photoMarkup(photos) {
  if (!photos.length) return "";
  return `<div class="repair-photo-grid">${photos.map((photo) => `
    <a href="${escapeHTML(photo.url)}" target="_blank" rel="noopener">
      <img src="${escapeHTML(photo.url)}" loading="lazy" alt="故障照片：${escapeHTML(photo.originalName)}">
    </a>`).join("")}</div>`;
}

function replaceWorkList(container, markup, fallbackFocus) {
  if (container.workMarkup === markup) return false;
  const current = document.activeElement;
  const focused = container.contains(current);
  const recordId = focused ? current.closest("[data-record-id]")?.dataset.recordId : undefined;
  const action = focused ? current.dataset.action : undefined;
  container.innerHTML = markup;
  container.workMarkup = markup;
  if (focused) {
    const record = Array.from(container.querySelectorAll("[data-record-id]"))
      .find((item) => item.dataset.recordId === recordId);
    const match = action && Array.from(record?.querySelectorAll("[data-action]") ?? [])
      .find((item) => item.dataset.action === action);
    (match || record || fallbackFocus)?.focus({ preventScroll: true });
  }
  return true;
}

function refreshAnimatedRecords(container, markup, fallbackFocus, { animate = false, stagger = 34 } = {}) {
  if (container.workMarkup === markup) return false;
  const range = document.createRange();
  range.selectNodeContents(container);
  const items = Array.from(range.createContextualFragment(markup).children);
  if (items.some((item) => !item.hasAttribute("data-record-id"))) {
    const changed = replaceWorkList(container, markup, fallbackFocus);
    if (changed && animate) replayWorkMotion(container.firstElementChild, "enter-item");
    return changed;
  }

  const existing = new Map(Array.from(container.children)
    .filter((item) => item.hasAttribute("data-record-id")).map((item) => [item.dataset.recordId, item]));
  const focused = document.activeElement;
  const hadFocus = container.contains(focused);
  const focusKey = hadFocus ? focused.closest("[data-record-id]")?.dataset.recordId : null;
  const focusAction = hadFocus ? focused.dataset.action : null;
  const motion = animate && !reducedWorkMotion.matches;
  const positions = new Map();
  if (motion) {
    Array.from(existing.values()).slice(0, 8).forEach((item) => {
      const bounds = item.getBoundingClientRect();
      if (bounds.bottom > 0 && bounds.top < innerHeight) positions.set(item.dataset.recordId, bounds);
    });
  }
  const rendered = items.map((item, index) => {
    const key = item.dataset.recordId;
    const previous = existing.get(key);
    const serialized = item.outerHTML;
    const next = previous?.workRecordMarkup === serialized ? previous : item;
    next.workRecordMarkup = serialized;
    if (container.children[index] !== next) container.insertBefore(next, container.children[index] ?? null);
    return next;
  });
  while (container.children.length > rendered.length) container.lastElementChild.remove();
  container.workMarkup = markup;

  if (hadFocus && document.activeElement !== focused) {
    const record = rendered.find((item) => item.dataset.recordId === focusKey);
    const match = focusAction && Array.from(record?.querySelectorAll("[data-action]") ?? [])
      .find((item) => item.dataset.action === focusAction);
    (match || record || fallbackFocus)?.focus({ preventScroll: true });
  }
  if (motion) {
    rendered.slice(0, 6).forEach((item, index) => {
      const key = item.dataset.recordId;
      if (!existing.has(key)) {
        item.style.setProperty("--item-delay", `${index * stagger}ms`);
        item.classList.add("enter-item");
        item.addEventListener("animationend", (event) => {
          if (event.target === item && event.animationName === "item-enter") {
            item.classList.remove("enter-item");
          }
        }, { once: true });
        return;
      }
      const before = positions.get(key);
      if (!before) return;
      const after = item.getBoundingClientRect();
      const x = before.left - after.left;
      const y = before.top - after.top;
      if (Math.abs(x) + Math.abs(y) < 2) return;
      item.workLayoutAnimation?.cancel();
      item.workLayoutAnimation = item.animate(
        [{ transform: `translate(${x}px, ${y}px)` }, { transform: "translate(0, 0)" }],
        { duration: 290, easing: "cubic-bezier(.2, .75, .24, 1)" }
      );
    });
  }
  return true;
}

const toastRegion = document.createElement("div");
toastRegion.className = "toast-region";
toastRegion.setAttribute("aria-live", "polite");
toastRegion.setAttribute("aria-relevant", "additions");
document.body.append(toastRegion);

function workToast(message, state = "success") {
  const toast = document.createElement("div");
  toast.className = "app-toast";
  toast.dataset.state = state;
  toast.innerHTML = workIcon(state === "success" ? "check" : "circle-alert");
  toast.append(document.createTextNode(String(message)));
  toastRegion.append(toast);
  while (toastRegion.children.length > 3) toastRegion.firstElementChild.remove();
  setTimeout(() => {
    if (reducedWorkMotion.matches) {
      toast.remove();
      return;
    }
    toast.classList.add("leaving");
    setTimeout(() => toast.remove(), 175);
  }, 4600);
}

function openWorkDialog(dialog, { focus, fallback } = {}) {
  if (dialog.open) return;
  const opener = document.activeElement;
  const from = opener instanceof HTMLElement && opener !== document.body ? opener.getBoundingClientRect() : null;
  dialog.showModal();
  const box = dialog.getBoundingClientRect();
  if (from && box.width && box.height) {
    const anchorX = Math.max(0, Math.min(box.width, from.left + from.width / 2 - box.left));
    const anchorY = Math.max(0, Math.min(box.height, from.top + from.height / 2 - box.top));
    const travelX = Math.max(-24, Math.min(24, (anchorX - box.width / 2) * .21));
    const travelY = Math.max(-27, Math.min(27, (anchorY - box.height / 2) * .21));
    dialog.style.setProperty("--dialog-origin", `${anchorX}px ${anchorY}px`);
    dialog.style.setProperty("--dialog-start-x", `${travelX}px`);
    dialog.style.setProperty("--dialog-start-y", `${travelY}px`);
  } else {
    ["--dialog-origin", "--dialog-start-x", "--dialog-start-y"].forEach((key) => dialog.style.removeProperty(key));
  }
  focus?.focus();
  dialog.addEventListener("close", () => {
    if (opener instanceof HTMLElement && opener.isConnected && !opener.closest("[hidden]") && !opener.disabled) {
      opener.focus({ preventScroll: true });
    } else {
      fallback?.focus({ preventScroll: true });
    }
  }, { once: true });
}

async function closeWorkDialog(dialog, returnValue = "") {
  if (!dialog.open || dialog.classList.contains("is-closing")) return;
  if (!reducedWorkMotion.matches && !document.hidden) {
    await new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timeout);
        dialog.removeEventListener("animationend", onEnd);
        dialog.removeEventListener("animationcancel", onEnd);
        resolve();
      };
      const onEnd = (event) => {
        if (event.target === dialog && event.animationName === "dialog-exit") finish();
      };
      const timeout = setTimeout(finish, 215);
      dialog.addEventListener("animationend", onEnd);
      dialog.addEventListener("animationcancel", onEnd);
      dialog.classList.add("is-closing");
    });
  }
  if (dialog.open) dialog.close(returnValue);
  dialog.classList.remove("is-closing");
}

function wireDialogDismiss(dialog, selector) {
  const dismiss = (event) => {
    event.preventDefault();
    if (dialog.getAttribute("aria-busy") !== "true") closeWorkDialog(dialog, "cancel");
  };
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing) {
      event.stopPropagation();
      dismiss(event);
    }
  });
  dialog.addEventListener("cancel", dismiss);
  dialog.querySelectorAll(selector).forEach((button) => button.addEventListener("click", dismiss));
}

let decisionOpen = false;
function confirmAction(message, { title = "确认操作", label = "确认", reason = false, destructive = false } = {}) {
  if (decisionOpen) return Promise.resolve(null);
  decisionOpen = true;
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "work-dialog";
    dialog.setAttribute("aria-labelledby", "workDecisionTitle");
    dialog.innerHTML = `
      <form class="dialog-content">
        <div class="dialog-heading">
          <h2 id="workDecisionTitle"></h2>
          <button type="button" class="button button-quiet button-icon" data-dismiss aria-label="关闭">${workIcon("x")}</button>
        </div>
        <p id="workDecisionMessage" class="dialog-message"></p>
        ${reason ? '<label>拒绝原因（可选）<textarea rows="3" maxlength="300" placeholder="学生会在预约记录和通知中看到原因"></textarea></label>' : ""}
        <div class="dialog-actions">
          <button type="button" class="button button-outline" data-dismiss data-back>返回</button>
          <button type="submit" class="button ${destructive ? "button-danger" : "button-primary"}" data-confirm></button>
        </div>
      </form>`;
    dialog.setAttribute("aria-describedby", "workDecisionMessage");
    dialog.querySelector("h2").textContent = title;
    dialog.querySelector(".dialog-message").textContent = message;
    dialog.querySelector("[data-confirm]").textContent = label;
    let decision = null;
    wireDialogDismiss(dialog, "[data-dismiss]");
    dialog.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (dialog.classList.contains("is-closing")) return;
      decision = { reason: dialog.querySelector("textarea")?.value.trim() || null };
      closeWorkDialog(dialog, "confirm");
    });
    document.body.append(dialog);
    openWorkDialog(dialog, { focus: reason ? dialog.querySelector("textarea") : dialog.querySelector("[data-back]") });
    dialog.addEventListener("close", () => {
      dialog.remove();
      decisionOpen = false;
      resolve(dialog.returnValue === "confirm" ? decision : null);
    }, { once: true });
  });
}

function setupNotifications(mountId = "notificationMount") {
  const mount = elementById(mountId);
  if (!mount) return;
  const panelId = `${mountId}Panel`;
  mount.innerHTML = `
    <div class="notification-center">
      <button class="notification-toggle" type="button" aria-label="通知" aria-controls="${panelId}" aria-expanded="false">
        ${workIcon("bell")}<span class="notification-badge" aria-hidden="true" hidden>0</span>
      </button>
      <section class="notification-panel" id="${panelId}" aria-label="通知中心" hidden>
        <div class="notification-head">
          <strong>通知</strong>
          <button type="button" class="button button-quiet notification-read-all" disabled>全部已读</button>
        </div>
        <div class="notification-list"><p class="notification-empty">正在加载…</p></div>
      </section>
    </div>`;

  const toggle = mount.querySelector(".notification-toggle");
  const panel = mount.querySelector(".notification-panel");
  const badge = mount.querySelector(".notification-badge");
  const list = mount.querySelector(".notification-list");
  const readAll = mount.querySelector(".notification-read-all");
  let unreadCount = 0;
  let refreshing = false;
  let mutating = false;

  function updateBadge() {
    badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    badge.hidden = unreadCount === 0;
    readAll.disabled = unreadCount === 0 || mutating;
    toggle.setAttribute("aria-label", unreadCount ? `通知，${unreadCount} 条未读` : "通知");
  }

  function renderItems(items) {
    const markup = items.map((item) => `
      <button type="button" class="notification-item ${item.readAt ? "" : "unread"}" data-record-id="${escapeHTML(item.id)}" data-action="read">
        <span class="notification-item-title">${escapeHTML(item.title)}</span>
        <span class="notification-item-body">${escapeHTML(item.body)}</span>
        <span class="notification-item-time">${escapeHTML(formatShortTime(item.createdAt))}</span>
      </button>`).join("") || '<p class="notification-empty">暂无通知</p>';
    refreshAnimatedRecords(list, markup, toggle, { animate: !panel.hidden, stagger: 22 });
  }

  async function refresh() {
    if (refreshing || mutating) return;
    refreshing = true;
    try {
      const data = await api("/notifications?limit=30");
      if (mutating) return;
      unreadCount = data.unreadCount;
      updateBadge();
      renderItems(data.items);
    } catch (error) {
      if (error.status !== 401 && !list.querySelector(".notification-item")) {
        replaceWorkList(list, `<p class="notification-empty">${escapeHTML(error.message)}</p>`, toggle);
      }
    } finally {
      refreshing = false;
    }
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) refresh();
  }

  async function markRead(item) {
    if (mutating) return;
    mutating = true;
    updateBadge();
    const path = item ? `/notifications/${encodeURIComponent(item.dataset.recordId)}/read` : "/notifications/read-all";
    try {
      const data = await api(path, { method: "POST" });
      unreadCount = typeof data?.unreadCount === "number" ? data.unreadCount : unreadCount;
      for (const entry of item ? [item] : list.querySelectorAll(".notification-item.unread")) entry.classList.remove("unread");
      list.workMarkup = undefined;
      if (!item) toggle.focus();
    } catch (error) {
      if (error.status !== 401) workToast(error.message, "error");
    } finally {
      mutating = false;
      updateBadge();
      if (!item) refresh();
    }
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  readAll.addEventListener("click", () => markRead(null));
  list.addEventListener("click", (event) => {
    const item = event.target.closest(".notification-item.unread");
    if (item) markRead(item);
  });
  document.addEventListener("click", (event) => {
    if (!panel.hidden && !mount.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden && mount.contains(document.activeElement)) {
      event.preventDefault();
      setOpen(false);
      toggle.focus();
    }
  });
  window.addEventListener("focus", refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  refresh();
}
