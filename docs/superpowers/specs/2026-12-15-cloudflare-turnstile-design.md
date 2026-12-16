# Cloudflare Turnstile 前端接入设计（登录 / 注册 / AI 核心模块）

日期：2026-12-15 · 范围：`EZ_frontend` 前端接入 + 后端 `siteverify` 对接契约清单

## 1. 背景与已确认决策

项目当前处于本地开发阶段，尚未部署至公网服务器，前后端均未接入 Cloudflare Turnstile。本轮完成前端零第三方依赖接入，并预留标准请求头契约，保证当前未改造的本地后端链路不受破坏，后续后端上线只需按第 7 节清单接入 `siteverify` 即可完成全链路防护。

| # | 决策 | 选定方案 |
|---|---|---|
| D1 | 密钥安全 | 仅将公开 **Site Key** 写入 `.env`（`VITE_TURNSTILE_SITE_KEY`）；**Secret Key 严禁写入前端任何文件**，仅部署在后端 |
| D2 | 实现形态 | 零第三方依赖：基于 Cloudflare 官方 Explicit Render API 封装按需加载服务 `turnstile.ts` + 通用组件 `TurnstileWidget.vue` + 全局弹窗 `TurnstileModal.vue`（复用项目 `AnimatedContent`、`BorderGlow`、`ShinyText`、`SpecularButton`）与 `useTurnstileModal.ts` |
| D3 | 登录/注册策略 | 登录页保留现有 6 位图形验证码并与 Turnstile **共存**；注册页新增 Turnstile；通过 `action` 区分 `'login'` 与 `'register'` |
| D4 | AI 接入范围 | 覆盖核心大模型/算力操作页：AI 对话（`/ai`）、灵感画室生图（`/ai/images`）、智能导题（`/ai/question-import`，含普通题与 OJ 编程题）、知识库文档上传（`/ai/rag`） |
| D5 | 传输契约 | 统一使用 HTTP 请求头 `X-Turnstile-Token` 透传（兼容 JSON、`FormData` 文件上传、SSE 对话流），不改动现有后端 DTO 字段结构 |
| D6 | 令牌生命周期与交互 | Turnstile Token 为一次性且 5 分钟有效；用户点击登录/注册或 AI 提交操作后弹出居中玻璃光效弹窗，认证通过后短暂呈现绿色成功反馈（约 380ms）并自动关闭弹窗继续提交；页面自身不常驻占位的验证条 |

---

## 2. 环境变量与本地调试方案

### 2.1 文件配置

- `.env`（可入库，仅含公开 Site Key）：
  ```dotenv
  VITE_TURNSTILE_SITE_KEY=0x4AAAAAAGwv91QVvq6cLBYa
  ```
- `.env.example`：保留字段说明及 Cloudflare 官方测试密钥清单。
- `env.d.ts`：在 `ImportMetaEnv` 中新增 `readonly VITE_TURNSTILE_SITE_KEY?: string`。

### 2.2 本地 `localhost` 调试说明

Cloudflare 生产 Site Key 仅允许在 Cloudflare 后台 **Hostname Management** 配置过的域名上运行。在本地 `http://localhost:5173` 调试时有两种方式（任选其一）：

1. 在 Cloudflare Turnstile 控制台将 `localhost` 加入该小部件的允许域名列表；
2. 在已被 `.gitignore` 忽略的 `.env.development.local`（仅对 `npm run dev` 生效，不会影响 `npm run build` 生产打包）中临时覆盖为 Cloudflare 官方测试密钥：
   - `1x00000000000000000000AA`（始终静默通过，推荐日常开发）
   - `2x00000000000000000000AB`（始终失败，用于测试报错分支）
   - `3x00000000000000000000FF`（强制弹出勾选框，用于测试交互态）

---

## 3. 核心架构与模块划分

