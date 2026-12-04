const aboutRoleLabels = {
  student: "学生用户",
  teacher: "实验室管理员",
  admin: "系统管理员"
};

(async function initializeAboutPage() {
  try {
    const me = await getCurrentUser(["student", "teacher", "admin"]);
    if (!me) return;
    const destination = roleHome(me.user.role);
    elementById("aboutUserName").textContent = me.user.displayName || me.user.username;
    elementById("aboutRole").textContent = aboutRoleLabels[me.user.role] || "用户";
    ["aboutBrand", "returnWorkspaceTop", "returnWorkspace"].forEach((id) => {
      elementById(id).href = destination;
    });
    setupAccountMenu(me.user);
    elementById("workMain").hidden = false;
    elementById("aboutHeading").focus({preventScroll:true});
  } catch (error) {
    if (error.status !== 401) workToast(error.message, "error");
  }
})();
