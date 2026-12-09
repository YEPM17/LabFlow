# LabFlow · 实验室设备预约平台（全栈版 v1.5.1）

在已完成前端的基础上补齐的后端实现，并已将学生端、教师端和首页从浏览器 `localStorage` 迁移到真实 REST API。项目可直接在本地运行，无需安装数据库、npm 依赖或构建工具。

## 界面预览

| 登录 | 学生工作台 |
| --- | --- |
| ![登录页](docs/screenshots/01-login.png) | ![学生工作台](docs/screenshots/02-student.png) |

| 教师总览 | 移动端 |
| --- | --- |
| ![教师总览](docs/screenshots/03-teacher.png) | ![移动端学生工作台](docs/screenshots/04-student-mobile.png) |

## 快速启动

要求：Node.js 24 或更高版本（使用内置 `node:sqlite`）。

Windows 下双击 `start.bat`，或在项目目录执行：

```powershell
node src/server.js
```

浏览器打开 <http://127.0.0.1:3000/>。

演示账号：

| 身份 | 用户名 | 密码 |
| --- | --- | --- |
| 学生 | `student` | `Student@2026` |
| 教师 / 实验室管理员 | `teacher` | `Teacher@2026` |
| 系统管理员 | `admin` | `Admin@2026` |

登录页选择身份会自动填入对应演示账号。系统管理员登录后进入独立管理前端，可新增账号、修改角色、启停账号并重置密码。

## 演示环境（答辩与连演前必读）

演示数据会被上一轮操作污染，连续切换学生、教师、管理员之前先重置：

```powershell
npm run demo:reset     # 删除演示库并重建：账号、设备、预约、通知、报修，结束时打印自检结果
node src/server.js
```

`demo:reset` 会清空 `data/labflow.db` 再重新写入种子数据，重复执行结果一致；自检不过会以非零码退出，便于发现种子数据缺失。

局域网演示（手机或其他电脑访问）：

1. 在 `.env` 中设置 `PUBLIC_BASE_URL=http://<演示机IP>:3000`，未设置时按请求的 `Host` 生成；
2. 重启服务，手机访问 `http://<演示机IP>:3000/`，实际可达地址以 `GET /api/net` 返回为准；
3. 换网段后 IP 会变，**必须重设 `PUBLIC_BASE_URL` 并重新生成二维码贴纸**（`node scripts/make-stickers.mjs`），否则已打印的码仍指向旧地址，扫码会打不开。

## 1.5.1 更新

- 教师端设备二维码改为工作台内弹窗预览，不再直接离开当前页面。
- 二维码弹窗支持返回设备管理和打开对应设备详情。

## 1.5.0 新增

- **设备型号与实物图片**：`devices` 增加 `model`、`image_name`、`image_mime`；教师可上传 JPG/PNG/WebP（≤2MB，按文件头校验真实类型）并在更换时自动删除旧文件；学生设备卡片、详情页、首页目录和扫码落地页都会显示图片与型号，搜索也支持型号。
- **账号中心**：`/api/me` 系列接口支持修改姓名与邮箱、修改密码（校验当前密码，改完只保留当前会话）、查看登录设备并按设备下线；用户名、角色、启用状态属于管理员字段，自助修改一律返回 `PROTECTED_FIELD`。
- **预约签到与爽约管控**：预约状态扩展为 `pending → approved → checked_in → completed`，另有 `no_show`；签到窗口为开始前 15 分钟到时段结束，归还后设备立刻释放；教师可手工标记爽约，后台调度器在时段结束 30 分钟后自动判定，近 90 天累计 3 次爽约将暂停预约资格。

以上改动通过 `migrateSchema()` 幂等升级，旧数据库（`user_version = 1`）启动时自动补列并重建预约表，无需删库。

## 已实现功能

- 账号认证：本地账号、scrypt 密码哈希、HTTP-only 会话 Cookie、30 分钟无操作失效、登录限流。
- 角色权限：学生、教师/实验室管理员、系统管理员；接口层与服务层双重校验。
- 账号中心：自助修改资料与密码、登录设备管理与批量下线。
- 设备档案：型号字段、实物图片上传与公开展示、按型号搜索。
- 签到与爽约：签到窗口校验、归还设备、教师标记与后台自动判定、爽约次数限制。
- 设备目录：搜索、按实验室/类型/状态筛选、实时有效状态、设备新增/编辑/状态切换/删除。
- 预约闭环：0.5–4 小时时段、30 分钟步进、实验室开放时间校验、并发冲突检测、审核、拒绝原因、取消截止规则。
- 报修闭环：故障标题/描述、最多 3 张照片、图片类型与大小校验、报修工单、开始维修/维修完成、设备状态联动。
- 通知中心：预约审核结果、报修进度、新工单提醒、预约开始前 15 分钟提醒。
- 统计：设备状态、预约状态、报修状态、近 7 天预约量、批准时长、设备利用率、高峰时段。
- 数据一致性：预约创建/审核、报修状态变更、设备删除保护均在 SQLite 事务中执行。
- 历史可追溯：设备删除后，历史预约/报修保留名称快照，`deviceId` 置空。
- 前端适配：保留原有视觉与动效，新增通知中心、筛选器、报修多图、周统计和移动端布局修正。

## 目录

