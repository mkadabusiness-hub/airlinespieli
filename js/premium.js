// Airlinespieli – Premium-Luxus-Projekte
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Premium-Luxus (Projekte mit Phasen: Studie, Verträge, Bau, Hochlauf, Betrieb, Stufen) ----------
  // Jedes Projekt bringt Prestige, höhere Preise und mehr Nachfrage in First/Business, teils Non-Aviation-Umsatz,
  // kostet aber hohe Fixkosten. Falsche Grösse, schlechte Qualität oder Eröffnung in der Krise schaden.
  const LUX = {
    lounge: { name: 'Flagship-Lounge', scope: 'base', w: 10, icon: '◆',
      info: 'Grosse Premium-Lounge mit Spa, Bar und Ruheräumen für First und Business, ab hier und beim Umsteigen hier. Verkauft Tagespässe an Economy-Gäste.',
      req: (s, b) => ((s.infra[b] || {}).lounge || 0) >= 1 ? null : 'Zuerst unter Flughäfen eine normale Lounge an dieser Basis bauen.',
      capex: [12e6, 25e6, 45e6], opex: [90e3, 180e3, 320e3], cap: [2500, 6000, 14000], unit: 'Besuche', build: [6, 10, 14], perUse: 18,
      u: [0.15, 0.28, 0.4], fare: [0.06, 0.10, 0.15], study: 0.8e6,
      partners: [['ops', 'Alpina Lounge Services'], ['lux', 'Maison Edelweiss (Luxusmarke)']] },
    limo: { name: 'Chauffeur-Service', scope: 'base', w: 6, icon: '◇',
      info: 'Limousine von der Haustür bis ans Flugzeug für First und Business, die hier starten oder landen.',
      req: (s, b) => luxTier(s, 'lounge', b) >= 1 ? null : 'Braucht eine Flagship-Lounge an dieser Basis.',
      capex: [3e6, 6e6, 10e6], opex: [40e3, 80e3, 140e3], cap: [400, 1200, 3000], unit: 'Fahrten', build: [3, 5, 7], perUse: 55,
      u: [0.1, 0.18, 0.26], fare: [0.04, 0.07, 0.10], study: 0.4e6,
      partners: [['ops', 'Helvetia Drive'], ['lux', 'Black Glacier Limousines (Luxusmarke)']] },
    gourmet: { name: 'Gourmet-Catering', scope: 'network', w: 8, icon: '✦',
      info: 'Menüs von Spitzenköchen in First und Business auf allen Strecken. Wirkt im ganzen Netz.',
      req: s => s.routes.length >= 5 ? null : 'Braucht mindestens 5 Routen.',
      capex: [4e6, 8e6, 14e6], opex: [60e3, 120e3, 200e3], cap: [6000, 15000, 40000], unit: 'Menüs', build: [4, 6, 8], perUse: 15,
      u: [0.12, 0.2, 0.3], fare: [0.04, 0.07, 0.11], study: 0.6e6,
      partners: [['ops', 'SkyKitchen Catering'], ['lux', 'Sternekoch-Kollektiv «Drei Gipfel» (Luxusmarke)']] },
    mall: { name: 'Luxus-Shopping-Mall', scope: 'base', w: 5, icon: '▣',
      info: 'Boutiquen, Uhren, Schmuck und Duty-Free an deiner Basis. Bringt Mieten und Umsatzanteile von allen Passagieren, besonders Umsteigern mit Wartezeit.',
      req: (s, b) => luxTier(s, 'lounge', b) >= 1 ? null : 'Braucht eine Flagship-Lounge an dieser Basis.',
      capex: [40e6, 90e6, 180e6], opex: [150e3, 320e3, 600e3], cap: [15000, 40000, 100000], unit: 'Kunden', build: [12, 18, 26], perUse: 0,
      u: [0.02, 0.04, 0.06], fare: [0, 0, 0], study: 1.5e6,
      partners: [['ops', 'Travel Retail Partners'], ['lux', 'Galerie Haute Couture (Luxusmarke)']] },
    vip: { name: 'VIP-Terminal', scope: 'base', w: 15, icon: '★',
      info: 'Eigenes Terminal mit Sicherheitskontrolle, Zoll und Fahrt im Wagen bis zum Flugzeug. Die Krönung für First-Gäste.',
      req: (s, b) => luxTier(s, 'lounge', b) >= 2 && luxTier(s, 'limo', b) >= 1 ? null : 'Braucht Flagship-Lounge Stufe 2 und Chauffeur-Service an dieser Basis.',
      capex: [60e6, 110e6, 200e6], opex: [250e3, 450e3, 800e3], cap: [800, 2000, 5000], unit: 'VIP-Gäste', build: [16, 22, 30], perUse: 120,
      u: [0.3, 0.45, 0.6], fare: [0.10, 0.16, 0.22], study: 2e6,
      partners: [['ops', 'Jetset Ground Services'], ['lux', 'Privé Terminal Group (Luxusmarke)']] },
  };
  const SCALE = ['S', 'M', 'L'], SCALE_NAME = { S: 'Klein', M: 'Mittel', L: 'Gross' };
  // Vertragsarten: Eigenbetrieb (volles Risiko, Qualität hängt am Personal), Betreiber (günstig, Umsatzanteil),
  // Luxusmarke (viel Prestige, hohe Qualität, aber Mindestgarantie und lange Bindung)
  const PARTNER = {
    own: { label: 'Eigenbetrieb', capex: 1, opex: 1, share: 0, q: null, pres: 1, guar: 0, len: 0, exit: 0,
      info: 'Du baust und betreibst selbst. Keine Umsatzabgabe, aber volle Kosten. Die Qualität hängt von der Zufriedenheit deiner Kabinen- und Bodencrew ab.' },
    ops: { label: 'Betreiber-Partner', capex: 0.5, opex: 0.7, share: 0.25, q: 72, pres: 1, guar: 0, len: 104, exit: 13,
      info: 'Ein Betreiber übernimmt die Hälfte der Investition und einen Teil der Betriebskosten, bekommt dafür 25 % der Einnahmen. Solide Qualität, 2 Jahre Vertrag.' },
    lux: { label: 'Luxusmarke', capex: 0.75, opex: 0.9, share: 0.15, q: 90, pres: 1.5, guar: 0.6, len: 156, exit: 26,
      info: 'Eine Luxusmarke bringt Spitzenqualität und 50 % mehr Prestige. Dafür verlangt sie eine Mindestauslastung von 60 %: Liegt sie darunter, zahlst du die Differenz. 3 Jahre Vertrag, teurer Ausstieg.' },
  };
  function luxTier(s, kind, base) {
    const L = s.lux; if (!L) return 0;
    let t = 0;
    for (const p of L.projects) if (p.kind === kind && (LUX[kind].scope === 'network' || p.base === base) && (p.phase === 'run' || p.phase === 'ramp' || (p.phase === 'build' && p.tier > 1))) t = Math.max(t, p.phase === 'build' ? p.tier - 1 : p.tier);
    return t;
  }
  const luxActive = p => p.phase === 'ramp' || p.phase === 'run' || (p.phase === 'build' && p.tier > 1);
  // Wirkung pro Basis und Klasse, einmal pro Woche bzw. nach jeder Änderung berechnet
  let LUXC = { base: {}, net: { u: 0, f: 0, parts: [] }, pres: 0 };
  function luxSync(s) {
    const C = { base: {}, net: { u: 0, f: 0, parts: [] }, pres: 0 };
    const L = s.lux;
    if (L) {
      C.pres = L.prestige || 0;
      for (const p of L.projects) {
        if (!luxActive(p)) continue;
        const K = LUX[p.kind], tier = p.phase === 'build' ? p.tier - 1 : p.tier, i = tier - 1;
        if (i < 0) continue;
        const k = (p.ramp != null ? p.ramp : 1) * clamp((p.q || 70) / 80, 0.3, 1.2);
        const du = K.u[i] * k, df = K.fare[i] * k;
        if (K.scope === 'network') { C.net.u += du; C.net.f += df; C.net.parts.push([p.id, df]); continue; }
        const B = C.base[p.base] = C.base[p.base] || { orig: { u: 0, f: 0, parts: [] }, hub: { u: 0, f: 0, parts: [] }, end: { u: 0, f: 0, parts: [] }, all: 0 };
        // Lounge: ab hier und beim Umsteigen hier; Chauffeur und VIP: wer hier startet oder ankommt; Mall: alle Klassen
        if (p.kind === 'lounge') { for (const g of [B.orig, B.hub]) { g.u += du; g.f += df; g.parts.push([p.id, df]); } }
        else if (p.kind === 'mall') { B.all += du; }
        else { for (const g of [B.orig, B.end]) { g.u += du; g.f += df; g.parts.push([p.id, df]); } }
      }
    }
    LUXC = C;
    return C;
  }
  // Nutzen und Preisaufschlag für eine Reise x → y (über hub) in einer Klasse
  function luxU(x, y, hub, cls) {
    const C = LUXC, prem = cls === 'F' || cls === 'J';
    let u = 0;
    const bx = C.base[x], by = C.base[y], bh = hub ? C.base[hub] : null;
    if (bx) u += bx.all; if (bh) u += bh.all;
    if (!prem) return u;
    u += C.net.u + 0.5 * C.pres / 100;
    if (bx) u += bx.orig.u; if (by) u += by.end.u; if (bh) u += bh.hub.u;
    return u;
  }
  function luxFare(x, y, hub, cls, acc) {
    if (cls !== 'F' && cls !== 'J') return 1;
    const C = LUXC;
    let f = C.net.f + 0.2 * C.pres / 100; // Prestige: bis +20 % auf First und Business
    const add = g => { if (!g) return; f += g.f; if (acc) for (const [id, v] of g.parts) acc[id] = (acc[id] || 0) + v; };
    if (acc) for (const [id, v] of C.net.parts) acc[id] = (acc[id] || 0) + v;
    if (C.base[x]) add(C.base[x].orig); if (C.base[y]) add(C.base[y].end); if (hub && C.base[hub]) add(C.base[hub].hub);
    return 1 + Math.min(0.6, f);
  }
  // Studien-Prognose: wie viel Nachfrage gäbe es heute (aus der letzten Woche)?
  function luxDemand(s, kind, base, st) {
    st = st || s.luxStats || {};
    const B = (st.base || {})[base] || { pO: 0, pD: 0, pH: 0, aO: 0, aH: 0, yO: 0 };
    if (kind === 'lounge') return B.pO + B.pH;
    if (kind === 'limo') return 0.5 * (B.pO + B.pD);
    if (kind === 'vip') return 0.3 * B.pO + 0.15 * B.pD;
    if (kind === 'mall') return (B.aO + B.aH) * (0.35 + 0.3 * (B.aH / Math.max(1, B.aO + B.aH)));
    if (kind === 'gourmet') return st.prem || 0;
    return 0;
  }
  function luxQuality(s, p) {
    const P = PARTNER[p.partner];
    let q = P.q != null ? P.q : 35 + 0.35 * s.staff.cab.sat + 0.2 * s.staff.gnd.sat;
    if (p.util > 1) q -= 60 * (p.util - 1); // überfüllt
    return clamp(q, 5, 98);
  }
  // Wöchentlicher Ablauf aller Luxus-Projekte. Gibt Erlöse und Kosten zurück.
  function luxWeek(s, news, uplift) {
    const L = s.lux; if (!L) return { rev: 0, cost: 0, by: {} };
    const st = s.luxStats || {};
    let rev = 0, cost = 0;
    const crisis = (s.crises || []).some(c => c.until >= s.week && (c.type === 'pandemic' || c.type === 'oil'));
    for (const p of L.projects) {
      const K = LUX[p.kind], P = PARTNER[p.partner || 'own'];
      p.last = { rev: 0, cost: 0, up: (uplift && uplift[p.id]) || 0, served: 0, demand: 0 };
      if (p.phase === 'study') {
        if (s.week >= p.until) {
          const dem = luxDemand(s, p.kind, p.base);
          p.fc = { demand: dem, util: SCALE.map((x, i) => dem / K.cap[i]), crisis, week: s.week };
          // Empfehlung: die Grösse, deren Auslastung am nächsten bei 85 % liegt (lieber etwas zu gross als überfüllt)
          let rec = 0, bestD = Infinity;
          SCALE.forEach((x, i) => { const u = dem / K.cap[i], dd = u > 1 ? (u - 0.85) * 2 : Math.abs(u - 0.85); if (dd < bestD) { bestD = dd; rec = i; } });
          p.fc.rec = rec;
          p.phase = 'offer'; p.until = s.week + 8;
          news.push({ t: 'info', m: `Studie fertig: ${K.name}${p.base ? ' in ' + AP[p.base].city : ''}. Wähle unter Premium Grösse und Partner (Angebot gilt 8 Wochen).` });
        }
        continue;
      }
      if (p.phase === 'offer') {
        if (s.week > p.until) { p.phase = 'closed'; p.closed = 'Angebot abgelaufen'; news.push({ t: 'warn', m: `Die Angebote für ${K.name} sind abgelaufen. Starte bei Bedarf eine neue Studie.` }); }
        continue;
      }
      if (p.phase === 'build') {
        if (s.week >= p.until) {
          p.phase = 'ramp'; p.rampStart = s.week; p.rampLen = p.tier > 1 ? 4 : 8;
          p.badStart = crisis; if (crisis) p.rampLen += 4;
          news.push({ t: 'good', m: `${K.name}${p.base ? ' in ' + AP[p.base].city : ''} öffnet (Stufe ${p.tier})${crisis ? '. Achtung: Eröffnung mitten in einer Krise, der Hochlauf dauert länger.' : '.'}` });
        } else { if (p.tier > 1) { /* alter Betrieb läuft während des Ausbaus weiter */ } else continue; }
      }
      if (p.phase === 'closed') continue;
      // Betrieb (Hochlauf oder voller Betrieb)
      const i = SCALE.indexOf(p.scale), capTier = K.cap[i] * (1 + 0.35 * ((p.phase === 'build' ? p.tier - 1 : p.tier) - 1));
      const r0 = p.tier > 1 ? 0.8 : 0.35; // nach einem Ausbau startet der Hochlauf nicht bei null
      if (p.phase === 'ramp') p.ramp = clamp(r0 + (1 - r0) * (s.week - p.rampStart) / p.rampLen, r0, 1); else p.ramp = 1;
      const dem = luxDemand(s, p.kind, p.base) * p.ramp;
      p.util = dem / capTier;
      const served = Math.min(dem, capTier);
      p.q = luxQuality(s, p);
      // Erlöse: Mall (Mieten und Umsatzanteile), Lounge-Tagespässe, VIP-Pakete
      let r = 0;
      const B = ((st.base || {})[p.base]) || { yO: 0 };
      if (p.kind === 'mall') { const spend = 22 + 30 * AP[p.base].w; r = served * spend * 0.4 * (0.6 + 0.4 * p.q / 100); }
      if (p.kind === 'lounge') r = Math.min(capTier - served, B.yO * 0.02 * p.ramp) * 50 * (0.7 + 0.3 * p.tier);
      if (p.kind === 'vip') r = B.pO * 0.03 * 300 * p.ramp;
      const share = r * P.share;
      let c = K.opex[i] * P.opex * (1 + 0.4 * (p.tier - 1)) + served * K.perUse + share;
      // Mindestgarantie der Luxusmarke
      if (P.guar && p.contractUntil >= s.week && p.util < P.guar) { const gap = (P.guar - p.util) * capTier * (K.perUse || 20) * 1.5; c += gap; p.last.guar = gap; }
      rev += r; cost += c;
      p.last.rev = r; p.last.cost = c; p.last.served = served; p.last.demand = dem;
      (p.hist = p.hist || []).push(p.util); if (p.hist.length > 12) p.hist.shift();
      // Hochlauf vorbei: Fehlstart?
      if (p.phase === 'ramp' && s.week - p.rampStart >= p.rampLen) {
        p.phase = 'run';
        const avg = p.hist.slice(-p.rampLen).reduce((x, y) => x + y, 0) / Math.max(1, Math.min(p.hist.length, p.rampLen));
        if (p.badStart || avg < 0.3 || p.q < 45) { L.prestige = Math.max(0, (L.prestige || 0) - 4); news.push({ t: 'bad', m: `Fehlstart: ${K.name} kam schlecht an (Auslastung ${Math.round(avg * 100)} %, Qualität ${Math.round(p.q)}). Prestige −4.` }); }
        else news.push({ t: 'good', m: `${K.name}${p.base ? ' in ' + AP[p.base].city : ''} läuft voll (Auslastung ${Math.round(p.util * 100)} %, Qualität ${Math.round(p.q)}).` });
      }
      if (p.util > 1.15 && !p.crowdWarned) { p.crowdWarned = true; news.push({ t: 'warn', m: `${K.name}${p.base ? ' in ' + AP[p.base].city : ''} ist überfüllt (${Math.round(p.util * 100)} %). Die Qualität leidet. Baue eine Stufe aus.` }); }
      if (p.util < 1) p.crowdWarned = false;
      if (P.len && p.contractUntil === s.week) { p.contractUntil = s.week + P.len; news.push({ t: 'info', m: `Vertrag ${p.partnerName} für ${K.name} automatisch um ${P.len / 52} Jahre verlängert.` }); }
    }
    // Prestige: gewichtete Summe aller laufenden Projekte, nähert sich langsam an
    let target = 0;
    for (const p of L.projects) if (luxActive(p) && p.q != null) { const t = p.phase === 'build' ? p.tier - 1 : p.tier; target += LUX[p.kind].w * t * (p.q / 100) * PARTNER[p.partner].pres * (p.ramp || 1); }
    target = Math.min(100, target);
    L.prestige = (L.prestige || 0) + (target - (L.prestige || 0)) * 0.1;
    L.target = target;
    return { rev, cost };
  }
