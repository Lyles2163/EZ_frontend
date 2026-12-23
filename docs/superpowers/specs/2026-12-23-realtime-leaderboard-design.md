# 实时排行榜（Redis + MySQL 全库 Top 10）设计规格

- 日期：2026-12-23
- 状态：待评审
- 涉及仓库：`ezPracticeExercises`（`PracticeModule`） + `EZ_frontend`

---

## 1. 目标与范围

新增独立顶层页面 `/leaderboard`（实时排行榜），以 MySQL 保存全量用户与刷题记录为真相源、以 Redis 维护按自然周期分桶的实时排行数据，支持按**天 / 周 / 月**切换统计范围，默认按**刷题数降序**排名并支持切换**刷题时间降序**，每次查询展示 **Top 10**，并附带当前登录用户的个人全库实时排名。

### 1.1 已确认的产品边界
- **导航与权限**：独立路由 `/leaderboard`（`requiresAuth: true`），复走网关 `/practice/**` JWT 鉴权链路；顶部导航栏右侧操作区新增 1 枚紧凑小图标按钮（桌面端与移动端常驻可见），不拉宽中间主导航条，移动端抽屉菜单同步附带入口。
- **统计窗口**：自然周期（以服务端默认时区为准）：
  - `day`：今日 `00:00:00` 至次日 `00:00:00`
  - `week`：ISO 本周一 `00:00:00` 至下周一 `00:00:00`
  - `month`：本月 1 日 `00:00:00` 至次月 1 日 `00:00:00`
- **全库数据口径**：
  - 全库注册用户（`users_dev` + `user_profile_ext`）均参与排名；本周期 0 题用户排在活跃用户之后（按 `userId` 升序稳定排序）。
  - 刷题记录合并「题库作答流水 `qb_user_answer_record`」与「编程题提交 `oj_submission`」：
    - `qb_user_answer_record`：每条记录计 `1` 题；单题有效时长（秒）定义为：`duration_ms > 0` 时取 `max(1, round(min(duration_ms, 600_000) / 1000.0))`（单题封顶 10 分钟），`duration_ms IS NULL OR <= 0` 时兜底 `45` 秒。
    - `oj_submission`：每次提交计 `1` 题，计 `180` 秒（与 `CommunityLeaderboardService` 保持统一）。
- **返回规模**：固定返回 **Top 10**（`limit` 上限与默认值均为 `10`）+ 当前登录用户 `myEntry`。
- **排序与实时刷新**：默认按刷题数降序（同题数按刷题时间降序，再按 `userId` 升序），支持切换按刷题时间降序（同时长按刷题数降序，再按 `userId` 升序）；前端每 **30 秒**静默自动刷新（切后台自动暂停，切回前台立即刷新），并提供手动立即刷新按钮与最近更新时间显示。

---

## 2. 后端设计（`ezPracticeExercises / PracticeModule`）

### 2.1 Redis 数据结构（方案 A：活跃双 ZSet + 统计 Hash + 哨兵标记）

所有键统一登记到 `CacheKeys.java`，位于 `PracticeModule` 的 Redis `db=1`，前缀 `ez:v2:glb:`。

| 键模板 | 类型 | 值语义 | TTL |
|---|---|---|---|
| `ez:v2:glb:{period}:{bucket}:zcount` | ZSet | `member = userId`，`score = count * 10_000_000 + min(durationSec, 9_999_999)` | day `48h` / week `14d` / month `62d` |
| `ez:v2:glb:{period}:{bucket}:zduration` | ZSet | `member = userId`，`score = durationSec * 10_000_000 + min(count, 9_999_999)` | 同上 |
| `ez:v2:glb:{period}:{bucket}:hcount` | Hash | `field = userId`，`value = 精确刷题数 (long)` | 同上 |
| `ez:v2:glb:{period}:{bucket}:hduration` | Hash | `field = userId`，`value = 精确刷题秒数 (long)` | 同上 |
| `ez:v2:glb:{period}:{bucket}:ready` | String | `"1"`，标识该周期桶已从 MySQL 完成冷启动回填 | 同上 |
| `ez:v2:glb:total_users` | String | 全库注册用户总数缓存 | `60s` |

