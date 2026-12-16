#!/usr/bin/env bash
# ==============================================================================
# EZ-Up 服务器一键部署 / 更新脚本（目标主机：103.236.98.145 / ezupwork.cn）
# 用法：
#   sudo bash server-install.sh /tmp/ez-frontend-release.tar.gz
# 可选参数：
#   --overwrite-nginx   强制用模板覆盖已有 Nginx 站点配置（默认保留，避免覆盖 Certbot SSL 配置）
#   --skip-pet-npm      跳过 pet-server npm 依赖安装检查
# ==============================================================================
set -euo pipefail

ARCHIVE_PATH="${1:-/tmp/ez-frontend-release.tar.gz}"
OVERWRITE_NGINX=false
SKIP_PET_NPM=false

for arg in "$@"; do
  case "$arg" in
    --overwrite-nginx) OVERWRITE_NGINX=true ;;
    --skip-pet-npm) SKIP_PET_NPM=true ;;
  esac
done

APP_ROOT="/var/www/ez-frontend"
PET_DATA_DIR="/var/lib/ez-pet"
TMP_STAGE="$(mktemp -d /tmp/ez-frontend-stage.XXXXXX)"

cleanup() {
  rm -rf "$TMP_STAGE"
}
trap cleanup EXIT

if [[ ! -f "$ARCHIVE_PATH" ]]; then
  echo "[ERROR] 找不到发布包：$ARCHIVE_PATH" >&2
  exit 1
fi

echo "[1/6] 检查服务器运行环境 (Node.js >= 22.12 & Nginx)..."
if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 node，请先安装 Node.js >= 22.12.0" >&2
  exit 1
fi
NODE_VER="$(node -p 'process.versions.node')"
node -e 'const [maj, min] = process.versions.node.split(".").map(Number); if (maj < 22 || (maj === 22 && min < 12)) process.exit(1);' || {
  echo "[ERROR] 当前 Node.js 版本为 $NODE_VER，pet-server 需要 >= 22.12.0" >&2
  exit 1
}
if ! command -v nginx >/dev/null 2>&1; then
  echo "[ERROR] 未检测到 nginx，请先安装 nginx" >&2
  exit 1
fi
echo "  -> Node.js $NODE_VER / $(nginx -v 2>&1)"

echo "[2/6] 解压发布包并更新 $APP_ROOT..."
tar -xzf "$ARCHIVE_PATH" -C "$TMP_STAGE"
mkdir -p "$APP_ROOT" "$PET_DATA_DIR"

# 原子切换前端 dist 目录，避免发版瞬间出现 404
rm -rf "${APP_ROOT}/dist.new" "${APP_ROOT}/dist.prev"
cp -a "${TMP_STAGE}/dist" "${APP_ROOT}/dist.new"
if [[ -d "${APP_ROOT}/dist" ]]; then
  mv "${APP_ROOT}/dist" "${APP_ROOT}/dist.prev"
fi
mv "${APP_ROOT}/dist.new" "${APP_ROOT}/dist"
rm -rf "${APP_ROOT}/dist.prev"

# 更新 deploy/ 脚本与配置
rm -rf "${APP_ROOT}/deploy"
cp -a "${TMP_STAGE}/deploy" "${APP_ROOT}/deploy"
chmod +x "${APP_ROOT}/deploy/pet-proxy.mjs" "${APP_ROOT}/deploy/server-install.sh"

# 更新 pet-server 代码与素材（保留已有 node_modules）
mkdir -p "${APP_ROOT}/pet-server"
OLD_PKG_HASH=""
if [[ -f "${APP_ROOT}/pet-server/package.json" ]]; then
  OLD_PKG_HASH="$(sha256sum "${APP_ROOT}/pet-server/package.json" | awk '{print $1}')"
