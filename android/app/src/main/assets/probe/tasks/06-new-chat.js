ProbeKit.register({
  id: 'new_chat',
  title: '新建对话（v2 算法实测）',
  desc: '用 v2 候选规则点击「开启新对话」，校验是否真的落到不含 sid 的新对话页；失败会记录每一步的落地 sid',
  async run() {
    var K = ProbeKit;
    var before = K.statePath();
    var r = await K.newChatSmart({ maxTries: 4 });
    r.before = before;
    r.after = K.statePath();
    // 新建后诊断：是否落在某个会话（比如 Called 到同名旧会话）
    r.sidebarAfter = { candidateVisible: K.sidebarInfo().candidateVisible, exactXinDuiHua: K.sidebarInfo().exactXinDuiHua.slice(0, 4) };
    return r;
  }
});
