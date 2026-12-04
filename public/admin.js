const userTable = elementById("userTable");
const userResult = elementById("userResult");
const userRetry = elementById("userRetry");
const userSearch = elementById("userSearch");
const roleFilter = elementById("roleFilter");
const statusFilter = elementById("statusFilter");
const userDialog = elementById("userDialog");
const userForm = elementById("userForm");
const userFormError = elementById("userFormError");
const userSaveButton = elementById("userSaveButton");
const activeField = elementById("activeField");

const roleLabels = { student: "学生", teacher: "教师", admin: "系统管理员" };
let userCache = [];
let currentAdmin = null;

function renderUserStats() {
  elementById("totalUsers").textContent = userCache.length;
  elementById("activeUsers").textContent = userCache.filter((user) => user.active).length;
  elementById("studentUsers").textContent = userCache.filter((user) => user.role === "student").length;
  elementById("adminUsers").textContent = userCache.filter((user) => user.role === "admin" && user.active).length;
}

function filteredUsers() {
  const query = userSearch.value.trim().toLowerCase();
  return userCache.filter((user) => {
    const matchesQuery = !query || [user.username, user.displayName, user.email]
      .some((value) => String(value || "").toLowerCase().includes(query));
    const matchesRole = roleFilter.value === "all" || user.role === roleFilter.value;
    const matchesStatus = statusFilter.value === "all"
      || (statusFilter.value === "active" ? user.active : !user.active);
    return matchesQuery && matchesRole && matchesStatus;
  });
}

function renderUsers() {
  const users = filteredUsers();
  userResult.textContent = `显示 ${users.length} / ${userCache.length} 个账号`;
  if (!users.length) {
    userTable.innerHTML = '<tr><td colspan="5"><p class="empty-state">没有符合当前条件的账号。</p></td></tr>';
    return;
  }
  userTable.innerHTML = users.map((user) => {
    const isCurrent = currentAdmin && Number(user.id) === Number(currentAdmin.id);
    return `<tr data-record-id="${user.id}">
      <td><div class="admin-user-cell"><span class="account-avatar" aria-hidden="true">${escapeHTML(Array.from(user.displayName || user.username)[0] || "L")}</span><span><strong>${escapeHTML(user.displayName)}</strong><small>@${escapeHTML(user.username)}${isCurrent ? " · 当前账号" : ""}</small></span></div></td>
      <td><span class="admin-role-badge" data-role="${escapeHTML(user.role)}">${escapeHTML(roleLabels[user.role] || user.role)}</span></td>
      <td>${user.email ? escapeHTML(user.email) : '<span class="field-note">未填写</span>'}</td>
      <td><span class="admin-status ${user.active ? "is-active" : "is-disabled"}">${user.active ? "已启用" : "已停用"}</span></td>
      <td><div class="admin-row-actions"><button class="button button-quiet" type="button" data-action="edit" data-user-id="${user.id}">编辑</button><button class="button button-outline" type="button" data-action="toggle" data-user-id="${user.id}" ${isCurrent ? "disabled title=\"不能停用当前登录账号\"" : ""}>${user.active ? "停用" : "启用"}</button></div></td>
    </tr>`;
  }).join("");
}

async function loadUsers() {
  userResult.textContent = "正在读取账号…";
  userRetry.hidden = true;
  try {
    const result = await api("/users?pageSize=100");
    userCache = result.items || [];
    renderUserStats();
    renderUsers();
  } catch (error) {
    userResult.textContent = error.message;
    userRetry.hidden = false;
  }
}

function resetUserForm() {
  userForm.reset();
  elementById("editingUserId").value = "";
  elementById("userUsername").disabled = false;
  elementById("userRole").disabled = false;
  elementById("userActive").disabled = false;
  elementById("userPassword").required = true;
  elementById("userPassword").placeholder = "至少 8 位";
  elementById("userDialogTitle").textContent = "新增账号";
  elementById("userFormHint").textContent = "新账号创建后立即启用。";
  activeField.hidden = true;
  userSaveButton.textContent = "创建账号";
  userFormError.hidden = true;
}

function openCreateUser() {
  resetUserForm();
  openWorkDialog(userDialog, { focus: elementById("userUsername"), fallback: elementById("addUserButton") });
}

