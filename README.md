# LawyerGrow

律师获客 AI 工作台。已完成 **T0 环境初始化**、**F1 账号与律师档案**、**F2 内容创建**、**T5 模型网关 + 脱敏**、**F3 AI 文案生成**、**F5 合规与风险检查（T7）**、**F4 模板封面渲染（T8）**、**F6 人工审核与版本（T9）**、**F7 内容库与导出（T10）**、**F8 获客归因轻量（T11）**、**F9 用量与配额（T12）**、**T13 运营后台（简版）** 与 **T14 端到端联调 + 种子试用（MVP 收官）**：Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui + Prisma + 本地 PostgreSQL 测试库 + Auth.js（NextAuth）+ 服务端境内模型网关（OpenAI 兼容）+ 结构化内容生成流水线 + 两层风险检查（规则层 + AI 复核层）+ satori/sharp 模板封面渲染 + 人工确认状态机与版本历史 + 内容库列表（状态筛选/搜索）与 fflate 打包导出（Markdown + 封面）+ 渠道码展示与发布回填（平台/链接/时间 + 咨询来源手动登记）+ 本月用量看板与套餐配额（达配额提示 + 网关配额守卫防超额）+ 平台运营后台（租户列表 / 套餐配额调整 / 跨租户用量查看，环境变量指定运营）+ 全链路端到端联调（注册→内容→生成→风险→确认→封面→导出→发布归因→运营后台，52 项检查）与种子试用工具（`docs/08-T14-验收清单与种子试用.md` + `种子律师试用记录表.xlsx`）。

> 原型阶段只使用测试或脱敏数据，不录入真实当事人敏感信息。手机号登录为原型简化方案（未做短信验证），上线前必须补充手机号实名核验。**第一期手动发布，不做自动发布**；F8 已实现**手动**发布回填与咨询来源登记（渠道码归因展示），平台 OAuth/自动发布/H5 自动归因仍属后续。

## F1 已实现功能

- 注册 / 登录 / 退出：邮箱或手机号 + 密码；注册时自动创建独立租户（Tenant）+ 用户（User）+ 空档案。
- 律师档案：姓名、律所、业务领域、简介、头像上传。
- 风格配置：表达风格、常用结构、禁用词。
- 租户隔离：所有查询先按会话中的 `tenantId` 过滤，不同律师数据互相不可见。
- 审计日志：注册、登录、退出、档案/头像更新均按租户写入 `AuditLog`。
- 密码用 bcrypt 哈希存储；密钥仅存在于服务端环境变量。

## F2 已实现功能（内容创建）

- 新建内容任务：输入**选题** + 可选**输入素材**（文章 / 观点 / 脱敏后的客户常见问题），保存为草稿（`draft`）。
- 选择**目标平台**（小红书 / 公众号 / 视频号口播）与**内容目标**（科普 / 获客 / 观点）。
- **隐私输入提示**：输入含手机号、身份证号、银行卡号、案号、邮箱、公司/机构名、疑似当事人姓名时，实时高亮提示并给脱敏建议；提示**不阻止创建**，发布前须自行脱敏（完整风险检查属 F5）。
- **渠道码**：每篇内容自动生成唯一渠道码（`lg_` 开头）并保存（归因展示/发布回填已在 F8 实现）。
- 创建成功回显已保存的草稿（选题、平台、目标、状态、渠道码、创建时间、输入素材），证明素材已落库。
- 租户隔离：`tenantId` / `createdBy` 只来自服务端会话，客户端伪造无效；审计只记隐私**类别**，不记选题/素材原文。
- **本期不接 AI 生成**（F3）、不做内容库列表（F7）、不做风险复核（F5）。

## T5 已实现功能（模型网关 + 脱敏）

- **服务端 LLM 网关**：OpenAI 兼容协议调用**境内模型**（默认阿里云百炼 DashScope 北京地域，可切 DeepSeek）。密钥只来自服务端环境变量，**绝不返回前端、写日志或提交仓库**。
- **分级模型**：`fast`（高频低价，接待/跟进）与 `strong`（高质量，内容生成）两档，模型名按厂商可用情况用环境变量配置。
- **送模型前脱敏 + 返回后回填**：把姓名/公司/案号/手机号/身份证/银行卡/邮箱替换为占位符（如 `[当事人A]`、`[公司A]`），模型返回后按映射表精确回填。映射表只在本次调用内存中持有、用后即弃；另提供 **AES-256-GCM 加密存本地**能力（`sealMapping/openMapping`），供后续需要持久化映射时安全使用。
- **重试 / 限流 / 超时**：网络错误/超时/5xx/429 指数退避重试；每租户每分钟内存限流（原型级，生产换 Redis）；`AbortController` 超时。
- **写 UsageRecord**：每次成功调用按租户落库用量（type/tokens/cost）；审计只记模型/层级/tokens/隐私**类别**，**绝不记 prompt 或输出原文**。
- **测试调用路由** `POST /api/llm/test`（需登录）：脱敏往返自检 + 映射加密往返自检（确定性、不依赖密钥）；已配置密钥时发起一次最小实调，未配置则**诚实跳过**（不伪造成功）。
- **本期不做**：AI 文案生成流水线（F3/T6）、风险复核（F5）。用量看板与配额提示已在 **F9/T12** 实现（网关内置配额守卫）。

## F3 已实现功能（AI 文案生成）

- **结构化内容包**：调用 T5 网关（`strong` 档）生成开发说明 §6.1 的 JSON——**3–5 个备选标题**、**图文正文 + 话题标签**、**口播脚本（钩子 / 正文 / 结尾）**、**封面标题**、**摘要**、**需律师确认的表述（risk_notes）**。后端用 zod 严格校验字段与长度。
- **注入律师风格**：系统提示词注入律师**业务领域、表达风格、常用结构、禁用词、目标平台规范**与合规约束（不承诺结果 / 不夸大胜率 / 不泄露当事人 / 引用法律注明时效地域 / 不做最终法律判断）。
- **送模型前脱敏**：复用 T5 网关，输入素材中的姓名/公司/案号/手机号等在送模型前替换为占位符，返回后回填（已用本地 mock 验证模型侧收不到原始隐私）。
- **按字段展示 + 单独编辑**：详情页 `/contents/[id]` 把内容包按字段结构化展示，每部分可单独编辑；**保存为新版本**（`ContentVersion.editedBy` = 当前律师），AI 原始生成版本 `editedBy=null`。
- **禁用词生效（双重）**：① 注入提示词约束模型；② 生成/编辑后用确定性 `scanBannedWords` 扫描各字段，命中即在页面 amber 横幅提示（词 + 字段定位，不阻断）。
- **失败可重试**：模型网络错误/超时/5xx/429 由网关指数退避重试；返回非法 JSON 时流水线**自动纠正重试一次**；仍失败则给清晰中文报错 + 页面「重试」按钮。未配置密钥时诚实提示去服务端配置（不伪造成功）。
- **状态与审计**：生成成功后保存 `ContentVersion` 并把项目状态置 `generated`；写 `UsageRecord`（tokens）与 `AuditLog`（`content.generate` / `content.version.edit`，只记模型/tokens/禁用词命中数/隐私类别，**不记内容原文**）。
- **租户隔离**：`ContentVersion` 无 `tenantId`，通过父项目 `id+tenantId` 校验归属；他人项目读/生成/编辑均返回 404。
- **接口**：`POST /api/contents/:id/generate`（触发生成）、`GET /api/contents/:id`（详情+最新版本）、`PUT /api/contents/:id`（编辑存新版本）。
- **本期不做**：自动发布/H5 自动归因（后续）。内容库列表/导出已在 **F7** 实现，发布回填（手动）已在 **F8** 实现，封面图片渲染已在 **F4** 实现，人工确认与状态机已在 **F6** 实现。生成原型为**同步等待 + 前端 pending/重试**；§9 标注的“异步”在生产应改为任务队列（本期不引入未验证的队列依赖）。

## F5 已实现功能（合规与风险检查 / T7）

- **两层风险检查**（开发说明 §7）：① **规则层（确定性，必跑）**——承诺结果词库（保证胜诉/包赢/稳赢/零风险 等）、绝对化宣传词（最/第一/顶级/国家级/100% 等，排除「最高人民法院」「第一时间」等司法/序数用法降低误报）、隐私正则（复用 F2/T5 的 `findPrivacySpans`：手机号/身份证/银行卡/案号/邮箱/公司/疑似姓名）；② **AI 复核层**——走 T5 网关让模型输出 `{type, location, suggestion}` 列表，后端 zod 校验。
- **高亮 + 修改建议**：详情页 `/contents/[id]` 新增「风险检查（F5）」面板。规则层**实时**扫描当前编辑内容，各编辑分区标题打「N 项风险」徽标，面板逐条列出类别 + 字段定位 + 命中片段（amber 高亮）+ 修改建议；输入素材隐私单独提示。
- **结果随版本保存**：每次检查写一条 `Review`（`risks` 风险列表 + `meta` 两层执行状态），并绑定 `versionId`（检查针对的具体内容版本）；项目状态置 `reviewing`。编辑生成新版本后重新检查，结果绑定新版本。
- **只提示不放行**：风险检查**绝不自动放行**——`Review.decision/reviewerId` 恒为 `null`，状态最多到 `reviewing`，`confirmed` 确认属 F6。不做最终法律判断、不预测胜率。
- **AI 层诚实降级**：未配置密钥时 AI 复核层**如实标注 `skipped`**（规则层结果照常保存并提示）；模型限流/网络/格式失败标注 `failed`（规则层仍生效）；非法 JSON **自动纠正重试一次**。绝不把「跳过/失败」伪装成「通过」。
- **隐私不泄露**：风险列表中的隐私命中片段**掩码后**才落库/展示（首尾保留、中间 `*`），前端高亮用字符偏移在编辑器原文上定位；审计只记类别/数量/状态/tokens，**不记内容或隐私原文**；送模型前经 T5 脱敏（mock 验证模型侧收不到原始手机号/姓名）。
- **租户隔离**：`Review` 无 `tenantId`，通过父项目 `id+tenantId` 校验归属；他人项目检查/读取均 404，未登录 401，无版本 400。
- **接口**：`POST /api/contents/:id/risk-check`（可选 `{versionId}`，缺省查最新版本）；详情页 Server Action `riskCheckAction`。
- **本期不做**：自动发布/自动归因（后续）。内容库/导出已在 **F7** 实现，发布回填（手动）已在 **F8** 实现，封面渲染已在 **F4** 实现，人工确认与状态机（`confirmed`）已在 **F6** 实现。

## F4 已实现功能（模板封面渲染 / T8）

