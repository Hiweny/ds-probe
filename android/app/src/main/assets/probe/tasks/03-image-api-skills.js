ProbeKit.register({
  id: 'image_api_skills',
  title: 'Skill 探索：图片 JSON 接口（栗次元 / LoliAPI）',
  desc: '新建对话+开启思考/联网：给 DeepSeek 栗次元 t.alcy.cc/json 与 LoliAPI ?type=json 的 URL 接口文档，让它实际读取 JSON 字段给出图片直链并渲染',
  async run() {
    var K = ProbeKit;
    var out = {};
    out.newChat = await K.newChatSmart({ maxTries: 4 });
    await K.sleep(2000);
    out.modes = await K.ensureModes(true, true);

    var p = [
      '【技能：图片直链 JSON 接口】',
      '当用户想要随机动漫壁纸/表情包/头像时，可以直接访问下面的 JSON 接口拿到稳定图片直链（不要编造链接）：',
      '1) 栗次元：模板 https://t.alcy.cc/json?分类（单条）；多条：https://t.alcy.cc/json?分类=数量（如 https://t.alcy.cc/json?moe=2）；指定宽度：追加 &w=宽度（如 https://t.alcy.cc/json?moe=2&w=480）。返回 JSON 的 data.link 是图片直链。可用分类：moe=萌系横版、moemp=萌系竖版、mp=手机竖版、pc=桌面横版、miku=初音横版、tx=方形头像、fj=风景、ys=原神横版、ysmp=原神竖版。',
      '2) LoliAPI：https://www.loliapi.com/acg/?type=json（自适应）；横屏 https://www.loliapi.com/acg/pc/?type=json；竖屏 https://www.loliapi.com/acg/pe/?type=json；头像 https://www.loliapi.com/acg/pp/?type=json。返回 JSON 字段 url / width / height / ratio。',
      '使用方式：直接打开这些 URL 读取返回的 JSON 文本，从中取图片直链，不要自己拼图片地址。',
      '',
      '请实际访问接口并完成：',
      'a) 用栗次元读取 https://t.alcy.cc/json?moe=2 的 JSON，给出 2 条 data.link，并用 Markdown 图片语法展示其中一张；',
      'b) 用 LoliAPI 读取 https://www.loliapi.com/acg/pe/?type=json 的 JSON，给出 url 和 width/height；',
      'c) 说明这两个接口返回的 JSON 你是否真的读到了（字段结构是什么），如果打不开或格式不对请如实说明。'
    ].join('\n');
    out.prompt_preview = p.slice(0, 260);
    out.turn1 = await K.sendText(p);
    out.after = K.statePath();
    return out;
  }
});
