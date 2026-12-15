ProbeKit.register({
  id: 'search_syntax_verify',
  title: '验证官网联网检索语法',
  desc: '新建对话并开启深度思考+联网，把联网能力细节发给 DeepSeek，让它逐项用 site/filetype/intitle/inurl/引号/排除词/after/OR 真实检索并汇报；再追问 open/find 能否精确定位',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(1800);
    out.modes = await K.ensureModes(true, true);

    var p1 = [
      '下面是一段关于你（DeepSeek 官网会话）内置联网能力的研究总结。请你不要只凭已有知识回答，而是实际发起真实搜索来逐项验证，尤其是检索语法是否真实可用：',
      '',
      '【一】检索语法：site:域名 / filetype:类型 / intitle:词 / inurl:词 / "精确短语" / -排除词 / 空格表示AND / after: before: / 括号+OR，语法可叠加。',
      '【二】触发是意图驱动的，按需触发；循环是 search → 评估 → open → 评估 → find → 评估 → 结束（信息充足或边际收益递减就停），没有固定次数。',
      '【三】搜索结果每个条目只给标题/URL/日期/摘要片段；摘要不是完整正文，要全文必须 open 打开页面；打开后返回带行号的文本流；find 只能在已经打开过的页面文本里按关键词定位。',
      '',
      '请你实际做以下验证，能用语法的地方必须用上，并尽量打开结果页核对：',
      '1) site:github.com deepseek-ai DeepSeek-V3',
      '2) filetype:pdf DeepSeek V3 technical report',
      '3) intitle:DeepSeek-V3 github',
      '4) inurl:api-docs deepseek',
      '5) "DeepSeek-V3" "671B"',
      '6) site:github.com deepseek-ai DeepSeek-V3 -issues',
      '7) after:2025-12-01 DeepSeek release news',
      '8) site:aigengtu.com 委屈 表情包',
      '',
      '最后用表格汇报，逐行写：语法 | 你实际使用的查询串 | 是否生效/结果质量 | 依据（你打开或看到的关键内容）。如果某个语法没生效、被忽略或行为与总结不符，如实说明。回答直接给结果，不要输出任何工具名或特殊标记。'
    ].join('\n');
    out.turn1_prompt_preview = p1.slice(0, 200);
    out.turn1 = await K.sendText(p1);
    await K.sleep(5000);

    var p2 = '再补充验证两点：1) 请对上一步某个真实结果页（比如 GitHub 仓库页或 aigengtu 的条目页）打开后，在已打开的页面文本里按一个关键词精确查找（find），告诉我匹配到的行号或上下文；2) 能不能只读取某个行范围（例如从第10行起读15行）？请实际试一次并如实记录结果；如果做不到或其实没有这个能力，也直接说明。';
    out.turn2_prompt_preview = p2.slice(0, 200);
    out.turn2 = await K.sendText(p2);
    out.after = K.statePath();
    return out;
  }
});
