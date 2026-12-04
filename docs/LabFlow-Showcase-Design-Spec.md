# LabFlow Showcase 改版需求与设计实施规范

> 交付版本：V1.0 / 2026-11-28  
> 受众：Codex 实施代理、项目维护者、验收人员  
> 状态：设计提案（未实施）；本次只增加文档及线框，原业务代码和数据保持不变。  
> 配套文件：[研究与素材来源](LabFlow-Showcase-Research-Sources.md) · [桌面线框](LabFlow-Showcase-Wireframe-Desktop.svg) · [手机线框](LabFlow-Showcase-Wireframe-Mobile.svg) · [交互流程](LabFlow-Showcase-Interaction-Flows.mmd)

## 0. 实施指令与核心决策

**先完成真实任务，再展示项目价值。** 把现有具有校园摄影和酒红色品牌特色的长篇 Showcase，改为既能办事又能讲故事的服务型首页。保留品牌主句“让实验，有序发生。”，不把首页改造成另一个登录工作台，不把它伪装成学校官方系统。

P0：首屏直接输入设备预约编号、浏览真实设备目录、明确学生与教师工作台入口；移动端无需先跳页或寻找隐藏菜单；保持扫码→公开设备页→学生登录→同一设备预约的闭环。P1：更易扫读的五步流程、简洁项目理念、校园摄影和署名。P2：可选一次性轻动效；不得阻塞任务。

本轮确定的设计选择：保留酒红、暖白和湖景，采用桌面分栏、手机任务优先的单列；用真实卡片目录替代首页的逐台浏览舞台与 ticker；以编号查询 GET 跳转替代首页二次请求；增加静态扫码说明但不要求浏览器摄像头。中文为主，英文仅品牌或辅助标签，不在本轮引入全站双语。所有展示状态均以真实 API 为准，示意内容显著标注，不承诺未来可预约。

**范围约束**：优先改 `public/index.html`、`public/home.css`、`public/home.js`；可新增 `public/assets/` 中明确授权的静态资源和首页专项测试。`public/data.js`、`device.html/device.js`、`login.html/login.js`、`student.*`、`teacher.*`、`src/` 及数据库的既有业务契约保留；仅发现真实回归或确认兼容性问题时，另提最小修补，不能借设计扩大权限或改造后端。`desktop-demo/` 是独立离线历史版本，不作为主应用数据源，不改。不得引入 React、Tailwind、GSAP、摄像头权限、新依赖、SSO、邮件、借出/归还或未经证实的学校政策。原 `docs/SHOWCASE.md` 保留，完成实施后可附链接和验收记录。

## 1. 项目证据与受众

### 1.1 审查范围和证据等级

