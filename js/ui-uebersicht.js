// Airlinespieli – Oberfläche: Übersicht und Karte
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Übersicht ----------
  function vHome() {
    const L = S.last;
    let h = '';
    if (!S.routes.length) {
      h += `<section class="card start"><h2>So startest du</h2><ol class="steps">
        <li><b>Ziel suchen.</b> Unter <a href="#" data-a="go" data-v="routes">Routen</a> siehst du alle Ziele ab deiner Basis ${esc(AP[S.hub].city)} mit Nachfrage, Konkurrenz und Slots. Ziele ohne Slot-Engpass kannst du sofort anfliegen.</li>
        <li><b>Route eröffnen.</b> Weise eines deiner Flugzeuge zu und wähle die Abflugzeit. Beachte das Nachtflugverbot und lege Abflüge so, dass Umsteiger in ${esc(AP[S.hub].city)} gute Anschlüsse haben.</li>
        <li><b>Kerosin einkaufen.</b> Im <a href="#" data-a="go" data-v="market">Markt</a> günstig auf Vorrat kaufen. Fehlt Kerosin, kaufst du es teuer am Spotmarkt.</li>
        <li><b>Woche simulieren.</b> Unten rechts, oder mit <b>▶ Auto</b> (Leertaste) laufen die Wochen von selbst. Der Auto-Modus hält bei Krisen, bei leerer Kasse und wenn du ein Fenster öffnest.</li>
        <li><b>Personal im Blick behalten.</b> Unter Personal stellst du die Löhne ein. Die erste Woche kostet extra, weil du Leute einstellst.</li></ol></section>`;
    }
    if (S.scen) {
      const sc = S.scen, D = G.SCEN[sc.id];
      if (D) h += `<section class="card ${sc.state === 'won' ? 'won' : sc.state === 'lost' ? 'alert' : ''}"><div class="cardhead"><h2>Szenario: ${esc(D.name)}</h2><span class="chip">${sc.state === 'won' ? 'Geschafft' : sc.state === 'lost' ? 'Nicht geschafft' : `noch ${Math.max(0, sc.until - S.week + 1)} Wochen`}</span></div>
        <p><b>Ziel:</b> ${esc(D.goal)}</p>${sc.prog ? `<p class="muted">${esc(sc.prog)}</p>` : ''}</section>`;
    }
    if ((S.crises || []).some(c => c.until >= S.week)) h += `<section class="card alert"><h2>Krise</h2>${activeCrises()}</section>`;
    {
      const dn = S.fleet.filter(q => G.isDown(S, q));
      if (dn.length) h += `<p class="muted">In der Werft: ${dn.map(q => `${esc(q.reg)} (${esc(q.mnt.kind)})`).join(', ')}.</p>`;
    }
    h += `<section class="kpis">
      ${kpi('Ergebnis letzte Woche', L ? money(L.profit) : '–', L ? (L.profit >= 0 ? 'good' : 'bad') : '')}
      ${kpi('Passagiere', L ? fmt(L.pax) : '–', '', L ? `davon ${fmt(L.transit)} Umsteiger` : 'noch keine Woche gespielt')}
      ${kpi('Auslastung', L ? pct(L.lf) : '–', L ? lfClass(L.lf) : '')}
      ${kpi('Routen · Flotte', `${S.routes.length} · ${S.fleet.length}`, '', `${Object.keys(S.bases).length} Basis${Object.keys(S.bases).length > 1 ? 'en' : ''} · ${G.slotsUsed(S, S.hub)} von ${G.slotsOwned(S, S.hub)} Slots in ${esc(AP[S.hub].city)} genutzt`)}
    </section>`;
    h += vGoals();
    h += vFactors();
    h += `<section class="card"><div class="cardhead"><h2>Ergebnis pro Woche</h2><span class="muted">letzte 26 Wochen</span></div>${bars(S.hist.slice(-26).map(x => x.profit), { label: 'Wochenergebnis' })}</section>`;
    const ev = S.events.filter(e => e.until >= S.week);
    if (ev.length) h += `<section class="card"><h2>Laufende Ereignisse</h2><ul class="log">${ev.map(e => `<li class="l-warn">${esc(e.m)}</li>`).join('')}</ul></section>`;
    h += `<section class="card"><h2>Meldungen</h2><ul class="log">${S.log.slice(0, 18).map(l => `<li class="l-${l.t}"><span class="lw">${G.weekLabel(S, l.w).replace('KW ', 'KW')}</span>${esc(l.m)}</li>`).join('')}</ul></section>`;
    return h;
  }
  function vGoals() {
    const done = S.goals || {};
    const open = G.GOALS.filter(g => !done[g.id]);
    const n = G.GOALS.length - open.length;
    const rw = g => [g.cash ? money(g.cash) : '', g.rep ? `+${g.rep} Ruf` : ''].filter(Boolean).join(' · ');
    return `<section class="card"><div class="cardhead"><h2>Ziele</h2><span class="muted">${n} von ${G.GOALS.length} erreicht</span></div>
      ${meter(n, G.GOALS.length, 'me')}
      <ul class="goals">${open.slice(0, 3).map(g => `<li><span>${esc(g.t)}</span><b class="num">${rw(g)}</b></li>`).join('')}</ul>
      ${n ? `<details><summary>Erreichte Ziele</summary><ul class="goals done">${G.GOALS.filter(g => done[g.id]).map(g => `<li><span>${esc(g.t)}</span><small>${G.weekLabel(S, done[g.id])}</small></li>`).join('')}</ul></details>` : ''}</section>`;
  }
  function vFactors() {
    const F = G.factors(S);
    const val = it => it.raw != null ? it.raw : '×' + it.v.toFixed(2).replace('.', ',');
    const tone = it => it.bad ? 'bad' : it.raw != null ? '' : (it.inv ? (it.v < 0.98 ? 'good' : it.v > 1.02 ? 'bad' : '') : (it.v > 1.02 ? 'good' : it.v < 0.98 ? 'bad' : ''));
    return `<section class="card"><div class="cardhead"><h2>Einflussfaktoren</h2><span class="muted">wirken auf deine Airline</span></div>
      <div class="factors">${F.map(g => `<div class="fgroup"><h3>${g.group}</h3>${g.items.map(it => `<div class="frow"><span>${esc(it.name)}<small>${esc(it.txt)}</small></span><b class="num ${tone(it)}">${val(it)}</b></div>`).join('')}</div>`).join('')}</div>
      <p class="muted">×1,00 ist normal. Grün hilft dir, rot schadet dir.</p></section>`;
  }
  function kpi(label, val, cls, sub) {
    return `<div class="kpi"><span class="lbl">${label}</span><span class="val num ${cls || ''}">${val}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
  }

  // ---------- Karte ----------
  const REGIONS = {
    world: { l: 'Welt', vb: [-125, -72, 300, 125] },
    eu: { l: 'Europa', vb: [-12, -66, 52, 36] },
    me: { l: 'Nahost & Afrika', vb: [-22, -45, 85, 85] },
    as: { l: 'Asien', vb: [40, -50, 110, 72] },
    am: { l: 'Amerika', vb: [-125, -55, 95, 95] },
  };
  // Nachtrag 4 C: Filter (meine, grosse, Region, Allianz/Konkurrenz, Suche). Auswahl wird gemerkt.
  let mapF = (() => { try { return Object.assign({ show: 'all', who: '', q: '' }, JSON.parse(localStorage.getItem('ah-mapf') || '{}')); } catch (e) { return { show: 'all', who: '', q: '' }; } })();
  try { const r0 = localStorage.getItem('ah-mapr'); if (r0 && REGIONS[r0]) region = r0; } catch (e) { /* privat */ }
  function mapSave() { try { localStorage.setItem('ah-mapf', JSON.stringify(mapF)); localStorage.setItem('ah-mapr', region); } catch (e) { /* privat */ } }
  const MAP_BIG = c => AP[c].pop >= 3 || G.apRoutesN(c) >= 60;
  function vMap() {
    const R = REGIONS[region], [x0, y0, w, h] = R.vb;
    const r = w / 160;
    const net = {}; S.routes.forEach(rt => { net[rt.a] = rt; net[rt.b] = rt; });
    const q = (mapF.q || '').trim().toLowerCase();
    const hit = c => !q || c.toLowerCase().includes(q) || AP[c].city.toLowerCase().includes(q) || (G.ccName ? String(G.ccName(AP[c].cc) || '').toLowerCase().includes(q) : false);
    // Allianz / Konkurrenz: Ziele ab deinen Basen, die Partner bzw. andere Airlines fliegen
    const who = {}, warcs = [];
    if (mapF.who) for (const b in S.bases) for (const c of G.CODES) {
      if (c === b) continue;
      const cs = G.carriersOn(S, b, c); if (!cs.length) continue;
      const al = cs.filter(n => G.isAllied(S, n)), co = cs.filter(n => !G.isAllied(S, n));
      const list = mapF.who === 'ally' ? al : co; if (!list.length) continue;
      who[c] = (who[c] || []).concat(list); warcs.push([b, c, list.length]);
    }
    const show = c => {
      if (S.bases[c]) return true;
      if (!hit(c)) return false;
      if (mapF.show === 'mine' && !net[c]) return false;
      if (mapF.show === 'big' && !MAP_BIG(c) && !net[c]) return false;
      if (mapF.who && !who[c] && !net[c]) return false;
      return true;
    };
    const arc = (a, b, cls) => {
      const H = AP[a], D = AP[b], x1 = H.lon, y1 = -H.lat, x2 = D.lon, y2 = -D.lat;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1);
      return `<path d="M${x1} ${y1}Q${mx.toFixed(2)} ${(my - len * 0.18).toFixed(2)} ${x2} ${y2}" class="${cls}"/>`;
    };
    let arcs = '';
    if (mapF.who) for (const [b, c, n] of warcs) if (show(c)) arcs += arc(b, c, `arc ${mapF.who === 'ally' ? 'ally' : 'comp'}${n > 2 ? ' thick' : ''}`);
    for (const rt of S.routes) if (!q || hit(rt.a) || hit(rt.b)) arcs += arc(rt.a, rt.b, `arc${rt.last && rt.last.profit < 0 ? ' loss' : ''}`);
    let dots = '', labels = '', n = 0;
    for (const c of G.CODES) {
      if (!show(c)) continue;
      n++;
      const A = AP[c], mine = !!net[c], hub = !!S.bases[c], big = MAP_BIG(c);
      const rr = hub ? r * 1.8 : mine ? r * 1.25 : big ? r * 1.05 : r * 0.8;
      const tip = `${A.city} (${c})${who[c] ? ` · ${mapF.who === 'ally' ? 'Partner' : 'Konkurrenz'}: ${[...new Set(who[c])].slice(0, 4).join(', ')}` : ''}`;
      dots += `<g class="ap${mine ? ' mine' : ''}${hub ? ' hub' : ''}${A.slot >= 2 ? ' tight' : ''}${q && hit(c) ? ' found' : ''}${who[c] ? ' ' + (mapF.who === 'ally' ? 'wally' : 'wcomp') : ''}" data-a="dest" data-c="${c}" tabindex="0" role="button" aria-label="${esc(tip)}"><title>${esc(tip)}</title>
        <circle cx="${A.lon}" cy="${-A.lat}" r="${(r * 2.4).toFixed(2)}" class="hit"/><circle cx="${A.lon}" cy="${-A.lat}" r="${rr.toFixed(2)}"/></g>`;
      if (mine || hub || (q && hit(c)) || (mapF.show === 'big' && big && region !== 'world')) labels += `<text x="${A.lon + r * 1.8}" y="${-A.lat + r * 0.9}" style="font-size:${(r * 3.4).toFixed(2)}px">${c}</text>`;
    }
    const segB = (k, v, l) => `<button data-a="mapf" data-k="${k}" data-v="${v}" aria-pressed="${mapF[k] === v}">${l}</button>`;
    return `<section class="mapwrap">
      <div class="seg" role="tablist">${Object.entries(REGIONS).map(([k, v]) => `<button data-a="region" data-r="${k}" aria-pressed="${k === region}">${v.l}</button>`).join('')}</div>
      <div class="mapfilt"><span class="seg">${segB('show', 'all', 'Alle')}${segB('show', 'mine', 'Nur meine')}${segB('show', 'big', 'Nur grosse')}</span>
        <span class="seg">${segB('who', '', 'Ohne Fremde')}${segB('who', 'ally', 'Allianz')}${segB('who', 'comp', 'Konkurrenz')}</span>
        <input type="search" id="mapq" placeholder="Suche: Code, Stadt …" value="${esc(mapF.q || '')}" aria-label="Flughafen suchen"><span class="muted small">${n} Flughäfen</span></div>
      <svg class="map" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="xMidYMid meet">
        <rect x="-200" y="-100" width="400" height="200" class="sea"/>
        <path d="${window.WORLD_PATH}" class="land"/>
        ${arcs}${dots}<g class="lbls">${labels}</g>
      </svg>
      <p class="legend"><span><i class="lg hub"></i>deine Basen</span><span><i class="lg mine"></i>deine Ziele</span><span><i class="lg tight"></i>Slots knapp</span>${mapF.who === 'ally' ? '<span><i class="lg wally"></i>Partner fliegen ab deinen Basen</span>' : mapF.who === 'comp' ? '<span><i class="lg wcomp"></i>Konkurrenz fliegt ab deinen Basen</span>' : ''}<span><i class="lg"></i>weitere Flughäfen</span></p>
      <p class="muted center">Tippe auf einen Flughafen für die Marktanalyse. Filter und Region werden gemerkt.</p>
    </section>`;
  }
