ProbeKit.register({
  id: 'view_source_test',
  title: 'view_source 原始源码对比测试',
  desc: '对 GitHub blob 页与仓库首页对比普通 open 与 view_source 能读到的信息差异（links/meta/script/Star 等）',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);
    var p = [
      '请实际联网测试 DeepSeek 内置联网的「查看网页原始源码（view_source: true）」能力，不要凭记忆回答。按下面步骤真实调用工具并汇报：',
      '1) 用普通方式打开 https://github.com/deepseek-ai/DeepSeek-V3/blob/main/README.md ，记录你实际能读到的内容范围（正文？链接？页面元信息？Star 数？）。',
      '2) 用 view_source: true 的方式打开同一个 URL，记录你能读到的原始 HTML 里多了哪些东西（meta 标签、script、原始 href 链接、图片路径、JSON 数据等），并尽量摘录 2~3 条原文片段。',
      '3) 再用 view_source: true 打开 https://github.com/deepseek-ai/DeepSeek-V3 （仓库首页，页面动态渲染较重），看能否拿到比普通 open 更多的信息（当前 Star 数、文件列表、仓库简介、语言占比等）。',
      '4) 顺便试一下 view_source 对 https://t.alcy.cc/json?moe=1 这种 JSON 接口是否有意义（是否返回 JSON 源码本身）。',
      '',
      '最后用表格汇报：页面 | 普通 open 拿到什么 | view_source 拿到什么 | 实际差异与收益。失败的项如实写失败原因，不要编造。不要输出任何工具名或内部标记。'
    ].join('\n');
    out.turn1_prompt_preview = p.slice(0, 240);
    out.turn1 = await K.sendText(p);
    out.after = K.statePath();
    return out;
  }
});
