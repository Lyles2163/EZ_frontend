# 编程题导入与题库统一共享审核系统设计方案

- **日期**：2026-12-13
- **涉及模块**：
  - `PracticeModule`（`F:/AAAJAVA/code/ezPracticeExercises/PracticeModule`）
  - `AIModule`（`F:/AAAJAVA/code/ezPracticeExercises/AIModule`）
  - `EZ_frontend`（`F:/AAAJAVA/code/EZ_frontend`）
  - 数据库迁移脚本（`F:/AAAJAVA/code/ezPracticeExercises/db/migration/2026-12-13-oj-import-share-review.sql`）
- **目标**：
  1. 为用户提供编程题（OJ）的完整导入与个人管理闭环：手动表单录入/编辑、`.json/.md` 模板批量导入、以及 AI 智能文档识别生成（含示例与隐藏测试用例）。
  2. 为「编程题（`OJ_PROBLEM`）」与「普通个人题库科目（`SUBJECT`）」建立统一的「私有 → 申请共享 → 管理员审核 → 全站公共共享」机制，并建成管理员共享审核中心。
  3. 严格保持既有 `qb_subject`、`qb_question`、`oj_problem` 原表列不变，100% 兼容 `QbEntityColumnTest` 及既有测试与存量数据。

---

## 1. 数据模型与权限可见性

### 1.1 新增两张共享与审核表
通过 `db/migration/2026-12-13-oj-import-share-review.sql` 与 `PracticeModule` 启动时幂等 `ShareSchemaInitializer` 共同保证表结构就绪：

1. **`qb_resource_share`**（每个托管资源一行）：
   - `id` `BIGINT UNSIGNED PK AUTO_INCREMENT`
   - `resource_type` `VARCHAR(24) NOT NULL`：`'SUBJECT'` | `'OJ_PROBLEM'`
   - `resource_id` `BIGINT UNSIGNED NOT NULL`：逻辑关联 `qb_subject.id` 或 `oj_problem.id`
   - `owner_id` `BIGINT UNSIGNED NOT NULL`：归属用户 `users_dev.id`
   - `share_status` `VARCHAR(16) NOT NULL DEFAULT 'PRIVATE'`：`PRIVATE` | `PENDING` | `APPROVED` | `REJECTED`
   - `submit_note` `VARCHAR(300) NULL`：作者申请共享备注
   - `reviewer_id` `BIGINT UNSIGNED NULL`：最近处理管理员 ID
   - `review_note` `VARCHAR(500) NULL`：审批/驳回/强制下架说明
   - `submitted_at` / `reviewed_at` / `created_at` / `updated_at` `DATETIME`
   - 索引：`UNIQUE KEY uk_share_res (resource_type, resource_id)`、`KEY idx_share_status_type (share_status, resource_type, submitted_at)`、`KEY idx_share_owner (owner_id, resource_type)`

2. **`qb_share_review_log`**（审核与状态变更审计日志）：
   - `id`, `resource_type`, `resource_id`, `operator_id`, `action`（`SUBMIT` | `APPROVE` | `REJECT` | `WITHDRAW` | `FORCE_UNSHARE` | `AUTO_RESET_ON_EDIT`）, `from_status`, `to_status`, `note`, `created_at`
   - 索引：`KEY idx_log_res (resource_type, resource_id, created_at)`

### 1.2 历史兼容与可见性边界
- **普通题库（`qb_subject`）**：
  - 既有系统公共科（`owner_id = 1` 且 `subject_key` 不以 `u1_` 开头）：全站公开只读；
  - 个人科目无 `qb_resource_share` 行或状态非 `APPROVED`：仅作者可见可练，管理员可在 `PENDING` 时通过审核详情预览；
  - 个人科目 `share_status = 'APPROVED'`：全站登录用户可见可练/错题/收藏/圈子选题，展示为共享题库与作者名；管理写操作仍严格限定作者本人。
- **编程题（`oj_problem`）**：
  - 无 `qb_resource_share` 行的存量编程题：视为系统内置公共编程题，全站可见可提交判题；
  - 用户新建/导入的编程题：落库时写入 `qb_resource_share(OJ_PROBLEM, id, userId, 'PRIVATE')`，未过审前仅作者可见并可在 OJ 沙箱试跑自测；他人访问或提交返回 `403`；
  - 编程题 `share_status = 'APPROVED'`：全站用户均可在「编程题 OJ」浏览、筛选与提交判题。
- **管理员鉴权**：
  - 所有 `/practice/admin/share/**` 接口统一在后端根据 `X-User-Name` 查 `users_dev.RoleId`，通过 `CommunityUserHelper.isAdminRole(roleId)` 强校验，非管理员一律 `403 FORBIDDEN`。

### 1.3 状态流转与编辑防篡改
- 状态迁移：
  - `PRIVATE` / `REJECTED` --(作者申请共享，需满足前置条件)--> `PENDING`
  - `PENDING` --(管理员通过)--> `APPROVED`
  - `PENDING` --(管理员驳回，必填理由)--> `REJECTED`
  - `PENDING` / `APPROVED` --(作者撤回申请/撤回共享)--> `PRIVATE`
  - `APPROVED` --(管理员强制下架，必填理由)--> `REJECTED`（记录 `FORCE_UNSHARE`）
  - `PENDING` / `APPROVED` --(作者编辑编程题、修改个人科目信息或增删改/导入该科目题目)--> 自动重置为 `PRIVATE`（记录 `AUTO_RESET_ON_EDIT`），前端明确提示需重新提交审核。