- **4 套封面模板**（开发说明 §6.4 要求 3–5 套，本期做 4 套）：`classic-blue`（经典蓝）、`minimal-white`（极简白）、`bold-red`（醒目红橙渐变）、`elegant-dark`（深色金）。统一 **1080×1440（3:4 竖版）** PNG。
- **模板渲染，不用自由生图**：用 **satori**（元素树 → SVG，文字转矢量路径）+ **sharp**（SVG → PNG）+ 内置 **Noto Sans SC** 中文字体渲染。**中文文字准确、人物照片不失真**——不走文生图模型，避免错字与人脸畸变。
- **自动填充律师信息**：封面标题（优先用你在详情页编辑的「封面标题」，否则取最新内容版本的 `cover_title`，再否则取选题）、**姓名（自动加「律师」后缀）**、**业务领域**、**律所名**、**职业照**。职业照读本地已上传头像并内嵌；**无头像时用姓名首字圆形字母章兜底**，绝不拉伸/伪造人脸。
- **存 Asset**：每次渲染把 PNG 落到 `public/uploads/covers/<tenantId>/`，写一条 `Asset`（`type=cover`、`url`、`template`、`projectId`），并写审计 `content.cover.render`（只记模板/assetId/字节数，不记内容原文）。
- **预览 + 下载**：详情页 `/contents/[id]` 新增「封面模板（F4）」面板——4 套模板色卡选择、**渲染封面**按钮、生成后 **预览大图** + **下载 PNG** 按钮、历史封面缩略图。**无需配置模型密钥即可用**（封面是本地模板渲染，不调用 LLM）。
- **租户隔离**：`Asset` 无 `tenantId`，通过父项目 `id+tenantId` 校验归属；封面文件按 `tenantId` 分目录；他人项目渲染/读取均 **404**，未登录 **401**，非法/缺失模板 **400**。职业照只允许读 `/uploads/avatars/` 前缀且做路径穿越防护。
- **接口**：`POST /api/contents/:id/cover`（body `{template, title?}`，返回 201 `{asset}`）、`GET /api/contents/:id/cover`（列本项目封面）；详情页 Server Action `renderCoverAction`。
- **本期不做**：封面自由生图/自定义上传底图（后续）。内容库/导出已在 **F7** 实现，发布回填（手动）已在 **F8** 实现，人工确认与状态机已在 **F6** 实现。

## F6 已实现功能（人工审核与版本 / T9）

- **状态机**（开发说明 §5）：`draft → generated → reviewing → confirmed → exported / published`。状态流转集中在纯函数模块 `src/lib/content/status.ts`（合法迁移表 `TRANSITIONS` + `canTransition/assertTransition`），非法迁移抛 `InvalidTransitionError`（接口返回 **409**）。`exported` 由 **F7 导出**触发、`published` 由 **F8 发布回填**触发（均已实现）。
- **强制人工确认（红线）**：`confirmed` **只能由律师显式点击「确认内容」进入**（`POST /api/contents/:id/confirm` / `confirmAction`）。AI 生成只到 `generated`、风险检查只到 `reviewing`，**绝不自动放行**；不做最终法律判断、不预测胜率。无版本时确认返回 **400**「请先生成内容后再确认」。
- **确认记录（权威来源）**：确认落在 `ContentProject.confirmedVersionId / confirmedBy / confirmedAt / confirmNote`（确认了哪个版本、谁、何时、备注）。若该版本已有风险检查 `Review`，同步盖章 `decision=approved / reviewerId / note / decidedAt`（与开发说明 §5 Review 模型对齐）。确认只针对**当前最新版本**；同一版本重复确认**幂等**（不重复写审计）。
- **确认随版本失效**：编辑或重新生成产生新版本时，状态退回 `generated` 并**清空** `confirmed*` 字段——旧确认失效，须重新审核/确认。风险检查置 `reviewing` 时同样清空旧确认（待审核必然未确认）。
- **版本历史**：详情页「版本历史（F6）」面板列出本项目全部版本（最新在前，标 `AI 生成 / 律师编辑`、时间、`当前 / 已确认` 徽标），展开**只读查看**该版本完整内容包，或**载入编辑器**继续修改（保存时成新版本，不覆盖历史）。接口 `GET /api/contents/:id/versions`（列全部）、`GET /api/contents/:id/versions?versionId=x`（取单个）。
- **确认审计**：每次确认写 `AuditLog`（`content.confirm`），`detail` 只记 `versionId / decision / hadReview / riskCount / noteLength`，**绝不记内容或备注原文**（备注可能含敏感信息）。
- **前端面板**：详情页「人工确认（F6）」面板含**状态进度条**、红线提示、审核备注输入、确认按钮；已确认显示绿色「当前版本已确认」（确认人 + 时间 + 备注），内容更新后显示 amber「旧确认已失效，请重新确认」。
- **租户隔离**：确认/版本历史均先按项目 `id+tenantId` 校验归属，版本通过父项目隔离；他人项目确认/读版本均 **404**，未登录 **401**。
- **接口**：`POST /api/contents/:id/confirm`（body `{note?}`，返回 200 `{status, confirmation, alreadyConfirmed}`）、`GET /api/contents/:id/versions`；详情页 Server Action `confirmAction`。
- **本期不做**：多人会签/驳回流转（原型每租户一位律师，确认即 approved）。发布回填（手动）见 **F8（已实现）**，内容库列表/导出见 **F7（已实现）**。

## F7 已实现功能（内容库与导出 / T10）

- **内容库列表**（开发说明 §9 `GET /api/contents`）：顶部导航新增 **内容库**（`/contents`），列出本租户全部内容任务（最新活跃在前），每篇显示选题、状态中文徽标、平台、目标、渠道码、版本数、封面数、是否已确认、更新时间。点击卡片进入详情页 `/contents/[id]`。
- **状态筛选 + 搜索**：按 6 个状态（草稿/已生成/待审核/已确认/已导出/已发布）筛选，或按**选题**模糊搜索（不区分大小写）；筛选/搜索写入 URL `searchParams`（`?status=&q=`），由服务端按租户重新查询，可分享/刷新保持。非法状态值接口返回 **400**（页面侧 sanitize 为「全部」）；`limit` 缺省 100、上限 200。
- **一键复制文案**：详情页「内容库导出（F7）」面板提供 **复制图文**（正文 + `#话题#` 标签）、**复制口播**（钩子/正文/结尾）、**复制 Markdown**（完整文档）三个按钮，走 `navigator.clipboard`（localhost 安全上下文），失败降级 `execCommand` 并给中文提示。复制内容取自**当前最新已保存版本**（与服务端导出一致）。
- **下载封面**：导出面板列出本项目全部封面，每张一个 **下载** 链接（`cover-N.png`）；封面渲染/预览仍在「封面模板（F4）」面板。
- **打包导出 Markdown + 图片**（开发说明 §9 `GET /api/contents/:id/export`）：用 **fflate**（零依赖主流 zip 库）即时打包 `content.md` + `covers/cover-N.png`（命名与 Markdown 图片引用一致），浏览器下载 `lawyergrow-<渠道码>.zip`。Markdown 含选题/平台/目标/渠道码/律师署名、**人工确认声明**、备选标题、图文正文 + 话题标签、口播脚本、封面标题、摘要、需律师确认的表述、封面图引用。**zip 即时生成即时下载，不落库**（避免陈旧包）。
- **导出守卫（红线）**：**必须先人工确认**（`confirmed`）才能导出——`canExport(status)=confirmed||exported`。未确认（`draft/generated/reviewing`）导出返回 **409**「请先人工确认内容」；无版本返回 **400**「请先生成内容后再导出」。首次导出 `confirmed→exported` 并写审计 `content.export`；`exported` 重复导出**幂等**（不重复写审计）。`published` 不在导出守卫内（已发布内容如需再导出，先编辑产生新版本重新确认）。
- **导出审计**：`AuditLog`（`content.export`）`detail` 只记 `versionId / coverCount / bytes / fromStatus`，**绝不记内容原文**。
- **路径安全**：封面文件只允许读 `public/uploads/covers/<tenantId>/` 下（前缀校验 + 路径穿越防护），缺失文件跳过不阻断导出。
- **租户隔离**：列表/导出/元信息均先按会话 `tenantId` 过滤；他人项目导出/读取均 **404**，未登录 **401**。`?format=meta` 返回导出面板元信息（状态/是否可导出/封面列表），**不触发状态变更**。
- **接口**：`GET /api/contents`（列表，`status/q/limit`）、`GET /api/contents/:id/export`（zip 下载，`?format=meta` 返回 JSON 元信息）；内容库页 `/contents`（PPR + Suspense）。
- **本期不做**：**自动发布**——第一期手动发布，导出包由律师自行上传到目标平台；发布回填/获客归因（手动登记）已在 **F8** 实现，平台 OAuth/自动发布/H5 自动归因属后续。不做导出包持久化/历史导出列表（即时生成）。

## F8 已实现功能（获客归因轻量 / T11）

- **渠道码展示 + 复制**：详情页「发布回填与获客归因（F8）」面板顶部展示每篇唯一渠道码（`lg_` 开头，F2 生成），一键**复制渠道码**，并提示用作来源参数（如链接加 `?from=lg_xxx`），便于把咨询归因到本篇内容。内容库列表卡片也显示渠道码。
- **发布回填（手动）**：律师把已发布内容的**发布平台**（小红书 / 公众号 / 视频号口播 / 其他）、**发布链接**（选填）、**发布时间**（选填，`datetime-local`）回填到系统。落库到新增的 `Publication` 表（开发说明 §5，`projectId @unique`，每项目至多一条）。
- **咨询来源登记字段**：面板提供**咨询来源登记**自由文本（选填，≤500 字，如「小红书私信 3 条、微信添加 2 人」），手动登记哪篇内容带来了咨询（任务卡「先做手动登记」；后续接 H5 自动归因）。提示勿填真实当事人隐私。
- **发布守卫（红线）**：**必须先人工确认**才能回填发布——`canPublish(status)=confirmed||exported||published`。未确认（`draft/generated/reviewing`）回填返回 **409**「请先人工确认内容」。`published` **只能由律师显式手动回填进入**；AI 生成/风险检查/导出都不会自动发布。
- **状态与幂等**：首次回填 `confirmed/exported→published` 并写审计 `content.publish`；**发布保留 `confirmed*` 字段**（发布针对已确认版本，确认记录不因发布失效）。已 `published` 再次回填为**幂等更新**（`alreadyPublished=true`，**不重复写审计**；**T14 修复：本次未填写的字段保留原值**——先登记链接/时间、后补咨询来源不会抹掉已登记的时间/链接，保护北极星指标与归因追溯；本期不支持「清空已填字段」，改值直接填新值覆盖）。编辑/重新生成产生新版本仍退回 `generated` 并清空确认（须重新确认后再发布）。
- **发布审计**：`AuditLog`（`content.publish`）`detail` 只记 `platform / hasUrl / publishedAt / consultSourceLength / fromStatus`，**绝不记内容、链接或来源原文**（来源可能含客户信息）。
- **租户隔离**：`Publication` 无 `tenantId`，通过父项目 `id+tenantId` 校验归属；他人项目回填/读取均 **404**，未登录 **401**，字段不合格 **400**（zod 先于状态守卫）。
- **接口**：`POST /api/contents/:id/publish`（body `{platform, url?, publishedAt?, consultSource?}`，返回 200 `{status, publication, alreadyPublished}`）、`GET /api/contents/:id/publish`（读发布记录，未回填 `publication=null`）；详情页 Server Action `publishAction`。
- **本期不做**：**自动发布**（平台 OAuth/一键发布）、**H5 自动归因**（咨询来源自动采集）、渠道码访问统计/转化看板。第一期均为**手动登记**；`Publication` 已为后续自动归因预留结构。

## F9 已实现功能（用量与配额 / T12）

