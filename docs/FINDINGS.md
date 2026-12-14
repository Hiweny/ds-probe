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
