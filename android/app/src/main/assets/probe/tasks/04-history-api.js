ProbeKit.register({
  id: 'history_api',
  title: '读取历史接口结构',
  desc: '同源请求 /api/v0/chat/history_messages，取字段名与 accumulated_token_usage（不保留正文）',
  async run() {
    var K = ProbeKit;
    var sid = K.sid();
    if (!sid) return { error: 'NO_SID', hint: '当前不在某个会话里（先发送一条消息）' };
    var out = { sid: sid };
    var r = await K.pageFetch('/api/v0/chat/history_messages?chat_session_id=' + encodeURIComponent(sid));
    out.get = { status: r.status, ok: r.ok, len: r.len, error: r.error || '' };
    if (!r.ok) {
      var r2 = await K.pageFetch('/api/v0/chat/history_messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_session_id: sid })
      });
      out.post = { status: r2.status, ok: r2.ok, len: r2.len, error: r2.error || '' };
      if (r2.ok) r = r2;
    }
    try {
      var j = JSON.parse(r.text);
      out.topKeys = Object.keys(j);
      var d = j.data || {};
      out.dataKeys = d && typeof d === 'object' ? Object.keys(d) : [];
      var arr = d.chat_messages || (d.biz_data && d.biz_data.chat_messages) || null;
      out.count = Array.isArray(arr) ? arr.length : -1;
      if (Array.isArray(arr) && arr.length) {
        out.msgKeys = Object.keys(arr[0]);
        out.tokens = arr.map(function (m) { return m.accumulated_token_usage; });
        out.lastTokens = arr[arr.length - 1].accumulated_token_usage;
      }
    } catch (e) {
      out.parseError = String(e && e.message || e);
      out.snippet = String(r.text || '').slice(0, 300);
    }
    return out;
  }
});
