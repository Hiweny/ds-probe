ProbeKit.register({
  id: 'meme_skill_test',
  title: '初代 Skill：aigengtu 表情包找图',
  desc: '新建对话并开启思考+联网，给 DeepSeek 初代「表情包找图」skill 描述，依次找「委屈」「摸鱼」两张表情包，看它能否用 site: 搜索→筛条目页→打开→提取图片直链与描述',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(1800);
    out.modes = await K.ensureModes(true, true);

    var skill = [
      '【技能：表情包找图（aigengtu.com）】',
      '目标：给定一个情感/表达，找到可直接渲染的图片直链 + 对应描述。',
      '流程：',
      '1. 搜索定位条目：用 site:aigengtu.com <情感关键词> <补充词>（例：site:aigengtu.com 委屈 表情包 描述 / site:aigengtu.com 摸鱼 台词），把结果锁在梗鲸站内；',
      '2. 从搜索结果筛出条目页 https://aigengtu.com/meme/<编号>（标题或摘要里可能有台词/「大肥鱼说」）；',
      '3. 打开条目页，提取两样东西：图片直链 https://img.aigengtu.com/meme/<编号>.<webp|jpg|png>；描述文本（台词 / 大肥鱼说 / 画面细节）；',
      '4. 用 Markdown 输出：![描述](图片直链) 然后附上台词、大肥鱼说、画面细节。',
      '要求：必须用真实检索和打开网页完成，不要编造链接；找不到就如实说明。',
      '',
      '现在请用这个流程，帮我找一张表达「委屈」的表情包，直接给出图片直链和描述。'
    ].join('\n');
    out.turn1_prompt_preview = skill.slice(0, 260);
    out.turn1 = await K.sendText(skill);
    await K.sleep(5000);

    var p2 = '再用同一套流程，帮我找一张表达「摸鱼」的表情包，同样给出图片直链 + 台词/大肥鱼说/画面细节。';
    out.turn2_prompt_preview = p2;
    out.turn2 = await K.sendText(p2);
    out.after = K.statePath();
    return out;
  }
});
