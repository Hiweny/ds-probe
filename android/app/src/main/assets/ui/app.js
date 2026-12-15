(function () {
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); };
  var S = { manifest: [], selected: {}, running: false, result: '', status: {} };

  function log(msg, cls) {
    var el = $('#log');
    if (!el) return;
    var line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = '[' + new Date().toLocaleTimeString() + '] ' + msg;
    el.appendChild(line);
    el.scrollTop = el.scrollHeight;
  }

  function api() { return window.ProbeNative || null; }

  function loadManifest() {
    var m = null;
    try { m = JSON.parse((api() && api().getManifest && api().getManifest()) || '{}'); } catch (e) {}
    S.manifest = (m && m.tasks) || [];
    S.manifest.forEach(function (t) { if (t.default) S.selected[t.id] = true; });
    renderTasks();
  }

  function renderTasks() {
    var box = $('#task-list');
    if (!box) return;
    box.innerHTML = '';
    S.manifest.forEach(function (t) {
      var d = document.createElement('div');
      d.className = 'task' + (S.selected[t.id] ? ' sel' : '');
      d.dataset.id = t.id;
      var st = S.status[t.id];
      var badge = '';
      if (st) badge = '<span class="t-badge ' + st.cls + '">' + esc(st.text) + '</span>';
      d.innerHTML = '<div class="chk">' + (S.selected[t.id] ? '✓' : '') + '</div>'
        + '<div style="flex:1;min-width:0"><div class="t-title">' + esc(t.title) + badge + '</div>'
        + '<div class="t-desc">' + esc(t.desc || '') + '</div></div>';
      d.addEventListener('click', function () {
        if (S.running) return;
        S.selected[t.id] = !S.selected[t.id];
        renderTasks();
      });
      box.appendChild(d);
    });
    var n = Object.keys(S.selected).filter(function (k) { return S.selected[k]; }).length;
    var c = $('#task-count');
    if (c) c.textContent = '已选 ' + n + ' / ' + S.manifest.length;
  }

  function setPill(el, text, cls) {
    var p = $(el);
    if (!p) return;
    p.textContent = text;
    p.className = 'pill' + (cls ? ' ' + cls : '');
  }

  function updateState(ds) {
    if (!ds) return;
    if (typeof ds === 'string') { try { ds = JSON.parse(ds); } catch (e) { return; } }
    var login = ds.loggedIn === undefined ? null : !!ds.loggedIn;
    setPill('#pill-login', login === null ? '连接中…' : (login ? '● 已登录' : '○ 未登录'), login === null ? '' : (login ? 'on' : 'off'));
    var sid = ds.sid || '';
    setPill('#pill-sid', sid ? ('会话 ' + sid.slice(0, 6) + '…') : '会话：无');
    var ps = $('#pill-sid');
    if (ps) ps.classList.add('mono');
  }

  function refreshState() {
    try {
      var st = api() && api().getState ? JSON.parse(api().getState() || '{}') : {};
      updateState(st.dsState || {});
      if (!S.running) { /* keep */ }
    } catch (e) {}
  }

  function setRunning(on) {
    S.running = on;
    var b = $('#btn-run');
    if (b) { b.disabled = on; b.textContent = on ? '运行中…' : '一键运行所选任务'; }
    var rs = $('#run-status');
    if (rs) rs.textContent = on ? '运行中' : '待机';
  }

  function setResult(jsonText) {
    S.result = jsonText || '';
    var pre = $('#result');
    if (pre) pre.textContent = S.result ? S.result : '（暂无结果，运行任务后显示）';
    var meta = $('#result-meta');
    if (meta) meta.textContent = S.result ? (S.result.length + ' 字符') : '';
    ['#btn-copy', '#btn-export', '#btn-save'].forEach(function (id) {
      var el = $(id); if (el) el.disabled = !S.result;
    });
  }

  window.__probeEvent = function (type, payload) {
    try {
      if (type === 'state') { updateState(payload); return; }
      if (type === 'view') {
        if (payload === 'ui' && S.running && !$('#verify-mask').hidden) { /* keep */ }
        return;
      }
      if (type === 'verify-done') {
        hideVerifyMask();
        log('✓ 已完成人机验证，返回控制台，任务继续重试发送…', 'ok');
        return;
      }
      if (type === 'run-start') { setRunning(true); log('开始运行所选任务…', 'dim'); return; }
      if (type === 'page') {
        var ev = {};
        try { ev = JSON.parse(payload || '{}'); } catch (e) { return; }
        var t = ev.type;
        if (t === 'run-start') { setRunning(true); log('任务开始：' + (ev.ids || []).join(', '), 'dim'); }
        else if (t === 'task-start') {
          S.status[ev.id] = { cls: 'run', text: '运行中' }; renderTasks();
          log('▶ ' + (ev.title || ev.id) + ' (' + (ev.index + 1) + '/' + ev.total + ')');
        }
        else if (t === 'task-end') {
          S.status[ev.id] = ev.ok ? { cls: 'ok', text: ev.ms + ' ms' } : { cls: 'fail', text: '失败' };
          renderTasks();
          log((ev.ok ? '✓ ' : '✗ ') + (ev.title || ev.id) + '  ' + ev.ms + ' ms' + (ev.error ? ('  ' + ev.error.slice(0, 120)) : ''), ev.ok ? 'ok' : 'err');
        }
        else if (t === 'all-done') {
          setRunning(false);
          hideVerifyMask();
          log('全部完成', 'ok');
          setResult(ev.resultJson || '');
        }
        else if (t === 'need-verify') {
          log('⚠ 触发人机验证，任务已暂停等待手动验证', 'err');
          showVerifyMask();
        }
        else if (t === 'state') {
          try { updateState(JSON.parse(ev.stateJson || '{}')); } catch (e) {}
        }
      }
    } catch (e) { log('事件处理异常：' + (e && e.message || e), 'err'); }
  };

  function showVerifyMask() {
    var m = $('#verify-mask'); if (m) m.hidden = false;
  }
  function hideVerifyMask() {
    var m = $('#verify-mask'); if (m) m.hidden = true;
  }

  function bind() {
    var vgo = $('#btn-verify-go');
    if (vgo) vgo.addEventListener('click', function () {
      hideVerifyMask();
      try { if (api() && api().setView) api().setView('ds'); } catch (e) {}
    });
    var vlater = $('#btn-verify-later');
    if (vlater) vlater.addEventListener('click', function () {
      hideVerifyMask();
      log('已暂时关闭验证提醒；任务仍在等待验证，可再次点击「前往验证」或顶栏按钮', 'dim');
    });
    $('#btn-run').addEventListener('click', function () {
      if (S.running) return;
      var ids = Object.keys(S.selected).filter(function (k) { return S.selected[k]; });
      if (!ids.length) { log('请先勾选至少一个任务', 'err'); return; }
      try { api().runTasks(JSON.stringify(ids)); } catch (e) { log('启动失败：' + (e && e.message || e), 'err'); }
    });
    $('#btn-open').addEventListener('click', function () { try { api().setView('ds'); } catch (e) {} });
    $('#btn-reload').addEventListener('click', function () { try { api().reloadDs(); log('已请求重新加载 DeepSeek 页面', 'dim'); } catch (e) {} });
    $('#btn-copy').addEventListener('click', function () { if (S.result) api().copyText(S.result); });
    $('#btn-save').addEventListener('click', function () { if (S.result) api().saveFile('probe-' + Date.now() + '.json', S.result); });
    $('#btn-export').addEventListener('click', function () { if (S.result) api().exportFile('probe-' + Date.now() + '.json', S.result); });
  }

  function init() {
    bind();
    loadManifest();
    // 上次结果（如果有）
    try { var lr = api().getLastResult && api().getLastResult(); if (lr) setResult(lr); } catch (e) {}
    refreshState();
    setInterval(refreshState, 2500);
    log('Probe Kit 就绪，等待任务运行（DeepSeek 页面在后台加载）', 'dim');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
