# LabFlow 1.5.0 改动说明（2026-11-29）

在 `LabFlow-Workspace-Redesign-Admin-1.4.1` 基础上新增三组功能：设备图片与型号、账号中心、预约签到与爽约管控。数据库版本 `user_version` 从 1 升到 3，旧库启动时自动迁移，**不需要删库**。

## 一、设备图片与型号

| 位置 | 说明 |
| --- | --- |
| `src/schema.sql` | `devices` 新增 `model`、`image_name`、`image_mime`；`reservations` 新增 `device_model_snapshot`，历史记录保留当时的型号 |
| `src/db.js` | `migrateSchema()` 用 `ALTER TABLE` 补列，幂等；种子数据补上真实型号（DS-1102Z-E 等） |
| `src/images.js` | 新增：`IMAGE_TYPES`、`sniffImageMime`、`decodeImageDataUrl`、`safeOriginalName`，报修照片与设备图片共用 |
| `src/services/deviceImages.js` | 新增：写盘 → 更新数据库 → 删除旧文件的顺序，失败不留坏引用 |
| `src/routes/devices.js` | `GET/POST/DELETE /api/devices/:id/image` |
| `src/services/devices.js` | `mapDevice` 输出 `model` 与 `imageUrl`；关键词搜索覆盖型号；设备重命名/改型号同步快照 |

接口约定：

- `GET /api/devices/:id/image` 公开，带 `Cache-Control: public, max-age=300`，返回真实 MIME。
- `POST /api/devices/:id/image` 教师/管理员，body `{ data: "data:image/png;base64,..." }`，≤2MB，声明类型必须与文件头一致。
- `DELETE /api/devices/:id/image` 教师/管理员，清除字段并删文件。

前端：教师端新增/编辑设备弹窗增加型号输入、图片选择、预览与清除；设备表格显示缩略图与型号；学生端设备卡片、详情页、首页目录、扫码落地页全部显示图片，没有图片时回退到类型图标。

## 二、账号中心

| 位置 | 说明 |
| --- | --- |
| `src/services/profile.js` | 新增：`sessionPublicId`、`getProfile`、`updateProfile`、`changePassword`、`listSessions`、`revokeSession`、`revokeOtherSessions` |
| `src/routes/profile.js` | 新增 6 条路由，改密码带 5 次/10 分钟限流 |
| `src/app.js` | 注册路由，新增 `passwordAttempts` 用于改密限流 |
| `public/account.html`、`public/account.js` | 新增账号设置页：基本资料、修改密码、登录设备 |
| `public/ui.js` | 账户菜单顶部账号信息块改为链接，直达 `account.html` |

接口：

- `GET /api/me`：`{ user, session: { id, expiresAt }, editable }`
- `PATCH /api/me`：只接受 `displayName`、`email`；`username`/`role`/`active`/`password` 返回 `400 PROTECTED_FIELD`
- `POST /api/me/password`：校验当前密码，改完 `DELETE FROM sessions WHERE user_id = ? AND token_hash != 当前`
- `GET /api/me/sessions`：只返回 16 位会话指纹，不返回令牌哈希
- `DELETE /api/me/sessions/:id`：不能下线当前会话（`409 CANNOT_REVOKE_CURRENT`）
- `POST /api/me/sessions/revoke-others`

## 三、预约签到与爽约管控

预约状态机扩为 7 个状态：`pending → approved → checked_in → completed`，另有 `rejected`、`cancelled`、`no_show`。

| 规则 | 实现 |
| --- | --- |
| 签到窗口 | 开始前 15 分钟（`CHECKIN_OPEN_MINUTES`）到时段结束，早到 `CHECKIN_NOT_OPEN`，超时 `CHECKIN_CLOSED` |
| 重复签到 | `409 ALREADY_CHECKED_IN` |
| 归还 | `checked_in → completed`，写 `returned_at`，设备立即释放；学生本人或教师均可操作 |
| 教师标记爽约 | 仅 `approved` 且已到开始时间（`RESERVATION_NOT_STARTED`） |
| 自动爽约 | 调度器每 30 秒扫描：时段结束 + 30 分钟仍未签到 → `no_show`，只处理最近一天的记录，避免重启后改写旧历史 |
| 爽约限制 | 近 90 天累计 3 次（`NOSHOW_LIMIT`、`NOSHOW_WINDOW_DAYS`）→ `POST /reservations` 返回 `409 NO_SHOW_LIMIT` |
| 冲突判定 | `EFFECTIVE_STATUS_SQL`、创建与审批、设备删除保护都把 `checked_in` 计入占用 |

前端：学生「我的预约」增加签到/归还按钮与爽约提示条；教师预约表新增「使用中」「爽约」筛选和「标记爽约」操作；状态文案与配色补齐 `checked_in`、`no_show`。

## 四、数据库迁移

启动时 `migrateSchema()` 按需执行，全部幂等：

1. `devices` 补 `code`、`model`、`image_name`、`image_mime`。
2. `reservations` 缺少 `checked_in_at` 时重建表（SQLite 无法就地放宽 `CHECK` 约束）：建新表 → 复制数据 → 删旧表 → 改名 → 重建索引，整个过程在 `BEGIN IMMEDIATE` 内，`foreign_keys` 临时关闭。
3. 最后写入 `PRAGMA user_version = 3`。

实测：用 1.4.1 自带的旧库启动，`user_version` 变为 3，原有 3 条预约完整保留，8 个页面全部 200。

## 五、验证结果

- `node --test`：**21 项全部通过**（原 15 项 + 新增 6 项）。
- 新增用例覆盖：资料修改与越权拦截、改密后其他会话失效、会话列表与下线、图片上传/公开读取/清除、型号搜索与预约快照、签到窗口与归还释放设备、爽约标记与次数封禁。
- 真实 HTTP 联调：上传 PNG → 匿名 GET 返回 `image/png`；`/api/me` 正常；未到窗口签到返回 `409`；旧库迁移后页面全部可访问。

## 六、没有做的部分

- 设备图片只做单图，未做多角度图库。
- 爽约限制只按次数硬拦截，没有申诉/管理员豁免入口。
- 通知仍是站内信，未接邮件或短信。