- **用量看板**：顶部导航新增 **用量**（`/usage`，PPR + Suspense）。展示**本自然月**（每月 1 日重置）本租户的 AI 用量：**内容生成**与 **AI 风险复核**两项的已用次数 / 配额 / 剩余次数 / 进度条，以及**本月合计**（AI 调用总次数 + 消耗 tokens）。接待咨询/客户跟进的计量属后续阶段，本期不展示。
- **套餐配额**：生效配额 = **套餐默认值** + `Tenant.quota` Json **按类型覆盖**（覆盖值须为非负整数，脏数据忽略；`0` 表示停用该类调用）。默认月配额（**产品假设，文档未给定数字，T13 运营后台可调整**）：试用版 20 生成 / 40 复核；基础版 100 / 200；专业版 500 / 1000；团队版 2000 / 4000。未知套餐按试用版。
- **计量口径**：按**模型调用次数**计（T5 起每次成功调用写一条 `UsageRecord`）；一次生成若触发格式纠正重试会计 **2 次**。tokens 取厂商返回的 `total_tokens`（未返回则不计）。
- **达配额提示（验收）**：已用 ≥80% 且未达上限 → amber「接近配额上限」横幅 + 徽标；已用 ≥ 配额 → 红色「本月配额已用完」横幅 + 「已用完」徽标，并提示联系平台运营调整套餐或下月自动重置。
- **配额守卫（防超额）**：T5 网关 `generate()` 在**密钥检查/限流/脱敏/实调之前**先查本月该类型用量，超额即抛 `LlmQuotaExceededError`——**绝不发起模型调用**，写审计 `llm.quota_exceeded`（只记 type/used/quota）。生成接口返回 **429** + `quotaExceeded`，详情页生成面板显示「查看用量与配额」入口（而非无意义的重试）。
- **风险检查诚实降级**：AI 复核配额用完时，`runRiskCheck` 把 AI 层如实标注 `skipped`（原因含配额说明），**规则层结果照常保存**，检查不阻断（与未配置密钥的降级一致）。
- **租户隔离**：用量统计/配额解析均先按会话 `tenantId` 过滤；`GET /api/usage` 未登录 **401**；他人用量互不可见。读接口不写审计（与既有 GET 一致）。
- **接口**：`GET /api/usage`（返回 `{usage: {period, periodLabel, plan, planLabel, items[], totalCalls, totalTokens, anyReached, anyNearLimit}}`）；用量页 Server Component 直读服务 + 客户端「刷新」按钮（`router.refresh()`）。
- **本期不做**：接待/跟进计量（后续）、用量计价/账单（cost 留空）、跨月用量趋势图。**配额编辑 UI / 套餐管理已在 T13 运营后台实现**。无新增数据库迁移（`UsageRecord` 与 `Tenant.plan/quota` 自 T5/T1 已存在）。

## T13 已实现功能（运营后台简版）

- **平台运营角色**：由服务端环境变量 `PLATFORM_OPERATOR_EMAILS`（逗号分隔邮箱清单，不区分大小写）指定。命中清单的邮箱**注册即 `operator`**；已有账号命中清单时**下次登录自动提升**（写审计 `user.promote_operator`，不重复提升），重新登录刷新会话角色。清单只在服务端读取，绝不下发前端。
- **运营后台**（`/admin`，独立 `(admin)` 路由组）：**租户列表**（名称/套餐徽标/用户数/内容数/本月生成与复核次数，按创建时间倒序）+ **租户详情**（`/admin/tenants/[id]`：本月用量（复用 F9 聚合，进度条/达上限横幅）+ 套餐/配额调整表单 + 用户列表）。工作台顶部导航**仅运营可见「运营后台」入口**。
- **套餐/配额调整（验收核心）**：套餐四档（trial/basic/pro/team）+ 按类型配额覆盖（**留空 = 套餐默认，`0` = 停用该类 AI 调用**，非负整数 ≤ 1000000，表单字符串自动转换）。保存后**立即生效**（F9 配额守卫每次实调前读库），写审计 `admin.tenant.update` 到**被调整租户**名下（记操作人 + 新旧套餐与配额）。
- **权限与隔离**：后台是**唯一允许跨租户读取**的入口；每个服务函数/接口/页面先经 `requireOperator`/`verifyOperator`（未登录 401/跳登录，非运营 403/跳回工作台，页面不暴露后台数据）。角色只来自服务端会话（JWT），客户端伪造无效。DTO 不含密码哈希/手机号；**不读取律师内容正文、不代替律师确认/发布**。
- **接口**：`GET /api/admin/tenants`（列表）、`GET /api/admin/tenants/:id`（详情）、`PUT /api/admin/tenants/:id`（调整套餐/配额，body `{plan, quota?:{content_generate?, risk_review?}}`；非法字段 **400** + 中文字段错误，租户不存在 **404**）。
- **本期不做**：计费/账单、租户停用/删除、运营细分权限与操作二次验证、跨月趋势、接待/跟进计量管理。无新增数据库迁移（`User.role` 为 String、`Tenant.plan/quota` 自 T1 已存在）。

## T14 已实现功能（端到端联调 + 种子试用 / MVP 收官）

- **全链路联调（52 项检查全过）**：临时运行时脚本模拟真实律师走完整链路——注册等价流程→登录→律师档案（含禁用词）→新建内容（隐私提示）→AI 生成（无密钥诚实 503、不扣配额）→律师编辑 v1（禁用词「包赢」命中）→风险检查（规则层命中、AI 层 skipped）→修订 v2（零命中）→人工确认（绑定 v2）→封面渲染（PNG 落盘）→导出（meta + zip 字节校验）→发布回填（published + 咨询来源）→幂等回填→守卫链（未确认 409 / 未登录 401 / 跨租户 404）→PRD §7 指标可测性→运营后台改套餐即时反映律师端→页面冒烟。脚本验证后已删除，测试租户/封面文件全部清理，结论见下方验证小节与 `docs/08`。
- **修复真实 bug（F8 发布回填）**：幂等更新原先把本次未填字段置 null，会抹掉已登记的发布时间/链接（北极星指标依赖 `publishedAt`）。改为 `input.X ?? existing.X ?? null` 部分更新语义，并加回归检查「幂等回填保留发布时间/链接」。
- **PRD §7 六条指标全部可测量**：耗时（createdAt→确认审计）、无需大改比例（版本 editedBy 区分 AI/人工）、持续使用（user.login + content.create 审计）、事故（风险留痕 + 试用登记）、归因（渠道码 + consultSource）、北极星（近 7 天 publishedAt + status=published 计数）——测量链路均用真实查询端到端验证。
- **种子试用工具**：`docs/08-T14-验收清单与种子试用.md`（完整流程走查表 / 指标验收清单 / 合规红线清单 / 5 律师×2 周试用计划与邀约话术 / 记录节奏 / 成功标准）+ 项目根目录 `种子律师试用记录表.xlsx`（填写说明 / 律师名单 / 内容记录 / 每周汇总 / 事故记录 5 表；周次与耗时自动公式、每周汇总 7 列自动统计、下拉选项、冻结表头；公式已用样例数据实测后清空）。
- **本期不做**：自动发布/自动归因（阶段 4）、真实模型实调（密钥未配置，AI 生成路径仅验证诚实降级）、招募与持续使用（线下真实动作，按 docs/08 计划执行）。无新增数据库迁移。

## 快速启动（Windows）

最简单方式：双击运行：

```text
scripts\dev.cmd
```

它会先启动本地 PostgreSQL，再启动 Next.js 开发服务器。看到本地地址后，用浏览器打开：

```text
http://localhost:3000
```

首页点击 **注册新账号** 创建律师账号，注册成功后自动进入工作台「律师档案」页。点击顶部导航 **内容库**（`/contents`）按状态筛选/搜索本律所内容；**新建内容** 进入 `/contents/new` 创建内容任务（F2）；创建成功卡片点 **去生成内容（F3）** 进入 `/contents/[id]` 触发 AI 生成与编辑。详情页下方「人工确认（F6）」面板可审核并**确认内容**（强制人工确认）、「版本历史（F6）」可查看/载入历史版本；「封面模板（F4）」面板可选模板渲染封面、预览并下载 PNG（**无需模型密钥**）；「内容库导出（F7）」面板可**一键复制图文/口播/Markdown**、**下载封面**、**打包导出 zip**（须先人工确认）；「发布回填与获客归因（F8）」面板可**复制渠道码**、**手动回填发布平台/链接/时间**并**登记咨询来源**（须先人工确认）。顶部导航 **用量**（`/usage`）查看**本月用量/配额**与达配额提示（F9，无需模型密钥）。平台运营（`.env` 的 `PLATFORM_OPERATOR_EMAILS` 配置的邮箱）**重新登录**后，工作台顶部导航出现 **运营后台** 入口，进入 `/admin` 查看全部租户、调整套餐/配额并查看各租户本月用量（T13）。

## 手动启动

在项目目录打开终端：

```bash
cd /d D:\workspace\qoderwork\lawyer-ai-saas
scripts\db-start.cmd
npm run dev
```

如果终端提示找不到 `npm`，请重启终端或 Qoder，让新写入的用户 PATH 生效；也可以继续使用 `scripts\dev.cmd`。

停止开发服务器：在终端按 `Ctrl + C`。停止本地数据库：`scripts\db-stop.cmd`。

## 环境变量

- `.env.example`：可提交的示例配置，不含真实密钥。
- `.env`：本机实际配置，已被 Git 忽略。
- F1 需要：`DATABASE_URL`、`AUTH_SECRET`、`AUTH_URL`、`AUTH_TRUST_HOST`。
- 生成 `AUTH_SECRET`：`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`。
- T5 模型网关（可选，未配置则测试路由跳过实调）：`LLM_PROVIDER`、`LLM_API_KEY`（或 `DASHSCOPE_API_KEY`/`DEEPSEEK_API_KEY`）、`LLM_MODEL_FAST`/`LLM_MODEL_STRONG`、`LLM_BASE_URL`、`LLM_TIMEOUT_MS`/`LLM_MAX_RETRIES`/`LLM_RPM`、`DESENSITIZE_KEY`（留空回退 `AUTH_SECRET`）。详见 `.env.example` 的 T5 段。
- T13 运营后台（可选，留空 = 无人是平台运营）：`PLATFORM_OPERATOR_EMAILS`（逗号分隔邮箱清单；命中者注册即运营，已有账号下次登录自动提升，**重新登录**刷新会话角色）。详见 `.env.example` 的 T13 段。
- 后续启用存储时，再按 `.env.example` 注释补充服务端密钥。

本地测试库连接格式：

```text
postgresql://lawyer_app:你的本地密码@127.0.0.1:5432/lawyergrow?schema=public
```

## 按 PRD 验收标准逐条验证（F1）

1. **能完成注册、登录、退出**
   - 打开 `/register`，填写姓名 + 邮箱（或手机号）+ 密码（≥8 位）+ 律所（选填），提交后自动登录并跳转 `/profile`。
   - 点击右上角「退出」回到 `/login`；再用邮箱或手机号 + 密码登录，均能进入工作台。
   - 未登录直接访问 `/profile` 会被重定向到 `/login`；错误密码会提示「邮箱/手机号或密码不正确」。
2. **能上传头像并保存业务领域与风格配置**
   - 在 `/profile` 上传 JPG/PNG/WebP 头像（≤2MB），页面即时显示。
   - 填写业务领域、简介、表达风格、常用结构、禁用词，点「保存档案与风格」，提示「已保存档案与风格配置」；刷新页面数据仍在。
3. **不同律师数据互相不可见（租户隔离）**
   - 退出后再注册第二位律师（不同邮箱/手机号）。
   - 第二位律师的 `/profile` 是全新空档案，看不到第一位律师的姓名、业务领域、头像等。
   - 可用 `npm run db:studio` 查看 `Tenant / User / LawyerProfile / AuditLog`：每位律师属于不同 `tenantId`，审计日志按租户分开。

## 按 PRD 验收标准逐条验证（F2）

> 先登录（或注册）一位律师，进入顶部导航 **新建内容**（`/contents/new`）。

1. **能创建任务并保存输入素材**
   - 填写「选题」（如：离婚时房产怎么分？），在「输入素材」粘贴一段文字；选择目标平台（如公众号）与内容目标（如获客），点 **创建内容任务**。
   - 出现「内容任务已创建并保存为草稿」卡片，回显选题、平台、目标、状态=草稿、唯一渠道码、创建时间，以及**已保存的输入素材**（从数据库读回，证明已落库）。
   - 点 **新建下一篇** 可继续创建；每篇渠道码不同。
   - 用 `npm run db:studio` 打开 `ContentProject` 表，可见对应记录（`topic / inputText / platform / goal / status=draft / channelCode`）。
