# LabFlow 工作台与公开设备页改版

改版覆盖学生工作台、教师工作台和公开设备页。新版使用同一套暖白、酒红和深梅色体系，将设备所在位置、可操作状态和下一步区分清楚。首页 Showcase、登录页和角色权限沿用既有实现。使用 `frontend-experience-lab` 的审计、交互、响应式和运行验收流程，优先从 React Bits Pro 的公开组件与 Application UI 实例选型。

## React Bits Pro 参考与落地

| 位置 | 实际参考 | 借鉴点与 LabFlow 实施 |
| --- | --- | --- |
| 学生设备目录、教师预约队列、通知 | [Animated List](https://pro.reactbits.dev/docs/components/animated-list) | 参照卡片分批出现和列表位置连续。设备、预约和通知以服务端记录 ID 更新，已有结果在筛选后平移到新位置，前六条新结果以 34ms 间隔入场，通知间隔 22ms。真实刷新保留不变的条目节点和操作位置。 |
| 学生工作台导航、教师预约筛选 | [Parallax Pills](https://pro.reactbits.dev/docs/components/parallax-pills) | 参考胶囊轮廓和节奏。页签及筛选的高亮层根据选择的位置和宽度滑动，约 240ms。键盘可见焦点，手机触控操作同样更新状态。 |
| 学生编号查询、教师新增/编辑、审核与取消确认 | [Modal Cards](https://pro.reactbits.dev/docs/components/modal-cards) 与 [App Dialog](https://pro.reactbits.dev/docs/app-ui/app-dialog) | 参考触发位置与弹层之间的缩放过渡，改为原生 dialog。对话框从触发控件方向轻微位移缩放进入，250ms 入场、170ms 退出。保存错误留在弹窗，拒绝原因与确认合在同一窗口，Esc 退出并恢复焦点。 |
| 教师侧栏、总览首屏 | [App Shell 1](https://pro.reactbits.dev/docs/app-ui/app-shell/app-shell-1) 与 [Dashboard](https://pro.reactbits.dev/docs/app-ui/dashboard) | 借鉴侧栏、上下文、关键指标与工作队列的层级。待审核统计卡直接打开待审核筛选，维修卡和设备卡跳到实际工作区。手机将侧栏转为顶部四项导航。 |
| 教师审核和设备管理 | [Data Table 7](https://pro.reactbits.dev/docs/app-ui/data-table) | 参考加载占位、空、失败三种表格状态。加载骨架最多扫过两次，失败显示真实结果或上次已取到的数据并提供重试。桌面保持表头，窄屏同行转为带字段名的卡片。审批或设备状态真实变更后，高亮对应记录约 660ms。 |
| 教师近七天统计 | [Simple Graph](https://pro.reactbits.dev/docs/components/simple-graph) | 借鉴曲线描绘、虚线网格、渐隐底色与数据点。使用七天实际预约量生成折线，按真实数值放置每个点，曲线约 660ms 描出，预约分布条按实际比例伸展。初始化或回到总览时播放，后台轮询数值不变时保持静止。 |
| 公开设备身份核对 | [Pipeline](https://pro.reactbits.dev/docs/components/pipeline) | 借鉴节点和连线表达进度。设备接口返回后标记「核对设备」，点击预约并等待真实身份接口时高亮「学生身份」，连线约 380ms 划过。游客转登录，学生才到同一设备时段，教师/管理员在原处看到提示，维修设备禁用预约。 |
| 公开设备标识图 | [Glowing Wave](https://pro.reactbits.dev/docs/components/glowing-wave) | 参考用低亮度波形做界面层次。自行绘制仪器信号示意，设备数据加载完成后沿路径描绘一次，约 720ms。设备状态和地点文字在独立区域。 |

对照 [React Bits Pro 许可与安装说明](https://pro.reactbits.dev/license) 后，用本项目的 HTML、CSS、原生 dialog 和 Web Animations API 实现上述行为。直接复用的外部资源是 [Lucide 0.468.0](https://github.com/lucide-icons/lucide/tree/0.468.0/icons) 的本地图标，以及 [Bootstrap 5.3.8 Border Spinner](https://getbootstrap.com/docs/5.3/components/spinners/#border-spinner) 的缩小版 CSS。Bootstrap 旋转反馈与真实请求绑定；项目没有新增运行时 npm 依赖或第三方请求。第三方许可随包见 `WORKSPACE-THIRD-PARTY.md`。

## 三条操作链

- 学生。设备卡直接显示类型、地点、状态和 LF 编号。手机先呈现搜索和卡片，需要时展开其他筛选。打开设备后独立选择日期、开始时刻与结束时刻，可通过快捷时长改结束时间。时段检查请求中的等待、冲突、结果各有文字，提交成功后切换到预约记录，并高亮刚提交的一条。报修折叠项保留照片选择、校验、提交、进度和原图。
- 教师。总览先看真实待办。点击待审核卡后可切换全部、待审核和已处理，确认后申请在对应状态更新。报修保留开始和完成动作，设备保留新建、编辑、切维修状态和删除，同时提供该设备的真实二维码链接。
- 公开设备。扫码打开后先看设备、实验室、编号、维修状态及预约按钮。预约编号可复制，二维码预览按需请求，手输编号仍支持大小写与前后空格。预览中的波形仅作装饰。登录成功后按现有身份和设备 ID 回跳。

减少动效模式下，连线、曲线、转圈、位移和弹窗缩放关闭，加载和结果文字仍显示。弹窗使用本机原生 dialog 焦点约束，查找输入支持中文组合事件，状态信息使用文本和 aria-live。

## 文件清单

| 文件 | 核心变更 |
| --- | --- |
| `public/student.html`、`public/student.js` | 学生目录、预约和报修视图；LF / 数字编号对话框；时段、请求和结果状态。 |
| `public/teacher.html`、`public/teacher.js` | 教师总览、审批筛选、响应式业务表格与设备编辑；统计曲线和关键任务反馈。 |
| `public/device.html`、`public/device.js` | 公开查询与设备详情；真实二维码预览；预约入口和身份进度。 |
| `public/app.css`、`public/ui.js` | 三页共享样式、移动适配、列表位移、模态对话框、通知和等待组件。 |
| `public/assets/workspace-icons.svg` | Lucide 图标的本地 sprite。 |
| `docs/WORKSPACE-THIRD-PARTY.md`、`docs/WORKSPACE-EXPERIENCE.md` | 第三方许可证、参考选型和验收记录。 |

## 验收记录

- Node.js v24.16.0。运行 `npm test`，15 项通过、0 失败（含父容器）。学生、教师、公开设备和共享 JavaScript 均通过 `node --check`。
- 无头 Microsoft Edge 158.0.4370.45 使用数据库副本。学生、教师、公开设备三页各在 320、390、768、1440 CSS px 检查横向溢出，额外检查教师 320 px 设备管理。手机截图来自浏览器设备模拟。
- 使用实际后端完成设备 ID 与 LF 查询、真实二维码 SVG、游客预约登录回跳、选择时段和提交预约、取消、带照片报修、教师通过与拒绝并写入原因、维修开始与完成、设备新增/编辑/状态/删除、公开页维修禁用和教师身份限制、通知读取。用浏览器组合事件检查学生目录输入法；以 Escape 检查编号与设备编辑弹窗关闭和焦点。
- 浏览器观测到列表入场、动效轨道、弹窗进入/退出、真实等待转圈、记录高亮、条形汇总和折线绘制、通知面板、公开页波形及身份核对连接线。减少动效模式下三页都未记录到动画，验收脚本未观察到页面 JavaScript 异常。
- 测试数据库副本仅为验收补充了近七天预约记录，图表和截图由真实 API 渲染。未对实际发布数据库做业务写入。公开部署域名和真实手机相机扫码未验，iOS Safari 真机未测。
- 对照源版本逐文件校验。既有文件仅改上述 8 个前端 HTML、CSS、JS。后端、API、SQLite 数据、登录回跳逻辑和原 Showcase 的哈希一致。