- 申请共享前置条件：
  - `OJ_PROBLEM`：状态为启用（`status = 1`）、标题与描述非空、且至少包含 1 条测试用例；
  - `SUBJECT`：状态为启用（`status = 1`）且至少包含 1 道启用题目（`status = 1`）。

---

## 2. 后端模块与接口契约

### 2.1 `PracticeModule` — 个人编程题导入与管理（`/practice/my/oj/**`）
- `GET /practice/my/oj/problems`：分页查询当前用户的个人编程题（筛选 `difficulty / status / shareStatus / keyword`），含示例数、隐藏用例数、共享状态、审核备注。
- `GET /practice/my/oj/problems/{id}`：查询我的编程题完整详情（含全部示例与隐藏用例，仅作者可查）。
- `POST /practice/my/oj/problems`：手动新建编程题 + 用例 + `qb_resource_share(PRIVATE)`。
- `PUT /practice/my/oj/problems/{id}`：编辑题面/限额/状态/用例；若原为 `PENDING`/`APPROVED` 自动重置为 `PRIVATE` 并返回 `shareReset: true`。
- `DELETE /practice/my/oj/problems/{id}`：删除我的编程题、`oj_testcase` 及 `qb_resource_share`。
- `POST /practice/my/oj/problems/batch`：批量写入编程题（上限 30 题，供 AI 模块 MCP/HTTP 通道写入）。
- `POST /practice/my/oj/import/upload`：上传 `.json` / `.md`（≤ 5MB，单次 ≤ 50 题），由无状态 `OjDocumentParser` 规则解析入库。
- `GET /practice/my/oj/import/template?format=json|md`：下载标准 `.json` / `.md` 示例模板。
- 既有 `GET /practice/oj/problems` / `GET /practice/oj/problem/{id}` / `POST /practice/oj/submit` 向后兼容扩展可见性校验、可选 `scope=all|public|mine` 与可选归属/共享元数据。

### 2.2 `PracticeModule` — 统一共享与管理员审核中心（`/practice/share/**` & `/practice/admin/share/**`）
- 作者侧：
  - `POST /practice/share/submit`
  - `POST /practice/share/withdraw`
  - `GET /practice/share/logs?resourceType=...&resourceId=...`
- 管理员侧（强制 `requireAdmin`）：
  - `GET /practice/admin/share/summary`
  - `GET /practice/admin/share/requests?status=...&resourceType=...&keyword=...&pageNum=...&pageSize=...`
  - `GET /practice/admin/share/requests/{resourceType}/{resourceId}?questionPage=1&questionPageSize=20`
  - `POST /practice/admin/share/approve`
  - `POST /practice/admin/share/reject`
  - `POST /practice/admin/share/force-unshare`

### 2.3 `AIModule` + MCP 桥接 — AI 文档提取编程题
- `POST /ai/question-import/oj/extract`（`multipart/form-data`）：复用 `ImportFileTextExtractor`（PDF/Word/MD/TXT/CSV/JSON）与 `ModelResolver`，用编程题专用 Prompt 提取结构化题面、默认时空限制及示例/隐藏测试用例（单次上限 20 题），返回可编辑草稿与警告。
- `POST /ai/question-import/oj/commit`：通过 `PracticeMcpBridge.importPersonalOjProblems` 优先调用 `PracticeQuestionBankMcpTools.importPersonalOjProblems` MCP 工具，不可用时自动降级调用 `POST /practice/my/oj/problems/batch`。

---

## 3. 前端交互设计与组件拆分（`EZ_frontend`）

1. **API 与状态层**：
   - `src/api/practice/ojManage.ts`：个人编程题 CRUD、模板下载/上传与运行时解析校验；
   - `src/api/practice/shareReview.ts`：共享提交/撤回/日志 + 管理员审核中心接口 + 四态文案配色；
   - 扩展 `src/api/practice/oj.ts`、`types.ts`、`manage.ts`、`src/api/aiQuestionImport.ts` 与 `src/stores/auth.ts`（`isAdmin`）。
2. **四大页面入口**：
   - `OjList.vue` & `Subject.vue`：增加范围筛选与「共享 · 作者名 / 我的私有 / 待审核」微标，`OjList.vue` 提供「导入 / 管理编程题」直达入口；
   - `Manage.vue`：新增「编程题管理」Tab（独立组件 `OjManageTab.vue`、`OjImportPanel.vue`、`OjProblemEditorModal.vue`、`ShareSubmitModal.vue`），并在「科目与套卷」中为每个个人科目接入共享申请/撤回/驳回查看；
   - `AI/QuestionImport.vue`：顶部新增「普通题库 / 编程题 OJ」模式切换（独立组件 `OjAiImportPanel.vue`，支持 `?mode=oj`）；
   - `Practice/ShareReview.vue`（`/practice/review`）+ `Practice/Layout.vue`：管理员可见侧栏「共享审核」及待审角标，支持双类型筛选、编程题全用例/题库分页题目详情预览、通过/驳回/强制下架与审核流水展示。

---

## 4. 测试与验证计划
- `PracticeModule`：`.\mvnw.cmd test` 覆盖 `OjDocumentParserTest`、`OjManageServiceTest`、`ShareReviewServiceTest`、`QbEntityColumnTest` 与既有全量测试；
- `AIModule`：`.\mvnw.cmd test` 覆盖 `AiOjImportServiceTest` 与既有全量测试；
- `EZ_frontend`：`npm run type-check`、`npm run test`、`npm run build-only` 覆盖新增 `ojManage.spec.ts`、`shareReview.spec.ts` 与既有单测。