2. **输入含明显客户隐私时给出提示**
   - 在「输入素材」输入含隐私的文本，例如：`当事人张伟，手机号13812345678，身份证110101199003071234，案号（2023）京0105民初1234号，对方是北京某某科技有限公司。`
   - 输入时即出现 amber 提示横幅，逐条列出命中的类别（手机号 / 身份证号 / 案号 / 公司机构名 / 疑似当事人姓名）与脱敏建议。
   - 提示**不阻止创建**：点创建仍会保存为草稿，成功卡片再次显示隐私提示。审计 `detail` 只记 `privacyTypes` 类别，不含原文。
3. **租户隔离（不可越权）**
   - 退出后注册第二位律师，创建的内容归属新租户；`ContentProject.tenantId` 与创建者所属租户一致，两位律师内容互不混淆。
   - 接口层：未登录 `POST /api/contents` 返回 401；请求体伪造 `tenantId/createdBy` 会被忽略（仍按会话租户落库）；非法平台返回 400。`GET /api/contents`（内容列表）已在 **F7** 实现（状态筛选/搜索/租户隔离，见 F7 验收）。

## 按任务卡验收标准逐条验证（T5）

> T5 验收三条：**能调通模型**、**密钥不出服务端**、**脱敏映射正确回填**。
> 前两条与“脱敏回填”无需密钥即可验证；“能调通模型”的真实实调需要你配置境内模型密钥（见第 3 条）。

先启动（`scripts\dev.cmd` 或 `npm run dev`），浏览器打开 `http://localhost:3000` 并**登录**一位律师。
最简单的调用方式：登录后按 F12 打开浏览器控制台，粘贴运行：

```js
fetch("/api/llm/test", { method: "POST" }).then(r => r.json()).then(console.log)
```

1. **脱敏映射正确回填（无需密钥）**
   - 返回的 `selfCheck.ok` 应为 `true`，其中：
     - `roundTrip: true`：原文 → 占位符 → 回填后与原文完全一致；
     - `encryptedRoundTrip: true`：映射表经 AES-256-GCM 加密再解密后，仍能正确回填；
     - `maskedHasNoRawPrivacy / cipherHasNoRawPrivacy: true`：占位符文本与密文都不含原始手机号/身份证/公司名。
   - `placeholderSample` 形如 `[当事人A]，手机号[手机号A]，身份证[身份证号A]，案号[案号A]，[公司A]。`（只有占位符，无原文）。
2. **密钥不出服务端（无需密钥）**
   - 返回的 `config` 只有 `provider/baseURL/models/configured/timeoutMs/maxRetries/rpm`，**没有任何 apiKey 字段**。
   - 未登录直接 `POST /api/llm/test` 返回 **401**；`GET` 返回 **405**。
   - 网关/配置/加密模块均 `import "server-only"`，不会进入前端打包产物（`.next/static` 中搜不到密钥或这些模块）。
3. **能调通模型（需要境内模型密钥）**
   - 未配置密钥时：`modelCall.skipped: true`，并给出诚实说明“未配置境内模型密钥…已跳过实调”（**不伪造成功**）。
   - 配置后验证：复制 `.env.example` 的 T5 段到 `.env`，填入你的境内密钥，例如 DashScope：
     ```text
     LLM_PROVIDER="dashscope"
     LLM_API_KEY="sk-你的百炼密钥"
     LLM_MODEL_FAST="qwen-plus"
     LLM_MODEL_STRONG="qwen-max"
     ```
     或 DeepSeek：`LLM_PROVIDER="deepseek"`、`LLM_API_KEY="sk-你的DeepSeek密钥"`、`LLM_MODEL_FAST="deepseek-flash"`、`LLM_MODEL_STRONG="deepseek-v4-pro"`。
     **模型名以你控制台实际可用为准**（厂商会更新名称）；DashScope 密钥按地域绑定，北京密钥须调北京接入点。
   - 重启 `npm run dev`，再次运行上面的 `fetch`：`modelCall.ok: true`、`reply` 为模型回复、`usage.totalTokens` 有值、`attempts` 为重试次数。
   - 用 `npm run db:studio` 打开 `UsageRecord`：可见一条按租户归属的用量记录（type/tokens）；`AuditLog` 的 `llm.generate` 只含模型/层级/tokens/隐私类别，无原文。
   - 说明：开发期已用**本地 mock**（非真实模型）验证过网关接线——正确请求体、Bearer 鉴权、分级选模型、503 重试、回填与用量落库均通过；真实厂商实调仍待你的密钥。

## 按 PRD 验收标准逐条验证（F3）

> F3 验收三条：**生成结果按字段结构化展示、可单独编辑每部分**；**失败有明确报错与重试按钮**；**体现律师风格（业务领域、禁用词生效）**。
> 真实生成需要你配置境内模型密钥（见 T5 第 3 条）。未配置密钥时，页面会诚实提示去服务端配置，**不伪造成功**。开发期已用**本地 mock**（非真实模型）把下列接线全部验证通过。

先启动并**登录**一位律师，在 `/profile` 填好**业务领域**与**禁用词**（如「保证胜诉」「包赢」），再到 `/contents/new` 创建一篇内容，点 **去生成内容（F3）** 进入详情页。

1. **按字段结构化展示、可单独编辑每部分**
   - 配置密钥后点 **AI 生成内容包**：页面按字段分区展示——备选标题（3–5 个，可增删/逐条编辑）、图文正文 + 话题标签、口播脚本（钩子/正文/结尾）、封面标题、摘要、需律师确认的表述。
   - 修改任意字段后点 **保存为新版本**，提示「已保存新版本」；`npm run db:studio` 打开 `ContentVersion`：新增一条 `editedBy=你的userId` 的记录（AI 原始版本 `editedBy=null`），`ContentProject.status=generated`。
   - 接口：`GET /api/contents/:id` 返回 `{project, version, bannedWords, review}`；`PUT /api/contents/:id`（body 为内容包 JSON）保存新版本；字段不合格（如标题不足 3 个）返回 **400** 并附 zod issues。
2. **失败有明确报错与重试按钮**
   - 未配置密钥：点生成出现红色报错「未配置模型密钥…」与配置指引（`notConfigured`）。
   - 模型故障（超时/5xx/429）：网关重试后仍失败 → 页面红色报错 + **重试** 按钮；`POST /api/contents/:id/generate` 返回 **502**（限流 **429**）与中文 error。
   - 返回非法 JSON：流水线自动纠正重试一次（mock 验证为 2 次调用），仍不合格 → **502**「模型未返回合格的内容结构（6.1 JSON），请重试」。
3. **体现律师风格（业务领域、禁用词生效）**
   - 生成结果会贴合你在档案里填的业务领域与表达风格；提示词注入已用 mock 校验（模型侧收到的 system 提示含你的领域/风格/禁用词/平台规范/合规约束）。
   - **禁用词**：若生成或编辑后的内容含你配置的禁用词，页面顶部 amber 横幅逐条列出「词 + 字段位置」（如 `保证胜诉（titles[0]）`），提示不阻断、发布前须修改。
   - **脱敏**：输入素材含姓名/手机号等时，送模型前已替换为占位符（mock 验证模型侧收不到原始手机号/姓名），返回后回填到内容包。
4. **租户隔离与鉴权**
   - 退出后注册第二位律师，访问第一位律师的 `/contents/[id]` 显示「内容任务不存在或无权访问」；`GET/PUT /api/contents/:id`、`POST .../generate` 对他人项目均返回 **404**，未登录返回 **401**。
   - `AuditLog` 的 `content.generate` 只含模型/tokens/禁用词命中数/隐私类别，**无内容原文**；`UsageRecord` 按租户记 tokens。

## 按任务卡验收标准逐条验证（F5 / T7）

> T7 验收两条：**命中风险高亮并给建议**；**结果随版本保存**。红线：**只提示不放行**。
> AI 复核层需配置境内模型密钥（见 T5 第 3 条）。未配置时 AI 层**诚实跳过**、规则层照常工作，**不伪造成功**。开发期已用**本地 mock**（非真实模型）把下列接线全部验证通过（纯函数 59 项 + 运行时 51 项 + 未配置密钥 13 项，共 123 项检查）。

先启动并**登录**一位律师，到 `/contents/new` 创建一篇内容（输入素材可含「电话13800138000，当事人：张伟」等测试隐私），点 **去生成内容（F3）** 生成内容包，进入详情页。

1. **命中风险高亮并给建议**
   - 在正文/标题里写入「保证胜诉」「包赢」「最好的律师」「行业第一」「100%」或手机号/姓名等，**规则层实时**命中：对应编辑分区标题出现「N 项风险」徽标，下方「风险检查（F5）」面板逐条列出**类别 + 字段定位（如 `note.body`）+ 命中片段（amber 高亮）+ 修改建议**。
   - 输入素材含隐私时，素材区下方单独给出隐私类别 + 脱敏建议（不阻断）。
   - 点 **运行风险检查**：配置密钥后 AI 复核层追加 `{type, location, suggestion}` 风险（面板「AI 复核层」分区）；命中片段中的隐私**掩码展示**（如 `1*********0`），不泄露完整原文。
2. **结果随版本保存**
   - 检查成功后 `npm run db:studio` 打开 `Review`：新增一条 `risks`（规则 + AI 风险列表）+ `meta`（两层状态/命中数/检查时间），`versionId` = 当前内容版本 id，`decision=null`；`ContentProject.status=reviewing`。
   - 刷新详情页 / `GET /api/contents/:id`：`review` 字段回显已保存结果（证明落库，而非仅前端临时态）。
   - **保存为新版本**后重新检查：新 `Review.versionId` 绑定新版本 id（结果随版本走）。
3. **只提示不放行（红线）**
   - 检查后状态最多到 `reviewing`，`Review.decision/reviewerId` 恒 `null`，**不会**自动置 `confirmed`；页面明示「仍需律师人工确认后才可发布（F6）」。
4. **AI 层诚实降级 / 失败可重试**
   - 未配置密钥：检查仍成功保存规则层结果，`meta.ai.status=skipped`，面板 amber 提示去服务端配置（不伪造 AI 通过）。
   - 模型限流/网络/5xx：`meta.ai.status=failed`，规则层结果照常保存，面板给「重试 AI 复核」。
   - 返回非法 JSON：自动纠正重试一次（mock 验证 2 次调用），仍不合格则 `failed`（规则层不受影响）。
5. **租户隔离与鉴权 / 隐私不泄露**
   - 第二位律师对他人项目 `POST .../risk-check`、`GET /api/contents/:id` 均 **404**；未登录 **401**；项目无版本时检查 **400**「请先生成内容」。
   - `Review.risks` 与 `AuditLog`（`content.risk_check`）**不含原始手机号/姓名**（隐私掩码、审计只记类别/数量/状态/tokens）；送模型前已脱敏（mock 验证模型侧收不到原始隐私）；`UsageRecord` 按租户记 `risk_review` tokens。

## 按任务卡验收标准逐条验证（F4 / T8）

> T8 验收：**≥3 套模板**、**可预览 + 下载 PNG**、**中文文字准确（模板渲染不用自由生图）**、**自动填充律师信息**、**租户隔离**。
> 封面是**本地模板渲染，不调用模型**，因此**无需配置密钥即可全部验证**。开发期已用运行时脚本（登录 + 真实 HTTP 渲染 + 落盘 + 读库 + 越权）跑通 30 项检查，并逐套做过视觉核对（中文准确、页脚完整、渐变/字母章/长标题换行正常、真实头像内嵌）。

先启动（`scripts\dev.cmd` 或 `npm run dev`）并**登录**一位律师，到 `/profile` 填好**姓名、律所、业务领域**并**上传一张职业照**（可选），再到 `/contents/new` 创建一篇内容，点 **去生成内容（F3）** 进入详情页 `/contents/[id]`。**即使未配置模型密钥、未生成文案，封面面板也能用**（标题回退取选题）。

