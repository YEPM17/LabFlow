# 设备二维码与扫码直达（本次新增）

## 新增能力

1. **后端即时生成二维码**：`GET /api/devices/:id/qr.svg`，公开接口，返回 `image/svg+xml`。
   - 内容为 `${PUBLIC_BASE_URL}/device.html?device=<id>`；
   - `PUBLIC_BASE_URL` 未设置时使用请求的 `Host`，所以从部署地址访问即为部署地址；
   - 设备新增后无需任何额外操作，取该 URL 即可得到新设备的码；
   - 设备详情响应新增 `qrUrl` 字段，前端可直接使用。
2. **公开设备页**：`public/device.html` + `device.js`，未登录即可查看设备名称、类型、位置、状态与描述。
   - 点"预约这台设备"：未登录跳 `login.html?next=/student.html?device=<id>`；
   - 登录成功后回到该设备的预约面板；已登录学生直接进入；
   - 教师/管理员只能查看，预约按钮提示改用学生账号。
3. **设备预约编号**：每台设备自动生成 `LF-XXXXXX`（6 位，字符集 `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`，去掉 0/O、1/I），带唯一索引。
   - 扫码失败时，在公开设备页顶部输入编号即可查询；
   - 学生工作台的"按编号查询"同时接受数字 ID 和预约编号；
   - 贴纸上印有该编号，设备详情接口与列表接口都会返回 `code`。

## 变更文件

```text
src/qr.js                    新增：QR SVG 渲染封装
src/vendor/qrcode.cjs        新增：qrcode-generator 1.4.4（MIT，单文件）
src/ids.js                   新增：预约编号生成（LF-XXXXXX）
src/schema.sql               devices 增加 code 列与唯一索引
src/db.js                    启动时迁移并回填旧设备的编号
src/routes/devices.js        新增 GET /api/devices/:id/qr.svg、GET /api/public/devices/code/:code
src/services/devices.js      mapDevice 增加 code / qrUrl；新增 getDeviceByCode
src/config.js                新增 PUBLIC_BASE_URL
public/device.html           新增：公开设备页（含编号输入框）
public/device.js             新增：公开设备页逻辑与预约入口
public/student.js            按编号查询支持 LF 编号；详情显示编号
public/data.js               401 跳转带 next
public/login.js              登录后按 next 回跳（同源 + 角色校验）
test/api.test.js             新增二维码、编号查询用例
.env.example                 新增 PUBLIC_BASE_URL
README.md / docs/API.md / docs/ARCHITECTURE.md   文档同步
```

## 验证

```bash
node test/api.test.js        # 15 项全部通过（含二维码与编号查询）
curl -i http://127.0.0.1:3000/api/devices/1/qr.svg
curl -i http://127.0.0.1:3000/api/public/devices/code/LF-CVVWE8
```

返回应为 `200`、`Content-Type: image/svg+xml`，SVG 的 `<desc>` 中包含
`http://127.0.0.1:3000/device.html?device=1`。

## 部署注意

- 生产环境务必设置 `PUBLIC_BASE_URL=https://<域名>`，否则二维码会按请求的 Host 生成；用 localhost 生成的码打印后无法扫描。
- 二维码接口是公开的，只暴露设备编号与跳转地址，不返回学生或预约数据。
- `src/vendor/qrcode.cjs` 为 MIT 许可的第三方单文件（qrcode-generator 1.4.4），已保留原始版权头；引入理由：项目坚持零 npm 依赖，但二维码必须在后端离线生成。

## 已知限制

- 二维码接口只出码，不出整张贴纸；贴纸排版仍由 `scripts/make-stickers.mjs` 生成，可改为拉取该接口的 SVG 后内联。
- 登录回跳只允许 `student.html` / `teacher.html` 两个页面，且登录角色必须匹配，避免开放重定向。
- 扫码后若设备已被删除，设备详情会提示"未找到该设备"。
