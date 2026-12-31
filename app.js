/* Study Log. Reads data/uw_data.json (or window.SL_DATA in the local preview); the Schedule and CBSE tabs read their own files. No build step, no libraries. */
(async function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = v => esc(v).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const el = (html, cls = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
  let D = window.SL_DATA || null;
  if (!D) { try { const r = await fetch('data/uw_data.json', { cache: 'no-store' }); if (r.ok) D = await r.json(); } catch (e) { /* handled below */ } }
  const main = $('#main'), nav = $('#tabs');
  if (!D) { main.innerHTML = '<p class="mute">The data file could not be loaded. If you opened this file directly, open site_preview/index.html instead.</p>'; return; }

  const M = D.meta, S = D.systems, T = D.topics, R = D.reasoning, O = D.overview;
  const isNum = v => typeof v === 'number' && isFinite(v);
  const pct = v => isNum(v) ? Math.round(v) + '%' : '–';
  const pl = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;
  const sys = k => S.find(s => s.key === k) || { name: k, short: k };
  const day = s => new Date(s + 'T00:00:00');
  const fmt = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '–';
  const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const byId = id => T.find(t => t.id === id);
  const topicHref = t => `#${t.system}/${t.id}`;
  const LAB = {}; R.why.concat(R.shaky).forEach(w => { LAB[w.key] = w.label; });

  /* ---------- pieces ---------- */
  const sec = (title, body, lede = '') => `<section class="sec">${title ? `<h2>${esc(title)}</h2>` : ''}${lede ? `<p class="lede">${lede}</p>` : ''}${body}</section>`;
  const freq = t => {
    const a = [];
    if (t.n_missed) a.push(`<b>${t.n_missed} missed</b>${t.times_missed > t.n_missed ? ` (${t.times_missed === t.n_missed + 1 && t.n_missed === 1 ? 'twice' : t.times_missed + ' times'})` : ''}`);
    if (t.n_unsure) a.push(t.n_missed ? `${t.n_unsure} right but unsure` : `<b>${t.n_unsure} right but unsure</b>`);
    a.push(`${t.n_tested} tested`);
    return a.join(' · ');
  };
  const evidence = t => `<details class="ev"><summary>Questions behind this</summary><ul>${t.evidence.map(e => `<li>${e.r === 'missed' ? 'Missed' : e.r === 'unsure' ? 'Right, but unsure' : 'Right'} · Test ${e.test}, ${fmt(e.date)} · ID ${esc(e.qid)}${isNum(e.peer) ? ` · ${pct(e.peer)} of peers right` : ''}</li>`).join('')}</ul></details>`;
  const cmp = t => t.table ? `<div class="tw"><table class="cmp"><thead><tr>${t.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.table.rows.map(r => `<tr><th>${esc(r[0])}</th>${r.slice(1).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
  const entry = (t, withSys) => `<article class="ent${t.table ? ' wide' : ''}" id="${t.id}"><h3>${esc(t.title)}</h3><p class="m">${freq(t)} · ${withSys ? `<a href="#${t.system}">${esc(sys(t.system).short)}</a>, ` : ''}${esc(t.chapter)}${t.improving ? ' · improving' : ''}</p><p class="body">${rich(t.teach)}</p>${cmp(t)}${evidence(t)}</article>`;
  const quick = t => `<details class="q" id="${t.id}"><summary>${esc(t.quick)}</summary><div class="full"><p class="small mute">${esc(t.title)} · ${freq(t)}</p><p class="body">${rich(t.teach)}</p>${cmp(t)}${evidence(t)}</div></details>`;
  const quickList = ts => { const g = new Map(); ts.forEach(t => { if (!g.has(t.chapter)) g.set(t.chapter, []); g.get(t.chapter).push(t); }); return `<div class="quick">${[...g].map(([c, l]) => `<section><h4>${esc(c)}</h4>${l.map(quick).join('')}</section>`).join('')}</div>`; };
  const gapList = (ts, withSys) => `<ol class="gaps">${ts.map((t, i) => `<li><a href="${topicHref(t)}" data-topic="${t.id}"><span class="i">${i + 1}</span><span class="g">${esc(t.gap)}</span><span class="m">${withSys ? esc(sys(t.system).short) + ' · ' : ''}${freq(t).replace(/<\/?b>/g, '')}</span></a></li>`).join('')}</ol>`;

  const mix = (a, b, t) => 'rgb(' + a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',') + ')';
  const MID = [241, 239, 233], WEAK = [207, 146, 115], STRONG = [141, 179, 162];
  const base = 100 * O.all.k / O.all.n;
  const heatColor = c => { const d = c.adj - base; return Math.abs(d) < 5 ? mix(MID, MID, 0) : mix(MID, d < 0 ? WEAK : STRONG, Math.min(1, (Math.abs(d) + 4) / 24)); };
  function heatmap(rows, cells, cols, href) {
    const at = (r, c) => cells.find(x => x.row === r && x.skill === c);
    const short = { 'Pathology and histology': 'Pathology', 'Associations and risks': 'Risks', 'Lab findings': 'Labs', Pharmacology: 'Drugs', Embryology: 'Embryo', Management: 'Workup', Mechanism: 'Mech.' };
    return `<div class="tw"><table class="heat"><thead><tr><th></th><th>All</th>${cols.map(c => `<th title="${esc(c)}">${esc(short[c] || c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${r.html || esc(r.name)}</th><td class="tot"><span title="${r.k} of ${r.n} right, peers ${pct(r.peer)}">${r.n < 3 ? `${r.k}/${r.n}` : pct(r.pct)}</span></td>${cols.map(c => {
      const x = at(r.key || r.name, c); if (!x) return '<td></td>';
      const tip = `${r.name}, ${c}: ${x.k} of ${x.n} right${x.n < 3 ? ' (too few to judge)' : ''}`, miss = x.n - x.k;
      const a = `class="${x.n < 3 ? 'few' : ''}" style="${x.n < 3 ? '' : 'background:' + heatColor(x)}" title="${esc(tip)}" aria-label="${esc(tip)}"`;
      return `<td>${miss ? `<button type="button" ${a} data-row="${esc(r.key || r.name)}" data-skill="${esc(c)}">${x.k}/${x.n}</button>` : `<span ${a}>${x.k}/${x.n}</span>`}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div><div class="key"><span><i class="sw" style="background:var(--weak)"></i>weaker</span><span><i class="sw" style="background:var(--strong)"></i>stronger</span><span><i class="sw" style="background:var(--soft)"></i>typical, or fewer than 3 questions</span><span>${href}</span></div>`;
  }
  const bars = (items, tot, link) => `<div class="bars">${items.map(w => `<${link ? `a href="#weaknesses?why=${w.key}"` : 'div'}><span class="n">${esc(w.label)}</span><span><u><i style="width:${100 * w.n / Math.max(...items.map(i => i.n), 1)}%"></i></u></span><span class="v">${w.n}${tot ? ` of ${tot}` : ''}</span></${link ? 'a' : 'div'}>`).join('')}</div>`;
  const track = r => `<div class="track" role="img" aria-label="${pct(r.pct)} right, peers ${pct(r.peer)}">${r.n < 3 ? '' : `<i class="ci" style="left:${r.lo}%;width:${r.hi - r.lo}%"></i>${isNum(r.peer) ? `<i class="exp" style="left:${r.peer}%"></i>` : ''}<i class="dot" style="left:${r.pct}%"></i>`}</div>`;
  const DKEY = '<div class="key"><span><i class="k-dot"></i>you</span><span><i class="k-exp"></i>peers on the same questions</span><span title="With few questions your true level could be anywhere in this range"><i class="k-ci"></i>likely range (90%)</span></div>';
  const dots = rows => `<div class="dp">${rows.map(r => `<span class="l">${r.html || esc(r.name)}</span><span>${track(r)}</span><span class="v">${r.n < 3 ? `<span class="mute">${r.k} of ${r.n}</span>` : `<b>${pct(r.pct)}</b><span class="mute"><em>${r.k} of ${r.n} · </em>peers ${pct(r.peer)}</span>`}</span>`).join('')}</div>${DKEY}`;
  /* lead over peers, and how much of the points peers leave behind that lead takes */
  const lead = r => r.pct - r.peer, room = r => r.peer < 100 && lead(r) > 0 ? pct(100 * lead(r) / (100 - r.peer)) : '–', signed = v => (Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '') + Math.abs(Math.round(v));
  function leads(rows, all) {
    const ok = rows.filter(r => r.n >= 10 && isNum(r.peer)).sort((a, b) => lead(b) - lead(a)), few = rows.filter(r => !ok.includes(r));
    if (!ok.length) return '<p class="mute">A comparison appears once a system has 10 questions.</p>';
    const hi = Math.max(10, ...ok.map(lead)), lo = Math.min(0, ...ok.map(lead)), x = v => 100 * (v - lo) / (hi - lo);
    const cell = r => { const d = lead(r), sure = d > 0 ? r.lo > r.peer : r.hi < r.peer, tip = `${r.name}: you ${r.pct}%, peers ${r.peer}%, ${r.n} questions${sure ? '' : '. Too close to call yet'}`;
      return `<span class="tk" role="img" title="${esc(tip)}" aria-label="${esc(tip)}"><i class="${d < 0 ? 'dn' : 'up'}${sure ? '' : ' faint'}" style="left:${x(Math.min(d, 0))}%;width:${Math.max(0.6, x(Math.max(d, 0)) - x(Math.min(d, 0)))}%"></i><i class="z" style="left:${x(0)}%"></i></span>`; };
    return `<div class="leads"><span class="h"></span><span class="h"></span><span class="h v">points ahead</span><span class="h v">room used</span>${ok.map(r => `<span class="l">${r.html || esc(r.name)}</span>${cell(r)}<span class="v"><b>${signed(lead(r))}</b></span><span class="v mute">${room(r)}</span>`).join('')}<span class="l tot">Overall</span><span class="tk tot"></span><span class="v tot"><b>${signed(lead(all))}</b></span><span class="v tot"><b>${room(all)}</b></span></div>
      <div class="key"><span>right of the line, ahead of peers</span><span><i class="sw" style="background:#8b877c;opacity:.4"></i>paler, too close to call yet</span></div>
      <p class="small mute" style="margin-top:8px;max-width:62ch">Room used: peers get ${pct(all.peer)}, which leaves ${Math.round(100 - all.peer)} points above them. You take ${Math.round(lead(all))} of those, or ${room(all)}. It makes easy and hard systems comparable.${few.length ? ` Under 10 questions, so not shown: ${few.map(r => esc(r.short)).join(', ')}.` : ''}</p>`;
  }
  function trend(tr) {
    if (tr.length < 2) return '<p class="mute small">A trend appears after two tests.</p>';
    const W = 640, H = 210, l = 34, r = 14, t = 16, b = 30, x = i => l + i * (W - l - r) / (tr.length - 1), y = v => t + (100 - v) * (H - t - b) / 100;
    const line = (k, a) => `<polyline fill="none" ${a} points="${tr.map((p, i) => isNum(p[k]) ? `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}` : '').join(' ')}"/>`, step = Math.ceil(tr.length / 12);
    return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Percent right by test, with peers">${[0, 50, 100].map(v => `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="#e0ddd5"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}${line('peer', 'stroke="#6a6a63" stroke-width="1.5" stroke-dasharray="4 4"')}${line('pct', 'stroke="#1d1d1b" stroke-width="2"')}${tr.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.pct)}" r="${Math.min(6, 2 + Math.sqrt(p.n) / 2).toFixed(1)}" fill="#1d1d1b"><title>Test ${p.block}, ${fmt(p.date)}: ${p.k} of ${p.n} (${pct(p.pct)}), peers ${pct(p.peer)}</title></circle>${(tr.length - 1 - i) % step ? '' : `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${p.block}</text>`}`).join('')}</svg><div class="key"><span><i class="k-line"></i>you</span><span><i class="k-dash"></i>peers</span><span>bigger dot, more questions · numbered by test</span></div>`;
  }

  /* ---------- Home ---------- */
  const V = {};
  V.home = () => {
    const d = O.dedicated, today = midnight(), exam = Math.round((day(M.exam_date) - today) / 864e5), dn = Math.round((today - day(M.dedicated_start)) / 864e5) + 1;
    const last = O.daily[O.daily.length - 1], isToday = +day(last.date) === +today, goal = M.bank || M.plan;
    const st = [[Math.max(0, exam), exam === 1 ? 'day to Step 1' : 'days to Step 1'], [d.n, `dedicated questions${dn > 0 ? `, day ${dn}` : ''}`], [pct(d.pct), `right in dedicated, peers ${pct(d.peer)}`]];
    if (goal) st.push([pct(100 * M.dedicated_unique / goal), M.bank ? 'of the remaining UWorld bank' : `of the ${goal.toLocaleString('en-US')} questions you plan`]);
    st.push([last.n, `questions ${isToday ? 'today' : 'on ' + fmt(last.date)}, ${pct(last.pct)} right`]);
    const top = T.filter(t => t.section === 'missed').slice(0, 7), ga = T.filter(t => t.section === 'gotaway').slice(0, 5);
    const aff = D.affirmations || [], n0 = new Date(), dayNo = Math.floor((n0.getTime() - n0.getTimezoneOffset() * 60000) / 864e5), a0 = aff.length ? aff[dayNo % aff.length] : null;
    const hello = a0 ? `<div class="hello"><span class="cap">${n0.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span><p>${esc(a0.t)}</p>${a0.c ? `<span class="small mute">${esc(a0.c)}</span>` : ''}</div>` : '';
    const e = el(hello + `<div class="strip">${st.map(([a, b]) => `<div><b>${a}</b><span>${esc(b)}</span></div>`).join('')}</div>
      <div class="cols l">${sec('What you most need to understand', gapList(top, true) + `<p class="small" style="margin-top:10px"><a href="#weaknesses">All weaknesses</a></p>`)}
      <div>${sec('Why you miss questions', bars(R.why.slice(0, 5), R.misses, true) + (R.patterns[0] ? `<p class="say">${esc(R.patterns[0].text)}</p>` : ''))}
      ${ga.length ? sec('Right, but not solid', `<ul class="short">${ga.map(t => `<li><a href="${topicHref(t)}">${esc(t.title)}</a><span class="small mute">${esc(sys(t.system).short)}</span></li>`).join('')}</ul>`) : ''}</div></div>
      <div class="cols">${sec('Systems', dots(S.map(s => ({ ...s, html: `<a href="#${s.key}">${esc(s.short)}</a>` }))))}${sec('Test by test', trend(O.trend) + (O.pre.n ? `<p class="small mute" style="margin-top:8px">The first ${pl(O.trend.filter(t => t.date < M.dedicated_start).length, 'test')} (${O.pre.n} questions, ${pct(O.pre.pct)} right) came before dedicated.</p>` : ''))}</div>`);
    return e;
  };

  /* ---------- System pages ---------- */
  const subnav = k => `<nav class="subnav" aria-label="Systems">${`<a href="#systems"${k ? '' : ' class="on"'}>All</a>`}${S.map(s => `<a href="#${s.key}"${s.key === k ? ' class="on" aria-current="page"' : ''}>${esc(s.short)}</a>`).join('')}</nav>`;
  V.systems = () => el(subnav('') + `<div class="phead"><h2>Systems</h2></div>` + S.map(s => { const ts = T.filter(t => t.system === s.key), m = ts.filter(t => t.section === 'missed').slice(0, 3);
    return `<section class="sec" style="padding-bottom:18px"><div class="cols r"><div><h3><a href="#${s.key}">${esc(s.name)}</a></h3><p class="small mute">${pl(s.n, 'question')} · ${s.n < 3 ? `${s.k} right` : `${pct(s.pct)} right, peers ${pct(s.peer)}`}</p></div><div>${m.length ? m.map(t => `<p><a href="${topicHref(t)}">${esc(t.gap)}</a></p>`).join('') : `<p class="mute">${ts.length ? `Only isolated misses so far (${ts.length}).` : 'No misses so far.'}</p>`}</div></div></section>`; }).join(''));

  const FILTER = { ch: '', skill: '' };
  V.system = (s, focus) => {
    const ts = T.filter(t => t.system === s.key), miss = ts.filter(t => t.section === 'missed'), got = ts.filter(t => t.section === 'gotaway'), low = ts.filter(t => t.section === 'quick');
    const both = miss.filter(t => t.n_unsure), out = T.filter(t => t.system !== s.key && t.also.includes(s.key));
    const lead = miss[0], ft = focus && byId(focus);
    let tab = (ft && ft.section === 'gotaway') || (!miss.length && got.length) ? 'gotaway' : 'missed'; FILTER.ch = ''; FILTER.skill = '';
    const cols = D.skills_order.filter(k => s.heat.some(h => h.skill === k) && k !== 'Other');
    const e = el(subnav(s.key) + `<div class="phead"><h2>${esc(s.name)}</h2><p><b>${s.n}</b> questions · <b>${s.n < 3 ? `${s.k} of ${s.n}` : pct(s.pct)}</b> right · peers <b>${pct(s.peer)}</b>${miss.length ? ` · <b>${miss.length}</b> main ${miss.length === 1 ? 'gap' : 'gaps'}` : ''}</p></div>
      <div class="cols r">${sec('Your biggest weaknesses', miss.length ? gapList(miss.slice(0, 5)) : `<p class="mute">${low.length || got.length ? 'Nothing has repeated here yet. The isolated misses are below.' : 'No misses here so far.'}</p>`)}
      ${sec('Where they show up', heatmap(s.chapters, s.heat, cols, 'click a cell with misses to read about it'))}</div>
      <div class="tools"><div class="seg" role="tablist"><button type="button" role="tab" data-tab="missed">What I missed<i>${miss.length}</i></button><button type="button" role="tab" data-tab="gotaway">What I got away with<i>${got.length}</i></button></div><div class="bar" style="margin:0"><select aria-label="Chapter"><option value="">All chapters</option>${s.chapters.filter(c => ts.some(t => t.cells.some(x => x[1] === c.name))).map(c => `<option>${esc(c.name)}</option>`).join('')}</select><button type="button" class="link" data-clear hidden>Show everything</button></div></div>
      <div data-list></div><p class="also" data-also></p>
      <details class="more" data-low><summary>Worth a quick look<span>${pl(low.length, 'smaller gap')}</span></summary><div class="in"></div></details>
      <details class="more"><summary>More numbers<span>chapters, question types, trend</span></summary><div class="in"><div class="cols">${sec('By chapter', dots(s.chapters))}<div>${sec('By what the question asks', dots(s.skills))}${sec('Test by test', trend(s.trend))}</div></div></div></details>`);
    const hit = t => (!FILTER.ch || t.cells.some(c => c[1] === FILTER.ch && (!FILTER.skill || c[2] === FILTER.skill)) || (!FILTER.skill && t.chapter === FILTER.ch));
    const draw = () => {
      $$('[data-tab]', e).forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
      const src = tab === 'missed' ? miss : got, l = src.filter(hit), lo = low.filter(hit), f = FILTER.ch || FILTER.skill;
      $('[data-list]', e).innerHTML = l.length ? `<div class="teach">${l.map(t => entry(t)).join('')}</div>` : `<p class="none">${f ? 'Nothing in this section for that filter.' + (lo.length ? ' See the smaller gaps below.' : '') : tab === 'missed' ? 'No repeated or major gaps here yet.' : 'Nothing here yet. This section fills in from your notes, when you got one right but wrote that you guessed or were missing something.'}</p>`;
      const also = tab === 'gotaway' ? both : out.filter(t => t.n_missed && !f);
      $('[data-also]', e).innerHTML = also.length ? (tab === 'gotaway' ? 'Also shaky, explained under What I missed: ' : 'Covered in another system: ') + also.map(t => `<a href="${topicHref(t)}">${esc(t.title)}</a>`).join(', ') : '';
      const L = $('[data-low]', e); L.hidden = !lo.length; $('.in', L).innerHTML = quickList(lo); $('summary span', L).textContent = pl(lo.length, 'smaller gap'); if (f || (!miss.length && !got.length)) L.open = true;
      $('select', e).value = FILTER.ch; const c = $('[data-clear]', e); c.hidden = !f; c.textContent = FILTER.skill ? `${FILTER.ch}, ${FILTER.skill.toLowerCase()}: show everything` : 'Show everything';
    };
    $$('[data-tab]', e).forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });
    $('select', e).onchange = x => { FILTER.ch = x.target.value; FILTER.skill = ''; draw(); };
    $('[data-clear]', e).onclick = () => { FILTER.ch = FILTER.skill = ''; $('[data-low]', e).open = false; draw(); };
    $$('.heat button', e).forEach(b => b.onclick = () => { FILTER.ch = b.dataset.row; FILTER.skill = b.dataset.skill; if (!(tab === 'missed' ? miss : got).some(hit)) tab = miss.some(hit) ? 'missed' : got.some(hit) ? 'gotaway' : tab; draw(); $('.tools', e).scrollIntoView({ block: 'start' }); });
    draw();
    if (ft && ft.section === 'quick') $('[data-low]', e).open = true;
    return e;
  };

  /* ---------- Weaknesses ---------- */
  V.weaknesses = q => {
    const f = { q: '', sys: q.get('sys') || '', ch: '', kind: '', why: q.get('why') || '', sort: 'priority', low: q.get('why') || q.get('sys') || q.get('skill') ? true : false, skill: q.get('skill') || '' };
    const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
    const e = el(`<div class="phead"><h2>Weaknesses</h2></div><div class="bar"><input type="search" placeholder="Search" aria-label="Search weaknesses"><select data-f="sys" aria-label="System">${opt('', 'All systems', f.sys)}${S.map(s => opt(s.key, s.short, f.sys)).join('')}</select><select data-f="ch" aria-label="Chapter"></select>
      <select data-f="kind" aria-label="Type">${[['', 'Missed or unsure'], ['missed', 'Missed'], ['unsure', 'Right but unsure'], ['repeat', 'Missed more than once'], ['improving', 'Improving']].map(o => opt(o[0], o[1], '')).join('')}</select>
      <select data-f="why" aria-label="Reason">${opt('', 'Any reason', f.why)}${R.why.concat(R.shaky).filter(w => w.n).map(w => opt(w.key, w.label, f.why)).join('')}</select>
      <select data-f="skill" aria-label="Question type">${opt('', 'Any question type', f.skill)}${D.skills_order.map(k => opt(k, k, f.skill)).join('')}</select>
      <select data-f="sort" aria-label="Sort">${[['priority', 'Most important first'], ['recent', 'Most recent first'], ['tested', 'Most tested first']].map(o => opt(o[0], o[1], 'priority')).join('')}</select><label class="c"><input type="checkbox" data-low${f.low ? ' checked' : ''}> Include smaller gaps</label></div><p class="small mute" data-n></p><div data-list></div>`);
    const chs = () => { const c = [...new Set(T.filter(t => !f.sys || t.system === f.sys).map(t => t.chapter))].sort(); $('[data-f=ch]', e).innerHTML = opt('', 'All chapters', '') + c.map(x => opt(x, x, f.ch)).join(''); };
    const draw = () => {
      const n = f.q.trim().toLowerCase();
      const all = T.filter(t => (!f.sys || t.system === f.sys || t.also.includes(f.sys)) && (!f.ch || t.chapter === f.ch) && (!f.why || t.why.includes(f.why)) && (!f.skill || t.cells.some(c => c[2] === f.skill))
        && (!f.kind || (f.kind === 'missed' && t.n_missed) || (f.kind === 'unsure' && t.n_unsure) || (f.kind === 'repeat' && t.times_missed > 1) || (f.kind === 'improving' && t.improving)) && (!n || [t.title, t.gap, t.teach, t.quick, t.chapter].join(' ').toLowerCase().includes(n)));
      const l = all.filter(t => f.low || n || t.section !== 'quick');
      if (f.sort === 'recent') l.sort((a, b) => b.last.localeCompare(a.last)); if (f.sort === 'tested') l.sort((a, b) => b.n_tested - a.n_tested);
      $('[data-n]', e).textContent = `${pl(l.length, 'concept')}${all.length > l.length ? `, plus ${pl(all.length - l.length, 'smaller gap')} hidden` : ''}`;
      $('[data-list]', e).innerHTML = l.length ? `<div class="teach">${l.map(t => entry(t, true)).join('')}</div>` : '<p class="none">Nothing matches.</p>';
    };
    $('input[type=search]', e).oninput = x => { f.q = x.target.value; draw(); };
    $$('[data-f]', e).forEach(x => x.onchange = () => { f[x.dataset.f] = x.value; if (x.dataset.f === 'sys') { f.ch = ''; chs(); } draw(); });
    $('[data-low]', e).onchange = x => { f.low = x.target.checked; draw(); };
    chs(); draw(); return e;
  };

  /* ---------- Reasoning ---------- */
  V.reasoning = () => {
    const sm = S.filter(s => s.misses >= 5), known = R.exposure.filter(x => x.key !== 'unknown'), enough = known.filter(x => x.n >= 15).length >= 2;
    const max = Math.max(...sm.flatMap(s => R.why.map(w => s.why[w.key] / s.misses)));
    const e = el(`<div class="phead"><h2>Reasoning</h2><p>${R.misses} misses. Reasons come from your notes for ${R.noted}; for the rest they are inferred from the answer you picked. One miss can have two reasons.</p></div>
      <div class="cols">${sec('Why you miss questions', bars(R.why, R.misses, true))}${sec('What stands out', R.patterns.slice(0, 4).map(p => `<p style="margin-bottom:12px;max-width:60ch"><a href="#weaknesses?why=${p.key}">${esc(p.text)}</a> <span class="small mute">${p.n} of ${p.of} misses, ${pl(p.systems, 'system')}</span></p>`).join('')
        + (R.weak_skill && R.strong_skill ? `<p style="max-width:60ch">By question type, you are furthest ahead of peers on <b>${esc(R.strong_skill.name.toLowerCase())}</b> (${pct(R.strong_skill.pct)} against ${pct(R.strong_skill.peer)}) and closest to them on <b>${esc(R.weak_skill.name.toLowerCase())}</b> (${pct(R.weak_skill.pct)} against ${pct(R.weak_skill.peer)}, ${R.weak_skill.n} questions).</p>` : ''))}</div>
      ${sec('What questions ask, by system', heatmap(S.map(s => ({ ...s, html: `<a href="#${s.key}">${esc(s.short)}</a>` })), R.heat, D.skills_order.filter(k => k !== 'Other'), 'right answers out of questions; click a cell with misses to read about it'))}
      ${sm.length ? sec('Why you miss them, by system', `<div class="tw"><table class="heat"><thead><tr><th></th>${R.why.map(w => `<th style="min-width:84px">${esc(w.label)}</th>`).join('')}</tr></thead><tbody>${sm.map(s => `<tr><th scope="row"><a href="#${s.key}">${esc(s.short)}</a> <span class="mute">${s.misses} misses</span></th>${R.why.map(w => { const n = s.why[w.key]; return `<td><span title="${n} of ${s.misses} ${esc(s.short)} misses" style="background:${n ? mix(MID, WEAK, (n / s.misses) / max) : 'transparent'};color:${n ? 'inherit' : 'var(--edge)'}">${n || '·'}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`, 'Systems with at least 5 misses. Darker means a larger share of that system’s misses.') : ''}
      <div class="cols">${sec('Right answers that were not solid', R.shaky.some(x => x.n) ? bars(R.shaky.filter(x => x.n), 0, true) : '<p class="mute">None noted yet.</p>', 'Only from notes where you said so.')}
      ${sec('Fresh from Anki, or remembered?', enough ? dots(known.map(x => ({ ...x, name: x.label }))) : `<p class="mute" style="max-width:60ch">Not enough notes to compare yet. So far ${known.map(x => `${x.n} ${x.key === 'recent_anki' ? 'credited to Anki that day' : x.key === 'not_reviewed' ? 'on material you had not reviewed' : 'marked ' + x.label.toLowerCase()}`).join(' and ') || 'nothing is marked'}. A comparison appears once two groups reach 15 questions.</p>`)}</div>`);
    $$('.heat button', e).forEach(b => b.onclick = () => { location.hash = `#weaknesses?sys=${b.dataset.row}&skill=${encodeURIComponent(b.dataset.skill)}`; });
    return e;
  };

  /* ---------- Analytics ---------- */
  V.analytics = () => {
    const A = D.analytics, a = O.all, B = D.benchmarks;
    const e = el(`<div class="phead"><h2>Analytics</h2><p>${a.n} questions answered (${M.unique} different ones), ${a.k} right and ${a.n - a.k} wrong.</p></div>
      <div class="strip"><div><b>${pct(a.pct)}</b><span>right overall</span></div><div><b>${pct(a.peer)}</b><span>peers on the same questions</span></div><div><b>${pct(O.dedicated.pct)}</b><span>dedicated, ${O.dedicated.n} questions</span></div><div><b>${pct(O.pre.pct)}</b><span>before dedicated, ${O.pre.n} questions</span></div><div><b>${A.time.right} s</b><span>typical time when right</span></div><div><b>${A.time.wrong} s</b><span>typical time when wrong</span></div></div>
      <div class="cols"><div>${sec('Test by test', trend(O.trend))}${sec('How far ahead of peers', leads(S.map(s => ({ ...s, html: `<a href="#${s.key}">${esc(s.short)}</a>` })), a))}</div>${sec('By system', dots(S.map(s => ({ ...s, html: `<a href="#${s.key}">${esc(s.short)}</a>` }))))}</div>
      <div class="cols">${sec('By what the question asks', dots(A.skills))}${sec('By subject', dots(A.subjects))}</div>
      <div class="cols">${sec('By difficulty', dots(A.difficulty))}${sec('Questions you have seen before', A.repeats.n ? dots([{ ...A.repeats, name: 'Repeats' }]) : '<p class="mute">No repeats yet.</p>')}</div>
      ${sec('Practice exams', B.length ? `<div class="tw"><table class="t"><thead><tr><th>Date</th><th>Exam</th><th class="num">Score</th><th class="num">% right</th><th>Section</th></tr></thead><tbody>${B.map(b => `<tr><td>${fmt(b.Date)}</td><td>${esc(b.Exam)}</td><td class="num">${esc(b.Score ?? '')}</td><td class="num">${pct(b.Percent_Correct)}</td><td>${esc([b.System_or_Discipline, b.Section_Performance].filter(Boolean).join(': '))}</td></tr>`).join('')}</tbody></table></div>` : '<div data-cb><p class="mute">None logged yet. Put NBME or UWSA score reports in a folder named Benchmarks.</p></div>')}
      <details class="more"><summary>How to read these charts</summary><div class="in" style="max-width:68ch"><p>The dot is your percent right and the tick is how other UWorld users did on the same questions. The pale bar is the range your true level probably falls in. It is wide when there are few questions, so a wide bar means wait and see.</p></div></details>`);
    cbse().then(C => { const x = $('[data-cb]', e); if (C && x) x.innerHTML = `<div class="tw"><table class="t"><thead><tr><th>Date</th><th>Exam</th><th class="num">Score</th><th class="num">Likely range</th><th class="num">Est. chance of passing</th></tr></thead><tbody>${C.exams.map(q => `<tr><td>${fmt(q.date)}, ${q.date.slice(0, 4)}</td><td>NBME CBSE</td><td class="num"><b>${q.epc}</b></td><td class="num">${q.lo}–${q.hi}</td><td class="num">${q.pass1}%</td></tr>`).join('')}</tbody></table></div><p class="small" style="margin-top:10px"><a href="#cbse">Full CBSE analysis</a></p>`; });
    return e;
  };

  /* ---------- CBSE: reads only data/cbse.json (two NBME score reports); the nightly update never touches it ---------- */
  let CB; const cbse = () => CB || (CB = window.SL_CBSE ? Promise.resolve(window.SL_CBSE) : fetch('data/cbse.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null));
  V.cbse = () => {
    const e = el('<div class="phead"><h2>CBSE</h2></div><div data-c><p class="mute">Loading…</p></div>');
    cbse().then(C => {
      const box = $('[data-c]', e); if (!C) { box.innerHTML = '<p class="mute">The CBSE data could not be loaded.</p>'; return; }
      const [m, n] = C.exams, lp = C.lowpass, X = v => Math.max(0, Math.min(100, (v - 20) * 1.25)), mid = r => (r.share[0] + r.share[1]) / 2, pts = r => (r.peer - r.nov) * mid(r) / 100;
      const gap = x => Math.round(100 * x.k / x.n - x.exp), easy = C.bands[0];
      const tr = (was, now, peer, tip) => `<div class="track" role="img" title="${esc(tip)}" aria-label="${esc(tip)}">${isNum(was) && isNum(now) ? `<i class="mv" style="left:${X(Math.min(was, now))}%;width:${Math.abs(X(now) - X(was))}%"></i>` : ''}<i class="exp" style="left:${X(peer)}%"></i>${isNum(was) ? `<i class="dot was" style="left:${X(was)}%"></i>` : ''}<i class="dot" style="left:${X(now)}%"></i></div>`;
      const KEY = `<div class="key"><span><i class="k-dot was"></i>${m.label}</span><span><i class="k-dot"></i>${n.label}</span><span><i class="k-exp"></i>comparison group, ${n.label}</span></div>`;
      const finds = l => `<ol class="gaps">${l.map((f, i) => `<li><div class="row"><span class="i">${i + 1}</span><span class="g">${esc(f.h)}</span><span class="m">${esc(f.t)}</span></div></li>`).join('')}</ol>`;
      /* score against the low-pass range */
      const W = 560, H = 132, l = 58, r = 40, x = v => l + (v - 40) * (W - l - r) / 50, row = (q, y) => `<text x="0" y="${y + 4}" class="lab">${fmt(q.date)}</text><line x1="${x(q.lo)}" x2="${x(q.hi)}" y1="${y}" y2="${y}" stroke="#c9c5bb" stroke-width="5" stroke-linecap="round"/><circle cx="${x(q.epc)}" cy="${y}" r="6" fill="#1d1d1b" stroke="#fbfaf7" stroke-width="2"><title>${fmt(q.date)}: ${q.epc}, likely range ${q.lo}–${q.hi}</title></circle><text x="${x(q.hi) + 10}" y="${y + 5}" class="val">${q.epc}</text>`;
      const score = `<svg class="trend cb" viewBox="0 0 ${W} ${H}" role="img" aria-label="CBSE score ${m.epc} in ${m.label} and ${n.epc} in ${n.label}, against the Step 1 low-pass range of about ${lp[0]} to ${lp[1]}"><rect x="${x(lp[0])}" y="20" width="${x(lp[1]) - x(lp[0])}" height="${H - 46}" fill="#f1efe9"/><text x="${(x(lp[0]) + x(lp[1])) / 2}" y="13" text-anchor="middle">low-pass range</text>${[40, 50, 60, 70, 80, 90].map(v => `<line x1="${x(v)}" x2="${x(v)}" y1="${H - 26}" y2="${H - 21}" stroke="#c9c5bb"/><text x="${x(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join('')}<line x1="${l}" x2="${W - r}" y1="${H - 26}" y2="${H - 26}" stroke="#e0ddd5"/>${row(m, 44)}${row(n, 80)}</svg><div class="key"><span><i class="k-dot"></i>score</span><span><i class="k-ci"></i>likely range if retaken with no new learning</span></div>
        <p class="say">NBME's estimate of passing Step 1 if taken within a week rose from <b>${m.pass1}%</b> to <b>${n.pass1}%</b>, and to ${n.pass4}% with four more weeks of study.</p>`;
      /* difficulty */
      const p100 = b => 100 * b.k / b.n, bands = `<div class="dp b">${C.bands.map(b => `<span class="l"><span>${esc(b.name)}<small>${esc(b.note)}</small></span></span><span>${tr(p100(b.may), p100(b.nov), b.nov.exp, `${b.name}: ${m.label} ${b.may.k} of ${b.may.n}, ${n.label} ${b.nov.k} of ${b.nov.n}, average student ${Math.round(b.nov.exp)}%`)}</span><span class="v"><b>${pct(p100(b.nov))}</b><span class="mute">was ${pct(p100(b.may))} · average ${pct(b.nov.exp)}</span></span>`).join('')}</div>${KEY.replace('comparison group', 'average student')}
        <p class="say">Behind an average student by <b>${C.bands.map(b => `${Math.max(0, Math.round(b.nov.exp * b.nov.n / 100 - b.nov.k))} ${b.name.toLowerCase()}`).join(', ')}</b> questions in ${n.label}. In ${m.label} it was ${C.bands.map(b => Math.round(b.may.exp * b.may.n / 100 - b.may.k)).join(', ')}.</p>`;
      /* systems and disciplines, with today's UWorld figures beside them */
      const uw = (r, pool) => { const a = pool.filter(s => r.uw.includes(s.key || s.name)), k = a.reduce((t, s) => t + s.k, 0), q = a.reduce((t, s) => t + s.n, 0); if (q < 10) return '<span class="mute">–</span>';
        const pr = a.reduce((t, s) => t + s.peer * s.n, 0) / q, v = 100 * k / q, tip = a.map(s => `${s.short || s.name}: ${pct(s.pct)} of ${s.n}, peers ${pct(s.peer)}`).join('; ');
        return `<span title="${esc(tip)}"><b>${pct(v)}</b> <span class="mute">${signed(v - pr)} · ${q}</span></span>`; };
      const grid = (rows, pool, add) => `<div class="tw"><div class="cx${add ? '' : ' no-pts'}"><span class="h"></span><span class="h"></span><span class="h v x">${m.label}</span><span class="h v">${n.label}</span><span class="h v x">Group</span>${add ? '<span class="h v">Points available</span>' : ''}<span class="h v x">UWorld now</span>${rows.slice().sort((a, b) => pts(b) - pts(a)).map(r => { const tip = `${r.name}: ${isNum(r.may) ? `${m.label} ${r.may}, ` : ''}${n.label} ${r.nov}, comparison group ${r.peer}${r.low ? '. NBME marks this below the comparison group' : ''}`;
        return `<span class="l"><span>${esc(r.short)}<small>${r.share[0]}–${r.share[1]}% of exam</small></span></span><span>${tr(r.may, r.nov, r.peer, tip)}</span><span class="v mute x">${isNum(r.may) ? r.may : '–'}</span><span class="v"><b>${r.nov}</b></span><span class="v mute x">${r.peer}</span>${add ? `<span class="v">${pts(r) > 0.05 ? (r.low ? `<b>${pts(r).toFixed(1)}</b>` : `<span class="mute">${pts(r).toFixed(1)}</span>`) : '<span class="mute">ahead</span>'}</span>` : ''}<span class="v u x">${r.uw.length ? uw(r, pool) : '<span class="mute">–</span>'}</span>`; }).join('')}</div></div>`;
      const sub = C.sub, subs = `<p class="cap" style="margin:22px 0 6px">${esc(sub.title)}</p><div class="dp" style="max-width:700px">${sub.rows.map(s => `<span class="l">${esc(s.name)}</span><span>${tr(null, 100 * s.k / s.n, s.exp, `${s.name}: ${s.k} of ${s.n}, average student ${s.exp}%`)}</span><span class="v"><b>${pct(100 * s.k / s.n)}</b><span class="mute"><em>${s.k} of ${s.n} · </em>average ${s.exp}%</span></span>`).join('')}</div>`;
      const T = C.topics, li = (a, b) => `<li><span>${a}</span><span class="small mute">${b}</span></li>`;
      box.innerHTML = `<div class="strip"><div><b>${n.epc}</b><span>${fmt(n.date)}, likely range ${n.lo}–${n.hi}</span></div><div><b>+${n.epc - m.epc}</b><span>since ${fmt(m.date)} (${m.epc})</span></div><div><b>${n.pass1}%</b><span>estimated chance of passing, was ${m.pass1}%</span></div><div><b>${signed(gap(n))}</b><span>against an average student, was ${signed(gap(m))}</span></div><div><b>${easy.nov.n - easy.nov.k}</b><span>easy questions missed, was ${easy.may.n - easy.may.k}</span></div></div>
        <div class="cols l">${sec('What the two exams show', finds(C.findings))}<div>${sec('Score and the pass line', score)}${sec('By question difficulty', bands, 'Difficulty is the share of students nationally who get the question right.')}</div></div>
        <div class="cols l">${sec('What to work on', finds(C.actions))}<div>${sec('What is working', `<ul class="short stack">${C.strengths.map(t => `<li><span>${esc(t.t)}<small>${esc(t.d)}</small></span></li>`).join('')}</ul>`)}${sec('Easy points missed in November', `<ul class="short">${C.easy.map(t => li(esc(t.t), `${t.p}% nationally`)).join('')}</ul>`)}</div></div>
        ${sec('By system', grid(C.systems, S, true) + KEY + `<p class="small mute" style="margin-top:8px;max-width:78ch">Points available: the gap to the comparison group times that system's share of the exam. Bold where NBME marks you statistically below the group. UWorld now: your percent right in that system today, your lead over UWorld peers, and the number of questions.</p>` + subs)}
        ${sec('By discipline', grid(C.disciplines, D.analytics.subjects, false) + `<p class="small mute" style="margin-top:8px;max-width:78ch">Sorted by gap times share of exam. ${esc(C.splitNote)}</p>`)}
        <div class="cols l">${sec('Where reasoning breaks down', finds(C.reasoning))}${sec('Why you miss UWorld questions', bars(R.why.slice(0, 5), R.misses, true) + `<p class="small mute" style="margin-top:10px;max-width:56ch">The score reports do not show which answer you chose. These are your own notes on ${R.misses} UWorld misses. <a href="#reasoning">Reasoning</a></p>`)}</div>
        ${sec('Topics that came up on both exams', `<div class="cols3"><div><h4>Still missing</h4><ul class="short">${T.still.map(t => li(esc(t.t), `${t.k} of ${t.n} · ${t.p}% nationally`)).join('')}</ul></div><div><h4>Turned around</h4><ul class="short">${T.fixed.map(t => li(esc(t.t), `${t.a} → ${t.b}`)).join('')}</ul></div><div><h4>Slipped</h4><ul class="short">${T.slipped.map(t => li(esc(t.t), `${t.a} → ${t.b}`)).join('')}</ul><p class="small mute" style="margin-top:10px">${esc(T.slipNote)}</p></div></div>`, 'Right answers out of questions on that topic. Both exams together, or May then November where there is an arrow.')}
        <details class="more"><summary>How these were calculated</summary><div class="in" style="max-width:72ch">${C.notes.map(t => `<p style="margin-bottom:10px">${esc(t)}</p>`).join('')}</div></details>`;
    });
    return e;
  };

  /* ---------- All questions ---------- */
  V.questions = () => {
    const f = { q: '', sys: '', res: '', key: 'block', d: -1, n: 150 };
    const C = [['qid', 'ID'], ['block', 'Test', 1], ['date', 'Date'], ['system', 'System'], ['chapter', 'Chapter'], ['concept', 'What it tested'], ['skill', 'Type'], ['result', 'Result'], ['mine', 'Yours'], ['key', 'Answer'], ['peer', 'Peers', 1], ['time', 'Time', 1]];
    const e = el(`<div class="phead"><h2>All questions</h2></div><div class="bar"><input type="search" placeholder="Search ID, concept, chapter" aria-label="Search questions"><select data-f="sys" aria-label="System"><option value="">All systems</option>${S.map(s => `<option value="${s.key}">${esc(s.short)}</option>`).join('')}</select><select data-f="res" aria-label="Result"><option value="">Right and wrong</option><option value="Correct">Right</option><option value="Incorrect">Wrong</option></select><span class="small mute" data-n></span></div><div class="tw" data-list></div><p style="margin-top:12px"><button type="button" class="btn" data-more>Show more</button></p>`);
    const draw = () => {
      const n = f.q.trim().toLowerCase(), l = D.attempts.filter(a => (!f.sys || a.system === f.sys) && (!f.res || a.result === f.res) && (!n || [a.qid, a.concept, a.chapter, a.skill].join(' ').toLowerCase().includes(n)));
      l.sort((a, b) => { const x = a[f.key], y = b[f.key]; return x == null ? 1 : y == null ? -1 : f.d * (isNum(x) && isNum(y) ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })); });
      $('[data-n]', e).textContent = pl(l.length, 'question'); $('[data-more]', e).hidden = l.length <= f.n;
      $('[data-list]', e).innerHTML = `<table class="t"><thead><tr>${C.map(c => `<th class="${c[2] ? 'num' : ''}"><button type="button" data-k="${c[0]}">${c[1]}${f.key === c[0] ? (f.d > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead><tbody>${l.slice(0, f.n).map(a => { const t = a.topics.length && byId(a.topics[0]); return `<tr><td>${esc(a.qid)}</td><td class="num">${a.block}</td><td>${fmt(a.date)}</td><td><a href="#${a.system}">${esc(sys(a.system).short)}</a></td><td>${esc(a.chapter)}</td><td class="w">${t ? `<a href="${topicHref(t)}">${esc(a.concept)}</a>` : esc(a.concept)}</td><td>${esc(a.skill)}</td><td class="${a.result === 'Correct' ? 'ok' : 'no'}">${a.result === 'Correct' ? 'Right' : a.result === 'Incorrect' ? 'Wrong' : esc(a.result)}</td><td>${esc(a.mine)}</td><td>${esc(a.key)}</td><td class="num">${pct(a.peer)}</td><td class="num">${isNum(a.time) ? a.time + ' s' : '–'}</td></tr>`; }).join('')}</tbody></table>`;
      $$('[data-k]', e).forEach(b => b.onclick = () => { if (f.key === b.dataset.k) f.d = -f.d; else { f.key = b.dataset.k; f.d = 1; } draw(); });
    };
    $('input', e).oninput = x => { f.q = x.target.value; draw(); };
    $$('[data-f]', e).forEach(x => x.onchange = () => { f[x.dataset.f] = x.value; draw(); });
    $('[data-more]', e).onclick = () => { f.n += 300; draw(); };
    draw(); return e;
  };

  /* ---------- Schedule: reads only data/schedule.json; no other view uses that file ---------- */
  V.schedule = () => {
    const e = el('<div class="phead"><h2>Schedule</h2></div><div data-s><p class="mute">Loading…</p></div>');
    const draw = P => {
      const box = $('[data-s]', e); if (!P || !(P.days || []).length) { box.innerHTML = '<p class="mute">The schedule could not be loaded.</p>'; return; }
      const now = midnight(), iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, t = iso(now), num = n => n.toLocaleString('en-US');
      const shift = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; }, name = k => ((P.blocks || []).find(b => b.color === k) || {}).name;
      const first = day(P.days[0].date), end = day(P.days[P.days.length - 1].date), at = Object.fromEntries(P.days.map(d => [d.date, d]));
      const cells = []; for (let d = shift(first, -first.getDay()); d <= shift(end, 6 - end.getDay()); d = shift(d, 1)) cells.push(d);
      const cal = cells.map((d, i) => { const k = iso(d), x = at[k], lab = i === 0 || d.getDate() === 1 ? fmt(k) : d.getDate(), c = x ? x.colors : [];
        return x ? `<button type="button" class="c-${esc(c[0])}${k === t ? ' now' : ''}${k < t ? ' past' : ''}" data-day="${k}"${k === t ? ' aria-current="date"' : ''} aria-label="${esc(`${fmt(k)}, ${x.label}`)}"><b>${lab}</b><span>${esc(x.label)}</span></button>` : `<div><b>${lab}</b></div>`; }).join('');
      const row = d => `<article class="day${d.date === t ? ' now' : ''}" id="d${d.date}"><div class="when"><b>${day(d.date).toLocaleDateString('en-US', { weekday: 'short' })}</b> ${fmt(d.date)}${d.date === t ? '<span>today</span>' : ''}</div><div class="what">${d.chapters ? `<p class="sys">${d.colors.map(c => `<i class="c-${esc(c)}"></i>${esc(name(c) || c)}`).join(' &nbsp; ')}</p>${d.chapters.map(c => `<p><b>${esc(c.book)}:</b> ${esc(c.list)}</p>`).join('')}` : `<p class="sys"><i class="c-${esc(d.colors[0])}"></i>${esc(d.title || d.label)}</p><p>${esc(d.note || '')}</p>`}</div><div class="load">${d.questions ? `<p><b>${d.questions} questions</b> <span class="mute">${pl(d.blocks, 'block')}</span></p><p class="mute">${esc(d.uworld)}</p><p class="mute">About ${d.hours} h · ${num(d.cards)} cards</p>` : ''}</div></article>`;
      const total = P.days.reduce((a, d) => a + (d.questions || 0), 0); let run = 0;
      const weeks = []; for (let i = 0; i < P.days.length; i += 7) weeks.push(P.days.slice(i, i + 7));
      const cur = weeks.findIndex(w => w.some(d => d.date === t));
      const wk = weeks.map((w, i) => { const q = w.reduce((a, d) => a + (d.questions || 0), 0); run += q; return `<details class="more"${i === Math.max(0, cur) ? ' open' : ''}><summary>Week ${i + 1}<span>${fmt(w[0].date)} – ${fmt(w[w.length - 1].date)} · ${num(q)} questions · ${num(run)} of ${num(total)} planned by the end</span></summary>${w.map(row).join('')}</details>`; }).join('');
      const B = P.blocks || [], sum = k => num(B.reduce((a, b) => a + b[k], 0));
      box.innerHTML = `<div class="tw"><div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<em>${x}</em>`).join('')}${cal}</div></div><div class="weeks">${wk}
        ${B.length ? `<details class="more"><summary>System blocks<span>dates, chapters, cards, questions</span></summary><div class="tw"><table class="t"><thead><tr><th>Block</th><th>Dates</th><th class="num">Chapters</th><th class="num">AnKing cards</th><th class="num">Questions</th></tr></thead><tbody>${B.map(b => `<tr><td class="sys"><i class="c-${esc(b.color)}"></i>${esc(b.name)}</td><td>${esc(b.dates)}</td><td class="num">${b.chapters}</td><td class="num">${num(b.cards)}</td><td class="num">${num(b.questions)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td></td><td class="num"><b>${sum('chapters')}</b></td><td class="num"><b>${sum('cards')}</b></td><td class="num"><b>${sum('questions')}</b></td></tr></tbody></table></div><p class="small mute" style="margin:10px 0 20px">${esc(P.blocks_note || '')}</p></details>` : ''}
        ${(P.tips || []).length ? `<details class="more"><summary>${esc(P.tips_title || 'Notes')}</summary><ul class="tips">${P.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}</div>`;
      $$('[data-day]', box).forEach(b => b.onclick = () => { const x = document.getElementById('d' + b.dataset.day); x.closest('details').open = true; $$('.day.hit', box).forEach(y => y.classList.remove('hit')); x.classList.add('hit'); x.scrollIntoView({ block: 'center' }); });
    };
    if (window.SL_SCHEDULE) draw(window.SL_SCHEDULE); else fetch('data/schedule.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null).then(draw);
    return e;
  };

  /* ---------- routing ---------- */
  const tabs = [['home', 'Home'], ['systems', 'Systems'], ['weaknesses', 'Weaknesses'], ['reasoning', 'Reasoning'], ['analytics', 'Analytics'], ['cbse', 'CBSE'], ['questions', 'All questions'], ['schedule', 'Schedule']];
  const OLD = { today: 'home', overview: 'analytics', traps: 'weaknesses', all: 'questions', benchmarks: 'analytics', renal: 'renal', blood: 'heme', multi: 'path', humdev: 'repro', social: 'biostats', biostat: 'biostats', found: 'biochem', resp: 'pulm', immuno: 'micro', cns: 'neuro', practice: 'home', rapid: 'home' };
  nav.innerHTML = tabs.map(t => `<a href="#${t[0]}" data-k="${t[0]}">${t[1]}</a>`).join('');
  function route() {
    let [path, qs] = location.hash.slice(1).split('?'), [key, focus] = (path || 'home').split('/');
    if (!S.some(s => s.key === key) && !tabs.some(t => t[0] === key)) key = OLD[key] || 'home';
    const s = S.find(x => x.key === key);
    $$('a', nav).forEach(a => { const on = a.dataset.k === (s ? 'systems' : key); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    main.replaceChildren(s ? V.system(s, focus) : V[key](new URLSearchParams(qs || '')));
    document.title = `${s ? s.name : tabs.find(t => t[0] === key)[1]} · Study Log`;
    const x = focus && document.getElementById(focus);
    if (x) { if (x.tagName === 'DETAILS') x.open = true; x.classList.add('hit'); x.scrollIntoView({ block: 'start' }); } else window.scrollTo(0, 0);
    $$('.subnav a.on, nav.tabs a.on').forEach(a => { const p = a.parentNode; if (p.scrollWidth > p.clientWidth) p.scrollLeft = a.offsetLeft - 40; });
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); } });
  $('#foot').innerHTML = `${window.SL_PREVIEW ? 'Local preview. ' : ''}Updated ${fmt(M.date_to)}. Teaching notes are paraphrased for review; check anything surprising against your main source.${window.SL_PREVIEW ? '' : ' <a href="archive.html">Archive</a>'}`;
  route();
})();