分桶键格式：
- `day`：`yyyy-MM-dd`（如 `2026-12-23`）
- `week`：`YYYY-'W'ww`（ISO 周，如 `2026-W52`）
- `month`：`yyyy-MM`（如 `2026-12`）

精度说明：单月自然秒数最多 `31 * 86400 = 2,678,400 < 10_000_000`，单月刷题数远小于 `9 * 10^8`，复合分值严格落在 IEEE-754 双精度整数精确区间（`< 2^53 = 9.007 * 10^15`）内，无浮点舍入漂移。

### 2.2 写路径实时增量同步（零漂移 + 事务提交后生效）

封装独立组件 `RealtimeLeaderboardSync`（由 `RealtimeLeaderboardService` 提供或协作），使用单条原子 Redis Lua 脚本更新指定周期桶：

```lua
-- KEYS: [readyKey, hCountKey, hDurKey, zCountKey, zDurKey]
-- ARGV: [userId, deltaCount, deltaDurationSec, ttlSeconds]
if redis.call('EXISTS', KEYS[1]) == 0 then
  return 0
end
local cnt = redis.call('HINCRBY', KEYS[2], ARGV[1], tonumber(ARGV[2]))
local dur = redis.call('HINCRBY', KEYS[3], ARGV[1], tonumber(ARGV[3]))
local cappedDur = math.min(dur, 9999999)
local cappedCnt = math.min(cnt, 9999999)
redis.call('ZADD', KEYS[4], cnt * 10000000 + cappedDur, ARGV[1])
redis.call('ZADD', KEYS[5], dur * 10000000 + cappedCnt, ARGV[1])
for i = 1, 5 do
  redis.call('EXPIRE', KEYS[i], tonumber(ARGV[4]))
end
return 1
```

行为保证：
1. 若桶尚未预热（`ready` 不存在），Lua 直接返回 `0` 不写半残桶；后续首次读取或启动预热会从 MySQL 聚合已提交记录，彻底杜绝重复计数或丢数据。
2. 增量触发统一包裹 `TransactionSynchronizationManager.afterCommit`（无活跃事务时直接执行），并捕获所有 Redis 异常记 WARN，绝不回滚或阻断刷题主流程。
3. 接入全部 4 条刷题记录写入路径（均采用可选注入 `@Autowired(required = false)` 保持现有单元测试零破坏）：
   - `AnswerServiceImpl.submit`：增量 `(+1, effectiveSeconds(req.getDurationMs()))`
   - `ExamFinalizer.finalizeAttempt`：仅当 `justFinalized == true` 且展开已答题数 `> 0` 时，增量 `(+answeredCount, answeredCount * effectiveSeconds(perQuestionMs))`
   - `CommunityAssignmentService.submitAssignment`：仅当 `syncedQbCount > 0` 时，增量 `(+syncedQbCount, syncedQbCount * effectiveSeconds(perQuestionMs))`
   - `OjService.submit`：增量 `(+1, 180)`
4. 科目级联删除（`SubjectDeletionService`、`PracticeManageService` 经 `SubjectCleanupMapper` 清理作答流水时）：通过 `CacheInvalidator` 或直接回调删除当前 `day/week/month` 三个桶的 `ready` 标记，使下次读取自动回源重建。

### 2.3 冷启动回填、Top 10 读取与全库补齐

