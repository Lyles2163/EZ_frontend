# 邮箱绑定注册（163 SMTP 验证码）与登录页图形码自动加载设计

日期：2026-12-15 · 范围：`ezPracticeExercises`（`AuthModule`、`GatewayModule`、`UserModule`、`db/migration`）+ `EZ_frontend`

## 1. 背景与已确认决策

| # | 决策 | 选定方案 |
|---|---|---|
| D1 | 改造范围 | 前后端联动改造（本机后端 `ezPracticeExercises` + 前端 `EZ_frontend`） |
| D2 | 邮箱绑定范围 | 注册必填并校验任意合法邮箱（如 QQ/163/Gmail 等，一邮一号），个人中心展示已绑定邮箱（脱敏/可切显隐）；登录维持「用户名 + 密码 + 图形码」 |
| D3 | 发信方式 | 方案 A：`AuthModule` 引入 `spring-boot-starter-mail`，同步直连 `smtp.163.com:465`（SSL）发信；抽离 `EmailSender` 接口，支持 `auth.mail.mock` 本地无授权码联调 |
| D4 | 防刷策略 | 直接点击「发送验证码」，后端基于 Redis 做单邮箱 60s 冷却 + 10s 并发锁 + 每日 10 次上限 + 单 IP 每小时 20 次限流 + 连续输错 5 次立即作废验证码 |
| D5 | 登录图形码体验 | 进入登录页 / 切回登录标签自动加载图形码；移除图形码 60s 冷却支持随时点击换图；登录失败（含验证码错与密码错）后自动刷新图形码 |

---

## 2. 后端设计（`ezPracticeExercises`）

### 2.1 数据库与迁移
- 迁移脚本：`db/migration/2026-12-15-add-email-to-users-dev.sql`
  - `users_dev` 新增 `email VARCHAR(128) NULL AFTER phone` 与唯一索引 `uk_users_dev_email (email)`。
- 幂等启动补列：`AuthModule` 新增 `UserEmailSchemaInitializer`（`ApplicationRunner`），启动时查询 `information_schema.COLUMNS` 与 `information_schema.STATISTICS`，缺失时自动执行 `ALTER TABLE`，避免手工漏跑迁移。
- 邮箱归一化：统一执行 `trim().toLowerCase(Locale.ROOT)` 后再校验、查重、落 Redis 与写库。

### 2.2 163 SMTP 配置与 `EmailSender`
- `AuthModule/pom.xml` 新增 `spring-boot-starter-mail`。
- `AuthModule/src/main/resources/application.yaml`：
  - `spring.mail.host: ${MAIL_HOST:smtp.163.com}`
  - `spring.mail.port: ${MAIL_PORT:465}`
  - `spring.mail.username: ${MAIL_163_USERNAME:}`
  - `spring.mail.password: ${MAIL_163_PASSWORD:}`（163 邮箱 SMTP 授权码，严禁明文入库）
  - SSL 与 10 秒超时配置（`mail.smtp.auth=true`、`mail.smtp.ssl.enable=true`、`mail.smtp.ssl.protocols=TLSv1.2 TLSv1.3`）。
  - `auth.mail.*` 配置类 `EmailCodeProperties`：`mock`（默认 `false`）、`fromName`（默认 `EZ-Up`）、`codeTtlSeconds`（300）、`cooldownSeconds`（60）、`dailyLimitPerEmail`（10）、`hourlyLimitPerIp`（20）、`maxVerifyFailures`（5）。
- `EmailSender` 接口：
  - `Smtp163EmailSender`：使用 `JavaMailSender` + `MimeMessageHelper` 发送标准 HTML 验证码邮件，`From` 严格使用 `spring.mail.username` 以满足 163 SMTP 规范（规避 553/554 拒信）。
  - `MockEmailSender`：当 `auth.mail.mock=true` 时仅打印日志 `[邮件验证码-MOCK]`，不外发真实邮件。

### 2.3 Redis Key 与接口契约
`AuthCacheKeys` 新增：
- `auth:email:code:<email>`（6 位数字验证码，TTL 300s）
- `auth:email:limit:<email>`（单邮箱发送冷却，TTL 60s）
- `auth:email:sending:<email>`（10s 并发防重锁）
- `auth:email:daily:<yyyyMMdd>:<email>`（单邮箱日计数，TTL 24h）
- `auth:email:ip:<ip>`（单 IP 小时计数，TTL 1h）
- `auth:email:fail:<email>`（验证失败计数，TTL 300s）

白名单放行：
- `GatewayModule` `JwtAuthGlobalFilter.WHITE_LIST` 新增 `"/auth/email/send-code"`。
- `AuthModule` `SecurityConfig` `permitAll()` 新增 `"/auth/email/send-code"`。

