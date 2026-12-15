ProbeKit.register({
  id: 'extra_skills_test',
  title: '附加 Skill 探索：GitHub 核查 + 官方 PDF',
  desc: '新建对话并开启思考+联网：1) 用 site:/inurl: 定位 GitHub 仓库并打开 README 按关键词核对 671B；2) 用 site:gov.cn + filetype:pdf + 引号 找官方文件 PDF 并摘录依据',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(1800);
    out.modes = await K.ensureModes(true, true);

    var p1 = [
      '【技能：GitHub 仓库核查】',
      '遇到需要核对某个 GitHub 项目的具体说法时：先用 site:github.com 配合 inurl:/精确短语 定位仓库，再打开仓库页或 README，在已打开页面里按关键词查找核对，最后给出仓库链接 + 原文证据。',
      '',
      '请用这个技能核查：deepseek-ai 的 DeepSeek-V3 仓库 README 里有没有提到 671B（或具体参数量/总参数）？把相关原文上下文和仓库链接给我，并说明你用了哪些查询语法。'
    ].join('\n');
    out.turn1_prompt_preview = p1.slice(0, 240);
    out.turn1 = await K.sendText(p1);
    await K.sleep(5000);

    var p2 = [
      '【技能：官方 PDF 精查】',
      '查政策/法规类权威原文时：用 site:gov.cn、filetype:pdf、引号精确短语、after:/before: 组合检索，优先打开官方 PDF 原文并摘录依据，找不到就如实说。',
      '',
      '请用这个技能找一份关于「生成式人工智能服务管理」的官方文件或办法原文 PDF（优先 gov.cn），给出标题、链接和一条关键条款原文；如果没有 PDF 原文，就给官方网页原文并说明。'
    ].join('\n');
    out.turn2_prompt_preview = p2.slice(0, 240);
    out.turn2 = await K.sendText(p2);
    out.after = K.statePath();
    return out;
  }
});