1. **启动预热**：在 `PracticeCacheWarmer` 的后台守护线程中顺带预热当前 `day` / `week` / `month` 三个周期桶。
2. **冷启动单飞回填**：读取时若 `ready` 不存在，以 `ConcurrentHashMap<String, Object>` 桶级锁防止并发缓存击穿；双重检查 `ready` 后，用两条聚合 SQL 从 MySQL 汇总 `[periodStart, periodEnd)` 区间内的 `qb_user_answer_record` 与 `oj_submission`，在内存中按 `userId` 合并后通过单次 Redis Pipeline（`DEL` 旧键 + 批量 `HMSET` + 批量 `ZADD` + `SET ready 1` + `EXPIRE`）原子落入 Redis。
3. **Top 10 精确读取**：
   - 从目标 ZSet（`zcount` 或 `zduration`）读取前 10 名；若第 10 名分值存在并列，用 `ZRANGEBYSCORE` 补齐该分值全部同分用户并在内存中按 `(主指标 DESC, 次指标 DESC, userId ASC)` 稳定排后取前 10。
   - 一次 `HMGET` 批量取回 Top 10 的精确 `questionCount` 与 `durationSeconds`。
   - 若本周期活跃用户数 `activeUsers < 10`，用 1 条轻 SQL 从 `users_dev` 查询 `ORDER BY id ASC LIMIT (10 - activeUsers)` 且不在活跃用户 ID 集合中的注册用户，以 `0 题 / 0 秒` 补满 Top 10（全库不足 10 人时按全库实际人数返回）。
4. **我的实时排名（`myEntry`）**：
   - 已在 Top 10 中：直接复用对应条目并标记 `isMe = true`。
   - 榜外但在活跃 ZSet 中：读取该用户分值 `myScore`，以 `ZCOUNT(zset, (myScore, +inf])` 加上「同分集合中 `userId < myUserId` 的人数」再 `+ 1` 得到严格精确的全库排名，并 `HGET` 精确题数与时长。
   - 本周期 0 题（不在活跃 ZSet 中）：排名 = `activeUsers + countZeroUsersBefore(myUserId) + 1`，其中 `countZeroUsersBefore` 在 `activeUsers <= 500` 时直接执行 `SELECT COUNT(*) FROM users_dev WHERE id < #{myUserId} AND id NOT IN (...)`，超过 500 时执行基于 `NOT EXISTS` 时间窗条件的 SQL 统计，保证任意用户规模下 100% 精确。
5. **头像与姓名解析**：汇总 Top 10 与 `myUserId`（最多 11 个 ID），一次调用 `CommunityUserHelper.loadUserBriefs(ids)` 批量查出 `username`、`displayName`（优先 `nickname`、回退 `username`）、`avatarUrl`，零 N+1。
6. **Redis 故障降级**：任何 Redis 读写异常均降级为 MySQL 实时全库聚合路径（复用相同 SQL 与统一排序规则），返回 `dataSource = "database"`，前端无感降级。

### 2.4 HTTP 接口契约

- **Controller**：`RealtimeLeaderboardController`（`@RequestMapping("/practice/leaderboard")`）
- **接口**：`GET /practice/leaderboard/realtime`
  - Headers：`X-User-Name`（网关自动注入）
  - Query 参数：
    - `period`：`"day" | "week" | "month"`，非法或缺失归一化为 `"day"`
    - `sortBy`：`"count" | "duration"`，非法或缺失归一化为 `"count"`
- **响应体**（`Result<RealtimeLeaderboardVO>`）：
  ```json
  {
    "code": 200,
    "message": "success",
    "data": {
      "period": "day",
      "sortBy": "count",
      "periodStart": 1766415600000,
      "periodEnd": 1766502000000,
      "updatedAt": 1766459400000,
      "dataSource": "redis",
      "totalUsers": 128,
      "activeUsers": 19,
      "limit": 10,
      "myEntry": {
        "rank": 14,
        "userId": 7,
        "username": "alice",
        "displayName": "Alice",
        "avatarUrl": "/user/avatar/7",
        "questionCount": 12,
        "durationSeconds": 840,
        "isMe": true
      },
      "entries": [
        {
          "rank": 1,
          "userId": 3,
          "username": "leon",
          "displayName": "Leon",
          "avatarUrl": "/user/avatar/3",
          "questionCount": 48,
          "durationSeconds": 3420,
          "isMe": false
        }
      ]
    }
  }
  ```

