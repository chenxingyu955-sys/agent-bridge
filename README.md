# agent-bridge

**Bring your own agent to the chat apps you already live in.**

[English](#english) · [中文](#中文)

---

## English

### The problem

Your AI assistant lives in a product silo. Your life happens in instant messaging apps.
Official bot platforms are limited (no private-chat persona, no voice notes
that sound like *your* assistant), and wiring a full agent framework into a
third-party protocol end usually means handing your account to a monolith
that auto-replies to everything, in groups, at machine speed — exactly the
behavior pattern that gets accounts restricted.

agent-bridge takes the opposite approach: **transport only, owner only,
selective replies.**

- A tiny bridge records private messages **from you alone** into
  `inbox.jsonl`.
- Your agent — any LLM harness you already run — polls the inbox, decides
  *whether* to reply, and answers through two small send scripts.
- The assistant account behaves like a person: important things get real
  answers, small talk gets a line or two, acknowledgements often get
  nothing. Not every message deserves a reply.

### Architecture

```mermaid
flowchart LR
    Owner([Owner phone]) -->|private chat| Proto[OneBot v11 protocol end]
    Proto -->|WebSocket events| Bridge[bridge.mjs<br/>owner-only filter]
    Bridge --> Inbox[(inbox.jsonl)]
    Inbox -->|poll| Agent[Your agent harness<br/>any LLM]
    Agent -->|decides whether/how to reply| Send[send.mjs / send-voice.mjs]
    Send -->|OneBot HTTP| Proto
    Proto -->|private chat| Owner
```

### Quick start

Requirements: Node.js >= 22, a OneBot v11 protocol end reachable on
loopback (see `examples/compose.yaml`).

```bash
export OWNER_UIN=100000000                 # your main account
export ONEBOT_WS=ws://127.0.0.1:3001
export ONEBOT_HTTP=http://127.0.0.1:3000
export ONEBOT_TOKEN_FILE=/path/to/onebot-token.txt
export INBOX_PATH=./inbox.jsonl

node src/bridge.mjs        # record owner messages
node src/inbox.mjs         # print only records new since the last poll
# your agent decides whether/how to reply, then:
node src/send.mjs reply.txt            # text, one message per line (max 5)
node src/send-voice.mjs voice.wav      # voice note
```

No protocol end yet? `node examples/mock-onebot.mjs` starts a loopback
mock that accepts `send_private_msg` and prints what it receives, so the
send path can be rehearsed without any chat account.

For 24/7 hosting on a small VPS, see `examples/agent-bridge.service`
(systemd, with a restart circuit breaker) and `examples/compose.yaml`.

### Selective reply policy

The policy lives in your agent prompt, not in code. Field-tested defaults:

| Message kind | Behavior |
|---|---|
| Important / task | Reply properly, report the result when done |
| Affectionate / playful | Reply warmly |
| Daily small talk | One or two natural lines |
| Acknowledgements ("ok", "haha") | Minimal or **no reply** |

Images: download and actually look before answering; if the download
fails, say so instead of pretending. Voice: occasional, for the moments
that deserve it — short sentences, breathing pauses, no deep vibrato
(platform voice re-encoding turns vibrato into electronic buzz), 24 kHz mono.

### Account-safety discipline

Third-party protocol ends may violate the platform's terms of service; restrictions range
from forced logout + phone verification, to temporary freeze, to
permanent ban. This project is built to minimize that risk, not deny it:

1. **Spare account only.** Never your main account or one with assets.
2. **Age the account first.** Log in and idle for ~2 days before the
   first automated reply; then owner-private, low frequency for a week.
3. **Stable environment.** Fixed MAC, persistent login volume, one IP.
   Rebuilding the container looks like a new device login.
4. **Never retry-storm.** On logout/restriction: stop, verify on the
   phone, cool down 24h+. Repeated login attempts escalate freezes.
5. **No groups, no broadcasts, no friend-adding.** Owner private chat
   is the entire scope.
6. **Loopback only.** WebUI/OneBot ports bind `127.0.0.1`; reach them
   via a private network (Tailscale etc.). Tokens live in files with
   `600` permissions, never in chat logs or git.

Note: protocol-end implementations come and go; upstreams have ended
development and delisted images before. Pin a verified version from a
trusted archive, check its sha256, and back it up.

### Roadmap

- [ ] Additional channel via an official bot API (same inbox format)
- [x] Mock OneBot server for tests (`examples/mock-onebot.mjs`)
- [x] Inbox cursor helper for agent harnesses (`src/inbox.mjs`)
- [x] Redelivery dedupe: reconnect replays never double-write the inbox
- [ ] Optional image pre-download into a local cache

### License

MIT. The bridge code is yours to use; the protocol ends and chat
platforms have their own terms — respect them and accept the risk
with open eyes.

---

## 中文

### 痛点

你的 AI 助手困在某个产品里，而你的生活在即时通讯平台里。官方机器人平台
限制多（做不了私人人设、发不了像「你的助手」的语音），把整套 agent
框架塞进第三方协议端，又意味着账号被一个见消息就回、群里也回、
机器速度回的庞然大物接管——那正是触发风控的行为模式。

agent-bridge 反着来：**只做传输、只认主人、选择性回复。**

- 一个小桥接把**你本人**的私聊记录进 `inbox.jsonl`；
- 你已有的 agent（任意 LLM 框架）轮询收件箱，决定**要不要回**，
  再用两个小发送脚本回复；
- 助手账号像真人一样：重要的事认真回、闲聊接一两句、附和类
  经常不回。不是每条消息都值得回复。

### 架构

见上方 mermaid 图：协议端（OneBot v11）→ 桥接过滤 →
`inbox.jsonl` → 你的 agent → 发送脚本 → 协议端。

### 快速开始

需要 Node.js >= 22 和一个本机可达的 OneBot v11 协议端
（见 `examples/compose.yaml`）。

```bash
export OWNER_UIN=100000000                 # 你的主号
export ONEBOT_WS=ws://127.0.0.1:3001
export ONEBOT_HTTP=http://127.0.0.1:3000
export ONEBOT_TOKEN_FILE=/path/to/onebot-token.txt
export INBOX_PATH=./inbox.jsonl

node src/bridge.mjs        # 记录主人消息
node src/inbox.mjs         # 只打印上次轮询后新增的记录
node src/send.mjs reply.txt            # 文字，每行一条（最多 5 行）
node src/send-voice.mjs voice.wav      # 语音
```

还没有协议端？`node examples/mock-onebot.mjs` 起一个只绑回环的 mock，
接收 `send_private_msg` 并打印收到的内容，不用任何聊天账号就能演练
发送链路。

24 小时挂小 VPS 见 `examples/agent-bridge.service`（systemd，
带重启熔断）和 `examples/compose.yaml`。

### 选择性回复策略

策略写在 agent 提示词里，不写死在代码。实测有效的默认分级：

| 消息类型 | 行为 |
|---|---|
| 重要 / 任务 | 认真回，办完回结果 |
| 亲热 / 撒娇 | 热情回 |
| 日常闲聊 | 自然接一两句 |
| 附和类（嗯/好/哈哈） | 极简或**不回** |

图片：先下载亲眼看再回，看不了就如实说。语音：偶尔用在值得的
场合——拆短句、加呼吸停顿、不要深颤音（平台语音转码会把颤音放大成
电音），24kHz 单声道。

### 养号与风控纪律

第三方协议端可能违反平台服务条款，处罚从强制下线+手机验证、临时冻结
到永久封禁都有。本项目是把风险降到最低，不是假装没风险：

1. **只用小号**，不用主号、不用有资产的号；
2. **先养号**：登录纯挂机约 2 天再开始自动回复，之后一周只回
   主人私聊、低频；
3. **环境稳定**：固化 MAC、登录态持久化、固定 IP，重建容器
   等于新设备登录；
4. **绝不重试风暴**：掉线/被限制就停手，手机验证后冷却 24
   小时以上，连续重试会把临时冻结拉成永久；
5. **不进群、不群发、不加好友**，范围就是主人私聊；
6. **端口只绑回环**，经私有网络（如 Tailscale）访问；token 放
   `600` 权限文件，不进聊天记录和 git。

注：协议端实现来来去去，已有上游停更删仓、镜像下架的前例。
固定可信归档的版本、校验 sha256、自己备份。

### 路线图

- [ ] 更多通道（官方机器人接口，同一收件箱格式）
- [x] 测试用 OneBot mock 服务端（`examples/mock-onebot.mjs`）
- [x] agent 框架用的收件箱游标工具（`src/inbox.mjs`）
- [x] 重投去重：重连回放不会把同一条消息重复写进收件箱
- [ ] 图片预下载本地缓存（可选）

### 许可

MIT。桥接代码随便用；协议端和聊天平台有各自条款，睁着眼睛
接受风险。
