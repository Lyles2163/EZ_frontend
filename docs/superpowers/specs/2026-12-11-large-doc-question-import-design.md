# 大文档多题 AI 智能识别与分批 MCP 入库设计方案

- **日期**：2026-12-11
- **涉及模块**：
  - `AIModule`（`F:/AAAJAVA/code/ezPracticeExercises/AIModule`）
  - `PracticeModule`（`F:/AAAJAVA/code/ezPracticeExercises/PracticeModule`）
  - `EZ_frontend`（`F:/AAAJAVA/code/EZ_frontend`）
- **目标**：突破当前单次提取 40~50 题、2.8 万字截断、180 秒同步超时与单次落库 100 题的限制，支持几百至上千题（如「四六级高频 700 词.docx」、长篇讲义、整套题库）的稳定全量识别、实时进度反馈与同批次 MCP 个人题库写入。

---

## 1. 背景与现状瓶颈

当前同步单轮链路存在 4 处硬瓶颈：
1. **大模型输出 Token 截断**：`AiQuestionImportService` 单次请求将全文发给模型并要求返回完整 JSON（保底 `maxTokens = 4096`），单题约 `180~300 tokens`，超过 ~40 题极易截断导致整体 JSON 解析失败。
2. **输入文本截断**：`ImportFileTextExtractor.MAX_PROMPT_CHARS = 28_000`，超出部分被裁掉。
3. **同步请求超时**：前后端均为 180 秒阻塞等待，大文档必然触发超时断连。
4. **上下游固定上限**：前端下拉上限 40、后端 `MAX_QUESTIONS_CAP = 50`、刷题模块 `batchCreateQuestions` 单次上限 100 题，且每次调用都会新建科目（当 `subjectId` 为空）和一条独立的 `qb_import_batch` 记录。

---

## 2. 总体架构（方案 A：智能分片 + SSE 实时流 + 边抽边分批 MCP 落库）

```text
用户上传大文档 (≤15MB)
  │
  ▼ POST /ai/question-import/jobs
[ImportFileTextExtractor.extractFull]  全量提取纯文本（防 OOM 上限 400,000 字符）
  │
  ▼
[DocumentChunker]  双约束语义切片（≤3,500 字符 且 ≤35 条有效非空行/片，≤120 片）
  │                ※ 同时按字符数与行数切片，适配 39KB 但含 700 词的高密度词表
  ▼ 立即返回 { jobId, totalChunks, originalChars, ... }
  │
  ▼ GET /ai/question-import/jobs/{jobId}/stream (fetch + Authorization + SSE)
[QuestionImportJobRunner]  有界并发（默认 3 路）逐片调 LLM（每片 ≤25 题，maxTokens ≥ 8192）
  ├── 容错：单片超时 120s，最多重试 2 次（JSON 截断失败且片较大时自动二分重跑）
  ├── [QuestionDeduplicator] 跨分片题干归一化去重（去前置题号/空白/大小写差异）
  ├── 实时推送 SSE 事件：started / chunk_done / chunk_failed / ping / done / error
  │
  ├─ autoCommit = true ──► 获取任务级 commitLock，每完成 1 片即经 [PracticeMcpBridge]
  │                        调用刷题 MCP `importPersonalQuestions` 落库：
  │                        · 第 1 批建科（如新建模式）并建 1 条 qb_import_batch，记录 subjectId + batchId
  │                        · 第 2..N 批传入相同 subjectId + batchId，追加进同一科目与同一批次
  │                        · 中途取消或断开时，已完成分片全部安全保留
  │
  └─ autoCommit = false ─► 前端按片流式累积至分页预览区，审核后调 POST /ai/question-import/commit
                           （上限扩至 2,000 题，后端按 60 题/批循环 MCP 写入同一 subjectId + batchId）
```

---

## 3. 核心组件与接口设计

### 3.1 `PracticeModule`：支持同批次追加写入

为避免大文档分批入库在「我的题库 → 导入记录」中刷出几十条碎片批次，对批量写入接口和 MCP 工具做向后兼容扩展：

1. **请求模型 `ManageRequests.BatchAiImportReq`**
   - 新增可选字段：`private Long batchId;`（为空时行为与现有完全一致，新建一条 `qb_import_batch`）。