1. **≥3 套模板、可预览 + 下载 PNG**
   - 详情页「封面模板（F4）」面板有 **4 套模板色卡**（经典蓝 / 极简白 / 醒目红橙 / 深色金）。选一套，点 **渲染封面**。
   - 生成后出现 **预览大图**（1080×1440 竖版）与 **下载 PNG** 按钮；点下载得到 `.png` 文件。下方「历史封面」列出本项目已渲染的封面缩略图。
   - 依次切换 4 套模板各渲染一次，均成功；`npm run db:studio` 打开 `Asset` 表可见多条 `type=cover` 记录（`url / template / projectId`）。
2. **中文文字准确（模板渲染，不用自由生图）**
   - 封面标题、姓名（带「律师」后缀）、业务领域、律所名均为**矢量文字渲染**，清晰无错字、无文生图常见的乱码/畸变；长标题自动换行不溢出。
   - 有职业照时照片内嵌为圆形头像；**无头像时显示姓名首字圆形字母章**（不伪造人脸）。
3. **自动填充律师信息**
   - 封面自动带入你在档案里填的姓名/律所/业务领域与上传的职业照。
   - 标题优先级：详情页编辑的「封面标题」> 最新内容版本 `cover_title` > 选题。可在渲染时传 `title` 覆盖（接口 `POST /api/contents/:id/cover` body `{template, title?}`）。
4. **租户隔离与鉴权**
   - 退出后注册第二位律师，访问第一位律师的 `/contents/[id]` 显示「内容任务不存在或无权访问」；对他人项目 `POST/GET /api/contents/:id/cover` 均 **404**，未登录 **401**，非法或缺失 `template` **400**。
   - 封面文件按租户分目录 `public/uploads/covers/<tenantId>/`，第二位律师渲染不会读到第一位律师的照片；`AuditLog` 的 `content.cover.render` 只记模板/assetId/字节数，**无内容原文**。
   - 登录后按 F12 控制台可直接验证接口：
     ```js
     fetch("/api/contents/你的项目id/cover", {
       method: "POST",
       headers: { "Content-Type": "application/json" },
       body: JSON.stringify({ template: "classic-blue" })
     }).then(r => r.json()).then(console.log)
     ```

## 按任务卡验收标准逐条验证（F6 / T9）

> T9 验收三条：**未经律师确认不能进入「已确认/已发布」**；**能查看历史版本**；**所有确认动作有审计日志**。红线：**强制人工确认**。
> 确认与版本历史是**本地数据库操作，不调用模型**，因此**无需配置密钥即可全部验证**（编辑保存版本即可产生内容，不必先 AI 生成）。开发期已用纯函数脚本（状态机 49 项）+ 运行时 HTTP 脚本（登录 + 真实确认/编辑/风险检查/版本历史/越权/审计，62 项）跑通，共 111 项检查。

先启动（`scripts\dev.cmd` 或 `npm run dev`）并**登录**一位律师，到 `/contents/new` 创建一篇内容，点 **去生成内容（F3）** 进入详情页 `/contents/[id]`。配置密钥可点 **AI 生成内容包**；未配置密钥也可直接在编辑区填写后点 **保存为新版本**（同样产生一个版本）。

1. **未经律师确认不能进入「已确认/已发布」（强制人工确认）**
   - 生成/保存版本后，状态徽标为「已生成」；点 **运行风险检查** 后为「待审核」——**都不会**自动变成「已确认」。
   - 只有点「人工确认（F6）」面板的 **确认内容** 按钮，状态才变为「已确认」，并显示绿色「当前版本已确认」（确认人 + 时间 + 备注）。
   - 项目**无版本**时点确认：提示「请先生成内容后再确认」（接口 **400**）。`exported` 由 F7 导出进入、`published` 由 F8 发布回填进入（均已实现）；状态机守卫禁止从这两个状态直接再确认（接口 **409**）。
   - 登录后按 F12 控制台可直接验证接口：
     ```js
     fetch("/api/contents/你的项目id/confirm", {
       method: "POST",
       headers: { "Content-Type": "application/json" },
       body: JSON.stringify({ note: "已核对当地裁判口径" })
     }).then(r => r.json()).then(console.log)
     // → { status: "confirmed", confirmation: {versionId, confirmedBy, confirmedAt, note}, alreadyConfirmed: false }
     ```
2. **能查看历史版本**
   - 多次「保存为新版本」（或重新生成）后，「版本历史（F6）」面板列出全部版本（最新在前，标 `AI 生成 / 律师编辑`、时间、`当前 / 已确认`）。
   - 点任一版本展开**只读查看**其完整内容包（标题/图文/口播/封面标题/摘要/需律师确认）；点 **载入编辑器** 把该版本内容填回编辑区，修改后「保存为新版本」会再成新版本，**不覆盖历史**。
   - **确认随版本失效**：确认后再编辑/重新生成，状态退回「已生成」、绿色确认框消失、amber 提示「旧确认已失效，请重新确认」；历史里旧版本的「已确认」徽标也随之消失。
   - 接口：`GET /api/contents/:id/versions` 返回 `{versions:[...]}`；`GET /api/contents/:id/versions?versionId=x` 返回单个 `{version}`（不存在 **404**）。
3. **所有确认动作有审计日志**
   - 每次确认写一条 `AuditLog`（`action=content.confirm`）。`npm run db:studio` 打开 `AuditLog`：`detail` 含 `versionId / decision=approved / hadReview / riskCount / noteLength`，**不含备注或内容原文**。
   - 同一版本重复确认**幂等**：`alreadyConfirmed=true`，**不重复写审计**（仍 1 条）。
   - 若确认前跑过风险检查，对应 `Review` 同步盖章 `decision=approved / reviewerId / decidedAt`（`ContentProject.confirmed*` 为权威记录）。
4. **租户隔离与鉴权**
   - 退出后注册第二位律师，对第一位律师的项目 `POST .../confirm`、`GET .../versions`、`GET /api/contents/:id` 均 **404**；未登录均 **401**。
   - 越权请求不会改动他人项目（确认人/状态保持原样）。

## 按任务卡验收标准逐条验证（F7 / T10）

> T10 验收三条：**列表可按状态筛选、搜索**；**一键复制文案、下载封面成功**；**打包导出 Markdown + 图片**。红线：**第一期手动发布，不做自动发布**；导出必须先人工确认。
> 列表/复制/下载/导出都是**本地数据库 + 浏览器操作，不调用模型**，因此**无需配置密钥即可全部验证**（编辑保存版本即可产生内容，不必先 AI 生成）。开发期已用纯函数脚本（导出守卫/状态机/Markdown 构建 51 项）+ 运行时 HTTP 脚本（登录 + 真实列表筛选/搜索/租户隔离 + 导出守卫/zip 内容/状态机/审计/幂等 + 页面冒烟，90 项）跑通，共 141 项检查。

先启动（`scripts\dev.cmd` 或 `npm run dev`）并**登录**一位律师，到 `/contents/new` 创建几篇内容（不同选题/状态），进入详情页生成或编辑保存版本、跑风险检查、人工确认，制造不同状态的数据。

1. **列表可按状态筛选、搜索**
   - 点顶部导航 **内容库**（`/contents`）：列出本律所全部任务（最新活跃在前），每篇显示选题、状态徽标、平台、目标、渠道码、版本数、封面数、是否已确认、更新时间。
   - 点状态标签（全部/草稿/已生成/待审核/已确认/已导出/已发布）筛选，列表与「共 N 篇」随之变化；URL 变为 `?status=confirmed` 等，刷新/分享保持。
   - 在搜索框输入选题关键词（如「离婚」）点 **搜索**（或回车），列表只剩选题含关键词的任务；URL 变为 `?q=离婚`。**清除筛选** 一键回到全部。
   - 接口：`GET /api/contents?status=&q=&limit=` 返回 `{contents, total, status, q, limit}`；非法 `status` **400**，未登录 **401**，`limit` 上限 200。
2. **一键复制文案、下载封面成功**
   - 详情页「内容库导出（F7）」面板：点 **复制图文** / **复制口播** / **复制 Markdown**，提示「已复制…」，粘贴到编辑器可见对应文本（图文带 `#话题#` 标签、口播带【开头钩子】/【结尾引导】、Markdown 为完整文档）。
   - **下载封面** 区每张封面一个下载链接，点按得到 `cover-N.png`（须先在「封面模板 F4」渲染过封面）。
   - 无版本时复制按钮禁用并提示「请先生成内容」；无封面时提示去 F4 渲染。
3. **打包导出 Markdown + 图片（必须先人工确认）**
   - 项目**未确认**（草稿/已生成/待审核）时，**打包导出** 按钮禁用并提示「请先在上方人工确认（F6）确认当前版本」；接口 `GET /api/contents/:id/export` 返回 **409**。无版本返回 **400**。
   - 在「人工确认（F6）」点 **确认内容** 后，**打包导出** 可用：点按下载 `lawyergrow-<渠道码>.zip`，状态徽标变为「已导出」。解压可见 `content.md` + `covers/cover-1.png …`（命名与 Markdown 图片引用一致）；`content.md` 含选题、平台/目标/渠道码、律师署名、**人工确认声明**、各内容分区与封面图引用。
   - 重复导出**幂等**：再次下载成功，状态仍「已导出」，**不重复写审计**。
   - `npm run db:studio` 打开 `AuditLog`：首次导出有一条 `action=content.export`，`detail` 含 `versionId / coverCount / bytes / fromStatus=confirmed`，**无内容原文**；`ContentProject.status=exported`。
   - 登录后按 F12 控制台可直接验证接口：
     ```js
     // 元信息（不改变状态）
     fetch("/api/contents/你的项目id/export?format=meta").then(r => r.json()).then(console.log)
     // → { status, exportable, hasVersion, versionId, coverCount, covers }
     // 打包下载（须已确认；浏览器直接触发 zip 下载）
     window.open("/api/contents/你的项目id/export")
     ```
4. **租户隔离与鉴权 / 不做自动发布**
   - 退出后注册第二位律师，内容库只显示自己的任务；对第一位律师的项目 `GET .../export`、`GET .../export?format=meta` 均 **404**，未登录 **401**。
   - 导出包由律师**手动**上传到目标平台；本期**无自动发布入口**，发布回填/获客归因（手动登记）见 **F8（已实现）**。

## 按任务卡验收标准逐条验证（F8 / T11）

> T11 验收两条：**每篇有唯一渠道码**；**能回填发布链接与来源**。红线：**第一期手动发布，不做自动发布**；`published` 只能由律师手动回填进入（必须先人工确认）。
> 渠道码/发布回填/咨询来源登记都是**本地数据库 + 浏览器操作，不调用模型**，因此**无需配置密钥即可全部验证**（编辑保存版本即可产生内容，不必先 AI 生成）。开发期已用纯函数脚本（状态机 `canPublish`/发布校验 43 项）+ 运行时 HTTP 脚本（登录 + 真实发布门禁/状态流转/审计/幂等/租户隔离/字段校验/渠道码唯一，60 项）+ 页面渲染冒烟（登录态详情页渲染 F8 面板/渠道码、未登录外壳不泄露，13 项）跑通，共 116 项检查。

先启动（`scripts\dev.cmd` 或 `npm run dev`）并**登录**一位律师，到 `/contents/new` 创建一篇内容，进入详情页生成或编辑保存版本、人工确认（F6），制造「已确认」状态的数据。

