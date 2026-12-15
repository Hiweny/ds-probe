ProbeKit.register({
  id: 'net_verify_round2',
  title: '联网语法补测（open/find/行号/OR/日期）',
  desc: '新建对话+开启思考/联网：重点验证上一轮没测全的 open 行号/loc/num_lines、find 行号上下文、括号 OR、before:、site+filetype 组合、引号+排除词；两轮间隔 25s 防限流',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);

    var p1 = [
      '上一轮已经实测过 site: / filetype: / intitle: / inurl: / "精确短语" / -排除词 / after: 这些语法基本可用。这次请你实际联网验证下面这些细节（都必须真实检索/打开页面，不要只凭印象）：',
      '1) 打开 https://github.com/deepseek-ai/DeepSeek-V3 的 README 后，在已打开页面里按关键词 find "671B"，告诉我匹配到所在行号/上下文；',
      '2) 能不能只读取某个行范围（比如 loc=10, num_lines=15 这种按行读取），如果可以，请读出 README 中间某一段行号区间的原文；如果做不到就如实说；',
      '3) 括号 + OR：查询 (site:github.com OR site:arxiv.org) DeepSeek-V3 671B，看结果是否同时覆盖 github 和 arxiv；',
      '4) 日期过滤 before:2024-12-01 DeepSeek-V3 是否真的只返回 2024-12-01 之前的内容；',
      '5) 组合语法 site:github.com filetype:pdf DeepSeek_V3 能否把结果收窄到 GitHub 上的 PDF；',
      '6) 精确短语 + 排除词 "DeepSeek-V3" -Qwen 相对单独 "DeepSeek-V3" 是否真的减少 Qwen 相关内容。',
      '',
      '最后用表格汇报：验证项 | 实际查询串/操作 | 是否生效 | 观察到的事实（关键原文/行号/链接）。不确定或失败的如实说明，不要编造。不要输出任何工具名或标记。'
    ].join('\n');
    out.turn1_prompt_preview = p1.slice(0, 260);
    out.turn1 = await K.sendText(p1);
    await K.sleep(25000);

    var p2 = '再换一个页面验证 open 后的阅读能力：请打开 https://github.com/deepseek-ai/DeepSeek-V3/blob/main/README.md 或该仓库主页，告诉我「Model Downloads」一节里列出的模型名称和参数量；并说明你是搜索定位到它的、还是直接打开链接读到的，以及在页面里是否真的能按关键词查找（find）到它。';
    out.turn2_prompt_preview = p2.slice(0, 220);
    out.turn2 = await K.sendText(p2);
    out.after = K.statePath();
    return out;
  }
});