2. **核心服务 `PracticeManageService.batchCreateQuestions(Long userId, BatchAiImportReq req)`**
   - 单次事务上限保持 `100` 题（保障单事务数据库性能与锁粒度可控）。
   - 当 `req.getBatchId() != null` 时：
     - 查询 `QbImportBatch existing = batchMapper.selectById(req.getBatchId())`；
     - 严格校验 `existing != null && existing.getOwnerId().equals(userId) && existing.getSubjectId().equals(subject.getId())`，否则抛 `FORBIDDEN / BAD_REQUEST`；
     - `seq_no` 从该批次现有最大序号继续递增（在 `QbImportBatchItemMapper` 增加 `selectMaxSeqNoByBatch(Long batchId)`）；
     - 累加更新 `existing.totalParsed`、`existing.importedCount`、`existing.skippedCount`，合并 `warningsJson`（总条数上限 100 条防字段膨胀），并更新 `status`（`skippedCount == 0 ? "SUCCESS" : "PARTIAL"`）。
3. **MCP 工具 `PracticeQuestionBankMcpTools.importPersonalQuestions`**
   - 新增可选参数 `@ToolParam(description = "可选：追加写入的已有导入批次 ID；为空时新建批次", required = false) Long batchId`，透传至 `BatchAiImportReq.setBatchId(batchId)`。
   - 保持 `listPersonalSubjects`、`createPersonalSubject` 签名不变。

### 3.2 `AIModule`：文本提取、双约束分片与跨片去重

1. **`ImportFileTextExtractor`**
   - 保留现有 `extract(bytes, fileName)`（`MAX_PROMPT_CHARS = 28_000`），供聊天普通文档问答注入使用。
   - 新增 `extractFull(bytes, fileName)`：上限 `MAX_FULL_CHARS = 400_000`（超出时在行边界截断并标记 `truncated = true`）。
2. **`DocumentChunker`（纯无状态工具类，独立单测）**
   - 默认参数：`maxChars = 3_500`，`maxNonEmptyLines = 35`，`maxChunks = 120`。
   - 切分策略（按自然语义块分组，不把一道题或一个词条拦腰截断）：
     - 先把全文按段落/语义原子切分为逻辑单元：识别 Markdown 标题（`^#{1,6}\s`）、题号行（`^\s*(\d+[\.、\)]|第\s*\d+\s*题|Q\d+[\.:\s])`）、空行分段、以及短行逐行单元；
     - 顺序装箱：向当前分片追加下一个逻辑单元前，检查 `curChars + unit.chars <= maxChars && curLines + unit.lines <= maxNonEmptyLines`；若超出且当前分片非空，则封片开新片；
     - 若单个逻辑单元本身超过 `maxChars`（如无换行的整段 PDF 文字），按句号/分号/换行安全拆分为子段；
     - 若总分片数超过 `maxChunks`（120），只保留前 `maxChunks` 片并在结果中附带截断警告。
   - 同时提供 `splitInHalf(TextChunk chunk)`：用于单片 JSON 截断时的二分自愈。
3. **`QuestionDeduplicator`（纯无状态/每任务实例）**
   - 归一化规则：去除首尾空白 → 去除常见前置题号（如 `1.`、`12、`、`(3)`、`第4题：`）→ 全角字母数字标点转半角 → 合并连续空白为单空格 → 转小写。
   - 维护任务级 `Set<String> seenNormalizedTitles`（线程安全同步访问），过滤重复题干并累计 `dedupedCount`。

### 3.3 `AIModule`：异步分片任务编排与 SSE 流

1. **配置与配额**
   - `ai.question-import.concurrency`：单任务最大分片并发度，默认 `3`（范围 `1~6`）。
   - `MAX_TOTAL_QUESTIONS = 2_000`：任务全局安全上限；`PER_CHUNK_MAX_QUESTIONS = 25`；单片 `maxTokens = Math.max(base.maxTokens(), 8192)`；单片 LLM 超时 `120s`。
   - 单用户同时最多 `2` 个运行中任务（防止并发耗尽上游 API 配额），超限返回明确错误提示。
   - 完成后任务对象在内存缓存保留 `30 分钟` 后由定时任务清理；切片完成后立即释放原始上传文件 `byte[]`。

