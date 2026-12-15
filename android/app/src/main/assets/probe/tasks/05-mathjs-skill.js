ProbeKit.register({
  id: 'mathjs_skill',
  title: 'Skill 探索：MathJS URL 计算服务',
  desc: '新建对话+开启思考/联网：给 MathJS 计算服务 skill，让它实际打开 api.mathjs.org 的 expr URL 计算两个表达式并报告返回值',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);

    var p = [
      '【技能：数学计算服务 MathJS】',
      '当遇到容易算错的精确运算时，可以访问：https://api.mathjs.org/v4/?expr=<URL编码后的表达式> （GET 返回纯文本结果；示例 https://api.mathjs.org/v4/?expr=2%2B2 返回 4）。',
      '要求：必须实际访问这个 URL 读取返回值，不要只自己心算。',
      '',
      '请用这个服务完成：',
      '1) 计算 (123456789 * 987654321) / 37 的精确值；写出你访问的 expr URL 和返回文本；',
      '2) 计算 sqrt(2)*sin(pi/7)+log(1000)/ln(e^5) 的结果；写出 expr URL 和返回文本；',
      '3) 说明这个 URL 服务是否真的能读到返回结果（返回了什么内容）。'
    ].join('\n');
    out.prompt_preview = p.slice(0, 260);
    out.turn1 = await K.sendText(p);
    out.after = K.statePath();
    return out;
  }
});