### 2.5 新增 / 修改后端文件清单
- 新增 `PracticeModule/src/main/java/org/leon/practicemodule/leaderboard/mapper/RealtimeLeaderboardMapper.java`
- 新增 `PracticeModule/src/main/java/org/leon/practicemodule/leaderboard/pojo/vo/RealtimeLeaderboardVOs.java`
- 新增 `PracticeModule/src/main/java/org/leon/practicemodule/leaderboard/service/RealtimeLeaderboardStore.java`（Redis 抽象接口 + `RedisRealtimeLeaderboardStore` 实现，便于无外部 Redis 环境下高保真单元测试）
- 新增 `PracticeModule/src/main/java/org/leon/practicemodule/leaderboard/service/RealtimeLeaderboardService.java`
- 新增 `PracticeModule/src/main/java/org/leon/practicemodule/leaderboard/controller/RealtimeLeaderboardController.java`
- 修改 `CacheKeys.java`、`PracticeCacheWarmer.java`、`AnswerServiceImpl.java`、`ExamFinalizer.java`、`CommunityAssignmentService.java`、`OjService.java`、`SubjectDeletionService.java`
- 新增单测：`RealtimeLeaderboardServiceTest.java`、`RealtimeLeaderboardControllerTest.java`

---

## 3. 前端设计（`EZ_frontend`）

### 3.1 路由、预加载与顶栏小图标入口
- `src/router/index.ts`：新增顶层路由 `/leaderboard`（`name: 'leaderboard'`，`meta: { title: '实时排行榜', requiresAuth: true }`），并在 `TOP_MODULE_LOADERS` 注册 `leaderboard`。
- `src/composables/routeTransitionMeta.ts`：`TopLevelGroup` 新增 `'leaderboard'`（`eyebrow: 'LIVE RANKING'`，`title: '实时排行榜'`，`code: '07 // RANK'`，`accentDark: '#f5c451'`，`accentLight: '#b45309'`）。
- `src/views/Header.vue`：
  - 在右侧 `.actions` 区新增 1 枚 `34×34px` `.icon-btn.glass-lite` 奖杯/阶梯排行图标按钮（置于主题切换按钮左侧，桌面端与移动端均常驻可见；位于 `/leaderboard` 路由时呈激活强调态；悬停/聚焦调用 `prefetchTopModule('/leaderboard')`）。
  - 移动端抽屉导航底部工具区同步提供「实时排行榜」快捷入口。

### 3.2 视觉方向与双主题 / 极简态层级
- **视觉定位**：精密观测台 × 典雅荣耀榜，强对比度、明确视觉层级、`tabular-nums` 等宽数字对齐，全面兼容 `dark`（默认）、`light` 及 `isMinimalActive`（极简模式）。
- **视觉层级（4 层清晰结构）**：
  1. **顶部观测控制带**：左侧实时翡翠脉冲点 + 页面标题「实时刷题排行榜」+ 当前自然周期范围说明 + 轻量指标摘要（全库人数 / 本期活跃 / 榜首刷题数）；右侧为清晰分段切换器（`今日 / 本周 / 本月`、`刷题数 / 刷题时间`）与带加载旋转态的手动刷新按钮（附最近更新时间与 Redis 实时引擎标识）。
  2. **前三甲荣耀领奖台（`LeaderboardPodium.vue`）**：桌面端 `>= 768px` 为经典 **2 - 1 - 3 不对称领奖台**（#1 居中增高、香槟金/古铜金顶棱线、68px 头像与大字号等宽指标）；移动端 `< 768px` 自动切换为 **1 → 2 → 3 纵向高亮卡片栈**。随排序维度切换，主次指标字号与高亮自动互换，确保核心排序指标始终为视觉第一焦点。
  3. **第 4–10 名精密榜单（`LeaderboardList.vue`）**：复用 `AuthAvatar.vue` 安全加载鉴权头像。桌面端为四列清晰对齐布局（`04–10` 排名 | 头像+姓名+`我`徽章 | 刷题数+相对榜首占比微条 | 刷题时间），激活排序列带箭头与色彩强调；移动端转为双行紧凑信息卡（左排名头像姓名、右主次指标纵排对齐），无横向滚动。
  4. **我的实时排名卡（`MyRankCard.vue`）**：展示当前登录用户精确排名 `#N`（未进前 10 时尤为醒目，已进前 10 时附「已上榜」徽章）、头像、姓名、刷题数、刷题时间，并提供「去刷题冲榜」跳转 `/practice/drill`。
