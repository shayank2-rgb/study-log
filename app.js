/* Study Log: reads only data/uw_data.json, data/practice.json, data/game.json. No build step. */
(async function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const h = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; return e; };
  const load = async u => { try { const r = await fetch(u, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const LS = { get(k) { try { return localStorage.getItem('sl_' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('sl_' + k, v); } catch (e) { /* storage unavailable */ } } };

  const [D0, P0, G0] = await Promise.all([load('data/uw_data.json'), load('data/practice.json'), load('data/game.json')]);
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

  /* ---------- plain-English study advice ---------- */
  const ADV_ERR = {
    'Knowledge gap': 'Most misses are facts you had not learned yet, so content review on the listed gaps will pay off more than extra questions.',
    'Missed discriminator': 'You knew the neighborhood and picked the look-alike. Drill the pairs on the Traps tab until the distinguishing feature is automatic.',
    'Misread stem': 'Slow down on the last sentence and restate exactly what is being asked before looking at the choices.',
    'Recall failure': 'You have met the fact but could not retrieve it. Put these into spaced repetition and test recall, not recognition.',
    'Time pressure': 'These went wrong while you were slow. Practice committing to a first-pass answer and moving on.',
    'Unsure': 'You flagged these and missed them. They are half-known: review the explanation the same day.',
    'Overthought': 'You talked yourself out of the simple answer. Trust the classic presentation unless a clue clearly contradicts it.',
    'Guessed correct': 'Marked and right is luck until repeated. Treat these as misses when reviewing.'
  };
  const ADV_FAIL = {
    'Diagnosis recognition': 'You are losing the question at step one. Practice naming the diagnosis from the vignette before reading the choices.',
    'Underlying fact': 'You reach the right topic and miss the fact behind it. Targeted reading on the Knowledge Gap lines fixes this.',
    'Final application': 'You know the material and slip on the last step. Re-read the question line and check that your answer matches what was asked.'
  };
  function sayTop(items, adv, noun, conf) {
    if (!items || !items.length) return '<p class="say mute small">No misses logged yet.</p>';
    const tot = items.reduce((a, b) => a + b.n, 0), top = items[0];
    const inf = (conf || []).find(c => c.name === 'Inferred');
    return `<p class="say">Top ${noun}: <b>${esc(top.name)}</b> (${top.n} of ${plural(tot, 'miss').replace('misss', 'misses')}). ${esc(adv[top.name] || '')}${tot < 10 ? ' <span class="mute">With this few misses, treat it as a hint, not a pattern.</span>' : ''}${inf ? ` <span class="mute">${inf.n} of ${tot} labels are inferred from the screenshot rather than observed.</span>` : ''}</p>`;
  }
  function sayQtype(items) {
    const ok = (items || []).filter(i => !i.insufficient);
    if (!ok.length) return '<p class="say mute small">No question type has 3+ questions yet, so nothing to conclude.</p>';
    const worst = ok.slice().sort((a, b) => a.pct - b.pct)[0], best = ok.slice().sort((a, b) => b.pct - a.pct)[0];
    return `<p class="say">Among types with 3+ questions, <b>${esc(worst.name)}</b> is weakest (${pct(worst.pct)} of ${worst.n})${best !== worst ? ` and <b>${esc(best.name)}</b> strongest (${pct(best.pct)} of ${best.n})` : ''}. Pick practice in the weakest format first. <span class="mute">Counts are still small.</span></p>`;
  }
  function timeBlock(t, withOverall) {
    if (!t || !isNum(t.mean)) return '<p class="empty">No timing data yet.</p>';
    let s = '<div class="stats">' + stat('Mean time', secs(t.mean), withOverall && isNum(t.overall_mean) ? `overall ${secs(t.overall_mean)}` : `median ${secs(t.median)}`)
      + stat('When correct', secs(t.mean_correct), '') + stat('When wrong', secs(t.mean_incorrect), '')
      + stat('Fast answers wrong', t.fast_n ? `${t.fast_wrong} of ${t.fast_n}` : '–', t.fast_n ? 'answered over 1 SD faster than usual' : 'no fast answers yet')
      + stat('Slow answers wrong', t.slow_n ? `${t.slow_wrong} of ${t.slow_n}` : '–', t.slow_n ? 'over 1 SD slower than usual' : 'no slow answers yet') + '</div>';
    let say = '';
    if (t.fast_n >= 3 && t.fast_wrong / t.fast_n > 0.5) say = 'More than half of your fast answers were wrong: speed is costing points.';
    else if (isNum(t.mean_incorrect) && isNum(t.mean_correct) && t.mean_incorrect > t.mean_correct * 1.25) say = 'Misses take noticeably longer than corrects: lingering is not rescuing those questions.';
    else say = 'Time on misses and corrects is similar, so pace is not the main issue so far.';
    return s + `<p class="say">${say}</p>`;
  }

  /* ---------- views ---------- */
  let gameDeck = null;
  const PRACTICE_STATE = { mode: 'tutor', status: { unused: true, incorrect: true, correct: false }, disc: new Set(), sys: new Set(), con: new Set(), open: new Set(), q: '', n: null, nAuto: true };
  const V = {};

  V.today = () => {
    const el = h('div', { className: 'home' });
    const aff = D.affirmations || [], o = overview, m = D.meta || {};
    const now = new Date(), dayNo = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 864e5);
    const a = aff.length ? aff[((dayNo % aff.length) + aff.length) % aff.length] : null;
    const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    let html = `<div class="hello"><span class="cap">${esc(dateStr)}</span><p class="aff">${esc(a ? a.t : 'One question at a time is enough.')}</p>${a && a.c ? `<span class="small mute">${esc(a.c)}</span>` : ''}</div>`;
    const lead = !isNum(o.pct) ? '' : dcls(o.lo, o.hi, o.expected) === 'good' ? 'ahead of peers on the same questions' : dcls(o.lo, o.hi, o.expected) === 'bad' ? 'a little behind peers on the same questions, which is what practice is for' : `peers averaged ${pct(o.expected)} on the same questions`;
    html += `<div class="sofar"><span class="cap">So far</span><p>${plural(m.total_attempts || 0, 'question')} across ${plural(m.blocks || 0, 'block')}${isNum(o.pct) ? `, ${pct(o.pct)} correct; ${lead}` : ''}. Last block ${fmtDate(m.date_to)}.</p></div>`;
    el.innerHTML = html;
    const seen = new Set(), starts = [];
    (today.top || []).forEach(c => { const k = c.fix || c.name; if (!seen.has(k) && starts.length < 3) { seen.add(k); starts.push(c); } });
    const left = sec('If you feel like studying', '', starts.length ? '<ul class="list">' + starts.map(c => `<li><span><b>${esc(c.name)}</b></span><span class="m">${sysLink(c.system_key, shortOf(c.system_key))}</span>${c.fix ? `<span class="d">${esc(c.fix)}</span>` : ''}</li>`).join('') + '</ul>' : '<p class="empty">Nothing queued. Log a block and ideas will show up here.</p>');
    const right = sec('Or something lighter', '', `<div class="bar" style="margin:2px 0 10px"><a class="btn primary" href="#rapid" id="rfTraps">Rapid Fire my traps</a><a class="btn" href="#practice">Practice questions</a><a class="btn" href="#overview">See the numbers</a></div><p class="small mute">${plural(PQ.length, 'practice question')} and ${plural((GAME.items || []).length, 'quick-fire item')} built from your own blocks. Each system tab has the full breakdown whenever you want it.</p>`);
    const c = h('div', { className: 'cols' }); c.append(left, right); el.append(c);
    const b = $('#rfTraps', el); if (b) b.onclick = () => { gameDeck = 'traps'; };
    return el;
  };

  V.overview = () => {
    const o = overview, el = h('div');
    el.innerHTML = phead('Overview', `${fmtDate((D.meta || {}).date_from)} to ${fmtDate((D.meta || {}).date_to)} · ${plural((D.meta || {}).blocks || 0, 'block')}`);
    const c = dcls(o.lo, o.hi, o.expected);
    el.append(sec('Headline', '', '<div class="stats">' + stat('Questions', o.n ?? '–', `${o.k ?? 0} correct`) + stat('% correct', pct(o.pct), `90% interval ${pct(o.lo)} to ${pct(o.hi)}`)
      + stat('Expected', pct(o.expected), 'mean of peer % correct') + stat('Delta', sgn(o.delta), `interval ${sgn(o.delta_lo)} to ${sgn(o.delta_hi)}`, c)
      + stat('Read', c === 'good' ? 'Above peers' : c === 'bad' ? 'Below peers' : 'Not yet separable', 'from the interval against expected') + '</div>'));
    const ranked = systems.slice().sort((a, b) => (b.shrunk ?? -1e9) - (a.shrunk ?? -1e9));
    el.append(cols2(
      sec('Trend', 'By block against expected', trendSvg(o.trend)),
      sec('Systems', 'Ranked by shrunk delta', dotplot(ranked.map(s => ({ ...s, label: sysLink(s.key, s.short || s.name) }))) + '<p class="small mute" style="margin-top:8px">Last figure is the delta shrunk toward your overall delta (prior weight 5). Scale is 0 to 100% correct for every row.</p>')));
    el.append(cols2(
      sec('How points are lost', 'Error type', splitList(o.error_types) + sayTop(o.error_types, ADV_ERR, 'cause', o.error_conf)),
      sec('Where reasoning breaks', 'Failure step', splitList(o.failure_steps) + sayTop(o.failure_steps, ADV_FAIL, 'break point'))));
    el.append(cols2(
      sec('Format', 'Question type', splitList(o.question_types, { showPct: true }) + sayQtype(o.question_types)),
      sec('Pace', 'Time profile', timeBlock(o.time, false))));
    el.append(sec('Should have had it', 'Missed where 60%+ of peers were right', (today.should_have || []).length ? '<ul class="list">' + today.should_have.map(r => `<li><span><b>${esc(r.concept)}</b></span><span class="m">QID ${esc(r.qid)} · peers ${pct(r.peer)} · ${esc(r.error_type || '')}</span>${r.fix ? `<span class="d">${esc(r.fix)}</span>` : ''}</li>`).join('') + '</ul>' : '<p class="empty">None so far.</p>'));
    return el;
  };

  function systemView(s) {
    const el = h('div');
    el.innerHTML = phead(s.name, `Rank ${s.rank ?? '–'} of ${systems.length} by shrunk delta · study priority ${isNum(s.priority) ? s.priority.toFixed(1) : '–'}`);
    const c = dcls(s.lo, s.hi, s.expected);
    // a. header stats
    const head = '<div class="stats">' + stat('Questions', s.n ?? 0, `${s.k ?? 0} correct`)
      + stat('% correct', s.insufficient ? NEEDS : pct(s.pct), s.insufficient ? '' : `90% interval ${pct(s.lo)} to ${pct(s.hi)}`)
      + stat('Expected', pct(s.expected), 'peer mean')
      + stat('Delta', s.insufficient ? NEEDS : sgn(s.delta), s.insufficient ? '' : `interval ${sgn(s.delta_lo)} to ${sgn(s.delta_hi)} · shrunk ${sgn(s.shrunk)}`, s.insufficient ? '' : c)
      + stat('Rank', `${s.rank ?? '–'} / ${systems.length}`, 'among systems') + '</div>'
      + `<div style="max-width:620px;margin-top:16px">${AXIS}${track(s)}</div>`;
    el.append(cols2(sec('Header', '', head), sec('Trend', 'Last 5 blocks', trendSvg(s.trend))));
    // b. focus
    const focus = (s.focus || []).length ? '<ol class="rank">' + s.focus.map((f, i) => `<li><span class="i">${i + 1}</span><span class="t">${esc(f.name)}</span><span class="m">priority ${isNum(f.priority) ? f.priority.toFixed(1) : '–'} · N ${f.n}</span>${f.fix ? `<span class="d"><b>Fix:</b> ${esc(f.fix)}</span>` : ''}${f.trap ? `<span class="d trap">Trap: ${trapLine(f.trap)}</span>` : '<span class="d trap">No trap recorded.</span>'}</li>`).join('') + '</ol>' : '<p class="empty">No ranked concepts yet.</p>';
    // d. traps
    const trapsHtml = (s.traps || []).length ? '<ul class="list">' + s.traps.map(t => `<li><span>${trapLine(t)}</span><span class="m">QID ${esc((t.qids || []).join(', '))}</span></li>`).join('') + '</ul>' : '<p class="empty">No wrong picks in this system yet.</p>';
    el.append(cols2(sec('Focus here', 'Three weakest concepts', focus), sec('Traps in this system', 'What you chose instead', trapsHtml)));
    // c. concept table
    const arrow = t => t === 'up' ? '<span class="ar good">↑</span>' : t === 'down' ? '<span class="ar bad">↓</span>' : t === 'flat' ? '→' : '–';
    el.append(sec('Concepts', `All concepts (${(s.concepts || []).length})`, [
      h('p', { className: 'lede' }, 'Click a column to sort. Rows in grey have fewer than 3 questions; rows with N 0 have only appeared as answer choices so far.'),
      table([
        { k: 'name', t: 'Concept', f: r => esc(r.name), wrap: true },
        { k: 'n', t: 'N', num: true },
        { k: 'pct', t: '% correct', num: true, v: r => r.insufficient ? null : r.pct, f: r => r.insufficient ? (r.n ? `${NEEDS} <span class="mute">(${r.k}/${r.n})</span>` : '<span class="mute">choice only</span>') : pct(r.pct) },
        { k: 'expected', t: 'Expected', num: true, f: r => pct(r.expected) },
        { k: 'delta', t: 'Delta', num: true, v: r => r.insufficient ? null : r.shrunk, f: r => r.insufficient ? '–' : `<span class="${dcls(r.lo, r.hi, r.expected)}">${sgn(r.shrunk)}</span>` },
        { k: 'lo', t: '90% interval', num: true, v: r => r.insufficient ? null : r.lo, f: r => r.insufficient ? '–' : `${pct(r.lo)} to ${pct(r.hi)}` },
        { k: 'trend', t: 'Trend', num: true, f: r => arrow(r.trend) },
        { k: 'last_seen', t: 'Last seen', num: true, f: r => fmtDate(r.last_seen) },
        { k: 'priority', t: 'Priority', num: true, f: r => isNum(r.priority) ? r.priority.toFixed(1) : '–' }
      ], s.concepts || [], { sort: 'priority', dir: -1, rowCls: r => r.insufficient ? 'dim' : '' })], 'span2'));
    // e, f
    el.append(cols2(
      sec('How I lose points here', 'Error type and failure step', `<h3 class="cap" style="margin:0 0 6px">Error type</h3>${splitList(s.error_types)}<h3 class="cap" style="margin:16px 0 6px">Failure step</h3>${splitList(s.failure_steps)}${sayTop(s.error_types, ADV_ERR, 'cause', s.error_conf)}`),
      sec('Format', 'Question type', splitList(s.question_types, { showPct: true }))));
    // g, h
    el.append(cols2(
      sec('Pace', 'Time profile', timeBlock(s.time, true)),
      sec('Lucky corrects', 'Marked and correct', (s.lucky || []).length ? reviewList(s.lucky, '') : '<p class="empty">None. Tick Mark Question in UWorld when unsure and these will show up here.</p>')));
    // i
    el.append(cols2(
      sec('Review queue', 'By next review date', reviewList(s.review_queue || [], 'Nothing queued.')),
      sec('UWorld redo', 'Question IDs to repeat', (s.redo_qids || []).length ? `<div class="pills">${s.redo_qids.map(q => `<span class="pill">${esc(q)}</span>`).join('')}</div><p class="small mute" style="margin-top:10px">Missed or lucky questions. Build a custom UWorld block from these IDs.</p>` : '<p class="empty">Nothing to redo.</p>')));
    return el;
  }

  V.traps = () => {
    const el = h('div');
    el.innerHTML = phead('Traps', `${plural(traps.length, 'wrong-pick pattern')} · ${plural(discs.length, 'look-alike pair')}`);
    el.append(sec('Confusions', 'What you chose over the right answer', [table([
      { k: 'picked', t: 'You chose', wrap: true }, { k: 'correct', t: 'Over', wrap: true }, { k: 'count', t: 'Times', num: true },
      { k: 'system', t: 'System', f: r => sysLink(r.system_key, shortOf(r.system_key)) }, { k: 'tell', t: 'The tell', wrap: true },
      { k: 'qids', t: 'QIDs', num: true, v: r => (r.qids || []).join(', '), f: r => esc((r.qids || []).join(', ')) }, { k: 'last_seen', t: 'Last seen', num: true, f: r => fmtDate(r.last_seen) }
    ], traps, { sort: 'count', dir: -1, empty: 'No wrong picks logged yet.' })]));
    const cards = h('div', { className: 'cards' });
    discs.forEach(d => {
      const b = h('button', { className: 'card', type: 'button' }, `<span class="a">${esc(d.a)} <em>vs</em> ${esc(d.b)}</span><span class="f">${esc(d.feature || '')}</span><span class="m">${d.missed ? `<b>missed ${d.missed}</b> · ` : ''}seen ${d.seen} · ${esc(shortOf(d.system_key))}</span>`);
      b.onclick = () => b.classList.toggle('flip'); cards.append(b);
    });
    el.append(sec('Discriminators', 'Tap a pair to see what separates them', [h('p', { className: 'lede' }, 'Missed pairs come first. Say the distinguishing feature out loud before flipping.'), discs.length ? cards : h('p', { className: 'empty' }, 'No pairs yet.')]));
    return el;
  };

  V.practice = () => {
    const el = h('div');
    el.innerHTML = phead('Practice', `${plural(PQ.length, 'original question')} written from your misses`);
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

  V.all = () => {
    const el = h('div');
    el.innerHTML = phead('All Questions', `${plural(attempts.length, 'attempt')}`);
    const st = { q: '', sys: 'all', res: 'all' };
    const bar = h('div', { className: 'bar' }), holder = h('div');
    bar.innerHTML = `<input type="search" id="aQ" placeholder="Search QID, concept, topic, gap" aria-label="Search questions"><select id="aS" aria-label="System"><option value="all">All systems</option>${systems.map(s => `<option value="${esc(s.key)}">${esc(s.short || s.name)}</option>`).join('')}</select><div class="pills">${[['all', 'All'], ['Correct', 'Correct'], ['Incorrect', 'Incorrect'], ['Omitted', 'Omitted']].map(([k, n]) => `<button class="pill${k === 'all' ? ' on' : ''}" data-r="${k}">${n}</button>`).join('')}</div><span class="small mute" id="aN"></span>`;
    const draw = () => {
      const needle = st.q.trim().toLowerCase();
      const rs = attempts.filter(a => (st.sys === 'all' || a.system_key === st.sys) && (st.res === 'all' || a.result === st.res) && (!needle || [a.qid, a.concept, a.topic, a.knowledge_gap, a.error_type, a.system, a.question_type].join(' ').toLowerCase().includes(needle)));
      $('#aN', bar).textContent = `${rs.length} shown`;
      holder.replaceChildren(table([
        { k: 'qid', t: 'QID', num: false }, { k: 'block', t: 'Block', num: true }, { k: 'date', t: 'Date', f: r => fmtDate(r.date) },
        { k: 'system', t: 'System', f: r => sysLink(r.system_key, shortOf(r.system_key)) }, { k: 'topic', t: 'Topic', wrap: true }, { k: 'concept', t: 'Concept', wrap: true },
        { k: 'result', t: 'Result', f: r => `<span class="${r.result === 'Correct' ? 'ok' : 'no'}">${esc(r.result)}</span>` },
        { k: 'my_answer', t: 'Mine' }, { k: 'correct_answer', t: 'Key' }, { k: 'peer', t: 'Peer %', num: true, f: r => pct(r.peer) }, { k: 'time', t: 'Time', num: true, f: r => secs(r.time) },
        { k: 'error_type', t: 'Error type', f: r => r.error_type && r.error_type !== 'N/A' ? esc(r.error_type) : '–' }, { k: 'yield_tier', t: 'Yield' }, { k: 'knowledge_gap', t: 'Knowledge gap', wrap: true, f: r => esc(r.knowledge_gap || '–') }
      ], rs, { sort: 'date', dir: -1, empty: 'No questions match.' }));
    };
    $('#aQ', bar).oninput = e => { st.q = e.target.value; draw(); };
    $('#aS', bar).onchange = e => { st.sys = e.target.value; draw(); };
    bar.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { st.res = b.dataset.r; bar.querySelectorAll('[data-r]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    draw();
    el.append(sec('', '', [bar, holder]));
    return el;
  };

  V.bench = () => {
    const el = h('div');
    el.innerHTML = phead('Benchmarks', `${plural(bench.length, 'row')}`);
    const exams = {};
    bench.forEach(b => { const k = `${b.Date || ''}|${b.Exam || ''}`; (exams[k] = exams[k] || { date: b.Date, exam: b.Exam, score: b.Score, pct: b.Percent_Correct, sections: [] }); if (b.Score != null) exams[k].score = b.Score; if (b.System_or_Discipline) exams[k].sections.push({ name: b.System_or_Discipline, perf: b.Section_Performance }); });
    const list = Object.values(exams).sort((a, b) => cmp(a.date, b.date));
    const tr = list.filter(e => isNum(e.pct)).map(e => ({ block: e.exam, n: '–', pct: e.pct, expected: null }));
    const weakSys = systems.filter(s => !s.insufficient).sort((a, b) => (a.shrunk ?? 0) - (b.shrunk ?? 0)).slice(0, 5);
    el.append(cols2(
      sec('Exams', 'Scores over time', [table([{ k: 'date', t: 'Date', f: r => fmtDate(r.date) }, { k: 'exam', t: 'Exam' }, { k: 'score', t: 'Score', num: true }, { k: 'pct', t: '% correct', num: true, f: r => pct(r.pct) }], list, { sort: 'date' }), h('div', {}, tr.length ? trendSvg(tr) : '')]),
      sec('Weak areas', 'Exam sections next to UWorld systems', `<h3 class="cap" style="margin:0 0 6px">Exam sections flagged</h3>${list.map(e => `<p class="small"><b>${esc(e.exam)}</b>: ${e.sections.length ? e.sections.map(s => `${esc(s.name)} (${esc(s.perf ?? '–')})`).join(', ') : 'no section detail'}</p>`).join('')}<h3 class="cap" style="margin:16px 0 6px">UWorld systems below expected</h3>${weakSys.length ? weakSys.map(s => `<p class="small">${sysLink(s.key, s.name)}: shrunk delta ${sgn(s.shrunk)}</p>`).join('') : `<p class="empty">No system has 3+ questions yet.</p>`}`)));
    return el;
  };

  /* ---------- tabs and routing ---------- */
  const tabs = [{ key: 'today', label: 'Home', view: V.today }, { key: 'overview', label: 'Overview', view: V.overview }, { sep: 1 }]
    .concat(systems.map(s => ({ key: s.key, label: s.short || s.name, view: () => systemView(s) })))
    .concat([{ sep: 1 }, { key: 'traps', label: 'Traps', view: V.traps }, { key: 'practice', label: 'Practice', view: V.practice }, { key: 'rapid', label: 'Rapid Fire', view: V.rapid }, { key: 'all', label: 'All Questions', view: V.all }])
    .concat(bench.length ? [{ key: 'benchmarks', label: 'Benchmarks', view: V.bench }] : []);
  const nav = $('#tabs'), main = $('#main');
  nav.innerHTML = tabs.map(t => t.sep ? '<span class="sep"></span>' : `<a href="#${t.key}" data-k="${t.key}">${esc(t.label)}</a>`).join('');
  function route() {
    let key = location.hash.slice(1).split('?')[0];
    if (!tabs.some(t => t.key === key)) key = tabs.some(t => t.key === LS.get('tab')) && !location.hash ? LS.get('tab') : 'today';
    const t = tabs.find(t => t.key === key);
    nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.k === key));
    const on = nav.querySelector('a.on'); if (on && on.scrollIntoView && nav.scrollWidth > nav.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    LS.set('tab', key);
    if (!D0) { main.innerHTML = '<p class="mute">data/uw_data.json could not be loaded. Run the export script and refresh.</p>'; return; }
    try { main.replaceChildren(t.view()); } catch (e) { main.innerHTML = `<p class="mute">This view could not be drawn (${esc(e.message)}). The data file may be missing a key.</p>`; }
    document.title = `${t.label} · Study Log`;
  }
  window.addEventListener('hashchange', () => { route(); window.scrollTo({ top: 0 }); });
  route();
  $('#foot').textContent = D0 ? `Data generated ${(D.meta || {}).generated_at || '–'} · schema ${(D.meta || {}).schema_version || '–'} · paraphrased notes only, no question-bank text.` : '';
})();
