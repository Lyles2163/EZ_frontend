# GitHub & QQ OAuth2 第三方登录设计（替换微信登录）

## 1. 背景与目标

个人订阅号不支持微信带参二维码扫码免密登录，且测试号有人数上限与品牌展示限制。现彻底移除全部微信扫码/验证码登录代码与配置，改为统一、可扩展的 OAuth2 第三方登录模块，首批接入 **GitHub**（零审核、程序员人群友好）与 **QQ 互联**（个人可免费申请、支持真扫码/一键登录）。

## 2. 架构设计（前端回调页中转 + 后端 State 防 CSRF）

### 2.1 数据流

1. **发起授权**：用户在 `/login` 点击「GitHub 登录」或「QQ 登录」→ 前端将当前目标跳转页 `resolveRedirect(route.query.redirect)` 暂存 `sessionStorage`，请求 `GET /auth/oauth/{provider}/authorize-url`。
2. **签发防重放 State**：`AuthModule` 生成 32 位随机 `state` 写入 Redis（`auth:oauth:state:{provider}:{state}`，TTL 300s），拼接对应平台的官方授权页 URL 返回。
   - **本地免密钥模式（`OAUTH_MOCK=true`）**：不要求配置 `clientId/clientSecret`，返回同源相对路径 `/oauth/callback/{provider}?code=mock_{provider}_code&state={state}`，直接走完完整端到端登录链路。
3. **第三方授权回跳**：用户在 GitHub / QQ 完成授权，浏览器跳回前端路由 `/oauth/callback/:provider?code=xxx&state=yyy`。
4. **后端换票与落库签发 JWT**：`OAuthCallback.vue` 将 `{ code, state }` POST 至 `POST /auth/oauth/{provider}/callback`：
   - 使用 Redis `GETDEL` 原子校验并一次性消费 `state`（防重放与跨平台混用）；
   - 通过 `OAuthProviderClient`（`github` / `qq`）用 `code` 换取 `access_token` 并拉取 `providerUid`、`nickname`、`avatarUrl`；
   - 查询 `user_oauth(provider, provider_uid)`：已绑定直接取原用户；首次登录自动在 `users_dev` 建号（`gh_` / `qq_` 前缀 + 随机 BCrypt 密码）并写入绑定关系（并发唯一键冲突自动回滚复查）；
   - 复用 `authService.issueLogin(user, clientIp)` 签发 JWT、写 Redis 登录态、发 MQ 登录事件。
5. **前端落盘与跳转**：`OAuthCallback.vue` 调用 `auth.loginByOAuth(result)` 写入登录态并 `router.replace` 跳回目标页。

### 2.2 表结构（`user_oauth`）

```sql
CREATE TABLE IF NOT EXISTS user_oauth (
    id           BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    user_id      BIGINT       NOT NULL COMMENT 'users_dev.id',
    provider     VARCHAR(32)  NOT NULL COMMENT '第三方平台标识：github / qq',
    provider_uid VARCHAR(128) NOT NULL COMMENT '平台内用户唯一标识（GitHub id / QQ openid）',
    unionid      VARCHAR(128) NULL     COMMENT '跨应用 unionid（可选）',
    nickname     VARCHAR(64)  NULL     COMMENT '第三方昵称',
    avatar_url   VARCHAR(512) NULL     COMMENT '第三方头像地址',
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '绑定时间',
    updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_oauth_provider_uid (provider, provider_uid),
    KEY idx_user_oauth_user_id (user_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '用户与第三方 OAuth 账号绑定表';
```

同步提供 `UserOAuthSchemaInitializer`（`ApplicationRunner`）在 `AuthModule` 启动时幂等建表，避免线上部署漏跑迁移脚本。

### 2.3 平台协议细节

- **GitHub**：
  - 授权：`https://github.com/login/oauth/authorize`（`scope=read:user`）
  - 换 token：`POST https://github.com/login/oauth/access_token`（`Accept: application/json`）
  - 取资料：`GET https://api.github.com/user`（`Authorization: Bearer <token>` + `User-Agent: EZ-Up-AuthModule`）
- **Google**：
  - 授权：`https://accounts.google.com/o/oauth2/v2/auth`（`scope=openid profile email`，`prompt=select_account`）
  - 换 token：`POST https://oauth2.googleapis.com/token`（`application/x-www-form-urlencoded`）
  - 取资料：`GET https://openidconnect.googleapis.com/v1/userinfo`（取 `sub` / `name` / `picture`）
- **QQ 互联**：
  - 授权：`https://graph.qq.com/oauth2.0/authorize`（`response_type=code&scope=get_user_info`）
  - 换 token：`GET https://graph.qq.com/oauth2.0/token?...&fmt=json`（兼容 JSON / JSONP `callback(...)` / QueryString 三种响应格式）
  - 取 OpenID：`GET https://graph.qq.com/oauth2.0/me?access_token=...&fmt=json`（兼容 JSON / JSONP）
  - 取资料：`GET https://graph.qq.com/user/get_user_info?...`（失败降级，不阻断登录）
- **支付宝（Alipay，支持正式环境与沙箱环境）**：
  - 授权：`https://openauth.alipay.com/oauth2/publicAppAuthorize.htm`（沙箱：`https://openauth-sandbox.dl.alipaydev.com/oauth2/publicAppAuthorize.htm`），回调携带 `auth_code` 与 `state`
  - 换 token：`POST https://openapi.alipay.com/gateway.do?charset=utf-8`（`method=alipay.system.oauth.token`，JDK 21 原生 `SHA256withRSA` RSA2 签名，兼容新版 `open_id` 与旧版 `user_id`）
  - 取资料：`method=alipay.user.info.share`（失败降级，不阻断登录）

### 2.4 彻底移除范围

- 后端删除全部 `Wechat*` / `UserWechat*` 源码、测试与 `db/migration/2026-12-15-wechat-login.sql`；`SecurityConfig` 与 `GatewayModule` 路由白名单由 `/auth/wechat/` 替换为 `/auth/oauth/`。
- 前端删除 `useWechatLogin.ts`、`wechatAuth.spec.ts`、`public/wechat-mp-qr.png`、`auth.loginByWechat` 及 `Login.vue` 微信扫码面板。
