ProbeKit.register({
  id: 'meme_skill_round2',
  title: 'Skill 复测：aigengtu 表情包找图',
  desc: '新建对话+开启思考/联网：用初代表情包找图 skill 依次找「委屈」「摸鱼」，两轮间隔 25s；抓取真实正文与思考文本',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);

    var skill = [
      '【技能：表情包找图（aigengtu.com）】',
      '目标：给定一个情感/表达，找到可直接渲染的图片直链 + 对应描述。',
      '流程：',
      '1. 搜索定位条目：site:aigengtu.com <情感关键词> 表情包（可加补充词，如 台词/描述）；',
      '2. 从搜索结果筛出条目页 https://aigengtu.com/meme/<编号>（标题/摘要里可能有台词或「大肥鱼说」）；',
      '3. 打开条目页，提取：图片直链 https://img.aigengtu.com/meme/<编号>.<webp|jpg|png>；描述文本（台词 / 大肥鱼说 / 画面细节）；',
      '4. 用 Markdown 输出：![描述](图片直链)，后面列出「台词」「大肥鱼说」「画面细节」（页面没有的字段写无，不要编）。',
      '要求：必须真实搜索并打开条目页，不要编造链接。',
      '',
      '现在请用这个流程，帮我找一张表达「委屈」的表情包，直接给出图片直链和描述。'
    ].join('\n');
    out.turn1_prompt_preview = skill.slice(0, 250);
    out.turn1 = await K.sendText(skill);
    await K.sleep(25000);

    var p2 = '再用同一套流程，帮我找一张表达「摸鱼」的表情包，同样给出图片直链 + 台词/大肥鱼说/画面细节。';
    out.turn2_prompt_preview = p2;
    out.turn2 = await K.sendText(p2);
    out.after = K.statePath();
    return out;
  }
});
