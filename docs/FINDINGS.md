# DeepSeek 官网探测发现（Probe Kit）

> 每次探测结果里有价值的结论都沉淀到这里，避免重复踩坑。

## 2026-12-14 · v1.0.0 探测结果（ts 1797268925438）

设备环境：Android 手机 WebView，桌面 UA（Chrome/131），`useWideViewPort + loadWithOverviewMode`。
视口实际是 **≈360 CSS px 的移动布局**（页面自带 viewport meta，宽视口设置不起作用）。

### 观察到的事实

1. **输入框**：`textarea._27c9245.ds-scroll-area...`，rect ≈ `{x:33, y:322, w:263, h:49}`。
2. **「开启新对话」按钮**（共 4 个同文案候选，全部 `rect = 0×0`，即侧栏处于收起/离屏状态）：
   - `DIV._7b40dad`
   - `DIV.dc1f7bee._4bcc731`
   - `DIV._5a8ac7a.a084f19e`（真正的新对话按钮，内层是 `SPAN`）
   - 都是 `DIV/SPAN`，不是 `<button>` / `role=button`。
3. **侧栏会话行不是 `<a>`**：`sessionAnchors = 0`，`open_old` 的 `linkCount = 1` →
   `a[href*="/a/chat/s/"]` 这种判断在移动布局下基本找不到会话行，
   `inSessionList()` 靠 `<a>` 的旧判断失效 → 旧版候选会把标题叫「新对话」的旧会话当成按钮（误点，直接跳回旧会话）。
4. **发送流程可用**：填 `textarea` + 点 `.ds-button.ds-button--primary.filled.circle` → 约 1.6–1.9s 收到完整回复；
   结束信号是 XHR `load`（响应里没有 `[DONE]` / `generate-complete` 字样），
   发送后 URL 变为 `/a/chat/s/<uuid>`（即新会话 id）。
5. **`GET /api/v0/chat/history_messages?chat_session_id=<sid>`** 返回 HTTP 200，但响应只有 128 字节，
   `data` 不是对象（keys 为空）→ 请求写法或接口结构需要重新确认，未取到 `accumulated_token_usage`。

### v1.1.0 升级点（针对上面的缺口）

- 新建对话候选算法 v2：只认「开启新对话 / 新建对话 / 新建会话 / New chat」，
  **不再**把「新对话」当按钮；排除会话行（href / data-session / session-item 祖先）；
  可见 / 可点 / 靠左上提权，滚动列表内降权；点击后**必须校验落到不含 sid 的新对话页**，失败继续试下一个候选。
- 新增 `history_raw`：GET/POST 多种写法 + 原始响应片段 + 结构摘要（找 `chat_messages` 与 `accumulated_token_usage`）。
- 新增 `session_list`：`/api/v0/chat_session/fetch_page` 结构 + 最近会话标题（定位「新对话」同名旧会话）。
- `send_again` 记录 `/api/v0/chat/completion` 请求体关键字段（`chat_session_id` / `parent_message_id` / 思考·搜索开关）。
- 新增 `sidebar_dom` / `resume_session`：侧栏（汉堡）控件、会话行 DOM 结构、从侧栏切回旧会话并续聊的验证。

## 2026-12-15 · v1.1.0 探测结果（ts 1797271xxx）

设备环境：Android WebView，桌面 UA，视口 328×673 CSS px（dpr 3.85），移动布局。

### 关键结论

1. **新建对话 v2 算法实测通过**：从会话页 `/a/chat/s/<sid>` 出发，点击「开启新对话」候选后成功落到
   `/`（无 sid），`ok:true, landedNew:true`。但点击顺序有讲究：
   - 候选是**嵌套**的：`DIV._7b40dad` > `DIV.dc1f7bee._4bcc731` > `DIV._5a8ac7a.a084f19e` > `SPAN`
   - 点外层两个 div **不生效**（React onClick 挂在内层按钮 `_5a8ac7a` 上，事件不会向下冒泡），
     第 3 个（`_5a8ac7a`）才成功 —— 所以打分要**最内层优先**，否则要白等 2 次 ×1.5s。
   - 侧栏会话行是 `A._546d736`（href `/a/chat/s/<sid>`，收起时 rect 0），所以旧逻辑靠 `<a>` 排除在会话页可用，
     但标题恰为「新对话」的会话仍会被旧打分命中 → v2 只认「开启新对话 / 新建对话 / 新建会话 / New chat」。
