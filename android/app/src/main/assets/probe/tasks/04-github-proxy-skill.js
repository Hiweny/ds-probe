ProbeKit.register({
  id: 'github_proxy_skill',
  title: 'Skill 探索：GitHub 搜索 + gh.geekertao.top 代理',
  desc: '新建对话+开启思考/联网：给 GitHub 探索 skill（site/inurl 定位 + gh.geekertao.top 代理拼接 raw 链接），让它实际读取代理 raw README 并摘录依据',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);

    var p = [
      '【技能：GitHub 仓库探索（配合代理）】',
      '- 定位仓库/文件：用 site:github.com 配合 inurl:、intitle:、"精确短语" 搜索；',
      '- raw.githubusercontent.com 直链不稳定/打不开时，可在原链接前拼接代理前缀 https://gh.geekertao.top/ 访问，例如：',
      '  https://gh.geekertao.top/https://raw.githubusercontent.com/deepseek-ai/DeepSeek-V3/main/README.md',
      '- 打开页面后提取需要的原文作为证据，不要编造。',
      '',
      '请实际用这个技能完成两件事：',
      '1) 先用 site:github.com + inurl:/精确短语 搜索定位 deepseek-ai/DeepSeek-V3 仓库；',
      '2) 尝试通过 https://gh.geekertao.top/ 代理打开上面的 raw README 链接，读出「Model Downloads」或「Introduction」里关于 671B / 37B 的原文句子，并说明直链或代理哪一个真的能打开。',
      '最后报告你实际用到的 URL 和查询语法。'
    ].join('\n');
    out.prompt_preview = p.slice(0, 260);
    out.turn1 = await K.sendText(p);
    out.after = K.statePath();
    return out;
  }
});
