ProbeKit.register({
  id: 'new_chat',
  title: '新建对话',
  desc: '点击「新建对话」，记录点击前后 pathname / sessionId 变化与耗时',
  async run() {
    var K = ProbeKit;
    var before = { path: location.pathname, sid: K.sid(), url: location.href };
    var t0 = Date.now();
    var hit = K.clickNewChat();
    var changed = await K.waitFor(function () {
      return location.pathname !== before.path || (K.sid() && K.sid() !== before.sid);
    }, 4000, 150);
    if (changed) changed = Date.now() - t0;
    await K.sleep(400);
    return {
      before: before, hit: hit, changed: !!changed, changedMs: changed || 0,
      after: { path: location.pathname, sid: K.sid(), url: location.href }
    };
  }
});