fi
rm -rf "${APP_ROOT}/pet-server/lib" "${APP_ROOT}/pet-server/assets"
for item in package.json package-lock.json LICENSE cordis.patch.yml lib assets; do
  if [[ -e "${TMP_STAGE}/pet-server/${item}" ]]; then
    cp -a "${TMP_STAGE}/pet-server/${item}" "${APP_ROOT}/pet-server/${item}"
  fi
done
NEW_PKG_HASH="$(sha256sum "${APP_ROOT}/pet-server/package.json" | awk '{print $1}')"

echo "[3/6] 检查并安装 pet-server 生产依赖..."
if [[ "$SKIP_PET_NPM" == "false" ]] && { [[ ! -d "${APP_ROOT}/pet-server/node_modules/openai" ]] || [[ "$OLD_PKG_HASH" != "$NEW_PKG_HASH" ]]; }; then
  npm install --omit=dev --prefix "${APP_ROOT}/pet-server"
else
  echo "  -> 依赖无变化，跳过 npm install"
fi

echo "[4/6] 安装并重启桌宠 systemd 服务 (ez-pet-server & ez-pet-proxy)..."
install -m 0644 "${APP_ROOT}/deploy/systemd/ez-pet-server.service" /etc/systemd/system/ez-pet-server.service
install -m 0644 "${APP_ROOT}/deploy/systemd/ez-pet-proxy.service" /etc/systemd/system/ez-pet-proxy.service
systemctl daemon-reload
systemctl enable ez-pet-server.service ez-pet-proxy.service
systemctl restart ez-pet-server.service
sleep 1
systemctl restart ez-pet-proxy.service

echo "[5/6] 配置并重载 Nginx..."
NGINX_SRC="${APP_ROOT}/deploy/nginx/ezupwork.cn.conf"
if [[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]]; then
  NGINX_DST="/etc/nginx/sites-available/ezupwork.cn.conf"
  if [[ ! -f "$NGINX_DST" || "$OVERWRITE_NGINX" == "true" ]]; then
    install -m 0644 "$NGINX_SRC" "$NGINX_DST"
    ln -sf "$NGINX_DST" /etc/nginx/sites-enabled/ezupwork.cn.conf
    echo "  -> 已写入 $NGINX_DST"
  else
    echo "  -> 检测到已有 $NGINX_DST，保留现网配置（含 SSL 证书设置；如需覆盖请传 --overwrite-nginx）"
  fi
else
  NGINX_DST="/etc/nginx/conf.d/ezupwork.cn.conf"
  if [[ ! -f "$NGINX_DST" || "$OVERWRITE_NGINX" == "true" ]]; then
    install -m 0644 "$NGINX_SRC" "$NGINX_DST"
    echo "  -> 已写入 $NGINX_DST"
  else
    echo "  -> 检测到已有 $NGINX_DST，保留现网配置（如需覆盖请传 --overwrite-nginx）"
  fi
fi

nginx -t
systemctl reload nginx

echo "[6/6] 执行上线自检..."
PET_OK=false
for _ in $(seq 1 15); do
  if curl -fsS http://127.0.0.1:3081/_health >/dev/null 2>&1; then
    PET_OK=true
    break
  fi
  sleep 1
done

if [[ "$PET_OK" == "true" ]]; then
  echo "  -> [OK] 桌宠反代自检通过：$(curl -fsS http://127.0.0.1:3081/_health)"
else
  echo "  -> [WARN] 桌宠反代暂未就绪，请查看日志：journalctl -u ez-pet-server -u ez-pet-proxy -n 50 --no-pager" >&2
fi

if curl -sS --max-time 3 http://127.0.0.1:8100/ >/dev/null 2>&1; then
  echo "  -> [OK] 后端网关 127.0.0.1:8100 可达"
else
  echo "  -> [INFO] 后端网关 127.0.0.1:8100 当前未监听（若后端尚未启动属正常现象）"
fi

echo "部署完成！访问站点：http://ezupwork.cn （配置 HTTPS 后为 https://ezupwork.cn）"
