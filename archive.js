/* Study Log archive: the frozen practice questions and cricket game. Not part of nightly updates. */
(async function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const h = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; return e; };
  const load = async u => { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const LS = { get(k) { try { return localStorage.getItem('sl_' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('sl_' + k, v); } catch (e) { /* storage unavailable */ } } };

  const [D0, P0, G0] = await Promise.all([Promise.resolve({}), load('data/practice.json'), load('data/game.json')]);
  const D = D0 || {}, PQ = (P0 && P0.questions) || [], GAME = G0 || {};
  const systems = D.systems || [], attempts = D.attempts || [], overview = D.overview || {}, today = D.today || {};
  const traps = D.traps || [], discs = D.discriminators || [], bench = D.benchmarks || [];

  /* ---------- formatting ---------- */
  const isNum = v => typeof v === 'number' && isFinite(v);
  const pct = v => isNum(v) ? Math.round(v) + '%' : '–';
  const sgn = v => isNum(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) : '–';
  const secs = v => isNum(v) ? Math.round(v) + ' s' : '–';
  const dcls = (lo, hi, exp) => !isNum(exp) || !isNum(lo) ? '' : lo > exp ? 'good' : hi < exp ? 'bad' : '';
  const NEEDS = '<span class="needs">needs 3+ Qs</span>';
  const todayISO = (() => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); })();
  const dayDiff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5);
  const fmtDate = s => { if (!s) return '–'; const d = new Date(s + 'T00:00:00'); return isNaN(d) ? esc(s) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const sysLink = (key, name) => key ? `<a href="#${esc(key)}">${esc(name)}</a>` : esc(name || '');
  const shortOf = key => (systems.find(s => s.key === key) || {}).short || key || '';
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* ---------- building blocks ---------- */
  const sec = (cap, title, body, cls = '') => {
    const s = h('section', { className: 'sec ' + cls });
    if (cap) s.append(h('span', { className: 'cap' }, esc(cap)));
    if (title) s.append(h('h2', {}, esc(title)));
    if (typeof body === 'string') s.insertAdjacentHTML('beforeend', body); else if (body) s.append(...[].concat(body));
    return s;
  };
  const stat = (cap, big, sub = '', cls = '') => `<div class="stat"><span class="cap">${esc(cap)}</span><b class="${cls}">${big}</b><span>${sub}</span></div>`;
  const track = (r, grid = true) => {
    const g = grid ? [0, 25, 50, 75, 100].map(x => `<i class="g" style="left:${x}%"></i>`).join('') : '';
    if (!r || r.insufficient || !isNum(r.pct)) return `<div class="track">${g}<i class="ph"></i></div>`;
    const c = dcls(r.lo, r.hi, r.expected);
    return `<div class="track">${g}<i class="ci ${c}" style="left:${r.lo}%;width:${Math.max(0.5, r.hi - r.lo)}%"></i>${isNum(r.expected) ? `<i class="exp" style="left:${r.expected}%"></i>` : ''}<i class="dot ${c}" style="left:${r.pct}%"></i></div>`;
  };
  const AXIS = '<div class="axis">' + [0, 25, 50, 75, 100].map(x => `<span style="left:${x}%">${x}</span>`).join('') + '</div>';
  const KEY = '<div class="key"><span><i class="k-dot"></i>my % correct</span><span><i class="k-ci"></i>90% interval</span><span><i class="k-exp"></i>expected (peer mean)</span><span>green or red only when the interval clears the expected mark</span></div>';
  function dotplot(rows) {
    if (!rows.length) return '<p class="empty">No data yet.</p>';
    let out = `<div class="dp"><div class="hd"></div><div class="hd tk">${AXIS}</div><div class="hd"></div>`;
    rows.forEach(r => {
      out += `<div class="l">${r.label}<small>N ${r.n ?? 0}</small></div><div class="tk">${track(r)}</div><div class="v">${r.insufficient ? NEEDS : `${pct(r.pct)} <span class="mute">vs ${pct(r.expected)}</span> · <b class="${dcls(r.lo, r.hi, r.expected)}">${sgn(r.shrunk ?? r.delta)}</b>`}</div>`;
    });
    return out + '</div>' + KEY;
  }
  function splitList(items, { showPct = false, total = null } = {}) {
    if (!items || !items.length) return '<p class="empty">Nothing here yet.</p>';
    const tot = total ?? items.reduce((a, b) => a + (b.n || 0), 0);
    return '<div class="split">' + items.map((it, i) =>
      `<div class="n">${esc(it.name)}</div><div class="b"><u><i style="width:${tot ? 100 * it.n / tot : 0}%"></i></u></div><div class="v">${it.n}${showPct ? ` Q · ${it.insufficient ? NEEDS : pct(it.pct) + ' correct'}` : ` of ${tot}`}</div>`).join('') + '</div>';
  }
  function trendSvg(tr) {
    if (!tr || !tr.length) return '<p class="empty">No blocks yet.</p>';
    const W = 520, H = 170, pl = 30, pr = 16, pt = 10, pb = 30;
    const x = i => tr.length === 1 ? pl + (W - pl - pr) / 2 : pl + i * (W - pl - pr) / (tr.length - 1);
    const y = v => pt + (100 - v) * (H - pt - pb) / 100;
    const line = (key, attrs) => `<polyline fill="none" ${attrs} points="${tr.filter(t => isNum(t[key])).map(t => `${x(tr.indexOf(t)).toFixed(1)},${y(t[key]).toFixed(1)}`).join(' ')}"/>`;
    let s = `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Percent correct by block against expected">`;
    [0, 50, 100].forEach(v => { s += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#e0ddd5"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`; });
    s += line('expected', 'stroke="#6e6e67" stroke-width="1.5" stroke-dasharray="4 4"') + line('pct', 'stroke="#1d1d1b" stroke-width="2"');
    tr.forEach((t, i) => {
      if (isNum(t.expected)) s += `<circle cx="${x(i)}" cy="${y(t.expected)}" r="2.5" fill="#6e6e67"/>`;
      if (isNum(t.pct)) s += `<circle cx="${x(i)}" cy="${y(t.pct)}" r="4" fill="#1d1d1b"/><text x="${x(i)}" y="${y(t.pct) - 9}" text-anchor="middle" style="fill:#1d1d1b">${Math.round(t.pct)}</text>`;
      s += `<text x="${x(i)}" y="${H - 10}" text-anchor="${tr.length === 1 ? 'middle' : i === 0 ? 'start' : i === tr.length - 1 ? 'end' : 'middle'}">Block ${esc(t.block)} · N ${t.n}</text>`;
    });
    return s + '</svg><div class="key"><span><i class="k-line"></i>my % correct</span><span><i class="k-dash"></i>expected (peer mean)</span></div>';
  }
  const cmp = (a, b) => (a == null || a === '') ? ((b == null || b === '') ? 0 : 1) : (b == null || b === '') ? -1 : (typeof a === 'number' && typeof b === 'number') ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true });
  function table(cols, rows, { sort = null, dir = 1, rowCls = null, empty = 'Nothing here yet.' } = {}) {
    const wrap = h('div', { className: 'tw' });
    let key = sort, d = dir;
    const draw = () => {
      const rs = rows.slice();
      if (key) { const c = cols.find(c => c.k === key); const v = (c && c.v) || (r => r[key]); rs.sort((a, b) => { const A = v(a), B = v(b); const z = cmp(A, B); return (A == null || A === '' || B == null || B === '') ? z : z * d; }); }
      wrap.innerHTML = rs.length ? `<table class="t"><thead><tr>${cols.map(c => `<th data-k="${c.k}" class="${c.num ? 'num' : ''}${key === c.k ? ' sorted' : ''}" title="Sort by ${esc(c.t)}">${esc(c.t)}${key === c.k ? (d > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead><tbody>${rs.map(r => `<tr class="${rowCls ? rowCls(r) : ''}">${cols.map(c => `<td class="${c.num ? 'num' : ''}${c.wrap ? ' wrap' : ''}">${c.f ? c.f(r) : esc(r[c.k] ?? '–')}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p class="empty">${esc(empty)}</p>`;
      wrap.querySelectorAll('th').forEach(th => th.onclick = () => { const k = th.dataset.k; if (key === k) d = -d; else { key = k; d = 1; } draw(); });
    };
    draw(); return wrap;
  }
  const cols2 = (...kids) => { const c = h('div', { className: 'cols' }); c.append(...kids); return c; };
  const phead = (title, sub) => `<div class="phead"><h2>${esc(title)}</h2><p>${sub || ''}</p></div>`;
  const trapLine = t => t ? `You chose <b>${esc(t.picked)}</b> over <b>${esc(t.correct)}</b>${t.count ? ` (${plural(t.count, 'time')})` : ''}. The tell: ${esc(t.tell || '–')}` : '';
  function reviewList(items, emptyMsg) {
    if (!items.length) return `<p class="empty">${esc(emptyMsg)}</p>`;
    return '<ul class="list">' + items.map(r => {
      const od = r.next_review ? dayDiff(todayISO, r.next_review) : null;
      const when = od == null ? '' : od >= 0 ? 'ready to revisit' : `revisit after ${fmtDate(r.next_review)}`;
      return `<li><span><b>${esc(r.concept)}</b></span><span class="m">QID ${esc(r.qid)} · ${r.result === 'Correct' ? 'correct' : 'missed'} · ${when}</span>${r.fix ? `<span class="d">${esc(r.fix)}</span>` : ''}</li>`;
    }).join('') + '</ul>';
  }

  /* ---------- views ---------- */
  let gameDeck = null;
  const PRACTICE_STATE = { mode: 'tutor', status: { unused: true, incorrect: true, correct: false }, disc: new Set(), sys: new Set(), con: new Set(), open: new Set(), q: '', n: null, nAuto: true };
  const V = {};

  V.practice = () => {
    const el = h('div');
    el.innerHTML = phead('Practice', `${plural(PQ.length, 'original question')} from earlier updates`);
    if (!PQ.length) { el.append(sec('', '', '<p class="empty">No practice questions yet. They are written on each refresh from missed and lucky questions.</p>')); return el; }
    /* per-browser history: { P0001: { last: 'ok' | 'no', n: 2 } } */
    let hist = {}; try { hist = JSON.parse(LS.get('practice') || '{}') || {}; } catch (e) { hist = {}; }
    const saveHist = () => LS.set('practice', JSON.stringify(hist));
    const statusOf = q => !hist[q.id] ? 'unused' : hist[q.id].last === 'ok' ? 'correct' : 'incorrect';
    const conOf = q => (q.concept_ids || [])[0] || q.concept;
    const discOf = q => q.discipline || 'Other';
    const st = PRACTICE_STATE;
    const body = h('div');
    const inStatus = q => st.status[statusOf(q)];
    const inSubject = q => !st.disc.size || st.disc.has(discOf(q));
    const inSystem = q => (!st.sys.size && !st.con.size) || st.sys.has(q.system_key) || st.con.has(conOf(q));
    const pool = () => PQ.filter(q => inStatus(q) && inSubject(q) && inSystem(q));
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const chk = (attr, val, label, n, on, extra = '') => `<label class="chk${n ? '' : ' off'}"><input type="checkbox" ${attr}="${esc(val)}"${on ? ' checked' : ''}${n || on ? '' : ' disabled'}><span>${esc(label)}</span><i>${n}</i>${extra}</label>`;

    function builder() {
      const base = PQ.filter(inStatus);                       // counts follow the status filter, like a question bank
      const cnt = { unused: 0, incorrect: 0, correct: 0 }; PQ.forEach(q => cnt[statusOf(q)]++);
      const discs = [...new Set(PQ.map(discOf))].sort();
      const sysList = [...new Set(PQ.map(q => q.system_key))].map(k => ({ k, name: (PQ.find(q => q.system_key === k) || {}).system || k })).sort((a, b) => a.name.localeCompare(b.name));
      const needle = st.q.trim().toLowerCase();
      const p = pool(), max = p.length;
      if (st.n == null || st.n > max || st.nAuto) { st.n = Math.min(max, 20); st.nAuto = true; }
      const sysHtml = sysList.map(s => {
        const qs = base.filter(q => q.system_key === s.k);
        const cons = [...new Map(PQ.filter(q => q.system_key === s.k).map(q => [conOf(q), q.concept])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
        const open = st.open.has(s.k) || (needle && cons.some(([, n]) => n.toLowerCase().includes(needle)));
        const sub = open ? `<div class="sub">${cons.filter(([, n]) => !needle || n.toLowerCase().includes(needle)).map(([id, n]) => chk('data-con', id, n, base.filter(q => conOf(q) === id).length, st.con.has(id) || st.sys.has(s.k))).join('') || '<span class="empty">No topic matches.</span>'}</div>` : '';
        if (needle && !open && !st.sys.has(s.k)) return '';
        return `<div class="sysrow">${chk('data-sys', s.k, s.name, qs.length, st.sys.has(s.k), `<button type="button" class="exp" data-open="${esc(s.k)}" aria-label="${open ? 'Collapse' : 'Expand'} topics in ${esc(s.name)}">${open ? '−' : '+'}</button>`)}${sub}</div>`;
      }).join('') || '<p class="empty">No topic matches.</p>';
      body.className = 'builder';
      body.innerHTML = `
        <section class="sec"><span class="cap">Test mode</span>
          <div class="pills">${[['tutor', 'Tutor', 'explanation after each question'], ['test', 'Test', 'explanations at the end']].map(([k, n, d]) => `<button class="pill${st.mode === k ? ' on' : ''}" data-mode="${k}" title="${d}">${n}</button>`).join('')}<span class="small mute">${st.mode === 'tutor' ? 'Explanation and why-wrong lines after each answer.' : 'No feedback until the results screen.'}</span></div></section>
        <section class="sec"><span class="cap">Question mode · ${PQ.length} total</span>
          <div class="chks row">${[['unused', 'Unused'], ['incorrect', 'Incorrect'], ['correct', 'Correct']].map(([k, n]) => chk('data-status', k, n, cnt[k], st.status[k])).join('')}</div>
          <p class="small mute" style="margin-top:8px">Status is remembered in this browser only. <button type="button" class="link" id="pReset">Reset history</button></p></section>
        <div class="cols">
          <section class="sec"><span class="cap">Subjects</span><div class="chks two">${discs.map(d => chk('data-disc', d, d, base.filter(q => discOf(q) === d).length, st.disc.has(d))).join('')}</div>
            <p class="small mute" style="margin-top:8px">Nothing ticked means all subjects.</p></section>
          <section class="sec"><div class="sechead"><span class="cap">Systems and topics</span><input type="search" id="pQ" placeholder="Topic search" value="${esc(st.q)}" aria-label="Search topics"><button type="button" class="link" id="pExp">${st.open.size ? 'Collapse all' : 'Expand all'}</button></div>
            <div class="chks">${sysHtml}</div><p class="small mute" style="margin-top:8px">Nothing ticked means all systems. Use + to pick single topics.</p></section>
        </div>
        <section class="sec"><span class="cap">No. of questions</span>
          <div class="bar" style="margin:4px 0 0"><input type="number" id="pN" min="1" max="${max}" value="${max ? st.n : 0}" ${max ? '' : 'disabled'} aria-label="Number of questions"><span class="small mute">of ${max} matching</span>
          <button class="btn primary" id="pGo" ${max ? '' : 'disabled'}>Generate test</button>${max ? '' : '<span class="small mute">No questions match. Loosen the filters or tick another question mode.</span>'}</div></section>`;
      const on = (sel, ev, fn) => body.querySelectorAll(sel).forEach(x => x.addEventListener(ev, e => fn(x, e)));
      const tog = (set, v, yes) => yes ? set.add(v) : set.delete(v);
      on('[data-mode]', 'click', x => { st.mode = x.dataset.mode; builder(); });
      on('[data-status]', 'change', x => { st.status[x.dataset.status] = x.checked; st.nAuto = true; builder(); });
      on('[data-disc]', 'change', x => { tog(st.disc, x.dataset.disc, x.checked); st.nAuto = true; builder(); });
      on('[data-sys]', 'change', x => { tog(st.sys, x.dataset.sys, x.checked); PQ.filter(q => q.system_key === x.dataset.sys).forEach(q => st.con.delete(conOf(q))); st.nAuto = true; builder(); });
      on('[data-con]', 'change', x => { const id = x.dataset.con, q = PQ.find(q => conOf(q) === id);
        if (q && st.sys.has(q.system_key)) { st.sys.delete(q.system_key); PQ.filter(o => o.system_key === q.system_key && conOf(o) !== id).forEach(o => st.con.add(conOf(o))); }
        tog(st.con, id, x.checked); st.nAuto = true; builder(); });
      on('[data-open]', 'click', (x, e) => { e.preventDefault(); const k = x.dataset.open; tog(st.open, k, !st.open.has(k)); builder(); });
      $('#pExp', body).onclick = () => { if (st.open.size) st.open.clear(); else sysList.forEach(s => st.open.add(s.k)); builder(); };
      const qi = $('#pQ', body); qi.oninput = () => { st.q = qi.value; builder(); const n = $('#pQ', body); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
      const ni = $('#pN', body); ni.oninput = () => { st.nAuto = false; st.n = Math.max(1, Math.min(max, parseInt(ni.value, 10) || 1)); };
      $('#pReset', body).onclick = () => { hist = {}; saveHist(); builder(); };
      $('#pGo', body).onclick = () => run(shuffle(pool().slice()).slice(0, Math.max(1, Math.min(max, st.n || max))));
    }

    function run(qs) {
      let i = 0; const answers = [];
      const record = (q, pick) => { const ok = pick === q.answer; answers.push({ q, id: q.id, concept: q.concept, pick, answer: q.answer, ok }); hist[q.id] = { last: ok ? 'ok' : 'no', n: ((hist[q.id] || {}).n || 0) + 1 }; saveHist(); return ok; };
      const results = () => {
        const right = answers.filter(a => a.ok).length;
        body.className = 'results';
        body.innerHTML = `<span class="cap">Practice results · ${esc(todayISO)} · ${st.mode === 'tutor' ? 'Tutor' : 'Test'} mode</span><h2 style="margin:2px 0 10px">${right} of ${answers.length} correct</h2><div class="tw"><table class="t"><thead><tr><th>Practice_ID</th><th>Concept</th><th>My answer</th><th>Correct answer</th><th class="num">Result</th></tr></thead><tbody>${answers.map(a => `<tr><td>${esc(a.id)}</td><td>${esc(a.concept)}</td><td>${esc(a.pick)}</td><td>${esc(a.answer)}</td><td class="num ${a.ok ? 'ok' : 'no'}">${a.ok ? 'Correct' : 'Incorrect'}</td></tr>`).join('')}</tbody></table></div><p class="small mute" style="margin:10px 0 14px">Screenshot this table into the Practice Results folder.</p><div class="bar"><button class="btn primary" id="pNew">New test</button>${answers.some(a => !a.ok) ? '<button class="btn" id="pRedo">Redo the ones I missed</button>' : ''}</div>
          <div class="review"><span class="cap">Review</span>${answers.map(a => { const c = (a.q.choices || []).find(c => c.letter === a.pick) || {}; return `<div class="rv"><p><b>${esc(a.id)} · ${esc(a.concept)}</b> <span class="${a.ok ? 'good' : 'bad'}">${a.ok ? 'Correct' : 'Incorrect'}</span></p>${a.ok ? '' : `<p class="small mute">You chose ${esc(a.pick)}: ${esc(c.why || '')}</p>`}<p class="small">${esc(a.q.explanation || '')}</p></div>`; }).join('')}</div>`;
        $('#pNew', body).onclick = builder;
        const r = $('#pRedo', body); if (r) r.onclick = () => run(answers.filter(a => !a.ok).map(a => a.q));
      };
      const draw = () => {
        if (i >= qs.length) return results();
        body.className = 'quiz';
        const q = qs[i];
        body.innerHTML = `<div class="qhead"><span class="cap">Question ${i + 1} of ${qs.length} · ${esc(q.id)} · ${esc(q.system_short || '')}</span><button type="button" class="link" id="pEnd">End test</button></div><p class="stem">${esc(q.stem)}</p><div class="opts">${(q.choices || []).map(c => `<button class="opt" data-l="${esc(c.letter)}"><b>${esc(c.letter)}.</b><span>${esc(c.text)}</span></button>`).join('')}</div><div id="pAfter"></div>`;
        $('#pEnd', body).onclick = () => answers.length ? results() : builder();
        body.querySelectorAll('.opt').forEach(b => b.onclick = () => {
          const pick = b.dataset.l, ok = record(q, pick);
          if (st.mode === 'test') { i++; draw(); window.scrollTo({ top: 0 }); return; }
          body.querySelectorAll('.opt').forEach(x => { x.disabled = true; const c = (q.choices || []).find(c => c.letter === x.dataset.l) || {};
            if (x.dataset.l === q.answer) x.classList.add('right'); else if (x.dataset.l === pick) x.classList.add('wrong');
            x.insertAdjacentHTML('beforeend', `<span class="why">${esc(c.why || '')}</span>`); });
          $('#pAfter', body).innerHTML = `<p style="margin-bottom:8px"><b class="${ok ? 'good' : 'bad'}">${ok ? 'Correct' : 'Incorrect'}.</b> Answer: ${esc(q.answer)}. <span class="mute small">Concept: ${esc(q.concept)}</span></p><p class="explain">${esc(q.explanation)}</p><button class="btn primary" id="pNext">${i + 1 < qs.length ? 'Next question' : 'See results'}</button>`;
          $('#pNext', body).onclick = () => { i++; draw(); window.scrollTo({ top: 0 }); };
        });
      };
      draw(); window.scrollTo({ top: 0 });
    }
    builder();
    el.append(body);
    return el;
  };

  V.rapid = () => {
    const el = h('div');
    const src = 'game.html' + (gameDeck ? '?deck=' + encodeURIComponent(gameDeck) : '');
    el.innerHTML = phead('Rapid Fire', `${plural((GAME.items || []).length, 'item')} · <a href="${src}" target="_blank" rel="noopener">open the game on its own page</a>`);
    el.append(h('iframe', { className: 'frame', src, title: 'Rapid Fire game' }));
    gameDeck = null;
    return el;
  };

  const tabs = [{ key: 'practice', label: 'Practice questions', view: V.practice }, { key: 'rapid', label: 'Cricket game', view: V.rapid }];
  const nav = $('#tabs'), main = $('#main');
  nav.innerHTML = '<a href="index.html">Back to Study Log</a><span class="sep"></span>' + tabs.map(t => `<a href="#${t.key}" data-k="${t.key}">${esc(t.label)}</a>`).join('');
  function route() {
    const t = tabs.find(t => t.key === location.hash.slice(1)) || tabs[0];
    nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.k === t.key));
    main.replaceChildren(t.view()); document.title = `${t.label} · Study Log archive`;
  }
  window.addEventListener('hashchange', () => { route(); window.scrollTo({ top: 0 }); });
  route();
  $('#foot').textContent = 'Archive. Nothing here is updated any more.';
})();