```text
LabFlow-Backend-2026-11-11/
├─ public/                 前端页面（已接入 API）
├─ src/
│  ├─ server.js            启动、优雅退出、提醒调度
│  ├─ app.js               HTTP 管线、认证、CSRF、错误处理
│  ├─ routes/              REST 路由
│  ├─ services/            业务规则与事务
│  ├─ schema.sql           数据库结构
│  ├─ db.js                建库、初始数据
│  ├─ session.js           会话 Cookie
│  └─ security.js          scrypt 与令牌哈希
├─ test/api.test.js        端到端 API 测试
├─ scripts/seed-demo.js    可选演示数据
├─ docs/API.md             接口文档
├─ docs/ARCHITECTURE.md    架构与安全说明
├─ data/                   SQLite 数据库与上传照片（运行时生成）
├─ start.bat               Windows 启动脚本
└─ package.json            零运行时依赖
```

## 数据与配置

默认配置见 `.env.example`，可按需创建 `.env`。常用变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | HTTP 端口 |
| `HOST` | `127.0.0.1` | 监听地址 |
| `DB_PATH` | `data/labflow.db` | SQLite 文件 |
| `UPLOAD_DIR` | `data/uploads` | 报修照片目录 |
| `SESSION_IDLE_MINUTES` | `30` | 会话空闲超时 |
| `UTC_OFFSET_MINUTES` | `480` | 校区本地时间偏移（东八区） |
| `LAB_OPEN_TIME` / `LAB_CLOSE_TIME` | `08:00` / `22:00` | 可预约开放时间 |
| `MIN_BOOKING_MINUTES` | `30` | 最短预约 |
| `MAX_BOOKING_HOURS` | `4` | 最长预约 |
| `CANCEL_CUTOFF_MINUTES` | `30` | 已批准预约的取消截止 |
| `MAX_BODY_MB` | `10` | JSON 请求上限 |
| `COOKIE_SECURE` | `false` | HTTPS 部署时设为 `true` |

重置数据：停止服务，删除 `data/labflow.db` 及 `data/uploads/` 中的照片，再次启动即可重新生成设备和演示账号。

可选演示数据（今日历史已批准预约、明日已批准预约、待审核预约、待处理报修）：

```powershell
node scripts/seed-demo.js
```

## 测试

```powershell
node --test
```

测试使用独立临时数据库，覆盖登录、筛选、预约冲突、审核、取消截止、报修与照片权限、设备删除保护、管理员保护和统计接口。

## 接口

完整接口见 [`docs/API.md`](docs/API.md)。常用入口：

- `POST /api/auth/login`
- `GET /api/devices?q=&status=&room=&type=`
- `GET /api/devices/:id/availability?date=&start=&end=`
- `POST /api/reservations`
- `POST /api/reservations/:id/review`
- `POST /api/repairs`（JSON + base64 照片）
- `GET /api/notifications`
- `GET /api/stats/overview?days=7`

前端与 API 同源部署，未开启跨域访问。

## 关键业务规则

- 有效设备状态由“配置状态 + 当前正在进行的已批准预约”共同计算：`maintenance` / `reserved` / `available`。
- 预约时间必须晚于当前时间，按 30 分钟对齐，单次 0.5–4 小时，且在 08:00–22:00 内。
- 新预约会与同设备同日的待审核、已批准记录做重叠校验；批准时再次与已批准记录校验。
- 已批准预约必须在开始前 30 分钟取消；待审核预约可取消至开始时间。
- 开始维修会将设备置为维修中；最后一条处理中报修完成后恢复空闲。
- 设备存在待审核/已批准预约或待处理/处理中报修时禁止删除。

## 安全说明

- 密码只保存 scrypt 哈希；会话令牌只保存 SHA-256 哈希。
- Cookie 为 `HttpOnly`、`SameSite=Lax`，每次认证请求滑动续期。
- 非安全方法校验 `Origin`/`Host` 与 `Sec-Fetch-Site`。
- 报修照片校验文件签名，随机文件名存储，读取时校验归属。
- 响应启用 CSP、禁止 iframe 嵌入、`nosniff` 与权限策略。
- 生产部署必须使用 HTTPS 并设置 `COOKIE_SECURE=true`，同时按 `docs/ARCHITECTURE.md` 迁移 SSO、PostgreSQL 与对象存储。

## 与 SRS 的差异

本项目用于课程演示与本地验收：

- 目标机器没有 PostgreSQL 服务，因此使用 Node 24 内置 SQLite；接口、事务与索引已按可迁移结构分层。PostgreSQL 部署改造点列在 `docs/ARCHITECTURE.md`。
- 未接入福州大学统一身份认证，使用本地演示账号；密码不以明文保存。
- 邮件提醒未配置 SMTP，预约前 15 分钟提醒以站内通知实现。
- 管理员用户管理已提供 REST API，但没有单独的第三个前端工作台；教师端覆盖设备与审核操作。
- 前端已有“按设备编号查询”的扫码入口；现有界面没有定义独立的借出/归还按钮，因此本次未增加 `checkout/return` 状态，后续可在预约记录上扩展。
- 维修流程覆盖“开始维修/维修完成”，维修备注字段尚未加入现有前端。
- 前端仍以中文为主，接口错误码使用英文；完整双语化属于后续工作。

## 前端来源

视觉与页面结构来自原 `LabFlow-Desktop-Web-2026-10-31` 前端；本次只改造数据层、补充后端功能与少量必要的交互/响应式样式，保留原有品牌视觉与非官方演示声明。

## 合并版入口

- [合并说明、Showcase 调研与验证](docs/SHOWCASE.md)
- [二维码、编号与贴纸](QR-FEATURE.md)
- [原桌面离线演示](desktop-demo/README.md)