接口：
1. `POST /auth/email/send-code`
   - 请求：`{ "email": "user@example.com" }`
   - 流程：校验邮箱格式 → `authMapper.countByEmail(email)` 判重 → 检查冷却、日上限、IP 限流 → 加并发锁 → 同步发信 → 发信成功后写验证码、60s 冷却、累加日/IP 计数并清旧失败计数（发信失败释放并发锁，不写冷却）。
   - 响应：`{ "code": 1, "msg": "success", "data": { "cooldownSeconds": 60, "expireSeconds": 300 } }`
2. `POST /auth/register`
   - 请求：`{ "username": "...", "password": "...", "email": "...", "emailCode": "123456" }`
   - 流程：格式校验（用户名 `^[a-zA-Z0-9_]{4,20}$`、密码 `8-64` 位、合法邮箱、6 位数字码）→ 校验邮箱验证码（失败累加 `fail` 计数，达 5 次立即删除验证码；**成功先不删除**）→ 查用户名与邮箱是否已存在（用户名撞重时不浪费已验证邮箱码）→ 原子删除验证码并清失败计数 → BCrypt 加密写入 `users_dev(username, password_hash, phone, email)` → 清注册人数缓存 → 返回 `Result.success("注册成功")`。
   - `DuplicateKeyException` 区分 `uk_users_username` / `uk_users_dev_email` / `uk_users_dev_phone`。

### 2.4 个人中心透出（`UserModule`）
- `UsersMapper` 的 `selectProfileById`、`selectProfileByUsername` 补充查询 `u.email`。
- `UserProfileRow`、`UserMeVO`、`Users` 增加 `email` 字段，经 `GET /user/profile` 与 `PUT /user/profile` 原样返回。

---

## 3. 前端设计（`EZ_frontend`）

### 3.1 接口层（`src/api/auth.ts`、`src/api/user.ts`）
- `auth.ts`：
  - 拆分 `LoginForm`、`RegisterForm`（`username`、`password`、`email`、`emailCode`）与 `EmailCodeSendResult`。
  - 新增 `sendRegisterEmailCode(email)` → `POST /auth/email/send-code`（`auth: false`）。
  - `fetchCaptcha()`、`register()`、`login()` 显式使用 `auth: false`。
- `user.ts`：`UserProfile` 新增 `email: string | null`，`parseUserProfile` 通过 `optStr(o, 'email', where)` 解析。

### 3.2 登录/注册编排（`src/composables/useLogin.ts`、`src/views/Login.vue`）
- **登录页**：
  - 挂载时自动 `refreshCaptcha()`；切回登录标签若无图形码则自动拉取。
  - 图形码加载中显示占位态，失败时提供「点击重试」；图片与「换一张」按钮随时可点击刷新（无 60s 冷却，仅 `captchaLoading` 防并发）。
  - 登录失败后，图形码错误时保留 `CodeSlots` 抖动排空并自动拉取新图；账号/密码错误时同步自动换新图并清空已填码，杜绝旧图失效。
- **注册页**：
  - 表单：用户名、密码、邮箱、邮箱验证码（右侧「发送验证码」按钮 + 60s 按邮箱独立倒计时 + 下方 6 位 `CodeSlots` + 已发送脱敏提示）。
  - 修改邮箱时自动切换至该邮箱对应倒计时（输错邮箱改回正确邮箱可立即重发）。
  - 注册失败若涉及验证码，触发邮箱 `CodeSlots` 抖动排空并保留已填表单；注册成功后清空密码与验证码、切回登录标签、保留用户名并自动拉取图形码。

### 3.3 个人中心（`src/components/user/heatmapUtils.ts`、`src/views/User/Index.vue`）
- `heatmapUtils.ts` 新增 `maskEmail(email)` 工具函数。
- `User/Index.vue` 在顶部元信息条与「个人档案与快捷通道」卡片中新增「绑定邮箱」展示，支持点击切换脱敏与完整邮箱显示。

---

## 4. 验证与测试
- 后端：`AuthModule`、`UserModule`、`GatewayModule` Maven 编译与全量单测（含新增 `EmailCodeServiceImplTest`、`AuthControllerEmailEndpointTest` 与更新后的 `AuthServiceImplRegisterTest`、`UserProfileControllerTest`、`UsersServiceProfileTest`）。
- 前端：`auth.spec.ts`、`useLogin.spec.ts`、`heatmapUtils.spec.ts` / `userProfile` 单测，全量 `npm run test`、`npm run type-check`、`npm run build`。