- **[P] 项目直接证据**：`START-HERE.md`，`README.md`、`docs/SHOWCASE.md`、`QR-FEATURE.md`、`docs/API.md`；`public/index.html`、`home.css`、`home.js`、`data.js`、`device.js`、`login.js`、`student.js`、`teacher.js`；`src/routes/devices.js`、`src/services/devices.js`、`src/ids.js`；附件 `current-showcase/Showcase-1440.png`（1440×900）与 `Showcase-390.png`（390×844）。静态审阅已完成，截图非本轮新截图。
- **[E] 外部证据**：福州大学测试中心 2023-09-22 的[手机客户端通知](https://iamc.fzu.edu.cn/info/1008/3288.htm)说明真实服务包含移动预约、审批及账户管理；材料学院[仪器设备管理办法](https://cl.fzu.edu.cn/info/1044/3396.htm)说明部分设备存在资格、培训与管理员职责；[校标校训](https://www.fzu.edu.cn/xxgk/xbxx.htm)提供校训出处。它们支持场景设计，不证明 LabFlow 已接入真实平台、具备培训资格判断或官方授权。
- **[D] 设计推断**：扫码现场可能单手、弱网、标签破损；计划者可能只记得类型或房间；管理员需要短路径；访客需要理解角色交接。未做用户访谈、眼动、转化率研究；以下任务目标是提案，不是实测用户结论。

| 用户 | 环境与需求 | 当前阻碍 | 新版完成标准 |
|---|---|---|---|
| 到场扫码学生 [P,D] | 手机站在仪器前；确认名称、房间、状态，扫码失败则输 LF 编号 | 扫码直接走公开页；从首页需先进入 `device.html` 再输编号 | 扫码直达正确公开详情；首屏有可输入的编号表单；登录后同一设备面板出现 |
| 提前找设备的学生/课题组成员 [P,D] | 手机或电脑；名称、类型、位置、编号检索，对比多台设备 | 首页搜索有效，但舞台一次主要展示一台，需切换 | 同屏比较多条真实结果，能读取当前状态、位置和编号并进入详情；无需登录浏览 |
| 教师/设备管理员 [P,D] | 办公电脑或手机；审批、报修、设备管理、统计 | 页头通用登录，明确角色链接在底部 | 首屏一跳到 `login.html?role=teacher`，仍由服务端授权；能审批和管理 |
| 系统管理员 [P] | 有管理员账号；管理用户 | 无独立用户管理前端，已有 API | 不新增第三个虚构工作台；保留 `/api/users` 管理能力和原角色路由 |
| 首次访客/课程演示者 [P,D] | 了解项目与校园语境；想看预约如何流转 | 视觉故事占据一整屏，真实任务与演示的界限不够集中 | 首屏知道用途与非官方身份；五步可读，能选择正确角色；不误以为演示卡片是真实预约 |

业务底线 [P]：学生预约/取消、报修（最多三图）、记录和站内通知；教师审批/拒绝原因、维修处理、设备 CRUD、统计；管理员账号管理 API；冲突检查、权限校验、会话、取消截止、二维码生成及贴纸均保留。预约默认 08:00–22:00、30 分钟步进、0.5–4 小时（以服务端配置为准）；当前“空闲”并不等于将来时段无冲突。

## 2. 现状审计与新版架构

### 2.1 现状

| 位置/依据 | 当前行为 | 机会 |
|---|---|---|
| `.home-header`、`home.css` 850px 断点 | 桌面五个导航和通用工作台；窄屏隐藏整个 nav | 保留可见目录和角色入口，补充键盘可访问的菜单 |
| `.home-hero`、两张截图 | 满视口深色湖景，巨大品牌句和两个 CTA；手机首屏下部大面积背景，非官方文字隐藏 | 缩短首屏，文字移到实色底，增加可直接输入的编号，保留湖景焦点、可见署名和声明 |
| `#story` | 独立理念区，滚动遮罩揭示文字 | 压缩成可读短文与三个任务价值点，不等待滚动才显示文字 |
| `#equipment`、`applySearch/renderDevice/loadDevices` | 按名称/房间/类型/编号本地过滤；单设备舞台、左右切换和 ticker；60s/聚焦刷新；错误重试 | 同屏列表/卡片，保留数据源、IME、焦点、错误与重试；停止用通用仪器图暗示具体型号 |
| `#process`、`showStep/updateScroll` | 五步、长 sticky、键盘方向键；窄屏或减少动效为连续布局 | 保留五步；桌面紧凑同步预览，手机每步完整，手动选择不被滚动抢走 |
| `#campus`、`.closing-section` | 建筑摄影和校训；最后两角色入口 | 将角色区提前在首屏露出，结尾再次提供；校园/角色相邻但语义独立 |
| 页尾 | 关闭区内英文品牌和非官方声明 | 独立 footer，返回顶部、资料来源、角色链接，不添虚假联系方式 |

### 2.2 新版结构及顺序（两个断点布局使用同一 DOM）

```
header: logo / 设备目录 / 扫码指南 / 预约流程 / 校园 / 学生入口 / 教师入口
main#main
  #top        Hero: 品牌文案 + 编号查询表单 + 目录链接 + 角色快捷链接 + 湖景
  #equipment  真实目录：搜索、结果状态、卡片网格、分页式展开
  #scan       扫码与编号：贴纸 → 公开详情 → 学生预约
  #process    五步预约：步骤与演示预览
  #story      项目理念：查找、申请、审核与报修
  #campus     校园摄影、校训、出处
  #roles      学生与教师工作台：再次分流
footer        声明、署名/资料、返回顶部
```

目录提前到品牌之后，理念移到流程后，新增 `#scan` 解释现有扫码能力，`#roles` 独立且靠近校园尾部；旧锚点 `#story/#equipment/#process/#campus` 继续有效。跳到主要内容链接从 `#story` 改到 `#main`，目标可聚焦。首屏已经有工作台链接，不必滚至最后。整体采用内容自然高度，不设置 100svh 巨幅强制屏高。线框为目标构图，不是最终 UI 截图；卡片内容仅举例，最终必须由 API 生成。

## 3. 逐区块实施规格

### 3.1 页头导航 — Header / Primary navigation [P0]

- **任务与问题**：现有透明页头在湖景上显示，850px 以下直接隐藏 nav；通用“进入工作台”未明确角色。新版让学生、教师和目录路径在首屏显眼。
- **桌面**：1440px 容器 max 1248px，左右约 96px，72px 高。左 LabFlow 自有标识、辅助字“实验设备管理体验版”；中部锚点“设备目录 / 扫码指南 / 预约流程 / 校园”；右侧文字链接“学生入口”、描边按钮“教师入口”。`#story` 可在 footer 保留。
- **手机**：64px 页头，品牌 + “菜单”44×44 按钮；菜单展开在 header 下方正常文档流，内含四个锚点与两角色链接。Hero 中仍直接露出两角色入口。不要做全屏遮罩或仅 hover 菜单；按钮 `aria-expanded`、`aria-controls`，展开后 Tab 到首个链接，Esc 关闭并还焦；点链接关闭，点击外部可关闭但不抢焦。宽屏切回时清空展开状态，DOM 不残留隐藏焦点。
- **动效/状态**：sticky top:0，背景暖白；滚动超过 12px 时仅增加细线和轻阴影，160ms ease-out。不可模仿参考的下滑隐藏；短屏或遮挡内容则改 static。`scroll-margin-top: 88px`，手机约 76px；减少动效立即响应。导航当前项可用 `aria-current=location`（有可靠可见区检测时才添加）。
- **参考**：[Aceternity Floating Navbar](https://ui.aceternity.com/components/floating-navbar)借鉴紧凑轮廓和滚动态背景，不借隐藏行为和 React；用 CSS sticky、原生按钮、JS aria 状态。资产仅文字品牌及现有 `favicon.svg`，不用校徽。
- **实施/验收**：`index.html/home.css/home.js`。360/390 下无横向滚动；无需菜单也能从 Hero 到教师登录；Tab、Enter、Space、Esc 可用；锚点标题不被遮挡；学生链接 `login.html?role=student`、教师 `login.html?role=teacher`。

### 3.2 首屏 — Task-first Hero [P0]

- **问题**：1440×900 截图大标题和摄影有识别度，但操作区只给跳页按钮；390×844 的底部背景占比高。保留辨识度、降低到达查询的步骤。
- **布局**：桌面 12 列，左 7 列实色内容、右 5 列校园湖景，间距 32px；外容器 top/bottom 56/48px。左侧按顺序：12–14px eyebrow “福州大学 · 实验设备管理体验版”；H1 两行“让实验， / 有序发生。”；16–18px 描述“扫码或输入设备贴纸上的编号，确认设备位置和当前状态，再选择实验时段。”；白色 TaskLookup 卡；角色快捷链接；非官方声明。右图 4:5 或约 520×500，圆角 16px，真实摄影，不叠加搜索表单；图下小字署名。
- **手机**：20px 边距；eyebrow、H1 36–42px、说明、表单、两角色链接、声明、湖景（16:9，视口内空间不足可下移）。不把照片置于表单上方。390×844 正常字号、网络不影响首屏，应看到查询按钮、浏览目录链接和教师入口；360×640 允许照片/署名滚出，但查询输入和提交须在首屏。
- **精确文案**：
  - 卡标题“按设备编号查询”；label “设备预约编号”；placeholder `LF-XXXXXX`；帮助“输入贴纸上的 LF- 加 6 位字母或数字。”；主按钮“查询设备”；次链接“浏览设备目录 ↓”；提示“已扫描二维码？会直接打开设备详情。”（可链接 `#scan`）。
  - 角色“学生工作台 ↗”/“教师工作台 ↗”；声明“独立演示项目 · 非福州大学官方系统”。
- **交互**：原生 `<form action="device.html" method="get">`，输入 `name="code"`、可见 label、`autocomplete=off`、`autocapitalize=characters`、`spellcheck=false`、`inputmode=text`，不要限制手机字母输入。JS 提交时 `trim().toUpperCase()`，兼容现有公开页 `/^LF-[A-Z0-9]{6}$/`；生成器实际不含 0/O、1/I，**不擅自改严**既有查询契约；错误输入阻止跳转、设置 `aria-invalid=true` 并关联错误文案，焦点回输入；空值“请输入设备贴纸上的预约编号。”，格式错“编号格式应为 LF- 加 6 位字母或数字。”。输入中清除已纠正的错误；IME compositionstart/end、`event.isComposing` 防止选词 Enter 提交（不要在 compositionend 自动导航）；有效提交以 `encodeURIComponent` 或 URLSearchParams 生成 `device.html?code=...`。无 JS 时 GET 原生仍可查询，公开页本身需 JS 渲染，明确 `<noscript>` 提示。提交不先请求 API、不在首页假装找到了设备，未知编号在现有公开页显示真实错误；始终提供 `device.html` 的直接查询后备入口。
- **状态/动效**：hover 颜色加深、pressed 颜色变化，120–160ms；focus 实线；不要让 H1/输入在入场动画结束前不可见。照片载入失败用暖深色块 + 可见署名链接，主任务不受影响。首屏无需 Border Beam；如果后续要求，最多一次 350ms 反馈，仅非减少动效且用户触发，不能是持续光效。
- **参考**：[Aceternity Bento Grid](https://ui.aceternity.com/components/bento-grid)的层级和主次面积；[GOV.UK Text input](https://design-system.service.gov.uk/components/text-input/)及[Error message](https://design-system.service.gov.uk/components/error-message/)的持久 label、就地错误；LabFlow 按酒红校园语境重做，不引入框架、英国政府视觉标志或复制组件代码。
- **资产**：现有 `fzu-lake*.webp/jpg`，右图焦点是湖面、山、建筑，建议 object-position: 55% 48%；手机 50% 48%；`alt="福州大学人工湖与湖畔校园建筑"`；署名见 §5。
- **实施/验收**：上述三首页文件，沿用 `device.js` 已有 query 读法；正确 LF（含小写、首尾空格）到对应详情，空/错误编号提示而非导航；真实不存在编号显示未找到；键盘提交、IME 测试；首屏不用依赖照片或 API 即可操作。

### 3.3 设备目录与详情入口 — Equipment Catalog [P0]

- **任务与问题**：真实列表是强项；当前 `equipmentDisplay`、左右按钮和 `equipmentTicker` 将多台比较变成逐台切换。改为多卡网格/窄屏纵向列表，不丢失搜索、编号、二维码或错误恢复。
- **文案/结构**：`#equipment` 标题“找到适合本次实验的设备”；副句“查看实验室服务器中的设备及当前状态。预约时段以系统校验为准。”；`equipmentQuery` label“搜索设备目录”，placeholder“名称、位置、类型或设备编号”；搜索输入右侧“清除”（非空显示，可按钮触达）；可选原生 status select “全部状态 / 空闲 / 使用中 / 维修中”，默认全部，type/room 筛选不是 P0（学生工作台仍有）。`equipmentResult` 独立 `role=status aria-live=polite aria-atomic=true`。
- **桌面**：标题/说明，搜索条（输入 480px，状态 160px，可换行），结果行（数量+更新时间），三列卡片 24px 间距，默认显示最多 6 台；768–1199 两列；≤767 单列。超过上限用“显示更多设备”（每次追加 6，筛选后重置至 6；全部展示后隐藏按钮并公告已显示全部）。不自动轮播、无限滚动或用 marquee；原 ticker 功能以多卡列表替代。提供真实结果数，显示数量不能混淆总数。
- **卡片字段/顺序**：设备名称 `name` H3；`type`、`room`；`status` 文字+小圆点；`code` 以等宽/可复制文字；描述 `description` 可截至 2–3 行但不隐去公开详情；详情链接“查看设备与预约 ↗”→`device.html?device=${encodeURIComponent(id)}`；二维码链接“查看二维码”→`/api/devices/${id}/qr.svg`（列表没有 `qrUrl` 字段，不依赖不存在字段）。有维护状态的卡仍能查看；不要把“使用中”称为全天不可预约。无 code 时显示“编号暂未分配”并保留 ID 详情；无描述显示“暂无设备描述”；未知状态显示“状态未知”，不猜测。无公开照片字段；使用细线通用仪器图标（标注“示意”或纯装饰），禁止用同一张具体仪器照片误导型号。
- **数据/实现**：`api('/public/devices')` → `data.devices`（非 `items`），`id/code/name/room/type/description/status`。复用 `devices/visibleDevices/loadState/loading`、`getStatusText`、`escapeHTML` 或优先 `textContent`、createElement；本地搜索原规则 `[name, room, type, code]` 大小写不敏感 substring，trim；status select 对 API effective status 本地过滤。沿用 60s 可见页刷新、窗口 focus 刷新及单飞 `loading` 防重。增加 `visibilitychange` 回前台触发刷新可选；不多重 setInterval，不请求认证端点。记录成功时间，仅成功刷新更新；不可把上次数据标为实时。
- **状态矩阵**：
  | 状态 | 呈现/操作 |
  |---|---|
  | 初次加载 | 固定卡片轮廓占位或静态“正在读取设备目录…”，`aria-busy=true`，不报 0 台，不显示假的设备 |
  | 成功 | “找到 N 台设备 · 已显示 M 台”，可选“更新于 HH:mm”；稳定 ID 排序 |
  | API 成功但空库 | “暂无已登记的设备。”；保留重新加载，区别搜索空 |
  | 有数据无匹配 | “未找到匹配设备。试试更短的关键词或清除筛选。”+清除按钮，焦点留搜索 |
  | 首次失败 | “设备目录暂时不可用。”+“重新加载设备”，不出现假卡 |
  | 刷新失败有旧数据 | 保留卡、筛选、展开数量；“刷新失败，正在显示上次加载的设备。”，保留更新时间+重试 |
  | 重试中 | 禁用重试按钮、文案“正在重新加载…”，禁止重复并发；完成恢复焦点或把焦点放结果标题（若旧按钮移除） |
  | 更新/删除 | 以 id 更新 DOM；保持输入、筛选、可见数量及仍存在的焦点；若聚焦卡被删除，移至结果标题或搜索并公告 |
- **键盘/IME/动画**：compositionstart 暂停过滤、compositionend 只应用一次；input event 合并同一值，禁止拼音候选期间闪动。自然 Tab 顺序；卡片不设包裹的假 button，明确真实链接；清除保留输入焦点；显示更多后保持控制焦点或把焦点移到第一条新增链接并公告。筛选 0–160ms 淡入，不逐卡延时导致操作延迟；减少动效完全静止。数据插入不得抢焦、滚屏或不断朗读。
- **参考**：[Magic UI Animated List](https://magicui.design/docs/components/animated-list)借用条目新增时的轻量提示而非模拟实时通知/自动循环；[Aceternity Bento Grid](https://ui.aceternity.com/components/bento-grid)借分块和响应式，但卡片等宽，信息优先。原生 CSS Grid、Web Animations API 或无动画即可。
- **实施/验收**：三首页文件。将 `equipmentDisplay` 改为 `<ul id="equipmentList">` 或重用为列表容器；移除旧 Prev/Next/Count/ticker 监听时同步删除对应 DOM 依赖，避免 null 异常。API 修改设备后下一次成功刷新反映真实名称/状态，搜索匹配 code/room/type，中文 IME 正常；所有卡详情和二维码有效；维护/使用中/空/失败/重试均验收；未知数据用安全文本输出，脚本注入测试通过。

### 3.4 扫码与编号 — Scan & Code Guide [P0]

- **任务**：解释线下贴纸与线上页面，扫码不便有等价入口；不宣称网页内置扫描器。
- **布局**：桌面左 5 列“贴纸示意”小图，右 7 列三步横排（手机纵排）。标题“设备就在眼前？从贴纸开始。”；说明“使用手机相机或系统扫码工具打开标签上的二维码；无法扫码时，输入同一贴纸的预约编号。”步骤 01“扫二维码或输编号” → 02“核对设备名称、位置与状态” → 03“学生登录后选择时段”。按钮“输入设备编号 ↑”→`#top` 并聚焦编号输入；次链接“打开公开查询页”→`device.html`。
- **资产**：`docs/design/qr-stickers/sticker-template.svg` 与历史 `preview-01.png` 作布局依据，**不把历史真实二维码或 localhost 码嵌入上线首页**。新建装饰 `scan-guide.svg`：抽象贴纸矩形、二维码形状用不具可扫性的棋盘与斜划线、`LF-XXXXXX`、“示意 · 不可扫描”。实际二维码从设备卡链接获取。显示 alt“设备标签示意：二维码下方印有 LF 预约编号；示意图不可扫描”。手机可辨读，图不依赖颜色。
- **交互/异常**：不自动访问摄像头、无上传照片、无复制默认地址。二维码扫码由外部相机完成；正确公开 URL `/device.html?device=<id>`，码被删除时公开页错误；维护设备禁止预约，使用中可看未来时段，教师/管理员查看但不能以该身份预约。真实 QR 生成 `GET /api/devices/:id/qr.svg`，生产需 `PUBLIC_BASE_URL` 或可达 Host；`scripts/make-stickers.mjs` 从部署数据库重制，旧贴纸需核对。点击返回输入后 keyboard focus 可见，减少动效不平滑滚动。
- **参考**：[Magic UI Animated Beam](https://magicui.design/docs/components/animated-beam)借路径节点连接，默认静态 CSS/SVG 箭头；可选一次 300ms 高亮而非循环，屏幕阅读顺序自然。贴纸原版组件参考项目内文件，不复制外站图片。
- **验收**：扫真实部署测试标签能到正确公开页，编号与同设备一致，扫码失败提示可见；无虚假二维码、无摄像头权限弹窗；游客/学生/教师/维护/删除状态均回归。

### 3.5 五步预约流程 — Process Preview [P1]

- **任务**：游客理解真实申请与教师审核闭环；不将过程示意变成真实表单。现有 `process-scroll`、`processPreview` 与五步数据可复用，但减少占屏和被迫滚动。
- **桌面**：`#process` 暖深色背景或白底带深色 preview；标题“预约不是一张表单。它是一段有回应的流程。”左 5 列五个编号按钮，右 7 列固定预览（标识“流程示意 · 非实时操作”）。仅 min-width: 1000px、min-height: 760px、无 reduced motion 可 `position:sticky; top:96px`；不要设整段 500vh；自然五步列表，交叉可见时切换预览，整个 section 出视口释放；手动选择在本区保持直到离区，键盘焦点期间不被滚动覆盖。若 sticky 不可用，普通静态双列。
- **手机/平板**：五步按阅读顺序，每步显示短说明及小型示意结果；不用隐藏内容的横滑 carousel，不重复一个遥远大预览。可使用 `<ol>`，每步全展开；若必须节省高度，原生 details 初始展开首项且任意项可展开，不能隐藏核心信息。减少动效走同样连续布局。
- **文案及预览（都标示例）**：
  | 步 | 标题 / 说明 | 示意内容 |
  |---|---|---|
  | 01 | 查询设备 / 扫贴纸、输编号或目录搜索。 | LF-XXXXXX、设备卡轮廓 |
  | 02 | 确认状态 / 核对用途、位置与当前状态。 | 实验室位置、当前状态（示意） |
  | 03 | 安排时间 / 选择日期与时段，系统检查冲突。 | 09:00–10:30；“时段待校验” |
  | 04 | 提交申请 / 学生提交后进入待审核列表，可在记录中追踪。 | “待审核”文本状态 |
  | 05 | 教师审核 / 教师通过或拒绝，学生在记录与通知中查看结果。 | “已通过 / 已拒绝（示意）”，不默认一定批准 |
  下方真实链接“浏览设备目录”→`#equipment`、“进入学生工作台”→学生登录。可选补充“遇到设备故障？登录学生工作台提交报修。”
- **交互**：桌面用 `<button type=button>` 而非 article role=button；`aria-controls=processPreview`、当前 `aria-current=step`；Enter/Space 点击，Up/Down（可循环，Home/End 可选）移动焦点并切换，Tab 正常离开。滚动更新不移动焦点、不每次播报；手动触发可在 preview status 单次公告。淡入 180ms ease-out，取消旧动画，减少动效跳变；所有文字即使动画/观察器不支持也存在。
- **参考**：[Aceternity Sticky Scroll Reveal](https://ui.aceternity.com/components/sticky-scroll-reveal)借固定预览与分段解释，不复制其内嵌滚动容器，不进行 scroll hijack；使用现有 `steps/showStep`、CSS sticky、IntersectionObserver 或已有 rAF。预览采用自己绘制的原生 UI 轮廓或现有截图的脱敏裁切，不新增真实账号/学生记录。
- **验收**：五步顺序准确、状态清楚且无伪操作；鼠标/键盘/手机全部可读；桌面手动切换不跳焦；短屏和 reduced motion 无强制停留；真实入口仍能到对应工作台。

### 3.6 项目理念 — Compact Story [P1]

- **问题与任务**：原 `#story` 大篇幅文字遮罩在任务前；保留有辨识度的叙事，但让用户先办事。
- **布局/文案**：在流程后白/暖白区，桌面左 4 列标题“实验的价值，从准备开始。”，右 8 列三项小网格“查找更清晰：设备位置与状态一目了然。”“申请有记录：选择时段、提交后追踪审批结果。”“管理有回应：教师审核与处理报修。”可加“LabFlow 将查找、预约、审批和报修串成一条可追踪的路径。”；手机一列，正文 15–16px，无超大空白。
- **参考**：[Aceternity Bento Grid](https://ui.aceternity.com/components/bento-grid)借信息分组，三项等权、不搞复杂卡片、不开背景视频；CSS grid。资产：自绘搜索/日历/工具线图或无图标；装饰 `aria-hidden=true`。不展示未验证的效率百分比、学校背书或用户评价。
- **交互/验收**：默认文字完整可见，不再依赖 `--mask-progress`。无可点击假卡、无滚动遮罩；可选单次 opacity 160ms，减少动效关闭；在 360 px 读完无横向溢出；原 `#story` 锚点有效。

### 3.7 校园与校训 — Campus Context [P1]

- **任务**：为课程演示建立福大语境，不误认学校官方平台。
- **布局/文案**：桌面左 6 列建筑摄影（4:3 或 3:2），右 6 列实色背景；eyebrow“校园与实验精神”；H2“明德至诚，博学远志。”；正文“福州大学校训。LabFlow 以校园实验教学与设备共享为背景，展示学生申请与教师审核的协作流程。”；链接“查看福州大学校标校训 ↗”到 https://www.fzu.edu.cn/xxgk/xbxx.htm ；醒目标明“独立演示项目，并非学校官方预约平台”。手机照片后文字（署名紧邻照片），不全屏。
- **资产**：沿用 `assets/fzu-campus-building*.webp/jpg`，640/1280w srcset，`sizes="(max-width:767px) 100vw, 50vw"`，lazy、async、固定 width/height；焦点建筑主体中部，避免裁掉楼体。alt“福州大学校园建筑外景”。照片失效时保留文字和出处，用中性灰暖色背景。署名与许可见 §5。
- **参考**：原 LabFlow `.campus-section` 实景+文字；福州大学[校标校训](https://www.fzu.edu.cn/xxgk/xbxx.htm)核对措辞和标志；不复制官网布局、校徽、不制造联合品牌。原生 CSS split layout，不用动态漂浮图。
- **验收**：校训正确、原始出处可点、图片署名在移动端亦可见、非官方声明清晰。若校方授权以后到位，另立校徽使用评审，本轮不使用。

### 3.8 学生与教师入口 — Role Entry [P0]

- **问题与任务**：现有 `closing-actions` 角色入口仅底部；保留底部并在首屏/导航重复明确路径。不是增加角色系统。
- **布局/文案**：`#roles` 标题“从这里开始下一次实验”；两个等宽卡，桌面并排、手机纵向。学生卡：“学生工作台 / 查找设备、申请或取消预约、提交报修、查看通知。”主链接“进入学生工作台 ↗”→`login.html?role=student`。教师卡：“教师与实验室管理员 / 处理预约审批、报修、设备管理与统计。”链接“进入教师工作台 ↗”→`login.html?role=teacher`。文字“系统管理员沿用已有账号与授权 API，不新增独立入口。”仅在文档/项目说明出现，不在公共首页宣传管理 API。
- **参考**：[Aceternity Bento Grid](https://ui.aceternity.com/components/bento-grid)借等面积分组、标题与内容层级；原项目 closing links。用普通 `<a>`、角色图标自绘可选；不用大面积图片、隐藏 hover 文案、虚假 SSO 标志。
- **交互**：两入口均正常同源导航，hover/focus 160ms；真实角色校验仍由 `login.js`、`data.js`、服务端完成，不用前端选项授权。二维码回跳保留 `next`，不可因角色入口而覆盖；直接角色链接只传 role；已登录者沿用现有登录行为，本轮不新增自动重定向。
- **验收**：role 参数预选对应身份；教师/管理员仍能进入已有工作台，学生不能使用教师权限；二维码链路仍按登录后的实际角色检查。首屏、底部、导航路径一致。

### 3.9 页尾 — Footer [P1]

- **布局/文案**：桌面三组（LabFlow 品牌及“独立演示项目 · 非福州大学官方系统”；快速链接“设备目录 / 扫码指南 / 学生工作台 / 教师工作台”；资料“校园图片来源 / 福州大学校标校训 / 返回顶部”）。手机依序纵排，保留两图署名在原位，页尾可重复列来源，不声称官方联系方式。最后一行“LabFlow · 实验设备预约与管理体验版”。
- **参考**：[GOV.UK Design System components](https://design-system.service.gov.uk/components/)的服务型信息组织、语义化链接（仅借其清晰层级）；原 closing-foot。用 `<footer>` 与有名称的 nav；无外部运行时。资产现有品牌文字。
- **交互/验收**：链接正常，外站若 `target=_blank` 加 `rel=noopener noreferrer` 并提示新窗口（建议统一同标签以减少意外）；返回顶部 `#top`，焦点可见，减少动效不平滑。手机非官方声明不隐藏；footer 与主导航无重复 id。

## 4. 全局视觉、响应式与交互规范

| Token | 建议值与用途 |
|---|---|
| `--lf-ink` | #1C2325，标题、深色文本 |
| `--lf-muted` | #525D5B，次要正文（须对浅底校验对比） |
| `--lf-paper` | #F3F0E9，暖白背景（沿用） |
| `--lf-surface` | #FFFDF8，表单及卡片 |
| `--lf-accent` / `--lf-accent-hover` | #892E39 / #5C1D28，主 CTA（沿用） |
| `--lf-line` | #C5C5BA，装饰边框；控件必要边框改 #727B76 |
| 状态 | 空闲 #216249、使用中 #825117、维修中 #9B303E；浅色背景 #E8F2E8 / #FAEEDB / #FBE9EB，始终有文本 |
| focus | 3px #8C3541 实线 + 3px offset；在酒红/深底控件改白线加深色外圈；可见且不被裁切 |
| 字体 | `"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif`；无需远程字体；编号 `ui-monospace,Consolas,monospace` |
| 字号 | 桌面 H1 68–76/1.08、H2 36–44/1.2、H3 20/1.4；手机 H1 38–42/1.15、H2 27–32/1.25；正文16/1.65、辅助14/1.5 |
| 间距 | 4/8/12/16/24/32/48/64/80；桌面区块垂直 72–88，手机 40–48；卡 padding 20–24，手机16 |
| 几何 | 内容 max-width 1248px；1440边距96，768边距32，390/360边距20（超窄16）；卡半径12–16；细边框，不用重阴影 |
| 操作 | 主要控件 min-height 44px，桌面输入/主 CTA 48–52px；label 常驻；链接可下划线；不得只靠颜色区别状态 |
| 动效 | 120–180ms ease-out；切换最多 220ms；仅可选的一次路径反馈 ≤350ms；不自动轮播、不反复光束、无长 parallax |
| 断点 | ≤767 一列；768–999 两列目录，Hero 可上下；1000–1199 双列 Hero/目录两列；≥1200 Hero 7:5，目录三列；低于760px高禁 sticky process |
| 性能 | 首屏优先任务文本，图片使用 picture WebP+JPEG；非首屏 lazy；限制新增装饰 SVG 合计 20KB，零第三方 JS/字体请求；测试慢网及图片失败 |

WCAG 2.2 AA 为目标，不宣称已认证；普通文字 ≥4.5:1、大字 ≥3:1，关键非文本边界 ≥3:1。WCAG AA 目标最小 24×24 CSS px（含例外），本项目采用 44px 更宽裕设计目标；焦点可见且不被 sticky 遮挡。原生表单、按钮、锚点，H1 唯一、H2/H3 顺序；`aria-live` 仅在结果状态使用、避免多重公告；所有必要内容不依赖 hover、颜色或动画。`prefers-reduced-motion: reduce` 关闭 smooth scroll、WAAPI、sticky scroll 自动选择与 parallax；监听偏好变化，取消已有动画。`home.css` 尽量 `.home-body` 作用域，避免共享 `style.css` 的 input margin 和 button opacity 造成布局串扰。放大 200%/320 CSS px 宽度测试，内容自动换行。公开 API 数据永远用 `textContent` 或安全转义，不把名称或描述注入 HTML/URL。保持 CSP 不变，禁止 CDN 脚本、未授权网络请求。

## 5. 素材交付与使用约束

| 资源/画面 | 来源与归属 | 规格与裁切 | 文案、回退 |
|---|---|---|---|
| 湖景（真实校园） | `public/assets/fzu-lake.jpg`, `fzu-lake.webp`, `fzu-lake-768.webp`；[Commons 原图](https://commons.wikimedia.org/wiki/File:Artificial_Lake_in_Fuzhou_University.jpg)；FradonStar；[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 桌面原宽 WebP，手机768 WebP；hero 4:5/手机16:9，焦点湖畔建筑与山；固定尺寸/比例，JPEG fallback；避免过深滤镜 | “福州大学人工湖 · FradonStar · CC BY-SA 4.0（裁切/转码）”；alt 见3.2；失败不影响表单，暖色背景 |
| 校园建筑（真实校园） | `public/assets/fzu-campus-building.jpg/.webp/-640.webp`；[Commons 原图](https://commons.wikimedia.org/wiki/File:Fuzhou_Daxue_01_(Rolf_Baur).jpg)；原项目署名 Rolf Baur；Commons 当前 Summary 作者为 Zhou Yi，且标明公共领域。文件名含 Rolf Baur 不等于作者；发布前核实来源与本地图片对应关系 | 原宽1280×839，640/1280响应式；建筑居中；lazy | “福州大学校园建筑 · 来源 Wikimedia Commons · 公共领域（作者待核实）”；核实为同一文件后按当前原页作者 Zhou Yi 署名；alt 见3.7 |
| 设备图（示意） | 项目现有 `index.html` `.equipment-svg` 或自行绘制 32–48px 线图；无真实设备照片接口 | 卡内仅小图标，不冒充具体设备；使用本地 SVG | 装饰空 alt/aria-hidden；若可见示意，明确“设备示意图” |
| 贴纸图（示意） | `docs/design/qr-stickers/sticker-template.svg`、`preview-01.png` 结构依据；自绘不可扫码示意 | 建议 SVG 360×240，打印样式矩形、编号占位，不含历史可扫二维码 | “标签示意 · 不可扫描”；alt 见3.4 |
| 五步流程 UI | 自绘静态 UI 图，项目现有 `docs/screenshots/`、`desktop-demo/screenshots/` 仅作真实结构参考 | SVG/CSS，每步约 400×240；不放真实账户和私密记录；不截图第三方 | “流程示意 · 非实时操作”；文字说明完整 |
| 品牌及校训 | LabFlow 自有字标、`public/favicon.svg`；[官网校标校训](https://www.fzu.edu.cn/xxgk/xbxx.htm) | 不使用官方校徽；校训为文本 | 无虚假合作、授权或官方入口 |
| 未来设备实拍（非本轮） | 需设备管理方授权、实际设备对应关系和授权记录 | 可选 4:3、640/960 WebP，主体居中、去除个人/序列号敏感信息 | 无授权时保持通用线图；不要去网上随便配图 |

本轮不下载/生成新摄影素材，现有资产保持原文件。CC BY-SA 照片须保留作者、来源、许可证链接、变更标识，并按许可证对改编图像履行相同许可；公共领域照片仍建议署名。不要把整站或代码误标为图片许可证。对外发布前复核原素材页具体授权、裁切标识和真实校园图使用情境；尤其建筑照片原项目署名 Rolf Baur 与当前 Commons 作者 Zhou Yi 不一致，须核对本地文件后更正署名；未核实不得直接断言作者或对外发布该图；不复制第三方参考站演示图/商业模板/代码。组件只做行为与布局参考，无新增依赖或许可负担。现有二维码 vendor qrcode-generator 1.4.4 MIT 保留版权头。

## 6. 接口与关键回归契约

| 用途 | 真实入口/返回 | 禁止破坏的行为 |
|---|---|---|
| 首页公开列表 | `GET /api/public/devices` `{devices:[...]}` | 无登录，公开字段有限；不使用需要认证的 `/api/devices` |
| 编号 | `device.html?code=LF-XXXXXX` → `GET /api/public/devices/code/:code` | 保留大小写、trim 兼容；不存在404；不得用 mock |
| QR | `GET /api/devices/:id/qr.svg` → `/device.html?device=<id>` | SVG 公开、码来自部署 origin/PUBLIC_BASE_URL；保留贴纸流程 |
| 公开详情 | `device.html?device=<id>` | 当前实现加载公开列表按 ID 查找；不可改用私有接口；已删设备错误 |
| 预约进入 | `device.js` → `/api/auth/me` | student 直达 `student.html?device=id`；401 → `login.html?next=%2Fstudent.html%3Fdevice%3D...`；teacher/admin 提示学生身份；maintenance disabled |
| 登录回跳 | `POST /api/auth/login`、`login.js nextTarget` | 同源、实际角色匹配；不扩大 next 允许范围；不得由 role query 授权 |
| 可预约性 | `/api/devices/:id/availability?date=&start=&end=` | 时段与冲突以服务端为准 |
| 学生 | `/api/reservations`、`/:id/cancel`、`/api/repairs`、`/api/notifications` | 预约取消、报修、通知和记录继续工作 |
| 教师 | `/api/reservations/:id/review`、`/api/repairs/:id/start`/`complete`、`/api/devices` CRUD、`/api/stats/overview?days=7` | 审批、维修、管理、统计继续工作 |
| 管理员 | `/api/users` | admin only；无虚构工作台 |

已有 `login.js` nextTarget 使用 startsWith 前缀，设计不改安全边界；若实施时发现精确 pathname 校验需加强，单独立项，不将开放重定向或权限行为改动混入首页改版。`device.js` 原有输入处理未明确 IME guard、公开详情没有独立重试按钮；首页新表单必须按本规范处理；如果设备页回归需修补，以最小独立补丁经确认。禁止伪造返回、把公开状态当作实时预约结果、将历史贴纸当作生产二维码。

## 7. Codex 实施顺序与任务清单

| ID/优先级 | 文件及任务 | 依赖/完成标准 |
|---|---|---|
| T0 P0 | 建分支，读本规范、`docs/API.md`、二维码文档，运行 Node24+ `npm test`；使用数据库副本 | 记录 baseline、环境、截图；不动原数据库、desktop-demo |
| T1 P0 | `index.html/home.css` 重建 header、Hero 表单、角色链接、锚点及 skip link | 无 JS 也显示核心内容；桌面/手机首屏规则成立 |
| T2 P0 | `home.js` 编号校验、菜单、焦点、IME；保留原 GET 公开页路径 | 真实大小写/空格、错误、键盘、二维码回跳测试；无新 endpoint |
| T3 P0 | `index.html/home.css/home.js` 目录列表、状态筛选、更多、刷新/重试 | 保留原 API、搜索、焦点及60秒刷新；移除所有旧 ticker 监听；无 mock |
| T4 P0 | 扫码说明和自绘 `public/assets/scan-guide.svg` | 不可扫描示意；真实码来自现有 endpoint；设备页链路验证 |
| T5 P1 | 过程五步、理念、校园、结尾、footer | 旧锚点、图片署名、非官方声明；手机连续步骤；无动画障碍 |
| T6 P0 | 作用域 CSS、断点、状态、键盘、减少动效、加载和性能；必要时补测试 | 360/390/768/1440无溢出，200% zoom，焦点可见 |
| T7 P0 | Node24 API 回归和浏览器 E2E（测试工具仅开发环境，非运行依赖） | 按§8逐项记录截图/结果；无 console error；验证真实手机前置条件 |
| T8 P1 | 完成后将验收结果、变更文件和待确认项附于 docs | 只提交必要改动；不把设计线框当作已实施截图 |

建议提交粒度：T1–T2、T3、T4–T5、T6–T8。默认不需第三方组件安装；已有 WAAPI、CSS、rAF 足够。估算（单人、熟悉项目、非承诺）：T0–T2 3–5h，T3 4–7h，T4–T5 3–5h，T6–T8 4–7h，合计 14–24h；部署扫码与素材授权另计。P0 是发布阻断项，P1 可在 P0 后交付，P2 动效不影响验收。

### 7.1 待确认与默认

| 事项 | 默认决策 / 实施前需核实 |
|---|---|
| 首屏 LF 跳转 | 默认采用现有 `device.html?code=`，不做重复 API 查询；验证 IME、未知编号、URL 编码 |
| 实际部署域名 | 未提供；不得虚构，部署时确认 `PUBLIC_BASE_URL`、HTTPS、手机可达与 Host |
| 建筑照片署名 | 原项目 Rolf Baur 与 Commons 当前 Zhou Yi 不一致；发布前核对同源文件与署名，无法确认时替换为已授权图片或暂不使用 |
| 设备摄影 | 未提供授权照片或图片字段；默认使用线图，无新上传功能 |
| 学校校徽 | 默认不使用；仅在明确授权和身份说明后另评估 |
| 卡片数量 | 默认每批6台，若将来设备数量很大再讨论公开 API 分页 |
| 状态标签 | 使用现有 `getStatusText()` 实际文本；线框用“空闲/使用中/维修中”作为视觉说明，如实际映射不同以统一现有业务词为准 |
| 测试环境 | 正式基线 Node24+；本轮在临时副本的 Node v22.16.0 环境执行原版 node --test，15 项通过、0 失败；非正式运行基线，仍须在 Node24+ 重新验证；历史 Edge 记录不能冒充新版测试 |

## 8. 验收矩阵（实施后执行，当前全部为待执行）

| ID | 环境/操作 | 通过条件 |
|---|---|---|
| V01 | 1440×900，首屏 | 页头、品牌 H1、LF 输入、查询、目录和角色可见；照片右栏、署名正确；无重叠 |
| V02 | 390×844，iOS/Android | 任务先于照片，编号输入/按钮、目录、教师入口首屏；不依赖菜单；无横向溢出 |
| V03 | 360×640 | 主要查询控件首屏、正文可滚读，44px 控件；菜单可操作，声明不永久隐藏 |
| V04 | 768×1024 | 两列设备卡、自然 Hero、连续步骤、无固定元素遮挡 |
| V05 | 320px 或 200% zoom | 不产生横向滚动（除必要特殊内容）、长编号/名称可换行，输入和焦点可见 |
| V06 | 键盘 Tab/Shift+Tab/Enter/Space/Esc | skip link 到 main；菜单打开/关闭；锚点和角色可达；流程方向键有效，无焦点陷阱 |
| V07 | reduced motion/短屏 | 停用滚动联动、parallax、循环光效，五步完整可读，照片无视差 |
| V08 | 中文 IME 搜索、LF 输入 | 拼音组合期间不筛选或误提交；compositionend 后稳定筛选；正确输入空格/小写规范化 |
| V09 | 空/格式错误 LF | 就地可读错误、焦点留输入、无错误跳转；修正后可提交 |
| V10 | 已存在/不存在 LF | 真实数据库 code 跳到正确公开详情；不存在提示真实404，不展示假设备 |
| V11 | 目录慢网、加载 | 占位/加载文案，无假计数、无跳焦；主任务可独立使用 |
| V12 | 空库/无匹配 | 两种文案区分；清除后恢复；更多按钮只在需要时出现 |
| V13 | 首次失败、重试成功 | 错误和重试可达，单飞、重试后真实数据恢复 |
| V14 | 已成功后刷新失败 | 保留旧结果、显式旧数据提示和上次成功时间；焦点/筛选不丢 |
| V15 | 老设备状态、编辑、新增、删除 | API 下一次刷新同步；焦点仍存在则保留；被删有合理后备；状态文本不是预约承诺 |
| V16 | 卡片详情、二维码 | 真实 id 详情与二维码对应；SVG MIME 正确；无认证跳转 |
| V17 | 手机扫码真实部署标签 | 码内容可达 origin，设备 id、LF、公开详情一致；失败可用编号（部署后实测） |
| V18 | 未登录点击预约并登录学生 | `next` 仅同源允许路径，登录后同一 id 预约面板，不回首页 |
| V19 | 已登录学生/教师/管理员、维修设备 | 学生直达；教师/管理员提示；维护按钮禁用；使用中仍可查询未来时段 |
| V20 | 删除设备及非法回跳 | 旧码/编号给清晰错误；外站 next 不生效、角色不匹配不提升权限 |
| V21 | 五步流程 | 5步骤/状态完整，均标示意，键盘及手机可读，CTA 链接真实 |
| V22 | 业务完整回归 | `npm test` Node24+；学生预约冲突/取消/报修/通知，教师审批/维修/设备CRUD/统计，管理员用户 API |
| V23 | 图片失效、慢网、外站断网 | 首屏任务和正文可用；无强制 CDN 请求；署名可见；WebP/JPEG正确选择 |
| V24 | 无障碍/安全 | 关键对比达标、焦点不遮挡、label/aria-live 正确；含 HTML 的设备名安全显示；无 console error |
| V25 | 资产与声明 | 两照片作者来源许可正确；校训正确，无校徽、虚假合作、真实个人记录或示意二维码混淆 |

验收操作：以原始数据库**副本**启动 `npm start`，使用测试环境设备查询实际编号；分别模拟网络失败、空库、空筛选、维护和占用，不修改交付包内数据库。记录浏览器版本/视口、操作、实际结果、截图路径和失败修复；真实扫码仅在部署可达后完成。`npm test` 历史通过不能代替改版后的执行。性能目标：无新增运行时依赖；手机不下载桌面大图；LCP≤2.5s、CLS≤0.1 作为在稳定测试环境下的建议目标，记录节流配置与测值，不承诺现有性能。

## 9. 交付说明

本规范由原始合并包重新独立构建；线框（SVG/PNG）采用真实页面顺序和中英文辅助标注，示例卡片非数据库记录。本轮未修改业务、未实现页面、未进行新版浏览器端运行验收；原包截图已审阅，在临时副本使用 Node v22.16.0 执行原版 API 测试 15 项全部通过（含父测试容器），正式 Node24+ 环境仍待验；外部资料见配套来源。Codex 从本文件 §0、§7 开始执行，§3 为需求正文，§8 为发布门槛。
