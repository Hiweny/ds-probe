ProbeKit.register({
  id: 'env',
  title: '环境探测',
  desc: '当前 URL / sessionId / 登录态 / 输入框 / 新建按钮候选 / 侧栏会话项结构',
  async run() {
    var K = ProbeKit;
    var input = K.findInput();
    var links = document.querySelectorAll('a[href*="/a/chat/s/"]');
    var samples = [];
    for (var i = 0; i < Math.min(3, links.length); i++) {
      samples.push({ href: links[i].getAttribute('href'), outer: (links[i].outerHTML || '').slice(0, 260) });
    }
    // 标题为「新对话」的元素（确认旧会话同名标题会不会干扰按钮定位）
    var untitled = [];
    var all = document.querySelectorAll('div, a, span, button');
    for (var j = 0; j < all.length && untitled.length < 5; j++) {
      var el = all[j];
      if (el.children && el.children.length > 2) continue;
      if (K.textOf(el) === '新对话') untitled.push(K.describe(el));
    }
    return {
      url: location.href, path: location.pathname, sid: K.sid(), loggedIn: K.loggedIn(),
      input: input ? K.describe(input) : null,
      newChatCandidates: K.newChatCandidates().slice(0, 8),
      sessionAnchors: links.length,
      sessionAnchorSamples: samples,
      untitledTitleHits: untitled
    };
  }
});
