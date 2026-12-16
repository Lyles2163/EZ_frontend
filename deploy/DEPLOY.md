# EZ-Up 本地开发与生产上线配置指南

- **部署服务器 IP**：`103.236.98.145`
- **绑定域名**：`ezupwork.cn` / `www.ezupwork.cn`
- **部署架构**：宿主机 Nginx 同源托管静态前端 `dist/` + 反向代理 `/gw/`（后端网关 `127.0.0.1:8100`）+ 反向代理 `/pet/dsh-pet-7340/`（桌宠动态令牌反代 `127.0.0.1:3081` → `pet-server` `127.0.0.1:3080`）

---

## 一、单文件一键切换配置（`env.config.ts`）

打开根目录 `env.config.ts`，**只需修改顶部一行即可切换全部开发/线上配置**：

```ts
export const ACTIVE_ENV: EnvName = 'develop' // 改为 'product' 立即切换线上配置
```

| 文件 | 适用场景 | 核心配置 |
| --- | --- | --- |
| `env.config.ts` | **唯一主配置文件** | 集中维护 `develop`（本地 `127.0.0.1:8100` + 测试 Turnstile Key + SourceMap）与 `product`（`103.236.98.145` / `ezupwork.cn` + 正式 Turnstile Key + 无 SourceMap），修改 `ACTIVE_ENV` 即可切换 `dev` / `build` / `preview` |
| `vite.config.ts` | 开发 / 预览代理与生产构建 | 读取 `env.config.ts` 并自动注入全部 `import.meta.env.VITE_*`、代理目标与 `petServer` 插件 |
| `deploy/nginx/ezupwork.cn.conf` | 生产 Nginx 站点配置 | SPA History 回退、SSE 禁缓冲、30MB 上传上限、`X-Frame-Options: SAMEORIGIN`、`/pet/` 管理路径 403 防护 |
| `deploy/pet-proxy.mjs` | 生产桌宠鉴权反代 | 监听 `127.0.0.1:3081`，按请求热读 `standalone-runtime.json` 注入 `x-dsh-pet-token`，仅放行 `/dsh-pet-7340/*` 与白名单 Origin |
| `deploy/systemd/ez-pet-*.service` | 生产桌宠常驻守护 | 托管 `pet-server`（3080）与 `ez-pet-proxy`（3081），固定 `DSH_HOME=/var/lib/ez-pet` 与 `DSH_PET_IN_PROCESS=1` |
| `deploy/build-release.ps1` | Windows 本地一键打包/上传 | 读取 `env.config.ts` 的 `product` 配置，执行 `npm run build:prod` + Turnstile 密钥防呆校验 + 归档 `release/ez-frontend-release.tar.gz` |
| `deploy/server-install.sh` | Linux 服务器一键安装/发版 | 原子切换 `dist/`、安装 `pet-server` 生产依赖、重启 systemd、校验并重载 Nginx |

> **临时命令覆盖（不修改 `env.config.ts`）**：也可直接执行 `npm run dev:dev` / `npm run dev:prod` / `npm run build:dev` / `npm run build:prod` 显式指定目标环境。

---

## 二、本地开发（Local Development）

1. **安装依赖**（首次或依赖变更时）：
   ```powershell
   npm install
   npm install --prefix pet-server
   ```
2. **启动本地后端网关**（监听 `http://127.0.0.1:8100`）。
3. **启动前端开发服务**：
   ```powershell
   npm run dev
   ```
   - 访问地址：`http://localhost:5173`
   - `/gw/*` → 自动代理到 `http://127.0.0.1:8100/*`（剥离 `/gw` 前缀，无跨域问题）
   - `/pet/*` → 由 `vite-plugins/petServer.ts` 自动拉起本机 `pet-server:3080` 并动态注入 `x-dsh-pet-token`
   - Turnstile：自动使用 `env.config.ts`（`develop`）中的官方测试密钥 `1x00000000000000000000AA`（始终静默通过）
4. **本地预览生产包**（上线前本地验包）：
   ```powershell
   npm run build:prod
   npm run preview:prod
   ```
   预览服务监听 `http://localhost:4173`，复用相同的 `/gw` 与 `/pet` 本地代理。

---

## 三、生产打包与上线（`103.236.98.145` / `ezupwork.cn`）

### 3.1 服务器前置条件（首次配置一次）

