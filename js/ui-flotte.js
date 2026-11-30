// Airlinespieli – Oberfläche: Basen, Flotte, Allianz
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Basen ----------
  function timelineSvg(code) {
    const T = G.timeline(S, code);
    const W = 360, H = 120, x = h => 14 + h / 24 * (W - 28), mid = 60;
    const cf = G.curfewOf(code);
    let g = '';
    if (cf && cf[0] !== cf[1]) {
      const band = (a, b) => `<rect x="${x(a).toFixed(1)}" y="16" width="${(x(b) - x(a)).toFixed(1)}" height="88" class="curfew"/>`;
      g += cf[0] > cf[1] ? band(cf[0], 24) + band(0, cf[1]) : band(cf[0], cf[1]);
    }
    for (let h = 0; h <= 24; h += 3) g += `<line x1="${x(h)}" x2="${x(h)}" y1="${mid - 3}" y2="${mid + 3}" class="tick"/><text x="${x(h)}" y="${H - 2}" class="tl">${String(h % 24).padStart(2, '0')}</text>`;
    g += `<line x1="${x(0)}" x2="${x(24)}" y1="${mid}" y2="${mid}" class="axis"/>`;
    T.arr.forEach((m, i) => { g += `<line x1="${x(m.h).toFixed(1)}" x2="${x(m.h).toFixed(1)}" y1="${mid - 6}" y2="${mid - 26 - (i % 3) * 8}" class="arrl"><title>an ${G.hm(m.h)} aus ${m.from}</title></line>`; });
    T.dep.forEach((m, i) => { g += `<line x1="${x(m.h).toFixed(1)}" x2="${x(m.h).toFixed(1)}" y1="${mid + 6}" y2="${mid + 26 + (i % 3) * 8}" class="depl"><title>ab ${G.hm(m.h)} nach ${m.to}</title></line>`; });
    g += `<text x="${W - 14}" y="12" class="tl end">Ankünfte ▲</text><text x="${W - 14}" y="${H - 14}" class="tl end">Abflüge ▼</text>`;
    return `<svg class="timeline" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tagesablauf ${esc(AP[code].city)}">${g}</svg>
      <p class="legend"><span><i class="lg arr"></i>Ankünfte</span><span><i class="lg dep"></i>Abflüge</span>${cf ? '<span><i class="lg cf"></i>Nachtflugverbot</span>' : ''}</p>`;
  }
  function sheetBase(code) {
    const rs = S.routes.filter(r => r.a === code || r.b === code);
    const T = G.timeline(S, code);
    const own = S.slots[code];
    return `<div class="routehead"><span class="code big">${code}</span><span>${esc(AP[code].city)} · Basis</span></div>
      <h3>Tagesablauf und Umsteigewellen</h3>
      ${rs.length ? timelineSvg(code) : '<p class="muted">Noch keine Flüge an dieser Basis.</p>'}
      <p class="muted">Gute Drehkreuze bündeln Ankünfte kurz vor einer Welle von Abflügen. Mindestumsteigezeit hier: ${G.dur(G.mctOf(code))}.</p>
      ${T.arr.length ? `<div class="tablewrap"><table class="ctab"><thead><tr><th>Ankünfte</th><th></th><th>Abflüge</th><th></th></tr></thead><tbody>
        ${Array.from({ length: Math.max(T.arr.length, T.dep.length) }, (_, i) => `<tr><td class="num">${T.arr[i] ? G.hm(T.arr[i].h) : ''}</td><td>${T.arr[i] ? 'aus ' + T.arr[i].from : ''}</td><td class="num">${T.dep[i] ? G.hm(T.dep[i].h) : ''}</td><td>${T.dep[i] ? 'nach ' + T.dep[i].to : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <h3>Slots</h3>
      ${AP[code].slot ? `<div class="wins">${G.WIN_KEYS.map(w => `<span><b>${G.WIN[w]}</b><span class="num">${G.slotsUsedWin(S, code, w, null)} / ${(own || {})[w] || 0}</span></span>`).join('')}</div>
        <div class="actions"><button class="btn small" data-a="slotap" data-c="${code}">Slots kaufen oder verkaufen</button></div>` : '<p class="muted">Keine Slot-Pflicht.</p>'}
      <h3>Routen</h3>
      <div class="strips">${rs.map(r => `<button class="strip mini" data-a="route" data-id="${r.id}"><span class="code">${r.a}<span class="arr">→</span>${r.b}</span><span class="city">${esc(AP[r.a === code ? r.b : r.a].city)}<small>${r.freq}× · ab ${depList(r)}</small></span></button>`).join('') || '<p class="empty">Keine Routen.</p>'}</div>
      ${S.routes.some(r => r.a === code) ? `<div class="actions"><button class="btn" data-a="optbase" data-c="${code}">Abflugzeiten automatisch abstimmen</button></div><p class="muted">Probiert für jede Route ab hier alle Abflugzeiten und wählt die, bei der das Netz am meisten verdient (Umsteigewellen, Nachtflugverbot und Slots inklusive).</p>` : ''}
      <div class="actions"><button class="btn primary" data-a="newroutefrom" data-c="${code}">Neue Route ab ${esc(AP[code].city)}</button><button class="btn" data-a="go" data-v="infra">Flughafen ausbauen</button>
      ${Object.keys(S.bases).length > 1 ? `<button class="btn ghost danger" data-a="closebase" data-c="${code}">Basis schliessen</button>` : ''}</div>`;
  }
  function sheetNewBase() {
    const q = filterText.trim().toLowerCase();
    const rows = G.CODES.filter(c => !S.bases[c]).map(c => ({ c, A: AP[c], v: AP[c].pop * AP[c].w }))
      .filter(r => !q || r.c.toLowerCase().includes(q) || r.A.city.toLowerCase().includes(q)).sort((a, b) => b.v - a.v);
    return `<h2>Basis eröffnen</h2>
      <p class="muted">Eine Basis erlaubt Routen ab diesem Flughafen und macht ihn zum Umsteigepunkt. Kosten: 5 Mio. plus je nach Slot-Lage, 10 Mio. Zuschlag im Ausland für Verkehrsrechte. Dazu laufende Kosten von $25k pro Woche und 10 Bodenmitarbeitende.</p>
      <label class="field"><span>Suche</span><input id="destq" type="search" placeholder="Stadt oder Code, z. B. Dubai oder DXB" value="${esc(filterText)}" data-live="destq" autocomplete="off"></label>
      <div class="destlist">${rows.map(r => `<div class="destrow"><span class="code">${r.c}</span><span class="city">${esc(r.A.city)}<small>${chipSlot(r.c)}</small></span>
        <button class="btn small" data-a="openbase" data-c="${r.c}">${money(G.baseCost(r.c))}</button></div>`).join('')}</div>`;
  }
  function sheetSlots(code) {
    const m = S.slotMarket[code] || {}, own = S.slots[code] || {};
    return `<div class="routehead"><span class="code big">${code}</span><span>${esc(AP[code].city)} · Slots</span></div>
      <div class="chips">${chipSlot(code)}${G.curfewOf(code) ? `<span class="chip">Nachtflugverbot ${G.hm(G.curfewOf(code)[0])}–${G.hm(G.curfewOf(code)[1])}</span>` : ''}</div>
      <p class="muted">Ein Slot erlaubt einen Hin- und Rückflug pro Woche in diesem Zeitfenster. Die Kapazität des Flughafens teilst du mit der Konkurrenz: stockt sie auf, wird es knapp und teuer; gibt sie Strecken auf, werden Slots frei. Ungenutzte Slots verfallen nach 8 Wochen zur Hälfte, ausser an deinen Basen.</p>
      <div class="slotwins">${G.WIN_KEYS.map(w => {
        const mk = m[w] || { avail: 0, price: 0 }, o = own[w] || 0, u = G.slotsUsedWin(S, code, w, null);
        const pool = G.slotPool(S, code, w);
        return `<div class="slotwin"><b>${G.WIN[w]}</b>${pool.curfew ? '<span class="muted util">Nachtflugverbot</span>' : `<span class="util">${meter(pool.util, 1, pool.util > 0.97 ? 'bad' : pool.util > 0.9 ? 'warn' : 'good')}<small>Flughafen zu ${pct(pool.util)} belegt · Konkurrenz ${fmt(pool.comp)} · frei ${fmt(pool.free)}</small></span>`}
          <span>Du: <b class="num">${u} / ${o}</b> genutzt</span><span>Angebot: <b class="num">${mk.avail}</b>${mk.avail ? ` zu ${money(mk.price)}` : ''}</span>
          <span class="btns"><button class="btn small" data-a="slotbuy" data-c="${code}" data-w="${w}" data-n="1" ${mk.avail ? '' : 'disabled'}>+1</button><button class="btn small" data-a="slotbuy" data-c="${code}" data-w="${w}" data-n="${Math.min(5, mk.avail)}" ${mk.avail >= 2 ? '' : 'disabled'}>+${Math.max(2, Math.min(5, mk.avail))}</button><button class="btn small ghost" data-a="slotsell" data-c="${code}" data-w="${w}" ${o > u ? '' : 'disabled'}>−1</button></span></div>`;
      }).join('')}</div>`;
  }

  // ---------- Flotte ----------
  function vFleet() {
    const dn = S.fleet.filter(q => G.isDown(S, q)).length, pl = G.planLeft(S);
    const tabs = `<div class="seg">${[['list', 'Kaufen, Leasen & Hinweise'], ['plan', 'Umlauf nach Flugzeug (Ansicht)']].map(([k, l]) => `<button data-a="ftab" data-t="${k}" aria-pressed="${k === fleetTab}">${l}</button>`).join('')}</div>`;
    if (fleetTab === 'plan') return `<div class="bar"><h1>Flotte</h1><button class="btn primary" data-a="catalog">Flugzeug holen</button></div>${tabs}<section class="card">${ganttSvg()}</section>`;
    let h = `<div class="bar"><h1>Flotte</h1><button class="btn primary" data-a="catalog">Flugzeug holen</button></div>${tabs}
      <p class="muted">${S.fleet.length} Flugzeuge${dn ? ` · <b class="bad">${dn} in der Werft</b>` : ''}${pl ? ` · offene Raten ${money(pl)}` : ''}. Jedes Flugzeug muss nach rund 5000 Flugstunden (Grossraum 6000) für 2 bis 3 Wochen in den C-Check und alle 6 Jahre für 5 Wochen in den D-Check. Ältere Flugzeuge brauchen mehr Kerosin und Wartung und fallen öfter aus.</p>
      <section class="card maintcard"><label class="auto"><input type="checkbox" data-maint="1" ${S.auto.mnt ? 'checked' : ''}><span><b>Automatische Wartung</b></span></label>
        <p class="muted">Zieht C- und D-Checks automatisch in eine ruhige Woche vor (Nebensaison auf den Routen des Flugzeugs) und schickt möglichst nie zwei Flugzeuge des gleichen Typs gleichzeitig in die Werft. Geplante Checks sind 10 % günstiger, vorbeugende Wartung senkt technische Ausfälle um ein Viertel. Während ein Flugzeug in der Werft steht, springt automatisch ein freies Flugzeug mit genug Reichweite und freien Stunden ein.</p></section>
      <div class="strips">`;
    for (const q of S.fleet) {
      const used = G.WEEK_H - G.freeHours(S, q.id);
      const st = G.seatsOf(q);
      const routes = S.routes.filter(r => r.alloc[q.id]).map(r => `${r.a}–${r.b} ${r.alloc[q.id]}×`);
      const ci = G.checkInfo(q), down = G.isDown(S, q);
      const status = down ? `<b class="bad">${esc(q.mnt.kind)} bis ${G.weekLabel(S, q.mnt.until)}</b>` : ci.left < ci.thr * 0.15 ? (S.auto.mnt ? `<b class="good">C-Check in ${fmt(ci.left)} h, wird automatisch geplant</b>` : `<b class="warn">C-Check in ${fmt(ci.left)} h</b>`) : `C-Check in ${fmt(ci.left)} h`;
      h += `<button class="strip fleet${down ? ' loss' : ''}" data-a="ac" data-id="${q.id}">
        <span class="code">${esc(q.reg)}</span>
        <span class="city">${esc(q.type)}<small>${q.mode === 'own' ? (q.plan ? 'Ratenkauf' : 'Eigentum') : 'Leasing'} · ${cabTxt(st)} · ${Math.floor(q.age / 52)} J. · ${status}</small></span>
        <span class="lf">${meter(used, G.WEEK_H, used / G.WEEK_H > 0.8 ? 'good' : used ? 'warn' : 'bad')}<small>${Math.round(used)} von ${G.WEEK_H} h genutzt</small></span>
        <span class="pr"><small>${q.base ? `Basis ${esc(q.base)} · ` : ''}${routes.length ? esc(routes.join(', ')) : q.res ? 'Reserve' : 'steht am Boden'}</small></span></button>${acAdvHtml(q)}`;
    }
    return h + `</div>${S.fleet.length ? '' : '<p class="empty">Keine Flugzeuge. Hole dein erstes Flugzeug.</p>'}`;
  }
  function sheetCatalog() {
    const types = Object.entries(AC).filter(([, t]) => t.maker === makerFilter);
    return `<h2>Flugzeug holen</h2>
      <div class="seg">${['Airbus', 'Boeing'].map(m => `<button data-a="maker" data-m="${m}" aria-pressed="${m === makerFilter}">${m}</button>`).join('')}</div>
      <p class="muted">Leasing: 4 Wochen Kaution, dann wöchentliche Rate. Kauf: einmaliger Preis. Ratenkauf: 10 % Anzahlung, Rest in festen Wochenraten mit einem festen Aufpreis. Keine Zinsen, nichts wächst an.</p>
      <div class="types">${types.map(([k, t]) => `<article class="type">
        <h3>${esc(k)}${t.freighter ? ' <span class="chip rel">Frachter</span>' : ''}</h3>
        <dl class="facts tight">${t.freighter ? `<dt>Nutzlast</dt><dd class="num">${fmt(t.payload)} t Fracht</dd>` : `<dt>Sitze ab Werk</dt><dd class="num">${cabTxt(G.seatsOf({ type: k, cab: G.defaultCab(k) }))}</dd><dt>Fracht im Bauch</dt><dd class="num">${G.bellyOf(k)} t</dd>`}
        <dt>Reichweite</dt><dd class="num">${fmt(t.range)} km</dd>
        <dt>Startstrecke</dt><dd class="num">${t.rwy ? `${fmt(t.rwy)} m bei vollem Gewicht` : '–'}</dd>
        <dt>Verbrauch</dt><dd class="num">${t.burn} t Kerosin pro Stunde · ${(t.burn * 3.16).toFixed(1)} t CO₂</dd>
        <dt>Crew + Wartung</dt><dd class="num">$${fmt(t.crew + t.mx)} pro Stunde</dd></dl>
        ${t.note ? `<p class="warn">${esc(t.note)}</p>` : ''}${(() => { const f = G.FAMILY(k), fams = G.fleetFamilies(S); return fams.length >= 2 && !fams.includes(f) ? `<p class="muted">Neue Flugzeugfamilie für deine Flotte: +$120k pro Woche für Ausbildung und Ersatzteile.</p>` : ''; })()}
        <div class="actions"><button class="btn" data-a="lease" data-t="${esc(k)}">Leasen · $${fmt(t.lease)}k/Woche</button>
        <button class="btn ghost" data-a="buy" data-t="${esc(k)}">Kaufen · ${money(t.price * 1e6)}</button></div>
        <div class="actions plans">${Object.entries(G.PLANS).map(([w, m]) => `<button class="btn small" data-a="buyplan" data-t="${esc(k)}" data-w="${w}">Raten ${w / 52} J. · ${money(t.price * 1e6 * (1 + m) * 0.9 / w)}/Wo.</button>`).join('')}</div>
        <small class="muted">Ratenkauf total: ${Object.entries(G.PLANS).map(([w, m]) => `${w / 52} J. ${money(t.price * 1e6 * (1 + m))}`).join(' · ')}</small></article>`).join('')}</div>`;
  }
  function sheetAc(id) {
    const q = S.fleet.find(x => x.id === id); if (!q) { closeSheet(); return ''; }
    const t = AC[q.type];
    if (draft.acid !== id) draft = { acid: id, F: q.cab.F, J: q.cab.J, W: q.cab.W };
    const cab = { F: t.wide ? draft.F : 0, J: draft.J, W: draft.W };
    const st = G.seatsOf({ type: q.type, cab });
    const prem = cab.F * G.space(t, 'F') + cab.J * G.space(t, 'J') + cab.W * G.space(t, 'W');
    const over = prem > t.units * 0.7;
    const routes = S.routes.filter(r => r.alloc[q.id]);
    const bar = CLS_ORDER.map(c => { const w = (c === 'Y' ? st.Y : cab[c] * G.space(t, c)) / t.units * 100; return w > 0.3 ? `<i class="seg-${c}" style="width:${w.toFixed(1)}%" title="${G.CLS_NAME[c]}"></i>` : ''; }).join('');
    const mx = c => Math.floor(t.units * 0.7 / G.space(t, c));
    return `<h2>${esc(q.reg)} · ${esc(q.type)}</h2>
      <dl class="facts"><dt>Besitz</dt><dd>${q.mode === 'own' ? 'Eigentum' : `Leasing · $${fmt(t.lease)}k pro Woche`}</dd>
      <dt>Alter</dt><dd class="num">${Math.floor(q.age / 52)} Jahre ${q.age % 52} Wochen</dd>
      <dt>Reichweite</dt><dd class="num">${fmt(t.range)} km</dd>
      <dt>Startstrecke</dt><dd class="num">${t.rwy ? `${fmt(t.rwy)} m bei vollem Gewicht, kurze Strecken brauchen weniger` : '–'}</dd>
      </dl>
      ${useBlock(q)}
      ${mntBlock(q)}
      ${t.freighter ? `<h3>Frachtraum</h3><p class="muted">${fmt(t.payload)} t Nutzlast. Frachter haben keine Kabine und keine Flugbegleiter.</p>
      <div class="actions"><button class="btn ghost danger" data-a="release" data-id="${id}">${confirmKey === 'rel' + id ? 'Wirklich?' : (q.mode === 'own' ? 'Verkaufen' : 'Zurückgeben (4 Wochen Gebühr)')}</button></div>` : `
      <h3>Kabine</h3>
      <div class="cabbar">${bar}</div>
      <p class="cabsum num">${cabTxt(st)} · ${fmt(st.tot)} Sitze</p>
      <p class="muted">Platzbedarf pro Sitz: Premium Economy ${String(G.space(t, 'W')).replace('.', ',')}, Business ${String(G.space(t, 'J')).replace('.', ',')}${t.wide ? `, First ${G.space(t, 'F').toFixed(1).replace('.', ',')}` : ''} Economy-Sitze. First gibt es nur in Grossraumflugzeugen.</p>
      <div class="actions"><button class="btn small" data-a="cabpre" data-p="leisure">Ferien: viel Economy</button><button class="btn small" data-a="cabpre" data-p="std">Standard</button><button class="btn small" data-a="cabpre" data-p="biz">Business-Fokus</button>${t.wide ? '<button class="btn small" data-a="cabpre" data-p="lux">Luxus mit First</button>' : ''}</div>
      ${t.wide ? slider('F', 'First', cab.F, 0, Math.min(24, mx('F')), 1, v => v + ' Sitze') : ''}
      ${slider('J', 'Business', cab.J, 0, mx('J'), 1, v => v + ' Sitze')}
      ${slider('W', 'Premium Economy', cab.W, 0, mx('W'), 1, v => v + ' Sitze')}
      ${over ? '<p class="bad">Zu viele Premium-Sitze: höchstens 70 % der Kabine.</p>' : ''}
      <p class="muted">Mehr Premium-Sitze bringen mehr Umsatz pro Platz, aber nur, wenn die Strecke genug zahlungskräftige Nachfrage hat. Die Analyse einer Route zeigt die Nachfrage pro Klasse.</p>
      <div class="actions"><button class="btn primary" data-a="seats" data-id="${id}" ${over ? 'disabled' : ''}>Kabine speichern</button>
      <button class="btn ghost danger" data-a="release" data-id="${id}">${confirmKey === 'rel' + id ? (q.mode === 'own' ? `Wirklich verkaufen?` : 'Wirklich zurückgeben?') : (q.mode === 'own' ? 'Verkaufen' : 'Zurückgeben (4 Wochen Gebühr)')}</button></div>`}`;
  }
  // Nachtrag 3: Hinweise pro Flugzeug mit Knopf (Langstrecke auf Kurzstrecke, wenig genutzt)
  function acAdvHtml(q) {
    const adv = G.acAdvice(S, q); if (!adv.length) return '';
    return `<div class="acadv">${adv.map(x => `<span>⚠ ${esc(x.t)}</span>${x.k === 'waste' ? `<button class="btn small" data-a="acswap" data-id="${q.id}" title="${esc(x.type)} leasen, übernimmt die Strecken; ${esc(q.reg)} wird frei">Typ tauschen</button>` : x.can ? `<button class="btn small" data-a="acfill" data-id="${q.id}">Auf Strecken mit fehlenden Flügen einsetzen</button>` : '<small class="muted">Lege mehr Flüge an oder gib es ab.</small>'}`).join(' ')}</div>`;
  }
  // Nachtrag 4 A: Einsatz eines Flugzeugs = Basis (Pool) und Ergebnis der Zuteilung. Geplant wird unter Routen → Flugplan.
  function useBlock(q) {
    const used = G.WEEK_H - G.freeHours(S, q.id), routes = G.acRoutes(S, q), base = G.acBase(S, q);
    const only = q.only != null && q.only >= 0 ? S.routes.find(r => r.id === q.only) : null;
    return `<h3>Einsatz</h3>
      <div class="sharerow"><span>Auslastung<small>${Math.round(used)} von ${G.WEEK_H} möglichen Stunden pro Woche${q.res ? ' · Reserve' : ''}</small></span>${meter(used, G.WEEK_H, used / G.WEEK_H < 0.5 ? 'warn' : 'good')}<b class="num">${pct(used / G.WEEK_H)}</b></div>
      ${acAdvHtml(q)}
      <div class="frow"><label class="field" title="Alle Flugzeuge einer Basis bilden einen Pool. Der Zuteiler verteilt sie automatisch auf die Strecken ab dieser Basis."><span>Basis (Pool)</span><select data-acbase="${q.id}">
        ${Object.keys(S.bases).map(c => `<option value="${c}" ${base === c ? 'selected' : ''}>${esc(AP[c].city)} (${c})</option>`).join('')}<option value="" ${base ? '' : 'selected'}>ohne Basis (frei)</option></select></label></div>
      ${only ? `<p class="muted">Fliegt nur ${only.a}–${only.b}. <button class="btn small ghost" data-a="aconly" data-id="${q.id}" data-v="">Frei im Pool</button></p>` : ''}
      ${routes.length ? `<p class="muted">Diese Woche zugeteilt (automatisch, ändert sich mit dem Flugplan):</p><div class="aclist">${routes.map(r => `<div class="acrow"><span><b>${r.a}–${r.b}</b> · ${r.alloc[q.id]}× pro Woche<small>${r.last ? `${pct(r.last.lf)} voll · ${money(r.last.profit)} letzte Woche` : 'startet nächste Woche'}</small></span>
        <span class="acbtns"><button class="btn small ghost" data-a="go" data-v="flugplan">Flugplan</button>${only ? '' : `<button class="btn small ghost" data-a="aconly" data-id="${q.id}" data-v="${r.id}" title="Der Zuteiler setzt es dann nur noch hier ein">Nur diese Strecke</button>`}</span></div>`).join('')}</div>`
      : `<p class="warn">Dieses Flugzeug fliegt diese Woche nicht${q.res ? ' (Reserve)' : ''} und kostet nur. Lege unter Routen → Flugplan mehr Starts an oder gib es ab.</p>`}`;
  }
  function mntBlock(q) {
    const ci = G.checkInfo(q), down = G.isDown(S, q), ay = q.age / 52;
    const risk = 0.004 + 0.0015 * ay + (S.staff.tech.sat < 50 ? 0.01 : 0);
    return `<h3>Wartung</h3>
      ${down ? `<p class="bad">In der Werft (${esc(q.mnt.kind)}) bis ${G.weekLabel(S, q.mnt.until)}.</p>` : ''}
      <div class="sharerow"><span>Flugstunden seit C-Check<small>${fmt(q.bh || 0)} von ${fmt(ci.thr)} h</small></span>${meter(q.bh || 0, ci.thr, ci.left < ci.thr * 0.15 ? 'bad' : 'warn')}<b class="num">${fmt(ci.left)} h</b></div>
      <dl class="facts tight"><dt>C-Check</dt><dd>${ci.weeks} Wochen am Boden · ${money(ci.cost)}</dd>
      <dt>D-Check</dt><dd>in ${ci.dWeeks} Wochen · 5 Wochen · ${money(ci.dCost)}</dd>
      <dt>Alterszuschlag</dt><dd>Kerosin +${(0.6 * ay).toFixed(1).replace('.', ',')} %, Wartung +${Math.round(3 * ay)} %</dd>
      <dt>Ausfallrisiko</dt><dd>${(risk * 100).toFixed(1).replace('.', ',')} % pro Woche</dd></dl>
      ${q.plan ? `<p>Ratenkauf: noch <b class="num">${money(q.plan.left)}</b> offen, ${money(q.plan.weekly)} pro Woche. Ohne Zinsen.</p>` : ''}
      <div class="actions">${down ? '' : `<button class="btn small" data-a="checknow" data-id="${q.id}">C-Check jetzt machen</button>`}${q.plan ? `<button class="btn small" data-a="payoff" data-id="${q.id}">Rest abbezahlen · ${money(q.plan.left)}</button>` : ''}</div>
      <p class="muted">Tipp: Ziehe den C-Check in eine ruhige Woche vor. Während des Checks fliegen die Routen dieses Flugzeugs mit weniger Flügen.</p>`;
  }

  // ---------- Allianz ----------
  function vAlliance() {
    const al = S.alliance;
    let h = `<div class="bar"><h1>Allianz</h1><span class="muted">Partner bringen dir Umsteiger und führen keinen Preiskampf gegen dich</span></div>`;
    if (al) {
      const mem = G.allianceMembers(S);
      h += `<section class="card"><div class="cardhead"><h2>${esc(al.name)}</h2><span class="chip rel">Mitglied seit ${G.weekLabel(S, al.joined)}</span></div>
        <section class="kpis small">${kpi('Partner', String(mem.length), '')}${kpi('Zubringer letzte Woche', S.last && S.last.feed ? fmt(S.last.feed) : '–', 'good', 'Passagiere von Partnern')}${kpi('Allianz-Kosten', S.last && S.last.cost.alliance ? money(S.last.cost.alliance) : '–', '', 'pro Woche')}</section>
        ${(() => { const A = G.allyFactor(S), Q = Math.min(G.ALLY.qMax, G.ALLY.q0 + G.ALLY.qPer * Math.min(A.P, G.ALLY.maxPartner)); return `<p class="muted">Zubringer-Stärke <b class="num">${A.f.toFixed(1).replace('.', ',')}×</b>: ${A.P} Partner, ${A.hubs} gemeinsame Hubs, ${A.conn} Anschlüsse. Partner-Gäste bekommen freie Plätze und ein Kontingent von bis zu ${Math.round(Q * 100)} % der Sitze. Nachteil: Auf vollen Flügen verdrängen sie eigene Gäste, und sie zahlen dir nur deinen Teil der Strecke.</p>`; })()}
        ${(() => { const bs = Object.keys(S.bases).map(b => ({ b, n: G.feedNodes(S, b).length, r: S.routes.filter(x => x.a === b || x.b === b).length }));
          const tips = [];
          for (const x of bs) {
            if (x.r && x.n < 3) tips.push(`Nach ${esc(AP[x.b].city)} fliegt kaum ein Partner, deshalb kommen dort trotz ${x.r} eigener Routen kaum Umsteiger an.`);
            else if (x.n > 5 && x.r < 5) tips.push(`${esc(AP[x.b].city)} hat ${x.n} Partner-Ziele, aber du fliegst von dort nur ${x.r} ${x.r === 1 ? 'Route' : 'Routen'}. Hier verschenkst du Umsteiger.`);
          }
          return `<h3>Zubringer pro Basis</h3><div class="share">${bs.map(x => `<div class="sharerow"><span>${esc(AP[x.b].city)}<small>${x.r} eigene ${x.r === 1 ? 'Route' : 'Routen'} · ${x.n} Partner-Ziele</small></span>${meter(Math.min(30, x.n), 30, 'me')}<b class="num">${x.n}</b></div>`).join('')}</div>
          <p class="muted">Umsteiger von Partnern gibt es nur, wenn ein Partner zu einer deiner Basen fliegt <b>und</b> du von dort weiterfliegst. ${tips.join(' ')} Partner eröffnen mit der Zeit selbst Strecken von ihren Drehkreuzen zu deinen Basen.</p>`; })()}
        <p class="muted">Wirkung: Partner-Flüge zu deinen Basen werden zu Zubringern für deine Routen (und umgekehrt). Partner senken nicht die Preise gegen dich und steigen nicht neu auf deinen Strecken ein. Das gemeinsame Vielflieger-Programm macht dich für alle Reisenden etwas attraktiver.</p>
        <div class="memlist">${mem.map(n => `<span class="chip">${esc(n)}</span>`).join('') || '<span class="muted">Noch keine Partner. Lade Airlines ein.</span>'}</div>
        <div class="actions"><button class="btn ghost danger" data-a="leaveal">${confirmKey === 'leaveal' ? 'Wirklich?' : al.id === 'own' ? 'Allianz auflösen' : `Austreten · ${money(G.ALLIANCES[al.id].fee * 0.5)}`}</button></div></section>`;
      if (al.id === 'own') {
        const c = G.inviteCandidates(S);
        h += `<section class="card"><h2>Airlines einladen</h2><p class="muted">Jede Einladung kostet $1 Mio. Die Chance steigt mit deinem Ruf, der Grösse deiner Allianz und deinen Aktienanteilen an der Airline. Mitglieder anderer Allianzen wechseln selten.</p>
          <div class="tablewrap"><table class="ctab"><thead><tr><th>Airline</th><th>Strecken bei dir</th><th>Chance</th><th></th></tr></thead><tbody>
          ${c.map(x => `<tr><td><b>${esc(x.name)}</b><small>${esc(G.TYPES[x.type].label)}${x.other ? ' · ' + esc(G.ALLIANCES[x.other].name) : ''}</small></td><td class="num">${x.routes}</td><td class="num">${pct(x.chance)}</td><td>${x.wait ? `<small class="muted">abgesagt, wieder ab ${esc(G.weekLabel(S, x.wait))}</small>` : `<button class="btn small" data-a="invite" data-n="${esc(x.name)}">Einladen</button>`}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Keine Airlines gefunden. Eröffne Routen zu weiteren Flughäfen.</td></tr>'}</tbody></table></div></section>`;
      }
      return h;
    }
    h += `<div class="grid3">${Object.entries(G.ALLIANCES).map(([id, A]) => {
      const jc = G.joinChance(S, id), okRep = S.rep >= A.rep, okR = S.routes.length >= A.routes;
      const hubs = [...new Set(A.present.flatMap(n => (G.HUB_OF[n] || []).slice(0, 1)))].slice(0, 8);
      return `<section class="card"><h2>${A.name}</h2>
        <p class="muted">${A.present.length} Airlines im Spiel, zum Beispiel ${A.present.slice(0, 5).map(esc).join(', ')}.</p>
        <p class="muted">Drehkreuze: ${hubs.join(', ')}</p>
        <dl class="facts tight"><dt>Aufnahmegebühr</dt><dd class="num">${money(A.fee)}</dd>
        <dt>Ruf mindestens</dt><dd class="num ${okRep ? 'good' : 'bad'}">${A.rep} (du ${Math.round(S.rep)})</dd>
        <dt>Routen mindestens</dt><dd class="num ${okR ? 'good' : 'bad'}">${A.routes} (du ${S.routes.length})</dd>
        <dt>Aufnahmechance</dt><dd class="num">${pct(jc.p)}</dd></dl>
        ${jc.conf.length ? `<p class="warn">Konflikt: ${esc(jc.conf.slice(0, 2).join(', '))}. Das senkt die Chance.</p>` : ''}
        <div class="actions"><button class="btn primary" data-a="joinal" data-id="${id}" ${okRep && okR ? '' : 'disabled'}>Bewerben</button></div></section>`;
    }).join('')}</div>
    <section class="card"><h2>Eigene Allianz gründen</h2>
      <p class="muted">Kosten $40 Mio., Ruf mindestens 55. Danach lädst du selbst Airlines ein, zum Beispiel Ferien- und Regionalairlines an deinen Basen oder Airlines, an denen du Aktien hältst.</p>
      <label class="field"><span>Name</span><input id="alname" type="text" maxlength="30" placeholder="z. B. Alpine Wings"></label>
      <div class="actions"><button class="btn primary" data-a="foundal">Gründen · $40 Mio.</button></div></section>`;
    return h;
  }
