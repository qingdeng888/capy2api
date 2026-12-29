# capy2api

把 **Capy AI（capy.ai）** 反向代理成标准 **OpenAI 兼容 API**，自带 **Web 管理后台**、**多账号池**（自动轮询 / 失败转移）、**代理池**、**API Key 管理**、**用量统计**与**请求日志**。

Capy 协议层（登录、会话换票、API Key 签发、线程/实时流、工具调用桥、设备隧道）移植自 [wengchengjian/magpie-capy-desktop](https://github.com/wengchengjian/magpie-capy-desktop)，对外接口与管理后台结构参考 [ty-proxy](https://github.com/qingdeng888/ty-proxy)、[commandcode-proxy](https://github.com/qingdeng888/commandcode-proxy)、[opencode2api](https://github.com/qingdeng888/opencode2api)。

```
你的客户端 ──OpenAI 协议──▶  capy2api  ──Capy CLI 协议──▶  capy.ai
                              │
                              ├─ 多账号池：轮询 / 填充 / 随机，自动失败转移 + 冷却
                              ├─ 添加账号：邮箱密码 / 邮箱验证码 / Cookie / 导入 JSON
                              ├─ 代理池：HTTP(S) / SOCKS5，直连/自动/绑定/轮换
                              ├─ 多个对外 API Key，按 Key 额度与用量统计
                              └─ Web 管理后台(/admin)：仪表盘 / 账号 / 用量 / 代理 / Key / 模型 / 连通测试 / 日志 / 设置
```

## 功能一览

| 能力 | 说明 |
| --- | --- |
| OpenAI 兼容端点 | `GET /v1/models`、`POST /v1/chat/completions`、`POST /v1/responses`、`GET /v1/usage` |
| 流式 / 非流式 | SSE 流式、非流式聚合；支持 `reasoning_content` 推理内容 |
| 工具调用 | OpenAI `tools` / Anthropic `tool_use` / Responses API 工具；默认禁用 Capy 原生工具，统一通过 JSON 信封桥接客户端工具（`CAPY2API_NATIVE_TOOLS=1` 可放开无 tools 请求的原生工具） |
| 多账号池 | 账号密码 / 验证码 / Cookie / 导入 JSON 添加；轮询 / 填充 / 随机策略；按在途请求负载均衡与单号并发上限；全部冷却时回退最早恢复账号；失败自动换号、429 冷却、401 自动刷新 |
| 广告模型 | `-ads` 免费模型建线程/发消息前自动拉取并加载广告素材与曝光像素，遇到 `ads_not_loaded` 自动补广告重试（最多 2 次） |
| 账号保活 | 后台定时强制刷新各账号 Clerk 会话并持久化轮换后的 Cookie，账号页展示 `session_ok` / 会话异常 |
| 会话粘性 | 按 `prompt_cache_key` / 会话头 / 首条消息固定账号，保护上游前缀缓存（TTL 可配） |
| 线程自动清理 | 每个 Session ID 绑定上游 `jam_*` 线程；空闲超过 TTL（默认 2 小时）自动调用上游删除接口并清理本地绑定 / 工作区；账号池页可一键「清除上游所有 Threads」 |
| 代理池 | 批量导入 HTTP/HTTPS/SOCKS5/SOCKS5H；固定 / 自动 / 轮询绑定；批量测试 / 启停 / 删除 |
| 多 API Key | 后台新增 / 改名 / 删除；每把 Key 独立 Token / 积分额度、有效期、模型白名单；`GET /v1/usage` 自查 |
| 用量统计 | 今日 / 7 / 30 / 90 天 / 全部：请求数、成功率、Token、积分、缓存命中、首字 / 总延迟，按账号 / 模型 / Key 拆分 |
| 请求审计 | 每笔请求写入 `data/logs/requests-YYYY-MM-DD.jsonl`（保留 30 天），后台查看与重建用量 |
| API 连通测试 | 后台一键向本代理发真实请求，验证「Key 鉴权 → 账号池 → 上游 → 协议适配」整条链路 |
| Web 后台 | 仪表盘、账号池、添加账号、用量统计、代理池、API Key、模型、API 连通测试、请求日志、设置 |

## 快速开始

```bash
# 1. 安装依赖（仅 undici 与 ws 两个）
npm install

# 2. 启动（务必设置后台密码，否则管理后台会被锁定）
CAPY2API_ADMIN_PASSWORD='换成你的强密码' npm start
# 或开发模式：npm run dev

# 3. 浏览器打开后台
#    http://127.0.0.1:8791/admin

# 4. 「添加账号」页登录 Capy（推荐邮箱密码 / 验证码 / Cookie）→「API Key」页创建一个 Key
```

客户端接入：

```bash
curl http://127.0.0.1:8791/v1/chat/completions \
  -H "Authorization: Bearer sk-capy-xxxxxxxx" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-5","messages":[{"role":"user","content":"你好"}],"stream":true}'
```

## 添加账号

「添加账号」页提供四种方式（登录逻辑全部移植自 magpie-capy-desktop）：

1. **邮箱 + 密码**（推荐）：走 Clerk FAPI 两步登录（identify → attempt_first_factor password）。
2. **邮箱验证码**：发送验证码后填写 6 位码。
3. **Cookie 登录**（无头 / 服务器适用）：粘贴 `clerk.capy.ai` 请求的完整 Cookie（必须包含 `__client`），以及 `capy.ai` 的 `__session` 值（或 Clerk session id）。
4. **粘贴 / 导入 JSON**：支持本项目的导出格式、magpie 的 `{access, refresh, metadata}` auth 记录、以及 `client_jwt/session_id/org_id` 等下划线字段。

登录成功后会自动换取 Clerk 会话、签发 Capy API Key、并入池。本机导入（`login/local`）仅支持 Windows（DPAPI）。

## 代理池

「代理池」页支持每行一条批量导入：

```
http://user:pass@1.2.3.4:8080
socks5://5.6.7.8:1080
host:port
# 或 pool 标记（参与轮换但永不冷却）
pool+http://9.9.9.9:3128
```

账号代理模式（账号池页每行选择）：`direct` 直连、`auto` 按账号稳定分配、`bind` 绑定指定代理、`rotate` 轮换。固定代理不存在/停用时明确报错并保留绑定，不会静默改走其它代理；`auto` / `rotate` 失败时切换到其它可用代理，且任何代理模式都不会静默回退直连。

## 配置（环境变量）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `CAPY2API_HOST` | `0.0.0.0` | 监听地址 |
| `CAPY2API_PORT` | `8791` | 监听端口 |
| `CAPY2API_ADMIN_PASSWORD` | 无 | 管理后台密码（不设则后台锁定） |
| `CAPY2API_API_KEYS` | 无 | 逗号分隔的环境变量 API Key（只读） |
| `CAPY2API_DATA_DIR` | `./data` | 数据目录（store.json / logs / threads / devices） |
| `CAPY2API_STRATEGY` | `round_robin` | 默认选号策略：`round_robin` / `fill` / `random` |
| `CAPY2API_COOLDOWN_MINUTES` | `60` | 账号冷却时长（分钟） |
| `CAPY2API_MAX_ACCOUNT_RETRY` | `3` | 单请求最多尝试账号数 |
| `CAPY2API_MAX_CONCURRENT_PER_ACCOUNT` | `2` | 单账号并发上限；有其它可用账号时优先换号，无可用账号时仍选在途最少的 |
| `CAPY2API_ACCOUNT_KEEPALIVE_MS` | `300000` | 后台账号会话保活间隔（毫秒，默认 5 分钟，0 关闭） |
| `CAPY2API_REALTIME` | `1` | 是否启用实时通道（线程复用 / 原生工具桥） |
| `CAPY2API_THREAD_REUSE` | `1` | 是否复用 Capy 线程 |
| `CAPY2API_THREAD_PERSIST` | `1` | 是否持久化线程映射到 `data/threads` |
| `CAPY2API_THREAD_TTL_MS` | `7200000` | 线程空闲多久后自动删除上游线程（毫秒，默认 2 小时） |
| `CAPY2API_THREAD_GC_INTERVAL_MS` | `60000` | 扫描本地过期绑定的间隔（毫秒，0 关闭） |
| `CAPY2API_THREAD_GC_SCAN_INTERVAL_MS` | `300000` | 扫描上游超时线程的间隔（毫秒，0 关闭） |
| `CAPY2API_MACHINE_TOOLS` | `full` | 无头设备机器工具能力：`full`（文件 + bash）、`files`（仅文件工具）、`off`（全部禁用） |
| `CAPY2API_NATIVE_TOOLS` | `0` | 为 `1` 时，请求未提供 `tools` 也允许 Capy 原生工具；默认禁用，只允许客户端通过 `tools` 声明的工具 |
| `CAPY2API_PROMPT_VARIANT` | `auto` | 提示词变体：`auto` / `minimal` |
| `CAPY2API_DEVICE_NAME` | 自动 | 无头设备名 |
| `CAPY2API_USAGE_AUTO_REFRESH_MS` | `300000` | 后台余额/用量刷新间隔（0 关闭） |
| `CAPY2API_REQLOG_RETENTION_DAYS` | `30` | 请求日志保留天数 |
| `CAPY2API_USAGE_RETENTION_DAYS` | `180` | 用量统计保留天数 |
| `CAPY2API_STICKY_MAX_ENTRIES` | `5000` | 会话粘性最大条目数 |

`CAPY2API_CAPY_ORIGIN` / `CAPY2API_CLERK_ORIGIN` / `CAPY2API_APP_ORIGIN` / `CAPY2API_REALTIME_URL` / `CAPY2API_DEVICE_TUNNEL_URL` 可覆盖上游端点（调试 / 测试用）。

## API 参考

对外（需 `Authorization: Bearer <key>`，未创建 Key 时不鉴权）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/v1/models` | 模型列表（实时目录优先，失败回退静态目录） |
| POST | `/v1/chat/completions` | Chat Completions（流式 / 非流式） |
| POST | `/v1/responses` | Responses API（支持 `previous_response_id` 复用） |
| GET | `/v1/usage` | 当前 Key 的用量与剩余额度 |
| GET | `/healthz` | 健康检查（`?liveness=1` 只看进程存活） |

后台 API 前缀 `/admin/api/`：`session`、`login`、`logout`、`password`、`overview`、`accounts/*`、`login/*`、`keys/*`、`proxies/*`、`settings`、`usage/*`、`logs/*`、`models`、`selftest`。

## 部署

**Docker Compose（推荐）**

```bash
cat > .env <<'EOF'
CAPY2API_ADMIN_PASSWORD=换成你的强密码
CAPY2API_PORT=8791
EOF
docker compose up -d
```

使用本地源码构建：`docker compose -f docker-compose.local.yml up -d --build`。

镜像会推送到 GHCR：`ghcr.io/qingdeng888/capy2api:latest`（打 `v*` 标签或推默认分支触发 `.github/workflows/docker.yml`）。

**裸机**

```bash
CAPY2API_ADMIN_PASSWORD='强密码' node server.mjs
```

数据全部落在 `data/`（`store.json` 含账号凭证与 API Key，权限 0600，务必不要提交到仓库）。

## 安全

- 管理后台密码默认只从环境变量读取；可在后台修改（PBKDF2 加盐保存）。
- 会话 Cookie 为 `HttpOnly; SameSite=Strict`。
- API Key 使用常量时间比较；支持启停、过期、额度、模型白名单。
- `CAPY2API_MACHINE_TOOLS` 默认为 `full`，即远程 Capy 线程可以在一机一账号的无头设备工作区里执行 bash；如果只需要文件读写或担心宿主机安全，请设为 `files` 或 `off`。
- `CAPY2API_NATIVE_TOOLS` 默认为 `0`：即使客户端没传 `tools`，Capy 的内置工具也会被拒绝，避免网关绕过客户端工具策略直接操作宿主机。
- `data/`、`*.log`、`.env` 已在 `.gitignore` 中排除。

## 目录结构

```
capy2api/
├── server.mjs                # 入口：路由装配与进程生命周期
├── src/
│   ├── config.mjs            # 环境变量与默认值
│   ├── store.mjs             # data/store.json 读写（原子写入）
│   ├── account.mjs           # 账号凭证归一化 / 导出 / 公开视图
│   ├── account-pool.mjs      # 账号池：选号、冷却、失效、统计
│   ├── api-keys.mjs          # API Key 管理与校验
│   ├── admin-api.mjs         # 后台 API 路由
│   ├── admin-html.mjs        # 内嵌 Web 后台（登录页 + 控制台）
│   ├── admin-auth.mjs        # 后台密码与会话
│   ├── capy-runtime.mjs      # 每账号 Capy 运行时装配
│   ├── capy-service.mjs      # 登录 / 余额 / 探测 / 设备 / 用量
│   ├── clerk-login.mjs       # Clerk 邮箱密码 / 验证码登录
│   ├── openai-proxy.mjs      # OpenAI 兼容协议层（chat / responses / models / usage）
│   ├── proxy-pool.mjs        # 代理池与账号代理绑定
│   ├── net.mjs               # undici fetch / WebSocket 代理支持
│   ├── usage.mjs             # 用量统计（按日 / 小时，账号 / 模型 / Key）
│   ├── reqlog.mjs            # 请求日志 jsonl
│   ├── sticky.mjs            # 会话粘性
│   ├── thread-janitor.mjs    # 上游线程自动清理 / 账号线程清除
│   ├── selftest.mjs          # API 连通测试
│   ├── sse.mjs / logs.mjs    # SSE 聚合、内存日志环
│   └── capy/                 # 移植自 magpie-capy-desktop 的 Capy 协议层
├── test/                     # node --test 单元测试
├── Dockerfile / docker-compose*.yml
└── .github/workflows/docker.yml
```

## 测试

```bash
npm test
```

## License

MIT