1. **每篇有唯一渠道码**
   - 详情页概览与「发布回填与获客归因（F8）」面板均显示本篇渠道码（`lg_` 开头）；点 **复制渠道码** 提示「已复制」，粘贴可见。内容库列表每张卡片也显示渠道码。
   - 多建几篇内容，每篇渠道码不同（`npm run db:studio` 打开 `ContentProject.channelCode`，`@unique` 约束保证唯一）。
2. **能回填发布链接与来源（必须先人工确认）**
   - 项目**未确认**（草稿/已生成/待审核）时，**回填发布信息** 按钮禁用并提示「请先在上方人工确认（F6）确认当前版本」；接口 `POST /api/contents/:id/publish` 返回 **409**。
   - 在「人工确认（F6）」点 **确认内容** 后，F8 面板可用：选**发布平台**、粘贴**发布链接**、选**发布时间**、填**咨询来源登记**，点 **回填发布信息**，状态徽标变为「已发布」，面板出现绿色「已回填发布信息」（平台 + 时间 + 链接 + 来源）。
   - `npm run db:studio` 打开 `Publication`：新增一条 `platform / url / publishedAt / consultSource`（`projectId` 唯一）；`ContentProject.status=published`，`confirmed*` 字段**保留**。
   - 刷新详情页 / `GET /api/contents/:id/publish`：`publication` 回显已保存记录（证明落库）。
   - 修改链接/来源后点 **更新发布回填**：幂等更新（`alreadyPublished=true`），`Publication` 仍只有一条，**不重复写审计**。
   - 登录后按 F12 控制台可直接验证接口：
     ```js
     fetch("/api/contents/你的项目id/publish", {
       method: "POST",
       headers: { "Content-Type": "application/json" },
       body: JSON.stringify({ platform: "xiaohongshu", url: "https://…", consultSource: "小红书私信 3 条" })
     }).then(r => r.json()).then(console.log)
     // → { status: "published", publication: {platform, platformLabel, url, publishedAt, consultSource, updatedAt}, alreadyPublished: false }
     fetch("/api/contents/你的项目id/publish").then(r => r.json()).then(console.log)
     // → { publication: {…} }（未回填为 null）
     ```
3. **发布审计 / 强制人工 / 租户隔离**
   - 首次回填写一条 `AuditLog`（`action=content.publish`），`detail` 含 `platform / hasUrl / publishedAt / consultSourceLength / fromStatus`，**不含内容、链接或来源原文**；重复回填不重复写审计。
   - 字段不合格（缺平台/非法平台/非法时间/来源超 500 字/链接超 2000 字）返回 **400** 并附 zod 字段错误。
   - 退出后注册第二位律师，对第一位律师的项目 `POST/GET .../publish` 均 **404**，未登录 **401**；越权请求不会改动他人项目状态。
   - 编辑/重新生成产生新版本后状态退回「已生成」、确认失效，须重新确认后才能再次回填发布（`published` 不会由 AI 自动进入）。

## 按任务卡验收标准逐条验证（F9 / T12）

> T12 验收两条：**能看用量**；**超额提示**。目标「用量可见、防超额」由**用量看板 + 达配额横幅 + 网关配额守卫（超额拒绝实调）**共同满足。
> 用量统计/配额解析/看板都是**本地数据库操作，不调用模型**，因此**无需配置密钥即可全部验证**（配额守卫先于密钥检查执行，超额时即使无密钥也返回 429）。开发期已用纯函数脚本（配额解析/月份窗口/用量项计算 36 项）+ 运行时 HTTP 脚本（登录 + 用量统计/月份排除/租户隔离/配额覆盖/接近与达上限标记/生成 429 阻断/风险检查降级/审计/页面冒烟，62 项）跑通，共 98 项检查；`build/lint/typecheck/db:validate` 均通过。

先启动（`scripts\dev.cmd` 或 `npm run dev`）并**登录**一位律师，点顶部导航 **用量** 进入 `/usage`。

1. **能看用量**
   - 页面显示当前月份（如「2026年11月」）、当前套餐徽标（试用版/基础版/专业版/团队版）、**内容生成**与 **AI 风险复核**两张卡片：已用 / 配额次数、进度条、本月剩余次数；下方「本月合计」显示 AI 调用总次数与消耗 tokens。点 **刷新** 重新拉取。
   - 触发一次 AI 生成（需配置密钥）或风险检查后刷新，对应已用次数 +1（一次生成若格式纠正重试则 +2）。`npm run db:studio` 打开 `UsageRecord` 可见每次成功调用一条（type/tokens/createdAt）。
   - 登录后控制台可直接验证接口：
     ```js
     fetch("/api/usage").then(r => r.json()).then(console.log)
     // → { usage: { period, periodLabel, plan, planLabel, items: [{type,label,used,quota,remaining,percent,reached,nearLimit}…], totalCalls, totalTokens, anyReached, anyNearLimit } }
     ```
   - **月份窗口**：只统计本自然月（服务器本地时区，每月 1 日重置）；上月记录不计入（已用运行时脚本种上月数据验证排除）。
2. **超额提示（+ 防超额）**
   - 已用 ≥80% 且未达上限：amber「接近配额上限」横幅 + 卡片「接近上限」徽标。
   - 已用 ≥ 配额：红色「本月配额已用完」横幅 + 「已用完」徽标，提示联系平台运营调整套餐或下月自动重置。
   - **生成被阻断**：配额用完后点「AI 生成内容包」，返回 **429**「本月「内容生成」配额已用完（N/N）…」，面板显示 **查看用量与配额** 按钮（跳转 `/usage`），**不发起模型调用、不新增用量记录**；`AuditLog` 写一条 `llm.quota_exceeded`（只记 type/used/quota）。
   - **风险检查不阻断**：AI 复核配额用完时，检查仍返回 201，`review.meta.ai.status=skipped` 且原因含配额说明，**规则层结果照常保存**（与未配置密钥降级一致）。
   - 临时验证配额（无运营后台时）：`npm run db:studio` 把某租户 `quota` 改为 `{"content_generate": 1}`，生成一次后即达上限；改回 `{}` 恢复套餐默认。
3. **租户隔离 / 安全**
   - 退出后注册第二位律师，`/usage` 与 `GET /api/usage` 只显示自己的用量；对他人项目触发生成仍 **404**；未登录 `GET /api/usage` **401**、`/usage` 页面跳转登录（外壳不泄露用量数据）。
   - 配额覆盖只接受非负整数（负数/小数/字符串/数组忽略）；`quota=0` 视为停用该类调用（同样 reached）。

## 按任务卡验收标准逐条验证（T13）

> T13 验收：**能查看租户并调整配额**。范围：租户列表、套餐/配额设置、用量查看（平台运营角色）。
> 全部为本地数据库操作，不调用模型，**无需配置密钥即可全部验证**。开发期已用纯函数脚本（运营清单解析/套餐配额校验/DTO 归一 37 项）+ 运行时 HTTP 脚本（未登录 401/律师 403 且数据库不变/运营跨租户列表与计数/详情用量/PUT 持久化+审计新旧值/留空恢复默认/0 停用/非法输入 400/不存在 404/登录自动提升+审计+不重复提升/页面冒烟与导航入口/F9 回归，51 项）跑通，共 88 项检查；`build/lint/typecheck/db:validate` 均通过，无新增迁移。

1. **成为平台运营**：在 `.env` 的 `PLATFORM_OPERATOR_EMAILS` 填入你的邮箱（多个用逗号分隔），重启 dev 服务器，用该邮箱账号**重新登录**（已有账号登录时自动提升并写审计；新注册直接是运营）。工作台顶部导航出现 **运营后台**。
2. **能查看租户**：进入 `/admin` 看到全部租户（名称/套餐徽标/用户数/内容数/本月生成与复核次数）；点 **管理** 进入详情，查看该租户本月用量进度条（复用 F9）、当前生效配额与用户列表（不含手机号）。
3. **能调整配额（验收）**：详情页「套餐与配额」选择套餐、填写配额覆盖（**留空 = 套餐默认，0 = 停用**），点 **保存套餐与配额** → 成功提示，生效配额与用量即时更新；`npm run db:studio` 可见 `Tenant.plan/quota` 已更新、`AuditLog` 在该租户名下多一条 `admin.tenant.update`（detail 记 fromPlan/toPlan/fromQuota/toQuota）。调整后该租户的 `/usage` 与生成配额守卫**立即按新配额生效**（如覆盖 content_generate=150 后生成上限即 150）。
4. **权限 / 安全**：未登录访问 `/admin` 跳登录、接口 **401**；普通律师访问 `/admin` 被跳回工作台（页面不泄露任何租户数据）、接口 **403** 且数据库不变，其工作台导航无运营后台入口；非法套餐/负数/小数/超上限配额 → **400** + 中文字段错误；不存在的租户 → **404**。
5. **控制台快速验证**（运营登录后）：
   ```js
   fetch("/api/admin/tenants").then(r => r.json()).then(console.log)
   // → { tenants: [{id,name,plan,planLabel,userCount,contentCount,monthGenerate,monthRiskReview,createdAt}…] }
   fetch("/api/admin/tenants/租户ID", {method:"PUT", headers:{"content-type":"application/json"}, body: JSON.stringify({plan:"basic", quota:{content_generate:"150"}})}).then(r => r.json()).then(console.log)
   // → { tenant: {…effectiveQuota:{content_generate:150,risk_review:200}, usage…} }
   ```

## 按任务卡验收标准逐条验证（T14）

> T14 验收：**PRD 第 7 节指标可测量；无合规事故；种子律师持续使用**。范围：注册→建内容→生成→风险→审核→封面→导出→归因全链路联调 + 5 律师试用工具。
> 开发期已用运行时 HTTP 脚本跑通全链路 **52 项检查**（含守卫链与指标可测性真实查询），`build/lint/typecheck/db:validate` 均通过，无新增迁移；测试数据全部清理。「种子律师持续使用」为线下动作，工具已备齐（docs/08 + 记录表），数据待试用回填。

1. **全链路可走通**：按 `docs/08-T14-验收清单与种子试用.md` 第二节走查表，从 `/register` 一路走到发布回填与 `/admin`，每步页面/接口/验证点均已列明。联调脚本实测：注册等价→登录→档案→创建→生成 503（无密钥）→编辑 v1 命中禁用词→风险检查规则命中→v2 零命中→确认绑定 v2→封面 PNG→导出 zip→发布 published→幂等回填保留字段→运营改套餐律师端即时生效。
2. **指标可测量（验收核心）**：六条指标的数据源与测量方法见 docs/08 第三节对照表，全部 ✅ 可测量（联调用真实数据库查询演示：耗时分钟数、版本 AI/人工区分、近 7 天北极星计数、登录审计、渠道码+咨询来源读回）。真实达标值 ⏳ 待种子试用。
3. **无合规事故（机制验证）**：未确认导出/发布 409、跨租户 404、未登录 401、published 仅人工回填进入、审计无隐私原文、风险片段掩码——联调逐项核过。事故登记机制见记录表「事故记录」，目标 0 起。
4. **种子试用工具**：打开 `种子律师试用记录表.xlsx`，第一页「填写说明」含填写节奏与指标口径；灰色列公式勿覆盖；日期按 `2026-11-28 10:05` 格式填写。公式实测：周次 2026-W48、耗时 35 分钟、每周汇总自动统计（篇数/北极星/平均耗时/无需大改比例/满意度/咨询/线索）全部正确。
5. **发布回填回归（T14 修复）**：先回填 `{platform, url, publishedAt}`，再只回填 `{platform, consultSource}` → 读回 `publishedAt/url` **保持不变**（修复前会被清空）；`npm run db:studio` 可见 Publication 单条记录字段合并更新。

## 常用检查命令

```bash
npm run lint
npm run typecheck
npm run build
npm run db:validate
npm run db:generate
npm run db:migrate
npm run db:studio
```

