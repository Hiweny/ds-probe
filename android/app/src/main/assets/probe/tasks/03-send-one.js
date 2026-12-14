ProbeKit.register({
  id: 'send_one',
  title: '发送一条短消息',
  desc: '发送「你好，请只回复 ok」，记录 URL/sessionId、耗时、请求与结束标记',
  async run() {
    var K = ProbeKit;
    var beforeSid = K.sid();
    var r = await K.sendText('你好，请只回复 ok');
    return Object.assign({ beforeSid: beforeSid, path: location.pathname }, r || {});
  }
});
