ProbeKit.register({
  id: 'open_old',
  title: '点开侧栏旧会话',
  desc: '点击侧栏里另一条历史会话，记录 URL/sessionId 变化与耗时（不改内容）',
  async run() {
    var K = ProbeKit;
    var cur = K.sid();
    var links = Array.prototype.slice.call(document.querySelectorAll('a[href*="/a/chat/s/"]'));
    var cand = null;
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      if (href.indexOf(cur) === -1) { cand = links[i]; break; }
    }
    if (!cand) return { error: 'NO_OTHER_LINK', linkCount: links.length };
    var before = { path: location.pathname, sid: cur };
    var t0 = Date.now();
    try { cand.click(); } catch (e) {}
    var changed = await K.waitFor(function () { return K.sid() && K.sid() !== cur; }, 6000, 150);
    await K.sleep(900);
    return {
      before: before, clickedHref: cand.getAttribute('href'),
      after: { path: location.pathname, sid: K.sid() },
      changed: !!changed, ms: Date.now() - t0
    };
  }
});