1. **DNS 解析**：确保 `ezupwork.cn` 与 `www.ezupwork.cn` 的 `A` 记录已指向 `103.236.98.145`。
2. **防火墙放行**：云服务器安全组与系统防火墙（`ufw` / `firewalld`）放行 `80`、`443` 端口；**不要对外暴露 `8100`、`3080`、`3081` 端口**（全由 Nginx 本机回环反代）。
3. **运行环境**：
   - Nginx（`sudo apt install -y nginx` 或 `dnf install -y nginx`）
   - Node.js `>= 22.12.0`（供 `pet-server` 与 `ez-pet-proxy` 运行）
4. **Cloudflare Turnstile 白名单**：
   - 登录 Cloudflare Dashboard → **Turnstile** → 对应站点密钥（`0x4AAAAAAGwv91QVvq6cLBYa`）→ **Hostname Management** → 添加 `ezupwork.cn`（添加根域名后会自动覆盖 `www.ezupwork.cn`）。
   - 后端 Spring Boot / Nacos 配置中填入对应的 **Secret Key**（前端绝不保存 Secret Key）。

### 3.2 Windows 本地打包并上传

```powershell
# 仅打包生成 release/ez-frontend-release.tar.gz
.\deploy\build-release.ps1

# 打包并自动 scp 上传至 root@103.236.98.145:/tmp/ez-frontend-release.tar.gz
.\deploy\build-release.ps1 -Upload
```

> 脚本会自动校验 `dist/assets/*.js` 中不含测试密钥 `1x00000000000000000000AA`，并自动排除 `pet-server/node_modules` 与 `pet-server/assets/preview`（省去 67MB 无用体积）。

### 3.3 服务器安装 / 更新发版

SSH 登录 `103.236.98.145` 后执行：

```bash
mkdir -p /tmp/ez-release
tar -xzf /tmp/ez-frontend-release.tar.gz -C /tmp/ez-release
sudo bash /tmp/ez-release/deploy/server-install.sh /tmp/ez-frontend-release.tar.gz
```

> 后续增量发版重复 `build-release.ps1 -Upload` + 上述命令即可；脚本会**原子切换 `dist/`**，并且默认**不覆盖**已配置的 Nginx 站点文件（避免覆盖 Certbot 自动写入的 HTTPS 配置）。

### 3.4 开启 HTTPS（强烈推荐）

上线后建议立刻签发免费 Let's Encrypt 证书（Turnstile、麦克风/体感等浏览器能力也推荐 HTTPS）：

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d ezupwork.cn -d www.ezupwork.cn
```

---

## 四、上线验证与运维排查

```bash
# 1. 查看桌宠本体与鉴权反代运行状态
sudo systemctl status ez-pet-server ez-pet-proxy --no-pager

# 2. 查看桌宠服务日志
sudo journalctl -u ez-pet-server -u ez-pet-proxy -n 50 --no-pager

# 3. 本机自检桌宠反代健康探针（应返回 {"ok":true,"petAlive":true,"petPort":3080}）
curl -s http://127.0.0.1:3081/_health

# 4. 验证高危管理端点已被 403 拦截（预期均返回 403）
curl -i -X POST http://127.0.0.1/pet/shutdown
curl -i http://127.0.0.1/pet/standalone-ai/settings

# 5. 验证前端 SPA 与后端网关反代
curl -I http://ezupwork.cn/
curl -I http://ezupwork.cn/PetWidget/index.html
```

### 线上桌宠架构说明

- **安全边界**：`pet-server` 仅监听 `127.0.0.1:3080`；Nginx 仅放行 `/pet/dsh-pet-7340/` 到 `127.0.0.1:3081`，并拦截其余 `/pet/*` 路径；`ez-pet-proxy` 二次校验路径白名单、`Origin` 白名单与 `sec-fetch-site`，并按请求热读 `/var/lib/ez-pet/dsh-pet/standalone-runtime.json` 注入最新 `x-dsh-pet-token`（即使 `ez-pet-server` 重启换令牌也无需重启 Nginx 或代理）。
- **多用户状态提示**：`dsh-pet` 独立模式本身是单实例状态服务（共用一份内存态动画/气泡/工作状态与待办文件）。如果后续并发用户增多、不希望不同访客互相触发桌宠气泡或状态，可将 `env.config.ts` 中 `product.petEnabled` 设为 `false` 重新打包即可一键下线前端桌宠挂件。
