ProbeKit.register({
  id: 'send_one',
  title: '发送一条短消息',
  desc: '发送「你好，请只回复 ok」，记录 /api/v0/chat/completion 请求体关键字段、回复与 sid',
  async run() {
    var K = ProbeKit;
    var beforeSid = K.sid();
    var r = await K.sendText('你好，请只回复 ok');
    var sid = K.sid();
    if (sid) { K.memo.firstSid = sid; K.memo.firstTitle = document.title; }
    return { beforeSid: beforeSid, path: K.pathname(), send: r, sid: sid, pageTitle: document.title };
  }
});