```text
.env                                        [新] 默认写入公开站点密钥 VITE_TURNSTILE_SITE_KEY
.env.example                                [新] 环境变量模板与测试密钥说明
env.d.ts                                    [改] ImportMetaEnv 增 VITE_TURNSTILE_SITE_KEY
src/services/turnstile.ts                   [新] 单例脚本加载器、类型定义、错误码文案映射、Header 工具
src/composables/useTurnstileField.ts        [新] 表单/页面级 Turnstile token 校验与消费重置编排
src/components/common/TurnstileWidget.vue   [新] 通用 Turnstile 组件（主题联动、状态反馈、显式卸载清理）
src/composables/useTurnstileModal.ts        [新] 全局弹窗 Promise 编排器（requestTurnstileToken / 自动关闭 / 取消安全收口）
src/components/common/TurnstileModal.vue    [新] 全局验证弹窗（AnimatedContent + BorderGlow + ShinyText + SpecularButton）
src/App.vue                                 [改] 全局挂载 TurnstileModal
src/api/request.ts                          [改] RequestOptions 增 turnstileToken?，自动注入 X-Turnstile-Token
src/api/auth.ts                             [改] login / register 透传 turnstileToken
src/api/chat.ts                             [改] streamChat 透传 X-Turnstile-Token
src/api/image.ts                            [改] generateImage 透传 turnstileToken
src/api/aiQuestionImport.ts                 [改] createQuestionImportJob / extractQuestionsFromFile / parseFileTextForChat / extractOjProblemsFromFile 透传 turnstileToken
src/api/ragKb.ts                            [改] uploadDocument 透传 turnstileToken
src/stores/auth.ts                          [改] login 支持透传 turnstileToken
src/composables/useLogin.ts                 [改] 登录/注册校验与提交接入 Turnstile，提交后自动 reset
src/views/Login.vue                         [改] 登录与注册双标签均渲染 TurnstileWidget
src/components/AI/PromptBar.vue             [改] 新增可选 onBeforeSend 钩子，未通过验证时不清空用户草稿
src/composables/useChat.ts                  [改] send / sendWithFile / retry / regenerate 透传 turnstileToken
src/views/AI/Chat.vue                       [改] 输入坞嵌入 Turnstile，发送/重试/重新生成前校验并消费重置
src/components/AI/images/GenerateForm.vue   [改] 生成按钮上方提供 turnstile 插槽或内嵌校验区，受 verified 约束
src/composables/useImageStudio.ts           [改] generate 透传 turnstileToken
src/views/AI/Images.vue                     [改] 表单嵌入 Turnstile，提交与重试前校验并消费重置
src/views/AI/QuestionImport.vue             [改] 普通题分片识别前接入 Turnstile 校验并消费重置
src/components/AI/OjAiImportPanel.vue       [改] OJ 编程题提取前接入 Turnstile 校验并消费重置
src/composables/useRagKb.ts                 [改] upload 透传 turnstileToken
src/views/AI/Rag.vue                        [改] 文档上传表单接入 Turnstile 校验并消费重置
```

---

## 4. 核心模块详细设计

### 4.1 `src/services/turnstile.ts`

- `TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'`
- `TURNSTILE_HEADER = 'X-Turnstile-Token'`
- `loadTurnstileScript(options?)`：
  - 若 `window.turnstile` 已就绪，直接 resolve。
  - 模块级缓存 `inflight` Promise，并发挂载多个组件时只注入一次 `<script>`。
  - 脚本加载失败或超时（默认 15s）时移除失败节点并清空 `inflight`，允许后续点击「重试」重新拉取。
- `resolveTurnstileSiteKey(override?, envValue?)`：优先使用传入的 `siteKey` prop，其次读取 `import.meta.env.VITE_TURNSTILE_SITE_KEY`，统一 `.trim()`。
- `describeTurnstileError(errorCode?)`：将 Cloudflare 错误码映射为可读中文提示（重点识别 `110200` 域名不在白名单、`110100/110110/400020` 站点密钥无效、`600010` 网络异常）。
- `buildTurnstileHeaders(token?)`：当 `token` 非空时返回 `{ 'X-Turnstile-Token': token.trim() }`，否则返回 `{}`。

