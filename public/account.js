const accountRoleLabels = {
  student: "学生用户",
  teacher: "实验室管理员",
  admin: "系统管理员"
};

const profileForm = elementById("profileForm");
const profileDisplayName = elementById("profileDisplayName");
const profileEmail = elementById("profileEmail");
const profileError = elementById("profileError");
const profileSave = elementById("profileSave");
const passwordForm = elementById("passwordForm");
const currentPassword = elementById("currentPassword");
const newPassword = elementById("newPassword");
const confirmPassword = elementById("confirmPassword");
const passwordError = elementById("passwordError");
const passwordSave = elementById("passwordSave");
const sessionList = elementById("sessionList");
const sessionResult = elementById("sessionResult");
const revokeOthers = elementById("revokeOthers");
let currentUser = null;
let sessions = [];

[profileDisplayName, profileEmail].forEach((field) => field.addEventListener("input", () => {
  markFieldReady(field);
  setFormMessage(profileError, "");
}));
[currentPassword, newPassword, confirmPassword].forEach((field) => field.addEventListener("input", () => {
  markFieldReady(field);
  setFormMessage(passwordError, "");
}));

function paintAccount(user) {
  currentUser = user;
  const name = user.displayName || user.username;
  elementById("accountDisplayName").textContent = name;
  elementById("accountUsername").textContent = `@${user.username}`;
  elementById("accountRole").textContent = accountRoleLabels[user.role] || "用户";
  elementById("accountAvatar").textContent = Array.from(name.trim())[0]?.toUpperCase() || "L";
  profileDisplayName.value = user.displayName || "";
  profileEmail.value = user.email || "";
  elementById("profileUsername").value = user.username;
  setupAccountMenu(user);
}

function renderSessions() {
  const markup = sessions.map((session) => `
    <article class="session-card${session.current ? " is-current" : ""}" data-record-id="${escapeHTML(session.id)}" tabindex="-1">
      <div class="session-main">
        <strong>设备 ${escapeHTML(session.id)}${session.current ? '<span class="session-badge">当前设备</span>' : ""}</strong>
        <p>最近活动：${escapeHTML(formatShortTime(session.lastSeenAt))} · 登录于 ${escapeHTML(formatShortTime(session.createdAt))}</p>
        <p>空闲 ${escapeHTML(formatShortTime(session.expiresAt))} 后自动退出</p>
      </div>
      <div class="session-actions">
        ${session.current
          ? '<span class="field-note">当前设备</span>'
          : '<button class="button button-quiet" type="button" data-action="revoke">下线此设备</button>'}
      </div>
    </article>`).join("") || '<p class="empty-state">没有其他登录设备。</p>';
  refreshAnimatedRecords(sessionList, markup, elementById("sessionHeading"));
  const others = sessions.filter((session) => !session.current).length;
  revokeOthers.disabled = others === 0;
  sessionResult.textContent = others ? `还有 ${others} 台其他设备保持登录。` : "只有当前设备保持登录。";
}

async function loadSessions() {
  sessionList.setAttribute("aria-busy", "true");
  try {
    const data = await api("/me/sessions");
    sessions = data.items;
    renderSessions();
  } catch (error) {
    if (error.status !== 401) {
      replaceWorkList(sessionList, `<p class="empty-state">${escapeHTML(error.message)}</p>`, elementById("sessionHeading"));
    }
  } finally {
    sessionList.removeAttribute("aria-busy");
  }
}

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (profileSave.disabled) return;
  const displayName = profileDisplayName.value.trim();
  const email = profileEmail.value.trim();
  if (!displayName) {
    setFormMessage(profileError, "姓名不能为空。", profileDisplayName);
    return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFormMessage(profileError, "邮箱格式不正确。", profileEmail);
    return;
  }
  setFormMessage(profileError, "");
  const restore = actionBusy(profileSave, "正在保存…");
  try {
    const data = await api("/me", {
      method: "PATCH",
      body: { displayName, email: email || null }
    });
    paintAccount(data.user);
    workToast("资料已更新。");
  } catch (error) {
    if (error.status !== 401) setFormMessage(profileError, error.message);
  } finally {
    restore();
  }
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (passwordSave.disabled) return;
  const current = currentPassword.value;
  const next = newPassword.value;
  if (!current) {
    setFormMessage(passwordError, "请输入当前密码。", currentPassword);
    return;
  }
  if (next.length < 8) {
    setFormMessage(passwordError, "新密码至少 8 位。", newPassword);
    return;
  }
  if (next !== confirmPassword.value) {
    setFormMessage(passwordError, "两次输入的新密码不一致。", confirmPassword);
    return;
  }
  setFormMessage(passwordError, "");
  const restore = actionBusy(passwordSave, "正在更新…");
  try {
    const data = await api("/me/password", {
      method: "POST",
      body: { currentPassword: current, newPassword: next }
    });
    passwordForm.reset();
    workToast(data.revokedSessions > 0
      ? `密码已更新，${data.revokedSessions} 台其他设备已下线。`
      : "密码已更新。");
    await loadSessions();
  } catch (error) {
    if (error.status !== 401) setFormMessage(passwordError, error.message, currentPassword);
  } finally {
    restore();
  }
});

sessionList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action=revoke]");
  if (!button) return;
  const id = button.closest("[data-record-id]").dataset.recordId;
  if (!await confirmAction(`确定下线设备 ${id} 吗？该设备需要重新登录。`, {
    title: "下线登录设备", label: "确认下线", destructive: true
  })) return;
  const restore = actionBusy(button, "正在下线…");
  try {
    await api(`/me/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    workToast("该设备已下线。");
    await loadSessions();
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  } finally {
    restore();
  }
});

revokeOthers.addEventListener("click", async () => {
  if (revokeOthers.disabled) return;
  if (!await confirmAction("确定下线除当前设备外的所有登录吗？", {
    title: "下线其他设备", label: "确认下线", destructive: true
  })) return;
  const restore = actionBusy(revokeOthers, "正在下线…");
  try {
    const data = await api("/me/sessions/revoke-others", { method: "POST" });
    workToast(data.revoked ? `已下线 ${data.revoked} 台设备。` : "没有需要下线的设备。");
    await loadSessions();
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  } finally {
    restore();
  }
});

(async function initializeAccountPage() {
  try {
    const me = await getCurrentUser(["student", "teacher", "admin"]);
    if (!me) return;
    const destination = roleHome(me.user.role);
    elementById("accountBrand").href = destination;
    elementById("backToWorkspace").href = destination;
    paintAccount(me.user);
    elementById("workMain").hidden = false;
    elementById("accountHeading").focus({ preventScroll: true });
    await loadSessions();
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  }
})();
