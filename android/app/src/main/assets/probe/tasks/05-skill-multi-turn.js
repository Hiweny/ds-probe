ProbeKit.register({
  id: 'skill_multi_turn',
  title: 'Skill 多轮复测：表情包找图（修复后抓取）',
  desc: '同一对话连续两轮用 aigengtu 表情包找图 skill（间隔 25s），确认修复后能抓到第二轮的短回复',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);
    var skill = [
      '【技能：表情包找图（aigengtu.com）】',
      '目标：给定一个情感/表达，找到可直接渲染的图片直链 + 对应描述。',
      '流程：1) site:aigengtu.com <情感关键词> 表情包 搜索定位条目；2) 从结果里筛出条目页 https://aigengtu.com/meme/<编号>；3) 打开条目页提取图片直链 https://img.aigengtu.com/meme/<编号>.<webp|jpg|png> 与台词/大肥鱼说/画面细节；4) 用 Markdown 输出 ![](图片直链) 并列出三个字段。必须真实搜索打开，不要编造。',
      '',
      '现在请用这个流程，帮我找一张表达「开心」的表情包。'
    ].join('\n');
    out.turn1_prompt_preview = skill.slice(0, 220);
    out.turn1 = await K.sendText(skill);
    if (out.turn1 && out.turn1.rateLimited) { out.aborted = 'rate-limited'; out.after = K.statePath(); return out; }
    await K.sleep(25000);
    var p2 = '再用同一套流程，帮我找一张表达「摸鱼」的表情包，同样给出图片直链 + 台词/大肥鱼说/画面细节。';
    out.turn2_prompt_preview = p2;
    out.turn2 = await K.sendText(p2);
    out.after = K.statePath();
    return out;
  }
});
