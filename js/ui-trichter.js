// Airlinespieli – Oberfläche: Nachfrage-Trichter, Wochen-Rückblick, Nachfrage-Ampel
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  const signPax = v => `${v >= 0 ? '+' : '−'}${fmt(Math.abs(v))}`;
  const WHY_GO = { staff: 'Personal', marketing: 'Marketing', premium: 'Premium', hub: 'Drehkreuz', funds: 'Länderfonds', alliance: 'Allianz', konzern: 'Konzern', vertrieb: 'Vertrieb' };

  // Trichter einer Route: vier Stufen und bis zu 6 Gründe mit Zahl
  function funnelBlock(rt) {
    const f = G.funnel(S, rt);
    if (!f) return rt.last ? '<p class="muted">Der Nachfrage-Trichter erscheint nach der nächsten Woche.</p>' : '';
    const max = Math.max(f.mkt, f.trav, f.want, 1);
    const row = (label, sub, v, cls) => `<div class="sharerow funrow"><span>${label}<small>${sub}</small></span>${meter(v, max, cls)}<b class="num">${fmt(v)}</b></div>`;
    const more = f.trav > f.mkt * 1.02;
    return `<h3>Nachfrage-Trichter <small class="muted">letzte Woche, beide Richtungen</small></h3>
      <div class="share funnel">
        ${row('1 Markt', `Reisende ${rt.a} ↔ ${rt.b} in deinen Klassen, mit Saison`, f.mkt, '')}
        ${row('2 Zu den heutigen Preisen', more ? 'tiefe Preise, Destination oder Anlässe wecken zusätzliche Reisen' : 'Preise, Krisen und Anlässe eingerechnet', f.trav, '')}
        ${row('3 Wählen dich', `${fmt(f.wantL)} Direktreisende${f.wantT >= 1 ? ` + ${fmt(f.wantT)} Umsteiger` : ''}, ${pct(f.trav ? f.wantL / f.trav : 0)} der Direktreisenden`, f.want, 'me')}
        ${row('↳ lokale Gäste', `fliegen nur ${rt.a} ↔ ${rt.b}`, f.local, 'me')}
        ${row('↳ Umsteiger über eigene Basis', (() => { const c = (rt.last.cx || [])[0]; return c ? `z. B. ${esc(AP[c.x].city)} → ${esc(AP[c.y].city)} ${fmt(c.p)} Gäste` : 'keine passenden Anschlüsse'; })(), Math.max(0, f.transit - f.feed), 'me')}
        ${S.alliance || f.feed >= 1 ? row('↳ über Allianz-Partner', (() => { const A = G.allyFactor(S); return S.alliance ? `${A.P} Partner, ${A.hubs} gemeinsame Hubs, ${A.conn} Anschlüsse (Faktor ${A.f.toFixed(1).replace('.', ',')}×)` : 'keine Allianz'; })(), f.feed, 'me') : ''}
        ${row('4 Befördert', [f.spill >= 1 ? `<span class="warn">${fmt(f.spill)} hier abgewiesen</span> (diese Route voll)` : '', f.lostElse >= 1 ? `<span class="warn">${fmt(f.lostElse)} Umsteiger</span> scheitern am vollen Anschlussflug` : ''].filter(Boolean).join(', ') || 'niemand abgewiesen', f.carried, f.spill + f.lostElse >= 1 ? 'warn' : 'good')}
      </div>
      ${f.why.length ? `<h3>Warum so viele oder so wenige?</h3>
      <ul class="whylist">${f.why.map(w => `<li><span>${esc(w.t)}</span><b class="num ${w.v >= 0 ? 'good' : 'bad'}">${signPax(w.v)} Pass.</b>${w.go && WHY_GO[w.go] ? `<button class="btn small ghost" data-a="go" data-v="${w.go}">${WHY_GO[w.go]}</button>` : '<span></span>'}</li>`).join('')}</ul>
      <p class="muted small">Jeder Grund einzeln gerechnet: so viele Passagiere mehr oder weniger als ohne diesen Hebel (Preis: gleich teuer wie die Konkurrenz; Flüge: so oft wie die stärkste Konkurrenz). Abgewiesene zählen nur am vollen Abschnitt.</p>` : ''}`;
  }

  // Wochen-Rückblick: 3 grösste Probleme mit Lösungsknopf
  function problemsBlock(res) {
    const pr = G.weekProblems(S, res);
    if (!pr.length) return '<p class="good">Keine grösseren Probleme diese Woche.</p>';
    return `<h3>Die ${pr.length === 1 ? 'grösste Baustelle' : `${pr.length} grössten Baustellen`}</h3>
      <div class="probs">${pr.map(p => `<div class="prob sev${p.sev}"><span><b>${esc(p.t)}</b><small>${esc(p.m)}</small></span>
        <button class="btn small" data-a="${p.btn.a}" ${p.btn.id != null ? `data-id="${p.btn.id}"` : ''} ${p.btn.v ? `data-v="${p.btn.v}"` : ''} ${p.btn.a === 'route' ? 'data-tab="nachfrage"' : ''}>${esc(p.btn.l)}</button></div>`).join('')}</div>`;
  }

  // Ampel beim Anlegen einer Route
  function lightBlock(hypo) {
    let L = null;
    try { L = G.demandLight(S, hypo); } catch (e) { L = null; }
    if (!L) return '';
    const word = { green: 'Grün', yellow: 'Gelb', red: 'Rot' }[L.c];
    return `<div class="ampel ${L.c}"><i></i><span><b>Nachfrage-Ampel: ${word}</b> · ${esc(L.txt)}
      <small>${L.type ? `Gerechnet mit einem neuen ${esc(L.type)}, täglich` : 'Mit deinen Flugzeugen und Flügen'}: etwa ${fmt(L.pax)} Passagiere, ${pct(L.lf)} voll, ${money(L.profit)} pro Woche (Jahresschnitt).</small></span></div>`;
  }
