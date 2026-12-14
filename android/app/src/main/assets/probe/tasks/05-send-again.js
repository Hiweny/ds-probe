ProbeKit.register({
  id: 'send_again',
  title: '再发一条（验证同会话续聊 + token 增长）',
  desc: '同一会话再发一条短消息，记录 completion 请求体是否带当前 sid、历史接口 token 是否增长',
  async run() {
    var K = ProbeKit;
    var sidBefore = K.sid();
    var r = await K.sendText('再说一遍：ok');
    var out = { sidBefore: sidBefore, sidAfter: K.sid(), send: r };

    try {
      var _tk = K.authToken();
      var h = await K.pageFetch('/api/v0/chat/history_messages?chat_session_id=' + encodeURIComponent(K.sid()), _tk ? { headers: { 'Authorization': 'Bearer ' + _tk } } : undefined);
      var j = JSON.parse(h.text);
      var msgs = K.deepGet(j, 'chat_messages', 6);
      out.historyStatus = h.status;
      out.tokens = Array.isArray(msgs.value) ? msgs.value.map(function (m) { return m.accumulated_token_usage; }) : null;
      out.count = Array.isArray(msgs.value) ? msgs.value.length : -1;
      var tok = K.deepGet(j, 'accumulated_token_usage', 6);
      out.accTokenCount = tok.count;
    } catch (e) { out.historyError = String(e && e.message || e); }
    out.trace = K.apiTrace().slice(-10);
    return out;
  }
});