### 4.2 `src/components/common/TurnstileWidget.vue`

- **Props**：
  - `modelValue: string`（`v-model` 绑定当前有效 token）
  - `action: TurnstileAction`（提交给 Cloudflare 的动作标识，用于后端校验防跨接口复用）
  - `siteKey?: string`（缺省走 `resolveTurnstileSiteKey()`）
  - `size?: 'normal' | 'compact' | 'flexible'`（默认 `'flexible'`）
  - `appearance?: 'always' | 'execute' | 'interaction-only'`（默认 `'always'`）
  - `language?: string`（默认 `'zh-CN'`）
  - `label?: string`（可选区域标签）
  - `compactLayout?: boolean`（AI 对话输入坞等紧凑场景使用的精简外框模式）
- **状态机**：`'missing-key' | 'loading' | 'ready' | 'verified' | 'expired' | 'error'`
- **主题联动**：读取全局 `useTheme()`，亮/暗色切换时自动调用 `remove(widgetId)`、清空 `modelValue` 并以新主题重新 `render()`。
- **动作切换联动**：监听 `action` 与 `siteKey` 变化，切登录/注册标签时自动重建对应 `action` 的实例，杜绝跨 tab 复用 token。
- **卸载清理**：`onUnmounted` 设置取消标志并执行 `window.turnstile?.remove(widgetId)`，彻底清理 iframe 与回调。
- **对外暴露**：`defineExpose({ reset })` — 清空 token；若实例正常则调用 `turnstile.reset(widgetId)`，若此前加载失败则重新执行挂载渲染。

### 4.3 `src/composables/useTurnstileField.ts`

统一封装每个接入点的最小逻辑：
- `token: Ref<string>`
- `widgetRef: Ref<TurnstileWidgetExpose | null>`
- `verified: ComputedRef<boolean>`
- `requireToken(): string | null`（仅校验并返回 trimmed token）
- `consumeToken(): string | null`（读取 trimmed token，并立即清 `token` + 调用 `widgetRef.value?.reset()`）
- `reset(): void`（清空 token 并重置组件）

---

## 5. 各业务页面接入设计

