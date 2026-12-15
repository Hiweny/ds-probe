ProbeKit.register({
  id: 'pdf_deep_test',
  title: 'PDF 深度读取测试（分页标记 / find / 行范围）',
  desc: '打开 arXiv PDF，验证是否支持 ===== Page N ===== 分页标记、PDF 内 find、loc/num_lines 按页读取',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);
    var p = [
      '请实际联网验证打开 PDF 文档后的阅读能力（不要凭记忆，必须真实打开 PDF 并摘录你实际看到的格式）：',
      '1) 打开 https://arxiv.org/pdf/2412.19437 （DeepSeek-V3 论文 PDF）。报告返回内容里是否有分页标记（例如 ===== Page 1 ===== 之类），实际看到的分页格式长什么样、大约有多少页/多长；',
      '2) 在这份 PDF 里按关键词 find "671B"（或 "DeepSeek-V3"），报告是否支持 PDF 文本查找、是否给出行号/页码/上下文原文；',
      '3) 尝试用 loc / num_lines 指定行范围只读取其中一小段（例如 loc=100, num_lines=20），报告是否支持、读到的是文本还是乱码；',
      '4) 如果 arXiv 打不开，换 https://github.com/deepseek-ai/DeepSeek-V3 或其他公开 PDF 重试并说明换了哪个。',
      '',
      '最后按项汇报：验证项 | 是否成功 | 实际返回格式/原文片段。失败就如实写失败原因。不要输出任何工具名或标记。'
    ].join('\n');
    out.turn1_prompt_preview = p.slice(0, 220);
    out.turn1 = await K.sendText(p);
    out.after = K.statePath();
    return out;
  }
});
