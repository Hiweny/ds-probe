ProbeKit.register({
  id: 'history_raw',
  title: '读取历史接口原始结构',
  desc: '同源请求 /api/v0/chat/history_messages（GET/POST 多种写法），记录结构、错误码与 accumulated_token_usage',
  async run() {
    var K = ProbeKit;
    var sid = K.sid();
    if (!sid) return { error: 'NO_SID', hint: '当前不在会话页（先跑 send_one）' };
    var out = { sid: sid, responses: {} };

    function summarize(r) {
      var o = { status: r.status, ok: r.ok, len: r.len, error: r.error || '' };
      try {
        var j = JSON.parse(r.text);
        o.topKeys = Object.keys(j);
        o.code = j.code;
        o.msg = String(j.msg == null ? '' : j.msg).slice(0, 160);
        var d = j.data;
        if (d == null) o.dataType = 'null';
        else if (typeof d !== 'object') { o.dataType = typeof d; o.dataPreview = String(d).slice(0, 120); }
        else {
          o.dataKeys = Object.keys(d).slice(0, 20);
          o.dataValTypes = {};
          Object.keys(d).slice(0, 20).forEach(function (k) {
            var v = d[k];
            o.dataValTypes[k] = v == null ? 'null' : (Array.isArray(v) ? ('array:' + v.length) : typeof v);
          });
          if (d.biz_code !== undefined) o.biz_code = d.biz_code;
          if (d.biz_msg !== undefined) o.biz_msg = String(d.biz_msg).slice(0, 160);
        }
        var msgs = K.deepGet(j, 'chat_messages', 6);
        if (msgs.count) {
          o.chatMessagesPath = msgs.path;
          o.chatMessagesCount = Array.isArray(msgs.value) ? msgs.value.length : -1;
          if (Array.isArray(msgs.value) && msgs.value.length) {
            o.msgKeys = Object.keys(msgs.value[0]);
            o.tokens = msgs.value.map(function (m) { return m.accumulated_token_usage; });
          }
        }
        var tok = K.deepGet(j, 'accumulated_token_usage', 6);
        if (tok.count) { o.accTokenPath = tok.path; o.accTokenValue = tok.value; o.accTokenCount = tok.count; }
        o.snippet = String(r.text || '').slice(0, 600);
      } catch (e) {
        o.parseError = String(e && e.message || e);
        o.snippet = String(r.text || '').slice(0, 600);
      }
      return o;
    }

    var tok = K.authToken();
    out.localStorageKeys = K.lsSummary();
    out.authTokenFound = !!tok;
    var AH = tok ? { 'Authorization': 'Bearer ' + tok } : {};

    var q = '/api/v0/chat/history_messages?chat_session_id=' + encodeURIComponent(sid);
    var tries = [
      { name: 'GET query', url: q },
      { name: 'POST json', url: '/api/v0/chat/history_messages', opts: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_session_id: sid }) } },
      { name: 'POST json count', url: '/api/v0/chat/history_messages', opts: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_session_id: sid, count: 50 }) } },
      { name: 'GET query count/offset', url: q + '&count=50&offset=0' },
      { name: 'GET query + auth', url: q, opts: { headers: AH } },
      { name: 'POST json + auth', url: '/api/v0/chat/history_messages', opts: { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, AH), body: JSON.stringify({ chat_session_id: sid }) } }
    ];
    for (var i = 0; i < tries.length; i++) {
      var t = tries[i];
      var r = await K.pageFetch(t.url, t.opts);
      out.responses[t.name] = summarize(r);
    }
    return out;
  }
});