| 页面 / 组件 | `action` 标识 | 布局位置 | 拦截与消费重置时机 |
|---|---|---|---|
| 登录/注册页 [Login.vue](file:///f:/AAAJAVA/code/EZ_frontend/src/views/Login.vue) | `login` / `register` | 表单底部、`SlideCommit` 滑块上方（登录与注册标签均展示；登录页保留 6 位图形码） | `useLogin.validate()` 校验 token 非空；`submit()` 在 `finally` 中重置 Turnstile，保证无论成功/密码错/图形码错下次都会使用全新 token |
| AI 对话页 [Chat.vue](file:///f:/AAAJAVA/code/EZ_frontend/src/views/AI/Chat.vue) | `ai-chat` | 底部 `prompt-wrap` 内 `composer-bar` 与 `PromptBar` 之间（或右侧对齐紧凑条），使用 `normal` 尺寸并保持紧凑布局 | `PromptBar` 走 `onBeforeSend` 拦截：未通过验证时提示错误且**保留用户输入草稿与待上传文件**；点击快捷开场卡 / 发送消息 / 附带文件入库 / 重试 / 重新生成均校验并消费 token 后立即 reset |
| AI 生图页 [Images.vue](file:///f:/AAAJAVA/code/EZ_frontend/src/views/AI/Images.vue) | `ai-image` | `GenerateForm.vue`「开始生成」按钮上方插槽区（`flexible` 尺寸，自适应面板宽度） | 未通过验证时提示完成验证；点击「开始生成」或结果区「重试」时消费 token 传入 `/ai/imagegen/generations` 并立即 reset |
| AI 智能导题（普通题） [QuestionImport.vue](file:///f:/AAAJAVA/code/EZ_frontend/src/views/AI/QuestionImport.vue) | `ai-question-import` | 参数表单底部「开始 AI 智能分片识别」按钮上方 | `runExtract()` 前校验并消费 token 传入 `/ai/question-import/jobs` 后立即 reset |
| AI 智能导题（OJ 编程题） [OjAiImportPanel.vue](file:///f:/AAAJAVA/code/EZ_frontend/src/components/AI/OjAiImportPanel.vue) | `ai-oj-import` | 「开始 AI 识别编程题」按钮上方 | `runExtract()` 前校验并消费 token 传入 `/ai/question-import/oj/extract` 后立即 reset |
| AI 知识库 RAG [Rag.vue](file:///f:/AAAJAVA/code/EZ_frontend/src/views/AI/Rag.vue) | `ai-rag-upload` | 「上传并入库」提交行上方 | `submit()` 前校验并消费 token 传入 `/ai/kb/documents` 后立即 reset |

---

## 6. 测试与验证计划

1. **Vitest 单元测试（Node 环境）**：
   - `src/services/__tests__/turnstile.spec.ts`：覆盖 `resolveTurnstileSiteKey`、`buildTurnstileHeaders`、`describeTurnstileError`、脚本加载器单例复用、并发去重、加载失败后清除并支持重试、超时处理。
   - `src/composables/__tests__/useTurnstileField.spec.ts`：覆盖未验证拦截、`requireToken`、`consumeToken` 清空并触发 `widgetRef.reset()`、`reset()` 幂等行为。
   - `src/api/__tests__/turnstileHeaders.spec.ts`：覆盖 `request()`、`login()`、`register()`、`streamChat()`、`generateImage()`、`createQuestionImportJob()`、`extractOjProblemsFromFile()`、`uploadDocument()` 在传入与不传入 `turnstileToken` 时对 `X-Turnstile-Token` 请求头的正确透传与零破坏性。
2. **类型检查与全量回归**：
   - `npm run test`（涵盖 `node --test` + `vitest run`）
   - `npm run type-check`（`vue-tsc --build && vue-tsc --noEmit -p tsconfig.vitest.json`）
   - `npm run build`（生产构建零错误）

---

## 7. 后端 `siteverify` 接入契约清单（供后续后端开发参考）

后续部署与开发后端时，按以下契约对接即可，**无需改动前端代码**：

1. **读取请求头**：从受保护接口读取 `X-Turnstile-Token`（大小写不敏感）。若开启跨域 CORS，请在网关 `Access-Control-Allow-Headers` 中放行 `X-Turnstile-Token`。
2. **受保护接口清单与预期 `action` 值**：
   - `POST /auth/login` → `action = "login"`
   - `POST /auth/register` → `action = "register"`
   - `POST /ai/chat/completions/stream` → `action = "ai-chat"`（附带文件自由对话时也会走该接口，不重复消费 token 于 `parse-text`）
   - `POST /ai/question-import/jobs` → `action = "ai-question-import"`（在对话页拖入文件直接入库时为 `ai-chat`）
   - `POST /ai/question-import/oj/extract` → `action = "ai-oj-import"`
   - `POST /ai/imagegen/generations` → `action = "ai-image"`
   - `POST /ai/kb/documents` → `action = "ai-rag-upload"`
3. **服务端校验请求**：
   - URL：`POST https://challenges.cloudflare.com/turnstile/v0/siteverify`
   - 参数（`application/x-www-form-urlencoded` 或 JSON）：
     - `secret`：Cloudflare 控制台里的 **Secret Key**（放后端环境变量/Nacos，切勿提交到前端）
     - `response`：前端请求头 `X-Turnstile-Token` 的值
     - `remoteip`（可选推荐）：客户端真实 IP（如 `CF-Connecting-IP` / `X-Forwarded-For` 首项）
4. **校验结果判定**：
   - 必须校验返回 JSON 中 `success === true`；
   - 建议额外校验 `hostname` 属于自己的正式域名，并校验 `action` 与当前接口匹配；
   - 失败时按项目统一信封返回 HTTP 200 + `{"code": 0, "msg": "人机验证未通过或已过期，请重试", "data": null}`（前端错误横幅会自动展示该 `msg` 并已自动重置 Turnstile）。
