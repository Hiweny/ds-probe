ProbeKit.register({
  id: 'sidebar_dom',
  title: '侧栏 / 会话列表 DOM 探测',
  desc: '尝试打开侧栏（点顶部菜单控件），对比前后「开启新对话」可见性，并记录会话行结构',
  async run() {
    var K = ProbeKit;
    var out = { before: K.sidebarInfo(), stateBefore: K.statePath() };
    var tg = await K.toggleSidebar();
    out.toggle = tg;
    await K.sleep(400);
    out.after = K.sidebarInfo();
    out.newChatCandidatesAfter = K.newChatCandidates();
    out.stateAfter = K.statePath();
    // 会话行候选：侧栏根容器里可见、短文本的元素
    try {
      var root = K.sidebarRoot();
      var rows = [];
      if (root) {
        var els = root.querySelectorAll('a, div, span, li, button');
        for (var i = 0; i < els.length && rows.length < 16; i++) {
          var el = els[i];
          if (el.children && el.children.length > 2) continue;
          var t = K.textOf(el);
          if (!t || t.length < 1 || t.length > 30) continue;
          var d = K.describe(el);
          if (!d.rect || d.rect.w <= 0 || d.rect.h <= 0) continue;
          rows.push(d);
        }
        out.sidebarRoot = K.describe(root);
      }
      out.rowsSample = rows;
    } catch (e) { out.rowsError = String(e && e.message || e); }
    return out;
  }
});
