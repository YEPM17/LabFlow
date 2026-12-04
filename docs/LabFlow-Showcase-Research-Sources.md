# LabFlow Showcase — 研究与素材来源

日期：2026-11-28。主规范为 `LabFlow-Showcase-Design-Spec.md`。以下为本轮重新读取/核对的项目和网页；只借设计原则及行为，不复制参考站代码、图片、商用模板或标识。网页可访问指本轮成功读取文本，不等于实机逐帧验证交互。各组件许可证未逐一做法律审计；若后续决定复制任何代码，必须先单独核对许可证及版权头，本方案无需复制。

## A. 原项目证据

| 文件 | 本轮观察 |
|---|---|
| `START-HERE.md` | 九区块、逐块六项、真实功能与返回 ZIP 要求 |
| `LabFlow/README.md`、`docs/SHOWCASE.md`、`QR-FEATURE.md` | 全栈/离线分离；角色、二维码编号、历史15项测试和四视口验证、部署未验 |
| `current-showcase/Showcase-1440.png` | 1440×900 满屏深色湖景、左侧主文案、查询与目录按钮，顶部导航与通用工作台 |
| `current-showcase/Showcase-390.png` | 390×844；主按钮和目录有，但没有直接输入、角色分流；底部非官方字隐藏 |
| `public/index.html`, `home.css`, `home.js` | 当前锚点、媒体源、搜索、ticker/左右切换、刷新、sticky、IME、窄屏处理 |
| `public/device.js`, `login.js`, `student.js`, `teacher.js`, `data.js` | 公开详情及回跳、角色和服务端 API；真实业务入口保持 |
| `src/routes/devices.js`, `src/services/devices.js`, `src/ids.js`, `docs/API.md` | `devices` 列表形状、有效状态、公开编号与 QR、认证权限；无照片字段 |
| `docs/design/qr-stickers/` | 历史贴纸样例、模板及生成清单，不等同部署实际码 |

## B. 设计参考索引（直达链接）

| 编号 / 来源、组件 | 直达链接 | 借鉴细节与原生适配 / 不采用 |
|---|---|---|
| R1 Aceternity UI — Floating Navbar | https://ui.aceternity.com/components/floating-navbar | 轻量导航轮廓、滚动态背景；CSS sticky+160ms过渡；不复制其隐藏行为，不能让任务入口消失 |
| R2 Aceternity UI — Bento Grid | https://ui.aceternity.com/components/bento-grid | 模块分组、主次面积、内容边距；CSS Grid 实现 Hero、理念、角色分流；目录卡等宽，不强行不规则拼贴 |
| R3 GOV.UK Design System — Text input | https://design-system.service.gov.uk/components/text-input/ | 可见 label、帮助文案、输入可独立于占位；原生 input、form；仅借交互和可访问结构 |
| R4 GOV.UK Design System — Error message | https://design-system.service.gov.uk/components/error-message/ | 就地输入错误、关联帮助与错误；LF 格式错时聚焦输入，不用服务错误样式代替错误类型 |
| R5 Magic UI — Animated List | https://magicui.design/docs/components/animated-list | 条目出现提示；真实设备更新可选180ms以内淡入，不模拟通知/自动添加/循环；WAAPI 或纯 CSS |
| R6 Magic UI — Animated Beam | https://magicui.design/docs/components/animated-beam | 连接节点展示关系；静态贴纸→详情→预约路径，必要时一次300ms反馈；无循环动画 |
| R7 Aceternity UI — Sticky Scroll Reveal | https://ui.aceternity.com/components/sticky-scroll-reveal | 文本逐段与固定内容同步；CSS sticky、IntersectionObserver或原 rAF；手机/短屏/减少动效使用连续步骤；不滚动劫持 |
| R8 Magic UI — Border Beam（备选，不纳入默认实现） | https://magicui.design/docs/components/border-beam | 仅在明确用户触发反馈时考虑短时边框强调；不使用默认持续光效，不装框架 |
| R9 GOV.UK Design System — Components | https://design-system.service.gov.uk/components/ | 服务型组件以任务和语义组织；页尾/表单借清晰结构，不移植政府视觉语言 |
| R10 W3C — WCAG 2.2 | https://www.w3.org/TR/WCAG22/ | AA对比、键盘、焦点不遮挡、目标尺寸等；44px为本项目更严格设计目标，不宣称认证 |

本轮以上页面可读取。原任务书提供 MotionSites、Showreel、Uiverse、React Bits、Anime.js 等候选；本方案不需要新增复杂动效，未逐一核实这些站的具体案例，不把它们列为实施依赖或已验证案例。原生实现比引入框架更贴合 LabFlow 零依赖约束。GOV.UK 组件索引声明代码 MIT；本设计不使用其代码或品牌；其他参考组件许可不做推断。

## C. 现实校园语境与素材权利

| 资料/资源 | 直达链接 | 核对结果与适配 |
|---|---|---|
| 福州大学福建省高校测试中心：关于启用测试服务平台手机客户端的通知（2023-09-22） | https://iamc.fzu.edu.cn/info/1008/3288.htm | 现实有移动预约、审批、账户管理；不能推导 LabFlow 是官方平台 |
| 福州大学材料学院开放及半开放仪器设备管理办法（2019-08-31） | https://cl.fzu.edu.cn/info/1044/3396.htm | 部分设备有培训/资格及管理员职责；LabFlow 不虚构这些校验 |
| 福州大学校标校训 | https://www.fzu.edu.cn/xxgk/xbxx.htm | 官网校标与校训释义；仅使用文字与自有字标；不等于获得官方校徽授权 |
| 同校标校训原项目链接 | https://www.fzu.edu.cn/info/1044/1004.htm | 本轮页面可访问，可保留；正文链接建议用学校概况入口 |
| 人工湖 | https://commons.wikimedia.org/wiki/File:Artificial_Lake_in_Fuzhou_University.jpg | 原页作者 FradonStar，CC BY-SA 4.0；本地已有裁切/编码版本，署名、来源、许可、变更说明必须保留 |
| 人工湖许可证 | https://creativecommons.org/licenses/by-sa/4.0/ | 改编图按相同或兼容许可分发；不意味着整站代码适用此许可证 |
| 校园建筑 | https://commons.wikimedia.org/wiki/File:Fuzhou_Daxue_01_(Rolf_Baur).jpg | 当前 Commons Summary/文件历史均标作者 Zhou Yi，公共领域声明；原项目称 Rolf Baur。**署名冲突，必须核对本地文件与 Commons 原图、出处及授权，若确为此文件，应按当前页面修正；无法确认时不对外发布此图。** 本轮不改原代码、图片或旧文档。 |
| QR 示意、仪器线稿 | 项目内 `docs/design/qr-stickers/sticker-template.svg`、`public/index.html` | 仅基于自身设计；不能把历史 QR 或随机真实照片当线上设备图 |

## D. 取舍与验证边界

- 本轮未进行访谈、真实手机跨网络扫码、新版浏览器测试、生产域名核验或组件许可证完整审计。
- 当前原始截图和现有源码足以审查现状；实际部署测试需 Node24+、数据库副本及可达域名。
- 校园建筑照片署名冲突是发布阻断核查项，不影响以原包进行设计与开发。
- 线框是静态规划、设备卡内容为示例，不能解释为当前服务器真实结果。

- 原版 API 基线：在临时副本使用 Node v22.16.0 执行 `node --test`，退出码 0，15 项通过、0 失败。Node24+ 是项目规定环境；本轮未验证改版页面，因为尚未实施。
