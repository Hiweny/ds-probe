ProbeKit.register({
  id: 'env',
  title: '环境探测',
  desc: '视口 / URL / sessionId / 登录态 / 输入框 / 新建按钮候选(v2) / 被排除项 / 侧栏与顶部控件',
  async run() {
    var K = ProbeKit;
    var out = {
      viewport: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 },
      state: K.statePath(),
      loggedIn: K.loggedIn(),
      input: K.describe(K.findInput()),
      newChatCandidates: K.newChatCandidates(),
      newChatRejected: K.newChatDiag().rejected,
      sidebar: K.sidebarInfo()
    };
    K.memo.firstTitle = document.title;
    return out;
  }
});