2. **任务执行与容错（`QuestionImportJobRunner`）**
   - **题量调度**：
     - `maxQuestions == 0`（全部提取）：跑完全部分片，每片目标 `25` 题，直至所有分片完成或触及 `2,000` 题安全上限。
     - `maxQuestions > 0`（指定上限，如 `50 / 100 / 200 / 500`）：按剩余配额动态分配单片期望题数 `Math.min(25, remainingQuota)`；一旦去重后累计题数达到 `maxQuestions`，标记 `quotaReached = true`，跳过未开始分片并截断超出配额的尾部题目。
   - **单片重试与二分自愈**：
     - 模型调用或 JSON 解析失败时最多重试 `2` 次（退避 `2s`、`5s`）。
     - 若判定为 JSON 解析/截断失败，且该片满足 `chars > 1_200 || nonEmptyLines > 15`，第二次重试自动调用 `DocumentChunker.splitInHalf(chunk)` 拆成左右两半分别提取再合并。
     - 单片最终失败：触发 `chunk_failed` 事件并记录警告，继续完成其余分片（最终任务状态标记为 `PARTIAL` 而非全盘失败）。
   - **边提取边分批 MCP 入库（`autoCommit == true`）**：
     - 通过任务级 `commitLock` 串行执行 MCP 落库，彻底避免并发分片重复建科或乱序建批：
       1. 检查 `cancelled.get()`，若用户已取消则不再写入；
       2. 首片有效题目落库时：若用户指定了 `subjectId` 则直接用；若新建模式则用用户输入的 `newSubjectName`，为空时取首片 `suggestedSubjectName` 或文件基名；调用 `PracticeMcpBridge.importPersonalQuestions`（`batchId = null`），从返回值锁定 `resolvedSubjectId`、`resolvedSubjectName`、`resolvedBatchId`、`via`；
       3. 后续分片落库时：固定携带 `resolvedSubjectId` + `resolvedBatchId` 追加写入同一批次；若单片去重后超 60 题（理论上 ≤25 题，二分合并后仍 ≤50 题），按 60 题切批循环写入；
       4. 落库完成后在 `chunk_done` 事件中带回最新 `savedCount`、`subjectId`、`subjectName`、`batchId`。
   - **手动提交升级（`POST /ai/question-import/commit`）**：
     - `AiQuestionImportService.commitQuestions` 单次上限从 `100` 提升到 `2,000`；
     - 内部按每批 `60` 题切片串行调用 `PracticeMcpBridge.importPersonalQuestions`，首批确定 `subjectId + batchId`，后续各批复用同一 `subjectId + batchId`，汇总返回总 `savedCount / failedCount / questionIds / errors`。

3. **HTTP 与 SSE 接口契约（`AiQuestionImportController`）**

| 接口 | 方法 | 鉴权与所有权 | 说明 |
|---|---|---|---|
| `/ai/question-import/jobs` | `POST` (`multipart/form-data`) | `X-User-Name` | 参数：`file`, `modelKey?`, `maxQuestions?`（`0`=全部）, `instruction?`, `autoCommit?`, `subjectId?`, `newSubjectName?`。校验后切片启动异步任务，立即返回 `CreateJobResponse`（含 `jobId`, `totalChunks`, `originalChars`, `truncated`, `fileName`, `modelUsed`, `autoCommit`）。 |
| `/ai/question-import/jobs/{jobId}/stream` | `GET` (`text/event-stream`) | 校验 `job.userName == X-User-Name` | 建立 `SseEmitter`（超时 `30min`），每 `15s` 发 `event: ping`。若连接时任务已推进/已完成，先补发最新 `snapshot`（及已产出的状态）或直接发 `done`，支持断线重连。 |
| `/ai/question-import/jobs/{jobId}` | `GET` | 校验 `job.userName == X-User-Name` | 返回任务当前进度快照（重连兜底）。 |
| `/ai/question-import/jobs/{jobId}/cancel` | `POST` | 校验 `job.userName == X-User-Name` | 标记取消，停止调度未开始分片，返回当前已完成与已入库统计。 |
| `/ai/question-import/commit` | `POST` | `X-User-Name` | 解除 100 题限制至 2,000 题，内部自动按 60 题/批同批次 MCP 写入。 |
| `/ai/question-import/extract` | `POST` | `X-User-Name` | 保留兼容既有同步调用与测试。 |

- **SSE 事件结构**：
  - `started`：`{ jobId, fileName, totalChunks, maxQuestions, autoCommit, modelUsed }`
  - `snapshot`（重连时补发）：`{ jobId, status, totalChunks, completedChunks, failedChunks, extractedCount, dedupedCount, savedCount, subjectId, subjectName, batchId, questions }`
  - `chunk_done`：`{ chunkIndex, totalChunks, completedChunks, failedChunks, extractedCount, dedupedCount, savedCount, subjectId, subjectName, batchId, via, suggestedSubjectName, newQuestions, warning? }`
  - `chunk_failed`：`{ chunkIndex, totalChunks, completedChunks, failedChunks, error }`
  - `ping`：`{ ts }`
  - `done`：`{ jobId, status, fileName, fileType, extractedChars, truncated, modelUsed, suggestedSubjectName, totalChunks, completedChunks, failedChunks, totalExtracted, dedupedCount, totalSaved, subjectId, subjectName, batchId, via, warnings }`
  - `error`：`{ message }`

---

## 4. 前端双入口交互设计（`EZ_frontend`）

