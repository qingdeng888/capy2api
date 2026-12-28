# Capy2API —— OpenAI 兼容反代网关（多账号池 + 代理池 + API Key + 用量统计 + 内嵌 WebUI）
FROM node:22-alpine

LABEL org.opencontainers.image.title="capy2api" \
      org.opencontainers.image.description="Capy AI OpenAI-compatible API gateway" \
      org.opencontainers.image.licenses="MIT"

WORKDIR /app

# 时区数据：用量/日志按本地时区切日，默认北京时间
RUN apk add --no-cache tzdata

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.mjs ./
COPY src ./src

# 运行数据（账号凭证/API Key/设置/代理池/请求日志）都落在 /data
ENV CAPY2API_HOST=0.0.0.0 \
    CAPY2API_PORT=8791 \
    CAPY2API_DATA_DIR=/data \
    NODE_ENV=production \
    TZ=Asia/Shanghai

RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
EXPOSE 8791

USER node

# 存活探针：liveness 语义（账号池为空时 readiness 会返回 503，不宜作为健康检查）
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.CAPY2API_PORT||8791;require('http').get({host:'127.0.0.1',port:p,path:'/healthz?liveness=1'},r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

CMD ["node", "server.mjs"]
