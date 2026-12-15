/*! Probe Kit runner (injected into target page) · v1.1.0 */
(function () {
  if (window.ProbeKit && window.ProbeKit.__probe) return;
  var K = { __probe: true, version: '1.4.4', tasks: [], memo: {}, running: false };
  window.ProbeKit = K;

  function log(s) { try { console.log('[PROBE] ' + s); } catch (e) {} }
  function emit(o) { try { if (window.ProbePage && window.ProbePage.onEvent) window.ProbePage.onEvent(JSON.stringify(o)); } catch (e) {} }
  K.log = log;
  K.emit = emit;
  K.register = function (t) { if (t && t.id && typeof t.run === 'function') K.tasks.push(t); };

  /* ---------- 基础工具 ---------- */
  K.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  K.waitFor = function (fn, timeoutMs, intervalMs) {
    var t0 = Date.now(), iv = intervalMs || 120;
    return new Promise(function (resolve) {
      (function loop() {
        var v = false;
        try { v = fn(); } catch (e) {}
        if (v) return resolve(v);
        if (Date.now() - t0 > (timeoutMs || 8000)) return resolve(null);
        setTimeout(loop, iv);
      })();
    });
  };
  K.textOf = function (el) { return ((el && el.textContent) || '').replace(/\s+/g, ' ').trim(); };
  K.pathname = function () { try { return location.pathname; } catch (e) { return ''; } };
  K.sid = function () {
    try { var m = location.pathname.match(/\/a\/chat\/s\/([^\/?#]+)/); return m ? m[1] : ''; } catch (e) { return ''; }
  };
  K.statePath = function () {
    return { path: K.pathname(), sid: K.sid(), url: location.href, title: document.title };
  };
  K.rectOf = function (el) {
    try { var b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }
    catch (e) { return { x: 0, y: 0, w: 0, h: 0 }; }
  };
  K.describe = function (el) {
    if (!el) return null;
    var r = null;
    try { r = K.rectOf(el); } catch (e) {}
    var cls = '';
    try { cls = (typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || '').slice(0, 120); } catch (e) {}
    return {
      tag: el.tagName || '', cls: cls, text: K.textOf(el).slice(0, 40),
      aria: (el.getAttribute && (el.getAttribute('aria-label') || '')) || '',
      title: (el.getAttribute && (el.getAttribute('title') || '')) || '',
      role: (el.getAttribute && (el.getAttribute('role') || '')) || '',
      href: (el.getAttribute && (el.getAttribute('href') || '')) || '',
      rect: r
    };
  };

  /* ---------- DeepSeek 页面 helpers ---------- */
  K.findInput = function () {
    return document.querySelector('textarea#chat-input') ||
      document.querySelector('textarea[placeholder]') ||
      document.querySelector('textarea') ||
      document.querySelector('[contenteditable="true"]') ||
      document.querySelector('[role="textbox"]');
  };
  K.nativeFill = function (el, text) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      var d = Object.getOwnPropertyDescriptor(proto, 'value');
      if (d && d.set) d.set.call(el, text); else el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      el.textContent = text;
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' })); }
      catch (e) { el.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  };
  K.inputScopeButtons = function (inputEl) {
    var scope = inputEl;
    for (var i = 0; i < 10 && scope; i++) {
      scope = scope.parentElement;
      if (!scope || scope === document.body) break;
      var bs = scope.querySelectorAll('button, .ds-button, [role="button"]');
      if (bs.length >= 2) return Array.prototype.slice.call(bs);
    }
    return inputEl ? Array.prototype.slice.call(document.querySelectorAll('button, [role="button"]')) : [];
  };
  K.isBtnDisabled = function (b) {
    var cls = String(b.className || '');
    return b.disabled === true || b.getAttribute('aria-disabled') === 'true' || cls.indexOf('disabled') !== -1;
  };
  K.findSendButton = function (inputEl) {
    var btns = K.inputScopeButtons(inputEl);
    for (var i = 0; i < btns.length; i++) {
      var cls = String(btns[i].className || '');
      if (cls.indexOf('ds-button--primary') !== -1 && (cls.indexOf('filled') !== -1 || cls.indexOf('circle') !== -1)) return btns[i];
    }
    for (var j = 0; j < btns.length; j++) {
      var al = (btns[j].getAttribute('aria-label') || '').toLowerCase();
      if (al.indexOf('send') !== -1 || al.indexOf('发送') !== -1) return btns[j];
    }
    for (var k = 0; k < btns.length; k++) {
      var txt = K.textOf(btns[k]);
      if (txt === '发送' || txt === 'Send') return btns[k];
    }
    return btns.length ? btns[btns.length - 1] : null;
  };
  K.loggedIn = function () {
    try {
      if (location.href.indexOf('sign_in') !== -1 || location.href.indexOf('/login') !== -1) return false;
      return !!K.findInput();
    } catch (e) { return false; }
  };

  /* ================================================================
   * 新建对话按钮候选 v2
   *   · 只认「开启新对话 / 新建对话 / 新建会话 / New chat」等明确文案，
   *     **绝不**把标题恰为「新对话」的旧会话行当成按钮（v1 的误点根因）
   *   · 落在会话行里（含 /a/chat/s/ 链接、data-session、session-item 等）一律排除
   *   · 可见 / 可点 / 靠左上 的候选提权；位于滚动列表内的候选降权
   * ================================================================ */
  function _sigOf(el) {
    try { return (((el.getAttribute && el.getAttribute('aria-label')) || '') + ' ' + ((el.getAttribute && el.getAttribute('title')) || '')).toLowerCase(); }
    catch (e) { return ''; }
  }
  function _inScrollArea(el) {
    try {
      var p = el.parentElement;
      for (var i = 0; i < 10 && p && p !== document.body && p !== document.documentElement; i++, p = p.parentElement) {
        var cs = getComputedStyle(p);
        var oy = cs.overflowY || cs.overflow || '';
        if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return true;
      }
    } catch (e) {}
    return false;
  }
  function _inSessionRow(el) {
    try {
      var p = el;
      for (var i = 0; i < 9 && p && p !== document.body; i++, p = p.parentElement) {
        var tag = (p.tagName || '').toUpperCase();
        var href = (p.getAttribute && p.getAttribute('href')) || '';
        if (href.indexOf('/a/chat/s/') >= 0) return true;
        var any = '';
        try {
          var attrs = p.attributes || [];
          for (var a = 0; a < attrs.length; a++) any += ' ' + attrs[a].name + '=' + attrs[a].value;
        } catch (e) {}
        if (/data-session|session-item|session_id|sessionId/i.test(any)) return true;
        if (tag === 'A' && href) return true;
      }
    } catch (e) {}
    return false;
  }
  var NEW_CHAT_TEXTS = ['开启新对话', '新建对话', '新建会话', 'new chat'];

  K.newChatDiag = function () {
    var cands = [], rejected = [];
    var nodes = document.querySelectorAll('button, a, [role="button"], div, span');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children && el.children.length > 4) continue;
      var t = K.textOf(el);
      if (!t || t.length > 24) continue;
      var tl = t.toLowerCase();
      var sig = _sigOf(el);
      var exact = NEW_CHAT_TEXTS.indexOf(t) >= 0 || NEW_CHAT_TEXTS.indexOf(tl) >= 0;
      var sigHit = sig.indexOf('new chat') >= 0 || sig.indexOf('开启新对话') >= 0 || sig.indexOf('新建对话') >= 0;
      if (!exact && !sigHit) {
        if (t === '新对话' && rejected.length < 12) rejected.push(Object.assign({ reason: 'title-ambiguous' }, K.describe(el)));
        continue;
      }
      var r = K.rectOf(el);
      var visible = r.w > 0 && r.h > 0;
      var isBtn = el.tagName === 'BUTTON' || el.tagName === 'A' || (el.getAttribute && el.getAttribute('role') === 'button');
      if (_inSessionRow(el)) {
        if (rejected.length < 12) rejected.push(Object.assign({ reason: 'in-session-row' }, K.describe(el)));
        continue;
      }
      var inScroll = _inScrollArea(el);
      var leftish = visible && r.x < Math.max(window.innerWidth * 0.45, 260);
      var score = 10;
      if (exact) score += 3;
      if (visible) score += 6;
      if (isBtn) score += 4;
      if (leftish) score += 3;
      if (inScroll) score -= 8;
      if (visible && r.y < 140) score += 2;
      cands.push({ el: el, score: score, exact: exact, visible: visible, isBtn: isBtn, leftish: leftish, inScroll: inScroll, desc: K.describe(el) });
    }
    cands.sort(function (a, b) { return b.score - a.score; });
    return { cands: cands, rejected: rejected };
  };
  K.newChatCandidates = function () {
    return K.newChatDiag().cands.slice(0, 12).map(function (x) {
      return Object.assign({ score: x.score, exact: x.exact, visible: x.visible, isBtn: x.isBtn, leftish: x.leftish, inScroll: x.inScroll }, x.desc);
    });
  };
  K.clickNewChat = function () {
    var c = K.newChatDiag().cands;
    if (!c.length) return { clicked: false, el: null };
    try { c[0].el.click(); return { clicked: true, el: c[0].desc }; }
    catch (e) { return { clicked: false, el: c[0].desc, error: String(e && e.message || e) }; }
  };
  /** 新建对话（v2）：依次尝试候选并校验「真的落到了不含 sid 的新对话页」 */
  K.newChatSmart = async function (opts) {
    var o = opts || {};
    var before = K.statePath();
    if (!before.sid && before.path === '/') {
      return { ok: true, changed: false, alreadyNew: true, via: 'noop', before: before, after: K.statePath() };
    }
    var diag = K.newChatDiag();
    var tried = [];
    var n = Math.min(diag.cands.length, o.maxTries || 4);
    for (var i = 0; i < n; i++) {
      var c = diag.cands[i];
      try { c.el.click(); } catch (e) {}
      var landed = await K.waitFor(function () { return !K.sid(); }, 1500, 120);
      tried.push({ idx: i, score: c.score, el: c.desc, landedNew: !!landed, path: K.pathname(), sid: K.sid() });
      if (landed) {
        await K.sleep(300);
        return { ok: true, changed: true, via: 'click', tried: tried, before: before, after: K.statePath(), diagCount: diag.cands.length };
      }
    }
    return {
      ok: false, changed: false, via: 'none', tried: tried, before: before, after: K.statePath(),
      diagCount: diag.cands.length, cands: K.newChatCandidates().slice(0, 6), rejected: diag.rejected.slice(0, 6)
    };
  };

  /* ---------- 页面鉴权 token（仅本地使用，不写入探测结果） / localStorage 摘要 ---------- */
  K.lsSummary = function () {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length && out.length < 30; i++) {
        var k = localStorage.key(i);
        var v = '';
        try { v = localStorage.getItem(k) || ''; } catch (e) {}
        out.push({ k: String(k).slice(0, 60), len: v.length, head: v.charAt(0) });
      }
    } catch (e) {}
    return out;
  };
  K.authToken = function () {
    try {
      var names = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || '';
        if (/token/i.test(k)) names.push(k);
      }
      // 优先 userToken
      names.sort(function (a, b) { return (a.toLowerCase() === 'usertoken' ? -1 : 0) - (b.toLowerCase() === 'usertoken' ? -1 : 0); });
      for (var n = 0; n < names.length; n++) {
        var raw = localStorage.getItem(names[n]);
        if (!raw) continue;
        var t = raw;
        for (var d = 0; d < 5 && typeof t === 'string'; d++) {
          var s = t.trim();
          if (!s) break;
          if (s.charAt(0) === '{' || s.charAt(0) === '"') {
            try { var o = JSON.parse(s); t = (o && typeof o === 'object') ? (o.value !== undefined ? o.value : (o.token !== undefined ? o.token : (o.access_token || ''))) : o; }
            catch (e) { break; }
          } else { t = s; break; }
        }
        if (typeof t === 'string' && t.length > 16 && !/[{}\"\s]/.test(t)) return t;
      }
    } catch (e) {}
    return '';
  };

  /* ---------- 侧栏 / 顶部控件 DOM 信息 ---------- */
  K.sidebarInfo = function () {
    var out = {
      anchors: 0, anchorSamples: [], exactXinDuiHua: [], topControls: [],
      newChatAncestors: [], candidateVisible: 0
    };
    try {
      var as = document.querySelectorAll('a[href]');
      out.anchors = as.length;
      var samples = [];
      for (var i = 0; i < as.length && samples.length < 8; i++) {
        var h = as[i].getAttribute('href') || '';
        if (h.indexOf('/a/chat/s/') >= 0 || h === '/' || h.indexOf('/chat') >= 0) samples.push(K.describe(as[i]));
      }
      out.anchorSamples = samples;

      var nodes = document.querySelectorAll('div, span, a, button, p');
      for (var j = 0; j < nodes.length && out.exactXinDuiHua.length < 12; j++) {
        var el = nodes[j];
        if (el.children && el.children.length) continue;
        if (K.textOf(el) === '新对话') out.exactXinDuiHua.push(K.describe(el));
      }

      var btns = document.querySelectorAll('button, [role="button"], .ds-button, [class*="ds-button"]');
      for (var k = 0; k < btns.length && out.topControls.length < 16; k++) {
        var b = btns[k], r = K.rectOf(b);
        if (r.w <= 0 || r.h <= 0) continue;
        if (r.y < 160 && r.x < Math.max(window.innerWidth * 0.5, 300)) out.topControls.push(K.describe(b));
      }

      var diag = K.newChatDiag();
      out.candidateVisible = diag.cands.filter(function (c) { return c.visible; }).length;
      if (diag.cands.length) {
        var p = diag.cands[0].el, chain = [];
        for (var d = 0; d < 6 && p && p !== document.body; d++, p = p.parentElement) chain.push(K.describe(p));
        out.newChatAncestors = chain;
      }
    } catch (e) { out.error = String(e && e.message || e); }
    return out;
  };
  /** 找到侧栏根容器（包含「开启新对话」按钮与历史会话列表的那一块） */
  K.sidebarRoot = function () {
    try {
      var diag = K.newChatDiag();
      var start = diag.cands.length ? diag.cands[0].el : null;
      if (!start) return null;
      var p = start;
      for (var i = 0; i < 8 && p && p !== document.body; i++, p = p.parentElement) {
        var txt = K.textOf(p);
        var r = K.rectOf(p);
        if ((txt.length > 24 || r.h > 180) && p.parentElement !== document.body) return p;
      }
      return start.parentElement;
    } catch (e) { return null; }
  };
  /** 打开侧栏（如果「开启新对话」当前不可见，尝试点顶部控件里的菜单按钮） */
  K.toggleSidebar = async function () {
    var diag = K.newChatDiag();
    var visible = diag.cands.some(function (c) { return c.visible; });
    if (visible) return { alreadyVisible: true };
    var ctl = (K.sidebarInfo().topControls || []).filter(function (c) {
      var s = ((c.aria || '') + ' ' + (c.title || '') + ' ' + (c.cls || '')).toLowerCase();
      return /menu|sidebar|侧栏|导航|菜单|展开|open|toggle/.test(s) || true;
    });
    // 取第一个「可见、小方块」按钮（汉堡通常在左上角）
    var pick = null;
    for (var i = 0; i < ctl.length; i++) {
      var rr = ctl[i].rect || {};
      if (rr.x >= 0 && rr.w > 0 && rr.w <= 60 && rr.h > 0 && rr.h <= 60) { pick = ctl[i]; break; }
    }
    if (!pick) return { alreadyVisible: false, clicked: null, reason: 'NO_TOP_CONTROL', topControls: ctl };
    var els = document.querySelectorAll('button, [role="button"], .ds-button, [class*="ds-button"], a');
    var target = null;
    for (var j = 0; j < els.length; j++) {
      var d = K.describe(els[j]);
      if (d.tag === pick.tag && d.cls === pick.cls && d.rect && pick.rect && d.rect.x === pick.rect.x && d.rect.y === pick.rect.y) { target = els[j]; break; }
    }
    if (!target) return { alreadyVisible: false, clicked: pick, reason: 'NOT_FOUND_FOR_CLICK' };
    try { target.click(); } catch (e) {}
    await K.sleep(700);
    var visAfter = K.newChatDiag().cands.some(function (c) { return c.visible; });
    if (!visAfter) {
      // 可能它本来就是开着的（点了反而关上），再点一次恢复
      try { target.click(); } catch (e) {}
      await K.sleep(700);
      visAfter = K.newChatDiag().cands.some(function (c) { return c.visible; });
    }
    return { alreadyVisible: false, clicked: pick, visibleAfter: visAfter };
  };

  /* ---------- XHR hook：捕获 API 调用轨迹 + /api/v0/chat/completion ---------- */
  var reply = null;
  var calls = [];
  function noteCall(m, u, body) {
    try {
      var item = { m: String(m || '').toUpperCase(), u: String(u || '').slice(0, 120), at: Date.now() };
      if (body && typeof body === 'string' && body.length && body.charAt(0) === '{') {
        try { var j = JSON.parse(body); item.bodyKeys = Object.keys(j).slice(0, 14); } catch (e) {}
      }
      calls.push(item);
      if (calls.length > 40) calls.shift();
    } catch (e) {}
  }
  (function () {
    try {
      var O = XMLHttpRequest.prototype.open, S = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (m, u) {
        try { this.__probeUrl = String(u); this.__probeMethod = m; } catch (e) {}
        return O.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function (body) {
        try {
          var u = this.__probeUrl || '';
          if (u && u.indexOf('/api/v0/') >= 0) noteCall(this.__probeMethod, u, body);
          if (u && u.indexOf('/api/v0/chat/completion') >= 0) {
            var reqMeta = null;
            try {
              var bj = JSON.parse(String(body || '{}'));
              reqMeta = {
                keys: Object.keys(bj),
                chat_session_id: bj.chat_session_id || '',
                parent_message_id: bj.parent_message_id || '',
                thinking_enabled: bj.thinking_enabled,
                search_enabled: bj.search_enabled,
                promptChars: typeof bj.prompt === 'string' ? bj.prompt.length : -1,
                refFileIds: Array.isArray(bj.ref_file_ids) ? bj.ref_file_ids.length : 0
              };
            } catch (e) { reqMeta = { raw: String(body || '').slice(0, 160) }; }
            var rec = {
              startedAt: Date.now(), endedAt: 0, done: false, bytes: 0,
              reqChars: body ? String(body).length : 0, req: reqMeta,
              hasComplete: false, hasDone: false, hasUsage: false, status: 0
            };
            reply = rec;
            this.addEventListener('loadend', function () {
              rec.endedAt = Date.now();
              rec.done = true;
              try { rec.status = this.status; } catch (e) {}
              try {
                var t = this.responseText || '';
                rec.bytes = t.length;
                rec.hasComplete = /generate-complete/.test(t);
                rec.hasDone = /\[DONE\]/.test(t);
                rec.hasUsage = /accumulated_token_usage|"usage"/.test(t);
                rec.head = t.slice(0, 1200);
                rec.verifyHint = /captcha|verify|verification|人机|验证码|安全验证|challenge/i.test(t);
              } catch (e) {}
            });
          }
        } catch (e) {}
        return S.apply(this, arguments);
      };
    } catch (e) {}
  })();
  K.lastReply = function () { return reply; };
  K.resetReply = function () { reply = null; };
  K.apiTrace = function () { return calls.slice(); };
  K.waitReply = function (timeoutMs) {
    var t0 = Date.now();
    return new Promise(function (resolve) {
      (function loop() {
        if (reply && reply.done) return resolve(reply);
        if (Date.now() - t0 > (timeoutMs || 150000)) return resolve(reply ? { timeout: true, done: reply.done, bytes: reply.bytes, status: reply.status, req: reply.req } : { timeout: true, done: false });
        setTimeout(loop, 300);
      })();
    });
  };

  /* ---------- 思考/搜索开关 & 回复/思考文本抓取（v1.3） ---------- */
  K.modeInfo = function () {
    var out = [];
    var els = [];
    try { els = document.querySelectorAll('div.ds-toggle-button, [class*="toggle-button"], button[aria-pressed], [role="button"][aria-pressed]'); } catch (e) {}
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var t = K.textOf(el);
      if (!t || t.length > 30) continue;
      var r = K.rectOf(el);
      if (!(r.w > 0 && r.h > 0)) continue;
      var cls = '';
      try { cls = String(el.className || ''); } catch (e) {}
      var pressed = el.getAttribute('aria-pressed') === 'true'
        || /(^|[-_ ])(active|on|selected|checked)([-_ ]|$)/i.test(cls);
      var kind = '';
      if (/深度思考|R1|思考|Think/i.test(t) && !/搜索/.test(t)) kind = 'think';
      else if (/智能搜索|联网搜索|联网|搜索|Search/i.test(t)) kind = 'search';
      out.push({ el: el, text: t, kind: kind, pressed: pressed });
    }
    return out;
  };
  K.modeInfoSimple = function (list) {
    return (list || K.modeInfo()).map(function (x) { return { text: x.text, kind: x.kind, pressed: x.pressed }; });
  };
  K.ensureModes = async function (wantThink, wantSearch) {
    var before = K.modeInfo();
    var acted = [];
    for (var i = 0; i < before.length; i++) {
      var b = before[i];
      var want = (b.kind === 'think' && wantThink !== false) || (b.kind === 'search' && wantSearch !== false);
      if (!want) continue;
      if (!b.pressed) {
        try { b.el.click(); } catch (e) {}
        acted.push({ kind: b.kind, text: b.text, clicked: true });
        await K.sleep(240);
      } else {
        acted.push({ kind: b.kind, text: b.text, clicked: false, already: true });
      }
    }
    await K.sleep(280);
    return { before: K.modeInfoSimple(before), acted: acted, after: K.modeInfoSimple() };
  };
  /** 抓取当前页面里可见的最新（最靠下）思考过程文本 */
  K.readThinking = function () {
    var sels = ['.ds-think-content', '[class*="think-content"]', '[class*="ds-think"]', '[class*="thinking"]', '[class*="reasoning"]', '._74c0879'];
    var best = '', bestTop = -1e9, bestLen = -1;
    for (var si = 0; si < sels.length; si++) {
      var els = [];
      try { els = document.querySelectorAll(sels[si]); } catch (e) { continue; }
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        try {
          var rr = el.getBoundingClientRect();
          if (rr && rr.width === 0 && rr.height === 0) continue;
          var t = (el.innerText || el.textContent || '').trim();
          if (!t) continue;
          if (rr.top > bestTop + 4 || (Math.abs(rr.top - bestTop) <= 4 && t.length > bestLen)) {
            best = t; bestTop = rr.top; bestLen = t.length;
          }
        } catch (e) {}
      }
    }
    return best;
  };
  function _inThinkBox(el) {
    try {
      var p = el;
      for (var d = 0; d < 8 && p && p !== document.body; d++, p = p.parentElement) {
        var c = p.className;
        var cls = (c && c.baseVal !== undefined) ? c.baseVal : String(c || '');
        if (/ds-think|think-content|thinking|reasoning|_74c0879/i.test(cls)) return true;
      }
    } catch (e) {}
    return false;
  }
  /** 抓取当前页面最后一条助手正文（排除思考块里的 markdown） */
  K.readAnswer = function () {
    var els = [];
    try { els = document.querySelectorAll('.ds-markdown, .ds-assistant-message-main-content'); } catch (e) {}
    var last = '';
    for (var i = 0; i < els.length; i++) {
      try {
        if (_inThinkBox(els[i])) continue;
        var t = (els[i].innerText || els[i].textContent || '').trim();
        if (t && t.length >= 2) last = t;
      } catch (e) {}
    }
    return last;
  };
  /** 最近回复是否像被限流/截断（短响应、无结束标记，或页面报频繁） */
  K.looksRateLimited = function (r, ansText) {
    try {
      var txt = String(ansText || '');
      if (/请求过于频繁|操作过于频繁|发送过于频繁|使用人数过多|请稍后再试|服务器繁忙|too many requests|rate limit/i.test(txt)) return true;
      if (r && r.bytes > 0 && r.bytes < 2500 && !r.hasDone && !r.hasComplete) return true;
    } catch (e) {}
    return false;
  };

  /** 把 dataURL 图片作为附件塞进输入框（input[type=file] change / paste / drop 三种方式兜底） */
  K.attachImage = async function (dataUrl, name) {
    function toFile(d, n) {
      var parts = String(d).split(','), mime = ((parts[0] || '').match(/:(.*?);/) || [])[1] || 'image/jpeg';
      var bin = atob(parts[1] || ''), len = bin.length, arr = new Uint8Array(len);
      for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
      return new File([arr], n || 'image.jpg', { type: mime });
    }
    var info = { method: '', fileInputs: [], previewsBefore: 0, previewsAfter: 0, err: '' };
    try {
      var file = toFile(dataUrl, name);
      var ins = document.querySelectorAll('input[type=file]');
      var pick = null;
      for (var i = 0; i < ins.length; i++) {
        var acc = (ins[i].getAttribute('accept') || '').toLowerCase();
        info.fileInputs.push({ accept: acc, cls: String(ins[i].className || '').slice(0, 80), hidden: ins[i].offsetParent === null });
        if (!pick && (acc.indexOf('image') >= 0 || acc === '')) pick = ins[i];
      }
      if (!pick && ins.length) pick = ins[0];
      function prevCount() {
        try { return document.querySelectorAll('img[src^="blob:"], [class*="upload"] img, [class*="attach"] img, [class*="preview"] img').length; } catch (e) { return 0; }
      }
      info.previewsBefore = prevCount();
      var dt = new DataTransfer();
      dt.items.add(file);
      if (pick) {
        try {
          pick.files = dt.files;
          pick.dispatchEvent(new Event('input', { bubbles: true }));
          pick.dispatchEvent(new Event('change', { bubbles: true }));
          info.method = 'input-change';
        } catch (e) { info.err += String(e && e.message || e) + ';'; }
      }
      if (!info.method) {
        var input = K.findInput();
        if (input) {
          try {
            input.focus();
            var ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
            input.dispatchEvent(ev);
            if (ev.defaultPrevented) info.method = 'paste';
            else { info.err += 'paste-not-accepted;'; }
          } catch (e) { info.err += String(e && e.message || e) + ';'; }
        }
      }
      if (!info.method) {
        var target = pick || K.findInput();
        if (target) {
          try {
            var dev = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
            target.dispatchEvent(dev);
            info.method = 'drop';
          } catch (e) { info.err += String(e && e.message || e) + ';'; }
        }
      }
      await K.sleep(4500);
      info.previewsAfter = prevCount();
      try { info.inputStillThere = K.findInput() ? K.textOf(K.findInput()).slice(0, 60) : ''; } catch (e) {}
    } catch (e) { info.err += String(e && e.message || e); }
    return info;
  };

  /** 检测是否触发了人机验证（响应体或页面验证弹窗/iframe） */
  K.detectVerify = function (r) {
    var reasons = [];
    var head = '';
    try { head = (r && r.head) ? String(r.head) : ''; } catch (e) {}
    if (r && r.verifyHint) reasons.push('response-verifyHint');
    if (/captcha|verify|verification|challenge|人机|安全验证|验证码/i.test(head)) reasons.push('response-head');
    try {
      if (document.querySelector('iframe[src*="captcha"], iframe[src*="verify"], [id*="captcha" i], [class*="captcha" i], [class*="tcaptcha"], [class*="shumei"], [class*="sec-verify"], [class*="verify-bar"]')) {
        reasons.push('dom-captcha');
      }
      var all = document.querySelectorAll('div, span, p, h1, h2, h3');
      for (var i = 0; i < all.length && i < 4000; i++) {
        var el = all[i];
        try {
          if (el.children && el.children.length > 2) continue;
          var tx = K.textOf(el);
          if (tx && tx.length <= 60 && /人机验证|安全验证|拖动.{0,4}滑块|请完成.{0,6}验证|验证一下你是人类/.test(tx)) {
            reasons.push('dom-text:' + tx);
            break;
          }
        } catch (e) {}
      }
    } catch (e) {}
    return { detected: reasons.length > 0, reasons: reasons, responseHead: head.slice(0, 300) };
  };

  var verifyWaiter = null;
  K.waitForVerify = function (timeoutMs) {
    return new Promise(function (resolve) {
      var done = false;
      verifyWaiter = function (ok) { if (done) return; done = true; verifyWaiter = null; resolve(ok !== false); };
      setTimeout(function () { if (!done) { done = true; verifyWaiter = null; resolve(false); } }, timeoutMs || 600000);
    });
  };
  K.resumeAfterVerify = function () {
    if (verifyWaiter) { verifyWaiter(true); return true; }
    return false;
  };
  K.cancelVerifyWait = function () { if (verifyWaiter) verifyWaiter(false); };

  K.sendText = async function (text) {
    var input0 = K.findInput();
    if (!input0) return { error: 'NO_INPUT' };
    var preAnswer = '', preThinking = '';
    try { preAnswer = K.readAnswer(); preThinking = K.readThinking(); } catch (e) {}
    var totalT0 = Date.now();
    var attempts = [];
    var result = null;
    for (var attempt = 0; attempt < 2; attempt++) {
      var input = K.findInput();
      if (!input) return { error: 'NO_INPUT_AFTER_VERIFY', attempts: attempts };
      K.resetReply();
      var t0 = Date.now();
      var cap = { thinking: '', answer: '' };
      var capTimer = setInterval(function () {
        try {
          // 每轮都以「当前最新」为准覆盖，不能用最长文本（否则第二轮短回复会被上一轮长回复顶掉）
          var th = K.readThinking(); if (th) cap.thinking = th;
          var an = K.readAnswer(); if (an) cap.answer = an;
        } catch (e) {}
      }, 350);
      K.nativeFill(input, text);
      await K.sleep(140);
      var btn = K.findSendButton(input);
      var btnInfo = btn ? K.describe(btn) : null;
      var via = '';
      if (btn && !K.isBtnDisabled(btn)) {
        via = 'click';
        try { btn.click(); } catch (e) {}
      } else {
        via = 'enter';
        try {
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
          input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        } catch (e) {}
      }
      var sent = await K.waitFor(function () { return K.lastReply(); }, 8000, 100);
      var r = await K.waitReply(240000);
      await K.sleep(900);
      try { clearInterval(capTimer); } catch (e) {}
      try {
        var th2 = K.readThinking(); if (th2) cap.thinking = th2;
        var an2 = K.readAnswer(); if (an2) cap.answer = an2;
      } catch (e) {}
      var verify = K.detectVerify(r);
      var res = {
        via: via, btn: btnInfo, sentSeen: !!sent, elapsedMs: Date.now() - t0, reply: r,
        afterSid: K.sid(), afterTitle: document.title,
        attempt: attempt + 1,
        verifyDetected: !!verify.detected, verifyInfo: verify,
        rateLimited: !verify.detected && K.looksRateLimited(r, cap.answer),
        answerChanged: !!cap.answer && cap.answer !== preAnswer,
        thinkingChanged: !!cap.thinking && cap.thinking !== preThinking,
        thinkingLen: cap.thinking.length, thinking: cap.thinking.slice(0, 40000),
        answerLen: cap.answer.length, answer: cap.answer.slice(0, 40000)
      };
      attempts.push({ attempt: attempt + 1, via: via, elapsedMs: res.elapsedMs, bytes: (r && r.bytes) || 0, verify: verify.detected, reasons: verify.reasons });
      result = res;
      if (verify.detected) {
        log('检测到人机验证：' + verify.reasons.join(','));
        emit({ type: 'need-verify', taskStage: attempt + 1, info: verify });
        if (attempt === 0) {
          var ok = await K.waitForVerify(600000);
          res.verifyWaitMs = Date.now() - t0;
          if (!ok) {
            res.verifyTimeout = true;
            break;
          }
          log('用户已完成验证，返回控制台，重试发送');
          await K.sleep(1200);
          continue;
        }
      }
      break;
    }
    if (result) {
      result.attempts = attempts;
      result.totalElapsedMs = Date.now() - totalT0;
    }
    return result;
  };

  /* ---------- 页面内同源请求 ---------- */
  K.pageFetch = function (url, opts) {
    try {
      return fetch(url, Object.assign({ credentials: 'include' }, opts || {})).then(function (r) {
        return r.text().then(function (t) { return { status: r.status, ok: r.ok, len: t.length, text: t }; });
      }).catch(function (e) { return { status: 0, ok: false, len: 0, text: '', error: String(e && e.message || e) }; });
    } catch (e) { return Promise.resolve({ status: 0, ok: false, len: 0, text: '', error: String(e && e.message || e) }); }
  };
  /** 在任意嵌套 JSON 里找某个 key（返回首次命中的值和所在路径） */
  K.deepGet = function (obj, key, depth) {
    var hit = { path: '', value: undefined, count: 0 };
    (function walk(o, p, d) {
      if (!o || typeof o !== 'object' || d > (depth || 6)) return;
      if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) walk(o[i], p + '[' + i + ']', d + 1); return; }
      Object.keys(o).forEach(function (k) {
        var v = o[k], np = p ? p + '.' + k : k;
        if (k === key) { hit.count++; if (hit.path === '') { hit.path = np; hit.value = v; } }
        if (v && typeof v === 'object') walk(v, np, d + 1);
      });
    })(obj, '', 0);
    return hit;
  };

  /* ---------- 状态 ---------- */
  K.state = function () {
    return {
      url: location.href, path: K.pathname(), sid: K.sid(), loggedIn: K.loggedIn(),
      title: document.title, running: K.running, version: K.version,
      tasks: K.tasks.map(function (t) { return { id: t.id, title: t.title || t.id, desc: t.desc || '' }; })
    };
  };
  K.boot = function () {
    try { emit({ type: 'state', stateJson: JSON.stringify(K.state()) }); } catch (e) {}
  };

  /* ---------- 运行器 ---------- */
  K.run = function (ids) {
    if (K.running) return;
    K.running = true;
    var list = (K.tasks || []).filter(function (t) { return !ids || !ids.length || ids.indexOf(t.id) >= 0; });
    var result = { ts: Date.now(), version: K.version, ua: navigator.userAgent, url: location.href, tasks: [] };
    emit({ type: 'run-start', ids: list.map(function (t) { return t.id; }) });
    (async function () {
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        var t0 = Date.now();
        emit({ type: 'task-start', id: t.id, title: t.title || t.id, index: i, total: list.length });
        var ok = true, data = null, err = null;
        try {
          data = await t.run({ log: log, emit: emit });
        } catch (e) {
          ok = false; err = String(e && (e.stack || e.message) || e);
        }
        var ms = Date.now() - t0;
        var item = { id: t.id, ok: ok, ms: ms, data: data };
        if (err) item.error = err;
        result.tasks.push(item);
        emit({ type: 'task-end', id: t.id, title: t.title || t.id, ok: ok, ms: ms, index: i, total: list.length, data: data, error: err });
        var hitLimit = false;
        try {
          if (data && ((data.turn1 && data.turn1.rateLimited) || (data.turn2 && data.turn2.rateLimited))) hitLimit = true;
        } catch (e) {}
        if (hitLimit) {
          for (var j = i + 1; j < list.length; j++) {
            var st = list[j];
            result.tasks.push({ id: st.id, ok: false, ms: 0, skipped: true, error: 'SKIPPED_RATE_LIMITED', data: null });
            emit({ type: 'task-end', id: st.id, title: st.title || st.id, ok: false, ms: 0, index: j, total: list.length, data: null, error: 'SKIPPED_RATE_LIMITED' });
          }
          result.aborted = 'rate-limited';
          break;
        }
        await K.sleep(350);
      }
      result.doneAt = Date.now();
      result.state = K.state();
      K.running = false;
      emit({ type: 'all-done', resultJson: JSON.stringify(result, null, 2) });
      emit({ type: 'state', stateJson: JSON.stringify(K.state()) });
    })();
  };
})();
