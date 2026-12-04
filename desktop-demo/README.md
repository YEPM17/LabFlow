# LabFlow · 福州大学实验室管理前端演示

基于 [LabFlow-Frontend2](https://github.com/huang060321/LabFlow-Frontend2) 重构的桌面浏览器 Web 项目。无需安装依赖，不包含后端、APK 或移动端应用。

## 启动

在项目根目录运行：

```bash
python -m http.server 8765
```

然后在电脑浏览器打开 `http://127.0.0.1:8765/`。也可直接打开 `index.html`，但建议通过本地服务器运行，以保持浏览器存储行为一致。首页右上角可随时进入工作台，不必滚动完展示页。

## 页面

| 文件 | 内容 |
| --- | --- |
| `index.html` | 沉浸式首页，含设备数据联动、滚动叙事、真实校园摄影及入口 |
| `login.html` | 学生和教师角色演示登录 |
| `student.html` | 学生设备目录、搜索与状态筛选、详情、预约、取消预约、报修与记录 |
| `teacher.html` | 教师数据概览、审批、报修处理、设备新增、编辑、状态管理与删除 |

## 业务与数据

保留了原项目的 `data.js` 数据结构和浏览器 `localStorage` 存储。登录使用 `sessionStorage`，任意姓名与口令都能进入，只用于演示，不连接福州大学统一身份认证。初始设备及实验室编号都是示例数据，**不代表真实校内设备或房间**。不同浏览器之间不共享数据。

本次补上了原项目缺失的设备编辑功能。修改设备名称时，相关预约与报修记录中的名称一并更新。学生设备列表增加状态筛选；教师统计仍从当前浏览器的实际记录计算。工作台使用页面内提示和确认弹窗，避免在高频操作中被浏览器原生 `alert` 打断。

## 动效

首页使用首屏文字入场、滚动进度、实景照片视差、文字遮罩、设备切换、固定叙事区与分段状态更新。滚动监听使用 `requestAnimationFrame` 合并更新，主要变化作用于 `transform`、背景裁切和文本遮罩。工作台的切换和反馈更轻量。系统启用 `prefers-reduced-motion` 时会取消主要空间运动。

## 图片来源与授权

- `assets/fzu-lake.jpg`：FradonStar 摄影，[Artificial Lake in Fuzhou University](https://commons.wikimedia.org/wiki/File:Artificial_Lake_in_Fuzhou_University.jpg)，CC BY-SA 4.0。网页中使用缩略版本并在首屏标注作者与授权。
- `assets/fzu-campus-building.jpg`：Rolf Baur 摄影，[Fuzhou Daxue 01](https://commons.wikimedia.org/wiki/File:Fuzhou_Daxue_01_(Rolf_Baur).jpg)，公共领域。网页中标注作者与授权。

校园与校训文字参考福州大学官网；图片是真实校园摄影，**不是福州大学官网提供的图片**。本站是独立的前端概念作品，不是福州大学官方系统，也未使用官方校徽。

## 设计参考

设计过程参考了 UI UX Pro Max、Impeccable、Anthropic Frontend Design、Web Interface Guidelines 与 Elaya AI Design Skills 的 `SKILL.md`。主要采用其中关于视觉系统、操作界面信息密度、键盘焦点、状态反馈、动效节制及减少动态效果的建议。项目运行时不依赖这些技能仓库。

## 已知限制

- 模拟登录没有身份验证或权限安全边界，不适合处理真实数据。
- `localStorage` 容量有限，故障图片限制为 2 MB；数据不支持跨浏览器同步。
- 预约与设备记录为浏览器本地演示，不含真实校内设备接口、课程表、审批通知或审计日志。
- 首页面向桌面浏览器设计；不提供移动端应用。