- **交互状态完备**：首次加载骨架屏、后台 30 秒静默刷新无白屏闪烁、网络错误提示条带一键重试、空库友好提示。

### 3.3 状态管理与 30 秒静默自动刷新
- `src/api/leaderboard.ts`：
  - `fetchRealtimeLeaderboard(period, sortBy)` 调用 `GET /practice/leaderboard/realtime`（走 `src/api/request.ts` 统一网关与鉴权）。
  - 纯函数：`formatPracticeDuration(seconds)`（如 `0分钟`、`45秒`、`18分 30秒`、`2小时 15分`）、`formatPeriodWindow(period, periodStart, periodEnd)`、`formatUpdatedClock(ts)`。
- `src/composables/useRealtimeLeaderboard.ts`：
  - 维护 `period`（默认 `'day'`）、`sortBy`（默认 `'count'`）、`board`、`loading`、`refreshing`、`error`、`lastUpdatedAt`。
  - 内置请求序号防乱序覆盖（连续快切周期或排序时丢弃过时响应）。
  - 30 秒自动静默轮询；监听 `document.visibilitychange`，页面不可见时暂停计时器、重新可见时立即刷新并重启 30 秒轮询；组件卸载彻底清理监听与定时器。

### 3.4 新增 / 修改前端文件清单
- 新增 `src/api/leaderboard.ts`
- 新增 `src/composables/useRealtimeLeaderboard.ts`
- 新增 `src/components/leaderboard/LeaderboardPodium.vue`
- 新增 `src/components/leaderboard/LeaderboardList.vue`
- 新增 `src/components/leaderboard/MyRankCard.vue`
- 新增 `src/views/Leaderboard/Index.vue`
- 修改 `src/router/index.ts`、`src/composables/routeTransitionMeta.ts`、`src/views/Header.vue`
- 新增测试：`src/api/__tests__/leaderboard.spec.ts`、`src/composables/__tests__/useRealtimeLeaderboard.spec.ts`

---

## 4. 验证与验收标准

1. **后端自动化测试**：`mvn -pl PracticeModule test` 全量通过（含新增实时排行榜 Service 与 Controller 单测，且不破坏既有单测）。
2. **前端类型与单元测试**：`npm run type-check` 与 `npm run test` 全量通过（含新增 API 与 composable 单测）。
3. **前端生产构建**：`npm run build-only` 零报错。
4. **核心功能核对**：
   - 顶栏右侧小图标按钮桌面/移动端均可一键直达 `/leaderboard`，未拉宽中间导航；
   - 日 / 周 / 月切换与刷题数 / 刷题时间排序切换响应迅速且无旧数据覆写；
   - Top 10 展示完整（含排名、头像、姓名、刷题数、刷题时间），不足 10 名活跃用户时以全库 0 题用户补齐，当前用户排名清晰可见；
   - 暗色、亮色、极简模式以及桌面/移动端均高对比清晰易读、无横向溢出。