2. **侧栏**：收起时侧栏根 `div.dc04ec1d.a02af2e6` 宽 0、x=-261；点顶部左上可见按钮（`ds-button`，rect ≈ 10,12,44,44）
   即可展开，展开后侧栏根 `div.b8812f16.a2f3d50e._70b689f`（宽 261），会话行 `A._546d736`（rect ≈ 12,170,236,40），
   「开启新对话」变为可见（rect ≈ 12,70,236,40）。
3. **`/api/v0/chat/history_messages` 与 `chat_session/fetch_page` 用裸 `fetch()` 请求全部返回
   `{"code":40003,"msg":"INVALID_TOKEN"}`** —— 站点接口需要页面自己的鉴权头（Authorization），
   裸 fetch 只带 cookie 不够。→ v1.2.0 改为从页面 localStorage 取 token 后带 `Authorization: Bearer` 再请求。
4. **completion 请求体字段**（页面自己发出的）：
   `chat_session_id / parent_message_id / model_type / prompt / ref_file_ids / thinking_enabled / search_enabled / action / preempt / shumei_device_id`
   - 第一条消息（新会话）就已带 `chat_session_id=<uuid>`、`parent_message_id=""`；
   - 第二条 `parent_message_id=2`，同一会话内续聊 ✓；
   - 请求体带 **`shumei_device_id`**（数美设备指纹，页面 JS 自己塞的）；
   - SSE 响应文本里 `hasUsage: true`（匹配到 `accumulated_token_usage` 或 `"usage"`）。
5. **侧栏切回旧会话并续聊成功**：点击 `A._546d736`（SPA 内跳转）→ URL 变为该 sid → 再发消息，
   completion 的 `chat_session_id` 仍是该 sid、`parent_message_id=4` → 会话续聊无缝 ✓。
6. 页面自身还会调用 `/api/v0/chat_session/create`、`/api/v0/chat/create_pow_challenge`（PoW 挑战）。

### v1.2.0 改动

- `history_raw` / `session_list`：先读页面 localStorage 的 token（不打印 token 值），带 `Authorization: Bearer <token>` 重试；
  输出 `localStorageKeys`（仅 key 名 + 值长度）便于确认 token 存哪里。
- `toggleSidebar` 选按钮时要求 `rect.x >= 0`（之前会选到抽屉里 x=-198 的离屏按钮）。

## 2026-12-16 · v1.3.0 联网语法探测（ts 1797356024126，桌面 UA / Windows WebView 环境）

- DeepSeek 网页模式开关：`div.ds-toggle-button`，文案「深度思考」「智能搜索」，用 `aria-pressed` 表示开关状态（默认均开）。
- 检索语法实测（DeepSeek 自己逐项发起并汇报）：
  - `site:` ✓ 高质量（`site:github.com deepseek-ai DeepSeek-V3` 命中官方仓库）；
  - `filetype:` ✓ 但来源不限官方（`filetype:pdf DeepSeek V3 technical report` 返回 Zenodo/高校等多份 PDF，官方 PDF 需配合 `site:`/文件名）；
  - `intitle:` △ 不严格（返回 api.github.com JSON、HuggingFace 等）；
  - `inurl:` ✓ 高质量（`inurl:api-docs deepseek` 命中 api-docs.deepseek.com）；
  - `"精确短语"` ✓（`"DeepSeek-V3" "671B"`）；
  - `-排除词` ✓ 生效但易过度过滤（`-issues` 令结果只剩 1 条）；
  - `after:` ✓ 日期过滤正确，但不缩窄语义/体裁；
  - `site:aigengtu.com 委屈 表情包` ✓ 命中条目页。
