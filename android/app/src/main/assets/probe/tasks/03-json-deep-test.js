ProbeKit.register({
  id: 'json_deep_test',
  title: 'JSON 接口深度测试（find / 行范围读取）',
  desc: '打开栗次元与 LoliAPI 的 JSON 接口，验证 find 关键词与 loc/num_lines 在 JSON 文本上的表现',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);
    var p = [
      '请实际联网打开下面两个 JSON 接口（直接打开 URL 即可读取返回内容），验证 DeepSeek 内置联网工具对纯 JSON 文本的处理能力，不要凭记忆：',
      'A. https://t.alcy.cc/json?moe=3',
      'B. https://www.loliapi.com/acg/pe/?type=json',
      '对每个接口分别测试并报告：',
      '1) 直接打开后能否看到完整原始 JSON（键名、data 数组、links 数组、url/width/height 等字段），摘录实际返回结构；',
      '2) 在该 JSON 内容里 find "link" 或 "url" 是否支持，支持的话返回的是什么格式（行号？上下文？内容片段？）；',
      '3) 尝试 loc / num_lines 按行读取某一段（例如 loc=1, num_lines=15）是否支持、能不能只读一部分；',
      '4) 最后给出这两个接口里图片直链所在字段路径。',
      '',
      '按「接口 | 能否直接读 JSON | find 是否支持及返回格式 | 按行读取是否支持 | 直链字段路径」汇报。失败项如实说明。不要输出任何工具名或内部标记。'
    ].join('\n');
    out.turn1_prompt_preview = p.slice(0, 220);
    out.turn1 = await K.sendText(p);
    out.after = K.statePath();
    return out;
  }
});
