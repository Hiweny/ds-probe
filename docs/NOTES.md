# ProbeKit 维护与实验注意项（2026-12-16）

## 仓库 / 任务维护约定

1. **新探索任务上线时覆盖旧任务**：旧的通用探测任务（如 01-env ~ 08-resume-session、上一轮的 09~12）用过即删，
   只保留当前这一轮需要的任务，避免控制台里堆积无用任务、误勾选浪费时间。
2. **重要发现要回流到仓库**：每轮探测结果里可复用的结构/语法/接口结论整理进 `docs/FINDINGS.md`，不要只留在聊天记录或临时 JSON。
3. **连续多条消息的测试任务要拉长间隔**：一个任务里连续 `sendText` 时，两轮之间至少 **25 秒**（建议 25~30s）。
   实测间隔 5s 时，第二轮会被官网限流：XHR 约 1.9s 就结束、响应仅 ~281 字节（无 `[DONE]` / `generate-complete`），
   并且页面不会渲染新回复（`readAnswer` 抓到的仍是上一轮文本）。runner 已加 `rateLimited` 判定与思考块排除。
4. **抓取正文要排除思考块**：DeepSeek 思考块内部也会出现 `.ds-markdown`，`readAnswer` 必须跳过位于
   `ds-think / think-content / thinking / reasoning / _74c0879` 祖先内的元素，否则会把思考过程当正文。
5. **长任务体验**：v1.4.0 起，DeepSeek 页面右上角有悬浮「⌂ 控制台」按钮一键回控制台；任务运行中自动前台服务保活
   （常驻通知 + 短时 WakeLock），任务结束发通知并自动切回控制台；系统返回键在网页页改为直接回控制台。

## 2026-12-16 · v1.3.0 联网能力探索结果摘要

- 有效语法（均已由 DeepSeek 真实检索验证）：`site:`、`filetype:`、`inurl:`、`"精确短语"`、`-排除词`、`after:`、空格 AND、
  `site:` + 中文关键词（aigengtu 表情包流程可跑通：搜索→条目页→打开→`https://img.aigengtu.com/meme/<id>.jpg`）。
- 行为边界：
  - `intitle:` 过滤不严格（返回过 api.github.com JSON、HuggingFace 页等），只能当弱约束；
  - `filetype:pdf` 只保证是 PDF，不保证官方（官方 PDF 需配合 `site:` / 精确文件名）；
  - `-排除词` 容易过度过滤（`site:github.com deepseek-ai DeepSeek-V3 -issues` 只剩 1 条）；
  - `after:` 只做时间过滤，不缩窄语义/体裁；
  - open 读页面后可在页内 `find` 到行号位置（DeepSeek 自述验证：README 里 find `671B` 命中多处）；
  - search → 评估 → open → 评估 → find → 评估 的循环为意图驱动，无固定次数。
- 初代表情包 skill：搜索与打开条目页成功，取到 `https://img.aigengtu.com/meme/3566.jpg` 及「大肥鱼说/画面细节」；
  但该轮 answer 抓取被思考块污染，且第二轮被限流，需要 v1.4.0 复测。
- AIChat 系统提示词 + 联网能力描述：DeepSeek 在三件事里都主动组合了 `site:/inurl:/filetype:/"精确短语"/-排除词` 并给出小结，
  说明「自然语言联网能力说明 + 官网内置搜索」可驱动其按语法使用；turn2 被限流。

## 下一轮 Skill 方向（待验证）

1. **图片直链 JSON 接口**（栗次元 `https://t.alcy.cc/json?分类[=数字][&w=宽度]` → `data.link`；
   LoliAPI `https://www.loliapi.com/acg/{pc|pe|pp}/?type=json` → `url/width/height`）：让 DeepSeek 直接打开 JSON URL 取直链。
2. **GitHub 探索 + 代理**：`site:github.com` / `inurl:` 定位，raw 不稳定时用 `https://gh.geekertao.top/` 拼接代理访问 raw。
3. **MathJS URL 计算**：`https://api.mathjs.org/v4/?expr=<编码表达式>` 当轻量精确计算引擎。
4. 后续可扩：URL 服务均要求「真实打开 URL → 读返回 → 摘字段」，与联网语法组合成多步骤 agent skill 循环。

## 对应本轮任务（v1.4.0，默认全选）

- `net_verify_round2`：open/find/行号/loc/num_lines / 括号 OR / before: / site+filetype / 引号+排除词补测（两轮间隔 25s）
- `meme_skill_round2`：aigengtu 表情包找图复测（委屈 / 摸鱼，间隔 25s）
- `image_api_skills`：栗次元 + LoliAPI JSON 接口
- `github_proxy_skill`：GitHub 搜索 + gh.geekertao.top 代理 raw
- `mathjs_skill`：MathJS URL 计算服务

## 第2轮补充注意项（2026-12-16）

- 抓取回复不能用「最长文本」保留：同一会话第二轮如果回复比第一轮短，旧逻辑会把第一轮答案留在结果里（第二轮实际已收到 94KB 响应）。
  v1.4.1 改为每轮覆盖取最新（`answerChanged/thinkingChanged` 可判断本轮是否真的拿到新内容）。
- 括号+OR、before:、filetype 组合、排除词在 DeepSeek 官网内置检索里都不可靠；技能描述里尽量不要依赖这些，
  优先用 `site:` + `inurl:` + `"精确短语"` + 关键词，并配合 open / loc+num_lines / find。
- 下一轮待测：`view_source: true`（原始 HTML，对 JS 渲染页面可能信息更多）、PDF 页标记与 PDF 文本层 find、JSON 的 find/loc、
  图片检索、以及多步骤 skill 串联（搜索→open→find/行范围/URL 服务）。