## 当前项目结构（F1 + F2 + T5 + F3 + F5 + F4 + F6 + F7 + F8 + F9 + T13 + T14）

```text
prisma/
  schema.prisma            # Tenant / User / LawyerProfile / AuditLog / ContentProject（含 F6 confirmed* 字段）/ ContentVersion / UsageRecord / Review（含 F6 decidedAt）/ Asset / Publication（F8 发布回填）
  migrations/              # F1 + F2 + T5 + F3 + F5 + F4 + F6 + F8 迁移
prisma7.config.ts
src/
  auth.ts                  # Auth.js v5 配置（Credentials + JWT + T13 运营登录自动提升）
  app/
    (auth)/login/          # 登录
    (auth)/register/       # 注册
    (auth)/actions.ts      # 注册/登录 Server Actions
    (workbench)/layout.tsx # 工作台外壳（含退出；T13 运营后台入口仅 operator 可见）
    (workbench)/profile/   # 律师档案与风格
    (workbench)/contents/page.tsx  # F7 内容库页（PPR + Suspense，读 searchParams 筛选/搜索）
    (workbench)/contents/library.tsx # F7 内容库客户端（状态筛选/搜索/列表卡片）
    (workbench)/contents/new/      # F2 新建内容页 + 表单
    (workbench)/contents/actions.ts # F2 创建内容 Server Action
    (workbench)/contents/[id]/     # F3 详情页 + 结构化编辑器 + 生成/保存/风险检查/封面渲染/人工确认/发布回填 Server Actions + F5 风险面板 + F4 封面面板 + F6 确认面板/版本历史面板 + F7 导出面板 + F8 发布回填面板（生成失败含 F9 配额超限入口）
    (workbench)/usage/page.tsx     # F9 用量与配额页（PPR + Suspense）
    (workbench)/usage/usage-dashboard.tsx # F9 用量看板客户端（进度条/达配额横幅/刷新）
    (admin)/admin/layout.tsx       # T13 运营后台外壳（租户管理导航 + 返回工作台 + 运营徽标）
    (admin)/admin/page.tsx         # T13 租户列表页（PPR + Suspense + verifyOperator）
    (admin)/admin/tenant-list.tsx  # T13 租户列表客户端（计数/套餐徽标/管理入口）
    (admin)/admin/actions.ts       # T13 调整套餐/配额 Server Action
    (admin)/admin/tenants/[id]/    # T13 租户详情页 + 客户端（用量/套餐配额表单/用户列表）
    (workbench)/actions.ts # 保存档案/上传头像/退出
    api/auth/[...nextauth]/route.ts
    api/profile/route.ts   # GET/PUT 档案（租户隔离）
    api/contents/route.ts  # GET 内容库列表（F7，状态筛选/搜索/租户隔离）+ POST 新建内容（F2）
    api/contents/[id]/route.ts          # GET 详情 / PUT 编辑新版本（F3）
    api/contents/[id]/generate/route.ts # POST 触发 AI 生成（F3）
    api/contents/[id]/risk-check/route.ts # POST 两层风险检查（F5，随版本保存）
    api/contents/[id]/cover/route.ts    # POST 渲染封面 / GET 列封面（F4，存 Asset，租户隔离）
    api/contents/[id]/confirm/route.ts  # POST 律师人工确认（F6，强制人工确认，写审计）
    api/contents/[id]/versions/route.ts # GET 版本历史 / 单个历史版本（F6，租户隔离）
    api/contents/[id]/export/route.ts   # GET 打包导出 zip（F7，须先确认，写审计）/ ?format=meta 元信息
    api/contents/[id]/publish/route.ts  # POST 发布回填（F8，须先确认，写审计）/ GET 读发布记录
    api/usage/route.ts     # GET 本月用量与配额（F9，租户隔离，只读）
    api/admin/tenants/route.ts      # GET 租户列表（T13，仅平台运营）
    api/admin/tenants/[id]/route.ts # GET 租户详情 / PUT 调整套餐配额（T13，写审计）
    api/llm/test/route.ts  # POST 模型网关测试调用（租户隔离，T5）
    api/health/route.ts
    layout.tsx
    page.tsx
  components/ui/           # shadcn/ui（base-nova）
  lib/
    auth/                  # 密码哈希、DAL、注册服务
    tenant/                # 租户隔离入口
    audit/                 # 审计日志
    admin/                 # T13 运营后台
      operators.ts         #   运营邮箱清单判定（纯函数，读服务端环境变量）
      guard.ts             #   requireOperator / verifyOperator（未登录 401/非运营 403，server-only）
      serialize.ts         #   租户列表/详情 DTO（无密码哈希/手机号，纯函数）
      service.ts           #   跨租户列表/详情/套餐配额调整 + 审计到被调整租户（server-only）
    profile/               # 档案服务与序列化
    content/               # 内容服务
      service.ts           #   F2 创建内容
      channel.ts           #   渠道码
      status.ts            #   F6 状态机 + F7 导出守卫 + F8 发布守卫：状态/标签/合法迁移表/确认 canConfirm/导出 canExport/发布 canPublish（纯函数，无依赖）
      serialize.ts         #   DTO（ContentProject / ContentVersion / Confirmation / F7 ContentListItem / F8 Publication）+ 状态标签
      prompt.ts            #   F3 提示词构建 + 风格归一（纯函数）
      generate.ts          #   F3 生成流水线（server-only）
      version.ts           #   F3 版本持久化/读取 + F6 版本历史/新版本使确认失效 + F8 发布记录读取（server-only）
      confirm.ts           #   F6 人工确认服务：强制确认/幂等/Review 盖章/审计（server-only）
      list.ts              #   F7 内容库列表：租户隔离/状态筛选/选题搜索/版本封面计数（server-only）
      markdown.ts          #   F7 导出 Markdown + 复制图文/口播文本构建（纯函数，客户端/服务端共用）
      export.ts            #   F7 打包导出：导出守卫/路径安全读封面/fflate zip/首次置 exported+审计/元信息（server-only）
      publish.ts           #   F8 发布回填：发布守卫/幂等 upsert Publication/首次置 published+审计/保留确认（server-only）
    risk/                  # F5 风险检查
      privacy.ts           #   隐私规则 detectPrivacy / findPrivacySpans（F2 起，纯函数）
      rules.ts             #   F5 规则层：承诺词/绝对化/隐私扫描 + 掩码（纯函数）
      ai-review.ts         #   F5 AI 复核提示词 + {type,location,suggestion} 解析（纯函数）
      serialize.ts         #   F5 ReviewDTO / RiskCheckMeta（两层状态）
      check.ts             #   F5 两层编排 + Review 随版本保存（server-only）
    cover/                 # F4 模板封面渲染
      templates.ts         #   4 套模板元素树 + 自动填充（纯函数，无依赖）
      font.ts              #   加载 Noto Sans SC 字体（server-only）
      render.ts            #   satori 元素树→SVG + sharp SVG→PNG（server-only）
      serialize.ts         #   AssetDTO（纯函数）
      service.ts           #   渲染编排 + 职业照内嵌 + 落盘 + 存 Asset + 审计（server-only）
      fonts/               #   NotoSansSC-VF.ttf（OFL 许可，约 17.7MB，渲染中文字体）
    llm/                   # T5 模型网关
      config.ts            #   境内厂商/分级模型/密钥（仅服务端环境变量）
      desensitize.ts       #   脱敏 + 回填（纯函数，客户端/服务端共用）
      mapping-crypto.ts    #   映射表 AES-256-GCM 加密存本地（server-only）
      gateway.ts           #   F9 配额守卫（先于实调）/限流/重试/超时/脱敏→调用→回填/写用量（server-only）
      usage.ts             #   按租户写 UsageRecord
    usage/                 # F9 用量与配额
      quota.ts             #   套餐默认配额/Json 覆盖解析/自然月窗口/用量项计算（纯函数，无依赖）
      service.ts           #   本月用量聚合 + 配额对照 DTO（server-only；getUsageSummaryForTenant 供 T13 复用）
    validation/            # Zod 校验（auth / profile / content / content-package / publication / admin）
    db.ts
  types/next-auth.d.ts     # 会话类型扩展（tenantId/role）
  generated/prisma/        # Prisma 生成客户端，已被 Git 忽略
scripts/
  db-start.cmd
  db-stop.cmd
  dev.cmd
docs/
  08-T14-验收清单与种子试用.md   # T14 全链路走查 / 指标验收清单 / 合规红线 / 种子试用计划
种子律师试用记录表.xlsx          # T14 种子试用记录表（5 表，自动公式+下拉，实测通过）
.env.example
```

## 本机工具位置

- Node.js LTS：`%LOCALAPPDATA%\Programs\node-v24.22.2-win-x64`
- PostgreSQL：`%LOCALAPPDATA%\Programs\pgsql`
- 数据库数据目录：`%LOCALAPPDATA%\Programs\pgsql\data`
- 数据库日志：`%LOCALAPPDATA%\Programs\pgsql\log\postgresql.log`

## 已知限制（原型阶段）

- 头像存本地 `public/uploads/`（已被 Git 忽略）；生产应改为境内对象存储并通过鉴权路由访问。
- 手机号登录未做短信验证；上线前必须补充实名核验。
- 每位律师注册即独立租户；小律所多人协作（成员邀请）属后续功能。
- F2 隐私提示是确定性正则规则的启发式检测，可能漏报/误报，仅作提醒；完整两层风险检查（规则 + AI 复核、原文定位高亮、随版本保存）已在 F5 实现。
- F2 仅创建并保存草稿；AI 生成见 F3，人工审核与版本见 F6，内容库列表/导出见 F7，发布回填/获客归因（手动）见 F8（均已实现）；自动发布/H5 自动归因仍属后续。
- T5 脱敏沿用 F2 的启发式正则（如“当事人”贪婪匹配 2–4 个汉字），占位符粒度可能不够精细，但**回填往返完全一致**；更精准的命名实体识别属后续优化。
- T5 限流为**单进程内存**滑动窗口（原型级），多实例/生产须换 Redis + 队列；用量计价（cost）本期留空，配额提示与守卫已在 F9/T12 实现。
- T5 默认模型名取厂商文档当前支持值，**会随厂商更新变化**，请用环境变量按你控制台实际可用模型覆盖；真实厂商实调需配置境内密钥（未配置时测试路由诚实跳过，不伪造成功）。
- T5 网关实时调用的脱敏映射只在内存中持有、用后即弃（不落库）；`mapping-crypto` 提供加密存本地能力，供后续需要持久化映射的步骤使用。
- F3 生成为**同步等待**的 Server Action + 前端 pending/重试（原型级）；§9 标注的“异步”在生产应改为任务队列（Redis/BullMQ 等）+ 轮询/推送，本期不引入未验证的队列依赖。
- F3 禁用词扫描是确定性 `includes` 匹配（提示不阻断），谐音/变体可能漏报；完整两层风险检查（承诺结果词库/隐私/绝对化宣传 + AI 复核、原文定位高亮、随版本保存）已在 F5 实现。
- F3 非法 JSON 自动纠正重试**仅一次**；模型持续不合格则报错让用户重试。`risk_notes` 为模型自报，需律师人工核实（不做最终法律判断）。
- F3 生成**封面标题文字**；封面**图片渲染**已在 F4 实现（HTML/SVG 元素树模板 + satori/sharp）。审核确认（confirmed）已在 F6 实现；发布回填（手动）已在 F8 实现。
- F3 真实生成需配置境内模型密钥；未配置时诚实提示，不伪造成功。开发期已用本地 mock 验证提示词注入、脱敏、结构化校验、版本落库、失败重试与租户隔离。
- F5 规则层是确定性词库/正则的**启发式**检测：承诺词/绝对化词靠词库与正则（已排除「最高人民法院」「第一时间」等常见误报），隐私沿用 F2 正则，仍可能漏报/误报，仅作提醒、**不阻断、不自动放行**；更精准的命名实体识别与语义判断属后续优化。
- F5 AI 复核层需配置境内模型密钥；未配置时**如实标注 `skipped`**、模型故障标注 `failed`，规则层结果照常保存，绝不伪装成「通过」。AI 风险的位置为模型给出的字段名/原文描述（无字符偏移），高亮以规则层偏移为准。
- F5 风险检查为**同步等待**的 Server Action（原型级），生产应改异步队列；风险检查本身 `Review.decision/reviewerId/note` 恒 `null`、状态最多到 `reviewing`（只提示不放行）；F6 人工确认时才盖章 `decision=approved` 并置 `confirmed`（已实现），发布回填（手动）已在 F8 实现。
- F5 真实 AI 复核需配置境内模型密钥；开发期已用本地 mock 验证两层编排、脱敏、随版本保存、格式纠正重试、失败降级、租户隔离与未配置跳过（共 123 项检查）。
- F4 封面 PNG 存本地 `public/uploads/covers/<tenantId>/`（已被 Git 忽略），通过静态文件 URL 直接访问；生产应改为境内对象存储 + 鉴权路由，避免封面 URL 被未授权者直链。
- F4 用 **satori + sharp** 渲染（非 Playwright/浏览器），布局用**绝对定位**保证确定性；中文字体为 **Noto Sans SC 可变字体**，satori 不做字重插值，**粗体按常规字重渲染**，视觉层次靠字号/颜色区分（如需真粗体可另放静态 `NotoSansSC-Bold.ttf`，代码已留可选加载路径）。satori 不支持 CFF 轮廓的 `.otf`，故用 `.ttf`。
- F4 职业照只读本地已上传头像（`/uploads/avatars/` 前缀 + 路径穿越防护）并内嵌；无头像用姓名首字字母章兜底，**不做人脸生成/美化**。封面为固定模板，**不支持自由生图或自定义上传底图**（后续）。
- F4 渲染为**同步等待**的 Server Action（原型级），单张 1080×1440 本地渲染；批量/高并发生产应改异步队列。开发期已用运行时脚本验证 4 套模板渲染、预览/下载、自动填充、落盘存 Asset、审计与租户隔离（共 30 项检查）并逐套视觉核对。

