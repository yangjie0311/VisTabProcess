# ─── 前端构建 ────────────────────────────────────────────────
FROM node:18.19.1-alpine3.19 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

# ─── 运行镜像 ────────────────────────────────────────────────
FROM python:3.12-slim-bookworm

# 安装 nginx + supervisor
RUN apt-get update && \
    apt-get install -y --no-install-recommends nginx supervisor && \
    rm -rf /var/lib/apt/lists/*

# 复制前端构建产物
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 安装 Python 后端依赖
COPY server/requirements.txt /app/server/requirements.txt
RUN pip install --no-cache-dir -r /app/server/requirements.txt

# 复制后端代码
COPY server/main.py /app/server/main.py

# Supervisor 配置：同时运行 nginx + uvicorn
RUN mkdir -p /var/log/supervisor
COPY <<'EOF' /etc/supervisor/conf.d/app.conf
[supervisord]
nodaemon=true
logfile=/var/log/supervisor/supervisord.log
pidfile=/var/run/supervisord.pid

[program:nginx]
command=nginx -g "daemon off;"
autostart=true
autorestart=true
stderr_logfile=/var/log/supervisor/nginx-err.log
stdout_logfile=/var/log/supervisor/nginx-out.log

[program:uvicorn]
command=python -m uvicorn server.main:app --host 127.0.0.1 --port 8000
directory=/app
autostart=true
autorestart=true
stderr_logfile=/var/log/supervisor/uvicorn-err.log
stdout_logfile=/var/log/supervisor/uvicorn-out.log
EOF

# nginx 权限
RUN chown -R www-data:www-data /usr/share/nginx/html \
    /var/cache/nginx \
    /var/log/nginx \
    /var/run/nginx.pid

EXPOSE 80

CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/supervisord.conf"]