function openEditUser(user) {
  resetUserForm();
  const isCurrent = currentAdmin && Number(user.id) === Number(currentAdmin.id);
  elementById("editingUserId").value = user.id;
  elementById("userUsername").value = user.username;
  elementById("userUsername").disabled = true;
  elementById("userDisplayName").value = user.displayName;
  elementById("userEmail").value = user.email || "";
  elementById("userRole").value = user.role;
  elementById("userRole").disabled = isCurrent;
  elementById("userPassword").required = false;
  elementById("userPassword").placeholder = "留空表示不修改";
  elementById("userActive").checked = user.active;
  elementById("userActive").disabled = isCurrent;
  elementById("userDialogTitle").textContent = `编辑账号 · ${user.username}`;
  elementById("userFormHint").textContent = isCurrent
    ? "当前登录账号不能在这里更改角色或停用；填写新密码会要求重新登录。"
    : "只有填写新密码时才会重置密码；重置后该用户其他登录会话将失效。";
  activeField.hidden = false;
  userSaveButton.textContent = "保存修改";
  openWorkDialog(userDialog, { focus: elementById("userDisplayName"), fallback: elementById("addUserButton") });
}

function showUserFormError(message, field) {
  userFormError.textContent = message;
  userFormError.hidden = false;
  field?.focus();
}

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = elementById("editingUserId").value;
  const username = elementById("userUsername").value.trim();
  const displayName = elementById("userDisplayName").value.trim();
  const email = elementById("userEmail").value.trim();
  const password = elementById("userPassword").value;
  if (!id && !/^[A-Za-z0-9._-]{3,40}$/.test(username)) {
    showUserFormError("用户名需为 3–40 位，只能包含字母、数字、点、下划线和短横线。", elementById("userUsername"));
    return;
  }
  if (!displayName) {
    showUserFormError("请输入姓名。", elementById("userDisplayName"));
    return;
  }
  if ((!id || password) && password.length < 8) {
    showUserFormError("密码至少需要 8 位。", elementById("userPassword"));
    return;
  }
  const body = {
    displayName,
    email: email || null,
    role: elementById("userRole").value
  };
  if (!id) {
    body.username = username;
    body.password = password;
  } else {
    body.active = elementById("userActive").checked;
    if (password) body.password = password;
  }
  userFormError.hidden = true;
  const restore = actionBusy(userSaveButton, id ? "正在保存…" : "正在创建…");
  try {
    await api(id ? `/users/${id}` : "/users", { method: id ? "PATCH" : "POST", body });
    await closeWorkDialog(userDialog);
    workToast(id ? "账号资料已更新" : "账号已创建");
    await loadUsers();
  } catch (error) {
    showUserFormError(error.message);
  } finally {
    restore();
  }
});

userTable.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const user = userCache.find((item) => Number(item.id) === Number(button.dataset.userId));
  if (!user) return;
  if (button.dataset.action === "edit") {
    openEditUser(user);
    return;
  }
  if (button.dataset.action === "toggle") {
    const verb = user.active ? "停用" : "启用";
    if (!confirm(`${verb}账号“${user.displayName}（${user.username}）”？`)) return;
    const restore = actionBusy(button, `${verb}中…`);
    try {
      await api(`/users/${user.id}`, { method: "PATCH", body: { active: !user.active } });
      workToast(`账号已${verb}`);
      await loadUsers();
    } catch (error) {
      workToast(error.message, "error");
    } finally {
      restore();
    }
  }
});

[userSearch, roleFilter, statusFilter].forEach((control) => {
  control.addEventListener(control === userSearch ? "input" : "change", renderUsers);
});
elementById("addUserButton").addEventListener("click", openCreateUser);
userRetry.addEventListener("click", loadUsers);
wireDialogDismiss(userDialog, "[data-close-user]");

(async function initializeAdmin() {
  try {
    const me = await getCurrentUser(["admin"]);
    if (!me) return;
    currentAdmin = me.user;
    elementById("adminName").textContent = me.user.displayName;
    setupAccountMenu(me.user);
    await loadUsers();
  } catch (error) {
    userResult.textContent = error.message;
    userRetry.hidden = false;
  }
})();
