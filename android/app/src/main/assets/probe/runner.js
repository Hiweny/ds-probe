/*! Probe Kit runner (injected into target page) */
(function () {
  if (window.ProbeKit && window.ProbeKit.__probe) return;
  var K = { __probe: true, version: '1.0.0', tasks: [], memo: {}, running: false };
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
  K.describe = function (el) {
    if (!el) return null;
    var r = null;
    try { var b = el.getBoundingClientRect(); r = { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; } catch (e) {}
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

  /* ---------- 新建对话按钮候选 ---------- */
  K._newChatEls = function () {
    function sigOf(el) {
      try { return ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '')).toLowerCase(); } catch (e) { return ''; }
    }
    function inSessionList(el) {
      try {
        if (el.closest && el.closest('a[href*="/a/chat/s/"]')) return true;
        var a = el.closest ? el.closest('a[href]') : null;
        if (a && (a.getAttribute('href') || '').indexOf('/a/chat/s/') >= 0) return true;
        if (el.closest && el.closest('[data-session-id], [data-testid*="session-item"], [class*="session-item"]')) return true;
      } catch (e) {}
      return false;
    }
    var out = [];
    var cands = document.querySelectorAll('button, a, [role="button"], div, span');
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (el.children && el.children.length > 4) continue;
      var t = K.textOf(el);
      if (!t || t.length > 20) continue;
      var sig = sigOf(el);
      var hit = (t === '开启新对话' || t === 'New chat' || t === '新建对话' || t === '新对话' ||
        sig.indexOf('new chat') >= 0 || sig.indexOf('开启新对话') >= 0 || sig.indexOf('新建对话') >= 0);
      if (!hit) continue;
      var inList = inSessionList(el);
      var isBtn = el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button';
      var leftish = false;
      try { var r = el.getBoundingClientRect(); leftish = r.width > 0 && r.left < window.innerWidth * 0.4; } catch (e) {}
      var score = 0;
      if (inList) score = 0;
      else if (t === '开启新对话' || t === 'New chat' || t === '新建对话') score = (leftish || isBtn) ? 5 : 2;
      else if (sig.indexOf('new chat') >= 0 || sig.indexOf('开启新对话') >= 0 || sig.indexOf('新建对话') >= 0) score = leftish ? 4 : (isBtn ? 2 : 0);
      else if (t === '新对话' && el.tagName !== 'A') score = leftish ? 3 : 1;
      if (score > 0) out.push({ el: el, score: score, inList: inList, leftish: leftish, isBtn: isBtn, desc: K.describe(el) });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  };
  K.newChatCandidates = function () {
    return K._newChatEls().slice(0, 12).map(function (x) {
      return Object.assign({ score: x.score, inList: x.inList, leftish: x.leftish, isBtn: x.isBtn }, x.desc);
    });
  };
  K.clickNewChat = function () {
    var c = K._newChatEls();
    if (!c.length) return { clicked: false, el: null };
    try { c[0].el.click(); return { clicked: true, el: c[0].desc }; }
    catch (e) { return { clicked: false, el: c[0].desc, error: String(e && e.message || e) }; }
  };

  /* ---------- XHR hook：捕获 /api/v0/chat/completion ---------- */
  var reply = null;
  (function () {
    try {
      var O = XMLHttpRequest.prototype.open, S = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (m, u) {
        try { this.__probeUrl = String(u); } catch (e) {}
        return O.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function (body) {
        try {
          if (this.__probeUrl && this.__probeUrl.indexOf('/api/v0/chat/completion') >= 0) {
            var rec = { startedAt: Date.now(), endedAt: 0, done: false, bytes: 0, reqChars: body ? String(body).length : 0, hasComplete: false, hasDone: false, status: 0 };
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
  K.waitReply = function (timeoutMs) {
    var t0 = Date.now();
    return new Promise(function (resolve) {
      (function loop() {
        if (reply && reply.done) return resolve(reply);
        if (Date.now() - t0 > (timeoutMs || 150000)) return resolve(reply ? { timeout: true, done: reply.done, bytes: reply.bytes, status: reply.status } : { timeout: true, done: false });
        setTimeout(loop, 300);
      })();
    });
  };

  K.sendText = async function (text) {
    var input = K.findInput();
    if (!input) return { error: 'NO_INPUT' };
    K.resetReply();
    var t0 = Date.now();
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
    var r = await K.waitReply(150000);
    await K.sleep(500);
    return { via: via, btn: btnInfo, sentSeen: !!sent, elapsedMs: Date.now() - t0, reply: r, afterSid: K.sid() };
  };

  /* ---------- 页面内同源请求 ---------- */
  K.pageFetch = function (url, opts) {
    try {
      return fetch(url, Object.assign({ credentials: 'include' }, opts || {})).then(function (r) {
        return r.text().then(function (t) { return { status: r.status, ok: r.ok, len: t.length, text: t }; });
      }).catch(function (e) { return { status: 0, ok: false, len: 0, text: '', error: String(e && e.message || e) }; });
    } catch (e) { return Promise.resolve({ status: 0, ok: false, len: 0, text: '', error: String(e && e.message || e) }); }
  };

  /* ---------- 状态 ---------- */
  K.state = function () {
    return {
      url: location.href, path: K.pathname(), sid: K.sid(), loggedIn: K.loggedIn(),
      title: document.title, running: K.running,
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
    var result = { ts: Date.now(), ua: navigator.userAgent, url: location.href, tasks: [] };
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
