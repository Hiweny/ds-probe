ProbeKit.register({
  id: 'send_again',
  title: '再发一条（看 token 增长）',
  desc: '同一会话再发一条短消息，之后重读历史接口的 accumulated_token_usage',
  async run() {
    var K = ProbeKit;
    var r = await K.sendText('再说一遍：ok');
    var out = { send: r };
    try {
      var sid = K.sid();
      var h = await K.pageFetch('/api/v0/chat/history_messages?chat_session_id=' + encodeURIComponent(sid));
      if (!h.ok) {
        h = await K.pageFetch('/api/v0/chat/history_messages', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_session_id: sid })
        });
      }
      var j = JSON.parse(h.text);
      var d = j.data || {};
      var arr = d.chat_messages || (d.biz_data && d.biz_data.chat_messages) || [];
      out.tokens = Array.isArray(arr) ? arr.map(function (m) { return m.accumulated_token_usage; }) : null;
      out.count = Array.isArray(arr) ? arr.length : -1;
    } catch (e) { out.historyError = String(e && e.message || e); }
    return out;
  }
});
