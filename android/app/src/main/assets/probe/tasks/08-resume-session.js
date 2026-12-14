ProbeKit.register({
  id: 'resume_session',
  title: '切回旧会话并续聊（验证会话绑定可行性）',
  desc: '从侧栏点回第一条会话，校验 URL sid 变化；再发一条消息，看 completion 请求体 chat_session_id 是否就是该 sid',
  async run() {
    var K = ProbeKit;
    var out = { before: K.statePath(), firstSid: K.memo.firstSid || '', firstTitle: K.memo.firstTitle || '' };
    // 1) 打开侧栏
    var tg = await K.toggleSidebar();
    out.sidebarToggle = tg;
    await K.sleep(300);
    // 2) 找要切回的会话
    var target = null, via = '';
    var anchors = Array.prototype.slice.call(document.querySelectorAll('a[href*="/a/chat/s/"]'));
    for (var i = 0; i < anchors.length; i++) {
      var href = anchors[i].getAttribute('href') || '';
      if (K.memo.firstSid && href.indexOf(K.memo.firstSid) >= 0) { target = anchors[i]; via = 'anchor-sid'; break; }
    }
    if (!target && anchors.length) { target = anchors[0]; via = 'anchor-first'; }
    if (!target) {
      // 按标题文本在侧栏根容器里找
      var root = K.sidebarRoot();
      var title = (K.memo.firstTitle || '').replace(/\s*-\s*DeepSeek\s*$/i, '').trim();
      out.wantTitle = title;
      if (root && title) {
        var els = root.querySelectorAll('div, span, a, li, button');
        var best = null;
        for (var j = 0; j < els.length; j++) {
          var el = els[j];
          if (el.children && el.children.length > 1) continue;
          var t = K.textOf(el);
          if (!t) continue;
          if (t === title || t.indexOf(title) >= 0 || title.indexOf(t) >= 0) {
            var d = K.describe(el);
            if (d.rect && d.rect.w > 0 && d.rect.h > 0) { best = el; break; }
          }
        }
        if (best) { target = best; via = 'title-text'; }
      }
    }
    if (!target) return Object.assign(out, { error: 'NO_SESSION_ROW', sidebarInfo: K.sidebarInfo() });

    out.target = K.describe(target);
    out.via = via;
    try { target.click(); } catch (e) {}
    var changed = await K.waitFor(function () { return K.sid() && K.sid() !== out.before.sid; }, 5000, 150);
    await K.sleep(800);
    out.afterClick = K.statePath();
    out.sidChanged = !!changed;
    if (!changed) return out;

    // 3) 在切回的会话里发一条消息，看请求体里的 chat_session_id
    var beforeSendSid = K.sid();
    var send = await K.sendText('继续会话测试：只回复 ok');
    out.send = send;
    out.afterSend = K.statePath();
    out.sidStayedSame = K.sid() === beforeSendSid;
    return out;
  }
});