### 4.1 公共 SSE 流客户端（`src/api/aiQuestionImport.ts`）
- 复用 [sse.ts](file:///F:/AAAJAVA/code/EZ_frontend/src/api/sse.ts) 的 `splitFrames` / `parseBlock`，通过 `fetch` + `Authorization: Bearer ...` 订阅 `/ai/question-import/jobs/{jobId}/stream`，支持 `AbortSignal`。
- 新增函数：
  - `createQuestionImportJob(payload)` → `POST /ai/question-import/jobs`
  - `streamQuestionImportJob(jobId, handlers, signal?)` → `GET /ai/question-import/jobs/{jobId}/stream`
  - `cancelQuestionImportJob(jobId)` → `POST /ai/question-import/jobs/{jobId}/cancel`
- `commitAiImportedQuestions` 超时由 `45s` 调整为 `180s`（适配几百上千题分批写入）。

### 4.2 独立导入页（`src/views/AI/QuestionImport.vue`）
1. **题量与科目配置**：
   - 「最大题数」下拉升级为：`全部提取（推荐大文档，不限题数）`（`value = 0`）、`最多 20 题`、`最多 50 题`、`最多 100 题`、`最多 200 题`、`最多 500 题`、`自定义题数`（支持手填 `1~2000`）。
   - 勾选「边提取边自动通过刷题 MCP 入库」时，允许在点击开始前直接选定目标科目（已有个人科目 / 自动或自定义新建科目），避免先全自动建错科目。
2. **实时进度面板**：
   - 开始提取后立即显示进度卡片：百分比进度条、`分片进度 12 / 24`、`已提取 286 题`、`已去重 7 题`、`已安全入库 286 题`、已耗时，以及「停止提取」按钮。
   - 若用户中途停止或有部分分片失败，明确提示「已完成 X/Y 片，已安全保存 Z 题」并列出失败分片警告，同时展示「立即去刷题」直达按钮。
3. **大列表流畅预览（非自动入库模式）**：
   - 每收到 `chunk_done` 增量将 `newQuestions` 追加进草稿列表。
   - 当草稿数 `> 20` 题时自动启用分页视图（每页 `20` 题）+ 题型筛选 + 关键词搜索 + 全局「全选/取消全选」，确保 500~1000 题预览不卡顿 DOM。

### 4.3 AI 对话框文件上传入库（`src/views/AI/Chat.vue` + `src/composables/useChat.ts`）
- 聊天输入框「提取入库」配置栏同步新增 `全部提取`、`20 / 50 / 100 / 200 / 500` 选项。
- `useChat.ts` 的 `sendWithFile` 在 `mode === 'bank'` 时改走 `createQuestionImportJob(autoCommit: true)` + `streamQuestionImportJob`：
  - 在 AI 回复气泡内实时更新状态文案（如 `正在分片解析并入库（第 9/24 片 · 已提取 210 题 · 已安全写入 210 题）…`）；
  - 允许复用聊天框的停止按钮触发 `cancelQuestionImportJob(jobId)`；
  - 完成后输出完整汇总（科目名、批次 ID、总入库数、去重数、MCP 通道标识与「去刷题」链接）。

---

## 5. 测试与验证计划

1. **`PracticeModule` 单元测试**（`.\mvnw.cmd test`）：
   - `batchCreateQuestions` 带 `batchId` 追加写入：验证 `qb_import_batch` 仅 1 条、`seq_no` 连续递增、`total_parsed / imported_count / skipped_count` 累加准确。
   - 安全边界：跨用户 `batchId` 或 `batchId` 与 `subjectId` 不匹配时必须拒绝。
   - `PracticeQuestionBankMcpTools` 透传 `batchId` 测试。
2. **`AIModule` 单元测试**（`.\mvnw.cmd test`）：
   - `DocumentChunkerTest`：普通长文、题号试卷、高密度 700 词短行文档（验证双约束切片、不丢行、`splitInHalf` 行为与 120 片上限）。
   - `QuestionDeduplicatorTest`：前置题号、空格、全半角与大小写归一化去重。
   - `QuestionImportJobRunnerTest`：3 路并发调度、`maxQuestions > 0` 提前达标截断、单片 JSON 截断二分自愈、单片最终失败 `PARTIAL` 降级、取消任务保留已入库部分、`autoCommit` 仅首片建科+后续同 `subjectId + batchId` 串行追加。
   - `AiQuestionImportServiceTest`：`commitQuestions` 超过 100 题（如 150 题）自动分批调用 MCP 并复用 `subjectId + batchId`。
3. **`EZ_frontend` 校验与测试**（`npm run type-check`、`npm run test`、`npm run build-only`）：
   - `src/api/__tests__/aiQuestionImport.spec.ts`：补充 SSE 流式帧解析（`started / snapshot / chunk_done / chunk_failed / ping / done / error`）和任务取消测试。
   - 全量 TypeScript 类型检查、单元测试与 Vite 生产构建验证。