- 循环行为：意图驱动、并行发起查询、按摘要打开页面、页内 find（DeepSeek 声称 README 里 find `671B` 命中多处），信息够即停。
- AIChat 提示词模拟：DeepSeek 能按拟定的联网能力描述主动使用 `site:/inurl:/filetype:/"精确短语"/-排除词` 并给出查询小结。
- aigengtu 表情包流程：能搜到条目页并输出 `https://img.aigengtu.com/meme/3566.jpg` + 大肥鱼说/画面细节。
- 限流：同一会话两轮间隔约 5s 时，第二轮 XHR 1.9s 返回 281 字节（无 [DONE]/generate-complete），页面不渲染新回复；
  后续任务两轮间隔改为 25s。v1.4.0 runner 已加 `looksRateLimited` 标记，readAnswer 排除思考块内 `.ds-markdown`。

## 2026-12-16 · v1.4.0 第2轮探测结果（ts 17973584xx~，无限流）

### 补充验证的联网能力
- **find（页内查找）**：✓ 打开 GitHub README 后 find `671B` 命中 6 处，行号 L13/L53/L71/L106/L175/L179，并给出行上下文。
- **loc / num_lines（按行范围读取）**：✓ 只读取 L10–L24 成功，不会返回整页。
- **括号 + OR**：✗ `(site:github.com OR site:arxiv.org) DeepSeek-V3 671B` 返回空结果（多次执行均空），不可依赖。
- **before: 日期过滤**：△ 不严格（出现 2024-12-26 > 2024-12-01 的结果）。
- **site: + filetype: 组合**：△ `site:github.com filetype:pdf DeepSeek_V3` 结果全在 github.com 但未必是 PDF 文件。
- **引号 + 排除词**：△ `"DeepSeek-V3" -Qwen` 仍未清理掉正文片段里的 Qwen 内容，排除词只作用标题/摘要层。
- **JSON 图片接口（栗次元 / LoliAPI）**：✓ 都能直接打开读 JSON：
  - `https://t.alcy.cc/json?moe=2` → `{code:200,count:2,data:[{id,link}...],links:[...]}`，直链在 `data[].link`；
  - `https://www.loliapi.com/acg/pe/?type=json` → `{url,width,height,ratio}`。
- **GitHub 代理**：✓ 本次 raw 直链与 `https://gh.geekertao.top/<raw链接>` 都成功打开且内容一致（DeepSeek 引用了 Introduction 的 671B/37B 原文与 Model Downloads 表格）。
- **MathJS 计算 API**：✓ `https://api.mathjs.org/v4/?expr=...` 可读取纯文本结果；默认 JS number 对大整数会丢精度，需用 `bignumber(...)`；MathJS 中 `log` 是自然对数（没有 `ln`），`log10` 是以10为底。
- **aigengtu 表情包 skill**：✓ turn1 成功输出 `https://img.aigengtu.com/meme/089.webp` + 台词/大肥鱼说/画面细节；turn2（摸鱼）请求已正常发出并返回 94KB，但抓取仍显示 turn1 的答案（runner 旧版按“最长文本”保留，短回复被覆盖失败），v1.4.1 已改为「覆盖式取最新」并增加 `answerChanged/thinkingChanged`。
- 未测项：`view_source: true` 看原始 HTML 源码、PDF 的页标记（===== Page N =====）/PDF 文本层 find、JSON 里的 find、图片检索能力、`loc/num_lines` 对 PDF/JSON 的效果。

### v1.4.1 改动
- `readThinking` 改为取最靠下的最新思考块；捕获改为覆盖式取最新（避免多轮短回复被旧长回复顶掉），新增 `answerChanged/thinkingChanged`。
