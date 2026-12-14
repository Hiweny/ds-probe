ProbeKit.register({
  id: 'session_list',
  title: '读取会话列表接口结构',
  desc: '同源请求 /api/v0/chat_session/fetch_page，记录结构、最近会话标题（找标题为「新对话」的旧会话）',
  async run() {
    var K = ProbeKit;
    var out = {};
    function summarize(r) {
      var o = { status: r.status, ok: r.ok, len: r.len, error: r.error || '' };
      try {
        var j = JSON.parse(r.text);
        o.topKeys = Object.keys(j);
        o.code = j.code;
        o.msg = String(j.msg == null ? '' : j.msg).slice(0, 160);
        var d = j.data;
        if (d && typeof d === 'object') {
          o.dataKeys = Object.keys(d).slice(0, 20);
          if (d.biz_code !== undefined) o.biz_code = d.biz_code;
          if (d.biz_msg !== undefined) o.biz_msg = String(d.biz_msg).slice(0, 160);
        } else o.dataType = d == null ? 'null' : typeof d;
        var ss = K.deepGet(j, 'chat_sessions', 7);
        o.sessionsPath = ss.path;
        o.sessionsCount = Array.isArray(ss.value) ? ss.value.length : -1;
        if (Array.isArray(ss.value)) {
          if (ss.value.length) o.sessionKeys = Object.keys(ss.value[0] || {});
          o.samples = ss.value.slice(0, 10).map(function (s) {
            return { id: String(s && s.id || '').slice(0, 36), title: String(s && s.title || '').slice(0, 40), updated_at: s && s.updated_at };
          });
          o.xinDuiHuaHits = ss.value.filter(function (s) { return s && String(s.title || '').trim() === '新对话'; }).length;
        }
        o.snippet = String(r.text || '').slice(0, 500);
      } catch (e) {
        o.parseError = String(e && e.message || e);
        o.snippet = String(r.text || '').slice(0, 500);
      }
      return o;
    }
    var tok = K.authToken();
    out.localStorageKeys = K.lsSummary();
    out.authTokenFound = !!tok;
    var AH = tok ? { 'Authorization': 'Bearer ' + tok } : {};
    var tries = [
      { name: 'POST count/tags/type', url: '/api/v0/chat_session/fetch_page', opts: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count: 30, tags: [], type: null }) } },
      { name: 'POST count/offset', url: '/api/v0/chat_session/fetch_page', opts: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count: 30, offset: 0, tags: [], type: null }) } },
      { name: 'GET count', url: '/api/v0/chat_session/fetch_page?count=30' },
      { name: 'POST + auth', url: '/api/v0/chat_session/fetch_page', opts: { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, AH), body: JSON.stringify({ count: 30, tags: [], type: null }) } }
    ];
    out.responses = {};
    for (var i = 0; i < tries.length; i++) {
      var t = tries[i];
      var r = await K.pageFetch(t.url, t.opts);
      out.responses[t.name] = summarize(r);
    }
    out.trace = K.apiTrace().slice(-12);
    return out;
  }
});