- F6 状态机中 `exported` 由 **F7 导出**触发、`published` 由 **F8 发布回填**触发（均已实现）；确认守卫禁止从这两个状态直接再确认（409）。
- F6 确认即 `approved`：原型每租户一位律师，**无多人会签/驳回（rejected）流转**；`Review.decision` 预留 `rejected` 值但本期不产生。小律所多人协作审核属后续。
- F6 确认只针对**当前最新版本**；编辑/重新生成/重新风险检查都会使旧确认失效（清空 `confirmed*`、状态退回 `generated`/`reviewing`），须重新确认——这是「强制人工确认」的设计，避免旧确认覆盖新内容。
- F6 确认备注（`confirmNote`）为律师本人填写、可能含敏感信息，故**审计只记备注长度**（`noteLength`），不记备注原文；备注本身落库供律师本人回看。
- F6 版本历史**只增不删**（每次生成/编辑新增一条 `ContentVersion`），本期不做版本删除/回滚按钮（「载入编辑器」是复制内容再保存为新版本，非原地回滚）；版本清理策略属后续。
- F6 确认为**同步等待**的 Server Action（原型级）；开发期已用纯函数脚本（状态机 49 项）+ 运行时 HTTP 脚本（确认/幂等/编辑失效/风险检查清空确认/版本历史/越权/未登录/审计无原文，62 项）验证，共 111 项检查。

- F7 导出包**即时生成即时下载，不落库**（避免陈旧包）；本期不做导出历史列表/导出包持久化/批量导出。生产如需审计留痕可另存导出包到境内对象存储（后续）。
- F7 导出**必须先人工确认**（`canExport=confirmed||exported`）：未确认导出 409、无版本 400；首次导出 `confirmed→exported` 写审计，重复导出幂等。`published` 不在导出守卫内（已发布内容如需再导出，先编辑产生新版本重新确认）。
- F7 **第一期手动发布，不做自动发布**：导出 zip 由律师自行上传到目标平台；发布回填/咨询来源登记（手动）已在 **F8** 实现，平台 OAuth/自动发布/H5 自动归因仍属后续。
- F7 复制文案走浏览器 `navigator.clipboard`（localhost 为安全上下文可用），非安全上下文/权限受限时降级 `execCommand` 并给中文提示；复制内容取自**当前最新已保存版本**（编辑未保存的草稿不计入，与服务端导出一致）。
- F7 列表搜索按**选题**（`topic`）模糊匹配（不区分大小写），本期不搜正文/标签全文；`limit` 缺省 100、上限 200，超出按最近活跃截断（无分页/游标，海量数据生产应加分页）。
- F7 封面文件只读本地 `public/uploads/covers/<tenantId>/`（前缀 + 路径穿越防护），缺失文件跳过不阻断导出；生产应改境内对象存储 + 鉴权路由（同 F4）。zip 用 **fflate**（零依赖主流库，已声明为直接依赖）。
- F7 开发期已用纯函数脚本（导出守卫/状态机/Markdown 与文案构建 51 项）+ 运行时 HTTP 脚本（列表筛选/搜索/limit/租户隔离 + 导出守卫/zip 内容与字节往返/首次置 exported+审计/幂等/无封面/越权/未登录/页面冒烟，90 项）验证，共 141 项检查；`build/lint/typecheck/db:validate` 均通过。

- F8 **第一期手动登记，不做自动发布/自动归因**：发布平台/链接/时间与咨询来源均由律师手动回填；无平台 OAuth/一键发布、无 H5 咨询来源自动采集、无渠道码访问统计/转化看板（均属后续）。`Publication` 结构已为后续自动归因预留。
- F8 发布回填**必须先人工确认**（`canPublish=confirmed||exported||published`）：未确认回填 409；`published` 只能由律师显式手动回填进入，AI 生成/风险检查/导出绝不自动发布。首次回填 `confirmed/exported→published` 写审计，重复回填幂等更新（不重复写审计；**T14 起未填字段保留原值**，本期不支持清空已填字段）；发布**保留** `confirmed*` 字段。
- F8 咨询来源登记（`consultSource`）为律师本人填写的自由文本、可能含客户信息，故**审计只记来源字数**（`consultSourceLength`）与 `hasUrl` 布尔，**不记链接或来源原文**；来源本身落库供律师本人回看。面板提示勿填真实当事人隐私。
- F8 发布链接（`url`）仅做长度校验（≤2000 字）与 trim，**不做严格 URL 格式/可达性校验**（律师可能粘贴 App 分享短链/口令）；发布时间接受 `datetime-local` 本地时间字符串，非法日期返回 400。
- F8 `Publication` 每项目至多一条（`projectId @unique`），重复回填为 upsert 更新；本期不做多平台发布记录（一篇内容发多个平台只记一条，可改平台/链接），多平台分发记录属后续。
- F8 发布回填为**同步等待**的 Server Action（原型级）；开发期已用纯函数脚本（状态机 `canPublish`/发布校验 43 项）+ 运行时 HTTP 脚本（发布门禁/confirmed·exported→published/审计无原文/幂等/租户隔离/字段校验/渠道码唯一，60 项）+ 页面渲染冒烟（13 项）验证，共 116 项检查；`build/lint/typecheck/db:validate` 均通过。

- F9 默认配额数字（试用 20/40、基础 100/200、专业 500/1000、团队 2000/4000）为**产品假设**（PRD/开发说明未给定），按租户可用 `Tenant.quota` Json 覆盖；**配额编辑 UI / 套餐管理已在 T13 运营后台实现**。
- F9 计量按**模型调用次数**（非"内容包数"）：一次生成若触发格式纠正重试计 2 次；tokens 取厂商 `total_tokens`，未返回则不计。接待/跟进（intake/followup）计量属后续阶段，本期不设配额、不展示（已有记录仍计入本月合计）。
- F9 月份窗口按**服务器本地时区**的自然月（原型即境内本机）；生产部署应固定 `Asia/Shanghai`，避免跨时区实例月份边界不一致。配额守卫为**每调用一次查库计数**（原型级，无缓存），高并发生产应加 Redis 计数/原子扣减。
- F9 配额守卫先于密钥检查执行：超额时即使未配置密钥也返回 429（配额是租户级业务门禁）；`/api/llm/test` 在**未配置密钥时提前诚实跳过**（不实调），其配额 429 分支在配置密钥后生效。
- F9 用量看板为**只读**（无跨月趋势图/导出/计价账单）；`quota=0` 视为停用该类 AI 调用。开发期已用纯函数脚本（配额解析/月份窗口/用量项 36 项）+ 运行时 HTTP 脚本（统计/月份排除/租户隔离/覆盖/接近与达上限/生成 429 阻断/风险降级/审计/页面冒烟 62 项）验证，共 98 项检查；`build/lint/typecheck/db:validate` 均通过，无新增迁移。
- T13 平台运营由**服务端环境变量邮箱清单**（`PLATFORM_OPERATOR_EMAILS`）指定，无运营账号管理界面/细分权限；改动清单后需**重新登录**刷新会话角色（已有账号登录时自动提升并写审计，不重复提升）。原型无运营二次验证（独立密码/2FA），上线前必须补充；运营邮箱清单本身不提交仓库（写在 `.env`）。
- T13 运营后台是**唯一跨租户读取入口**（列表/详情/用量），每个函数先经 `requireOperator`/`verifyOperator` 守卫；调整只动 `Tenant.plan/quota`，不读内容正文、不代替律师确认/发布；审计写到被调整租户名下。计费/账单、租户停用/删除、操作二次确认属后续。
- T13 开发期已用纯函数脚本（运营清单/套餐配额校验/DTO 归一 37 项）+ 运行时 HTTP 脚本（权限/列表/详情/调整持久化/审计/非法输入/登录提升/页面冒烟/F9 回归 51 项）验证，共 88 项检查；`build/lint/typecheck/db:validate` 均通过，无新增迁移。
- T14 **模型密钥尚未配置**：AI 生成路径仅验证「无密钥诚实 503、不扣配额、不写假数据」；真实生成质量/耗时/修改率须配置境内模型密钥后重测（种子试用前第一件事）。
- T14 **招募 5 位律师与持续使用是线下真实动作**，系统只能记录不能替代；满意度/咨询数/线索数为手动登记（自动采集属阶段 4）。试用计划与记录工具见 `docs/08` 与 `种子律师试用记录表.xlsx`。
- T14 发布回填幂等更新为**部分更新语义**（未填保留原值，保护北极星指标）；「清空已填字段」本期不支持，改值填新值覆盖即可。
- T14 开发期已用运行时 HTTP 脚本跑通全链路 52 项检查（含守卫链/指标可测性真实查询/发布回归/运营联动/页面冒烟），修复 F8 幂等回填抹字段 bug；`build/lint/typecheck/db:validate` 均通过，无新增迁移，测试数据全部清理。

## 下一步

**MVP（T0–T14）开发收官。** T14 端到端联调 52 项检查全过，PRD 第 7 节六条指标全部可测量，合规红线逐项核过；种子试用工具齐备（`docs/08-T14-验收清单与种子试用.md` + `种子律师试用记录表.xlsx`）。接下来是**线下执行**：① 配置境内模型密钥并重测真实生成；② 按 docs/08 第四节招募 5 位种子律师试用 2 周，数据回填记录表，两周后按成功标准复盘。**阶段 2（H5 + 接待智能体 + 轻 CRM）及后续功能仅在用户明确要求时启动**，不做 PRD 标注【后续】的功能。