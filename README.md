# Probe Kit (ds-probe)

通用「真机网页探测」APK：在一个已登录的 WebView 里自动执行一组 JS 任务，把页面结构 / 接口结构 / 交互结果收集成 JSON 导出，用来给其它项目（如 AIChat 的 DeepSeek 会话绑定）提供真机实测数据。

## 结构

```
android/app/src/main/
  java/com/hiweny/probe/MainActivity.java   # 双 WebView（UI + 目标站）+ 两个 JS Bridge
  assets/ui/                                 # 本地 UI（任务列表 / 日志 / 结果 / 导出）
  assets/probe/runner.js                     # 注入目标页的 runner（工具函数 + 任务框架 + XHR hook）
  assets/probe/tasks/*.js                    # 任务脚本（自动按文件名排序加载）
  assets/probe/tasks.json                    # UI 用的任务清单（id/title/desc/default）
```

- **UI 侧桥** `window.ProbeNative`：`getState / getManifest / setView / runTasks / reloadDs / getLastResult / clearResult / saveFile / exportFile / copyText / toast`
- **页面侧桥** `window.ProbePage`：`onEvent(json)`、`log(s)`（runner 用它上报 `run-start / task-start / task-end / all-done / state`）
- 页面加载完成后自动注入 `runner.js + tasks/*.js`，并调用 `ProbeKit.boot()`。

## 新增一个任务

在 `assets/probe/tasks/` 加一个 `NN-xxx.js`：

```js
ProbeKit.register({
  id: 'my_task',
  title: '我的任务',
  desc: '说明',
  async run({ log, emit }) {
    var K = ProbeKit;
    // K.sleep / K.waitFor / K.findInput / K.sendText / K.pageFetch / K.describe / K.sid ...
    return { ok: true };   // 返回值会进结果 JSON
  }
});
```

并在 `assets/probe/tasks.json` 里补一条同名 id（UI 展示用）。

## 构建与发布

GitHub Actions（`.github/workflows/android.yml`）：

- push `main` → 构建并更新 `probe-latest` 预发布（资产 `ProbeKit.apk`）
- 打 tag `probe-v*` → 正式 release（资产 `ProbeKit.apk` + `ProbeKit-1.2.0.apk`）

固定下载：`https://github.com/Hiweny/ds-probe/releases/latest/download/ProbeKit.apk`

签名用仓库 Secrets：`PROBE_KEYSTORE_BASE64 / PROBE_KEYSTORE_PASSWORD / PROBE_KEY_ALIAS / PROBE_KEY_PASSWORD`（缺失时回退 debug 签名）。`versionCode` 使用 `github.run_number` 自增，支持覆盖安装、保留登录态。

## 使用流程

1. 安装 APK → 点「打开 DeepSeek 页面」→ 手势登录（登录态保存在 WebView，后续覆盖安装不丢）
2. 回到 Probe Kit → 勾选任务 → 「一键运行所选任务」→ 等自动跑完
3. 结果面板「导出文件」保存 JSON，发回给开发者

## v1.4.0 更新（2026-12-16）

- DeepSeek 页面右上角悬浮「⌂ 控制台」按钮，一键回控制台；网页页按系统返回键也直接回控制台。
- 长任务后台保活：运行任务时启动前台服务（常驻通知 + 短时 WakeLock），结束后发「任务已完成」通知并自动切回控制台。
- runner 修复：`readAnswer` 排除思考块、增加 `rateLimited` 限流/截断标记；多轮任务间隔 25s。
- 新任务覆盖旧任务；维护/实验注意项见 `docs/NOTES.md`，发现见 `docs/FINDINGS.md`。

## v1.4.1 修补（2026-12-16）

- runner 抓取改为覆盖式取最新（修复多轮短回复被首轮长回复顶掉的问题），`readThinking` 取最靠下的最新思考块，结果新增 `answerChanged/thinkingChanged`。

## v1.4.2（2026-12-16）

第 3 轮探测任务（覆盖旧任务）：
- `view_source_test`：普通 open 与 `view_source: true` 在 GitHub blob / 仓库首页 / JSON 接口上的对比；
- `image_search_test`：内置一张测试图，经 file-input/paste/drop 附件后测试图片理解与以图搜图；
- `pdf_deep_test`：arXiv PDF 的分页标记、PDF 内 find、loc/num_lines；
- `json_deep_test`：栗次元 / LoliAPI JSON 的 find 与按行读取；
- `skill_multi_turn`：修复抓取后的表情包找图多轮复测（间隔 25s）。

## v1.4.4（2026-12-16）

- 人机验证手动通过：runner 捕获 completion 响应头并检测页面验证弹窗，命中后暂停任务、上报 `need-verify`；
- 控制台弹出提醒框「检测到人机验证」→ 点「前往验证」切到 DeepSeek 页面完成验证 → 点页面底部「✓ 已完成验证 · 返回控制台」→ 自动回调 `ProbeKit.resumeAfterVerify()`，返回控制台并重试发送；
- 响应头（前 1200 字）写入 `reply.head`，验证标记写入 `verifyDetected/verifyInfo`，任务结果记录 `attempts`。
