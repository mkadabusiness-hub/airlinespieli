// Airlinespieli – Basen und Flughäfen: Länderregeln, Ausbau, Neubau, Allianzen
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Flughäfen: Länderregeln, Ausbau, Neubau ----------
  const RULES = {
    strict: { label: 'Streng reguliert', info: 'Schweiz, EU, Grossbritannien, Norwegen, Australien, Neuseeland', cost: 1.3, time: 1.6, subsidy: 0, risk: 0, night: false, newAp: 0.35, runway: 0.7,
      text: 'Lange Bewilligungen, hohe Kosten, Nachtflugverbote sind nicht verhandelbar. Neue Pisten und Flughäfen brauchen eine Zustimmung (Umweltprüfung, in der Schweiz eine Volksabstimmung).' },
    gulf: { label: 'Golfstaaten', info: 'VAE, Katar, Saudi-Arabien, Kuwait, Bahrain, Oman', cost: 0.8, time: 0.6, subsidy: 0.25, risk: 0, night: true, newAp: 1, runway: 1,
      text: 'Schnell und günstig, der Staat zahlt 25 % mit. Kein Nachtflugverbot.' },
    na: { label: 'Nordamerika', info: 'USA, Kanada', cost: 1.1, time: 1.0, subsidy: 0, risk: 0, night: true, newAp: 0, runway: 0.8,
      text: 'Ausbauten an Basen sind möglich. Neue Flughäfen sind für ausländische Firmen verboten.' },
    asia: { label: 'Asien', info: 'Ost-, Süd- und Südostasien', cost: 0.9, time: 0.8, subsidy: 0, risk: 0.02, night: true, newAp: 0.8, runway: 0.9,
      text: 'Meist schnelle Bewilligung. Kleines Risiko, dass die Regierung die Gebühren erhöht.' },
    emerging: { label: 'Schwellenländer', info: 'Afrika, Lateinamerika, Türkei, Balkan, Naher Osten', cost: 0.7, time: 0.8, subsidy: 0.1, risk: 0.05, night: true, newAp: 0.9, runway: 0.95,
      text: 'Günstig, der Staat zahlt 10 % mit. Höheres politisches Risiko: Gebühren können steigen.' },
  };
  function regionOf(code) {
    const A = AP[code], cc = A.cc;
    if (GCC.includes(cc)) return 'gulf';
    if (ETS.has(cc) || cc === 'AU' || cc === 'NZ') return 'strict';
    if (cc === 'US' || cc === 'CA') return 'na';
    if (A.cont === 'AS' && !['TR', 'JO', 'LB', 'IL', 'IR', 'IQ'].includes(cc)) return 'asia';
    return 'emerging';
  }
  // Ausbauten an einer Basis
  const MODULES = {
    terminal: { name: 'Terminal', max: 3, cost: 60e6, weeks: 52, info: 'Mehr Kapazität: +8 eigene Slots je Zeitfenster Morgen, Tag und Abend. Ohne Slot-Pflicht: 8 % tiefere Gebühren pro Stufe.' },
    runway: { name: 'Neue Piste', max: 1, cost: 450e6, weeks: 156, approve: true, info: 'Viel mehr Kapazität: +25 eigene Slots je Zeitfenster und mehr freie Slots im Markt.' },
    transfer: { name: 'Transferzentrum', max: 2, cost: 30e6, weeks: 26, info: 'Schnelleres Umsteigen: Mindestumsteigezeit 9 Minuten kürzer pro Stufe.' },
    lounge: { name: 'Lounge', max: 2, cost: 6e6, weeks: 8, info: 'Business-Reisende wählen dich häufiger, ab hier und beim Umsteigen hier.' },
    night: { name: 'Nachtflug-Bewilligung', max: 1, cost: 25e6, weeks: 26, info: 'Nachtflugverbot um je eine Stunde am Anfang und Ende verkürzt.' },
  };
  const sizeOf = code => clamp(Math.pow(AP[code].pop * AP[code].w, 0.35), 0.6, 2.5);
  function moduleOffer(s, code, kind) {
    const M = MODULES[kind], R = RULES[regionOf(code)], inf = s.infra[code] || {};
    const lvl = (inf[kind] || 0) + s.projects.filter(p => p.code === code && p.kind === kind).length;
    if (lvl >= M.max) return { ok: false, why: 'Höchste Stufe erreicht', lvl };
    if (kind === 'night') {
      if (!R.night) return { ok: false, why: 'In dieser Region nicht verhandelbar', lvl };
      if (!curfewOf(code)) return { ok: false, why: 'Hier gibt es kein Nachtflugverbot', lvl };
    }
    const scale = kind === 'lounge' ? 1 : sizeOf(code);
    const cost = Math.round(M.cost * (lvl + 1 > 1 && kind === 'terminal' ? lvl + 1 : 1) * scale * R.cost * (1 - R.subsidy) / 1e5) * 1e5;
    const weeks = Math.max(2, Math.round(M.weeks * (kind === 'terminal' ? 1 + lvl * 0.5 : 1) * R.time));
    const approve = M.approve ? (AP[code].cc === 'CH' ? 0.5 : R.runway) : 1;
    return { ok: true, lvl, cost, weeks, approve };
  }
  function newAirportOffer(s, code) {
    const A = AP[code], R = RULES[regionOf(code)];
    if (A.custom) return { ok: false, why: 'Das ist schon ein neuer Flughafen' };
    if (!R.newAp) return { ok: false, why: R.text };
    if (Object.values(s.ownAirports).some(o => o.of === code)) return { ok: false, why: 'Hier baust du schon' };
    const cost = Math.round(1.2e9 * sizeOf(code) * R.cost * (1 - R.subsidy) / 1e6) * 1e6;
    const weeks = Math.round(208 * R.time);
    return { ok: true, cost, weeks, approve: AP[code].cc === 'CH' ? 0.3 : R.newAp };
  }
  function rushPrice(p, week) {
    const left = Math.max(0, p.done - week);
    return Math.round((p.cost * 0.6 * left / p.weeks + 5e6) / 1e5) * 1e5;
  }
  // Eigene neue Flughäfen in die Spieldaten aufnehmen
  const ORIG_POP = {};
  function resetCustom() {
    for (const c of Object.keys(AP)) if (AP[c].custom) { delete AP[c]; const i = CODES.indexOf(c); if (i >= 0) CODES.splice(i, 1); }
    for (const c in ORIG_POP) AP[c].pop = ORIG_POP[c];
    distCache.clear(); connCache.clear(); depCache.clear(); profCache.clear();
  }
  function registerAirport(o) {
    if (AP[o.code]) return;
    const B = AP[o.of];
    if (ORIG_POP[o.of] == null) ORIG_POP[o.of] = B.pop;
    AP[o.code] = { code: o.code, city: o.name, cc: B.cc, cont: B.cont, lat: B.lat + 0.22, lon: B.lon + 0.3, pop: ORIG_POP[o.of] * 0.4, w: B.w, t: B.t, slot: 0, tz: B.tz, custom: true, of: o.of };
    B.pop = ORIG_POP[o.of] * 0.6;
    CODES.push(o.code);
  }
  function applyInfra(s) {
    EFF.curfew = {}; EFF.mct = {}; EFF.lounge = {}; EFF.feeMult = {}; EFF.fund = {};
    // Länderfonds: ab 5 % Mitsprache, ab 15 % Staatspartner
    for (const cc in s.funds || {}) { const t = fundTier(s, cc); if (t) EFF.fund[cc] = t; }
    for (const code of CODES) { const t = EFF.fund[AP[code].cc]; if (t) EFF.feeMult[code] = FUND_TIER[t].fee; }
    for (const code in s.ownAirports || {}) {
      const o = s.ownAirports[code]; if (!o.done) continue;
      EFF.feeMult[code] = 0.3;
      if (regionOf(o.of) === 'strict') EFF.curfew[code] = [23, 6]; else EFF.curfew[code] = null;
    }
    for (const code in s.infra || {}) {
      const inf = s.infra[code]; if (!AP[code]) continue;
      if (inf.transfer) EFF.mct[code] = Math.max(0.33, (MCT[code] || 0.83) - 0.15 * inf.transfer);
      if (inf.lounge) EFF.lounge[code] = inf.lounge;
      if (inf.terminal && !AP[code].slot) EFF.feeMult[code] = (EFF.feeMult[code] || 1) * (1 - 0.08 * inf.terminal);
      if (inf.feeUp) EFF.feeMult[code] = (EFF.feeMult[code] || 1) * inf.feeUp;
      if (inf.night) {
        const c = curfewOf(code);
        if (c) { const st = mod24(c[0] + inf.night), en = mod24(c[1] - inf.night); EFF.curfew[code] = mod24(en - st) < 1.5 || st === en ? null : [st, en]; }
      }
    }
    groundMct(s); // toechter.js: eigene Bodenabfertigung −5 Min. Umsteigezeit
    depCache.clear(); useCache && useCache.clear && useCache.clear();
  }
  function completeProject(s, p, news) {
    if (p.kind === 'airport') {
      const o = s.ownAirports[p.code];
      o.done = s.week;
      registerAirport(o);
      s.bases[p.code] = { opened: s.week };
      s.infra[p.code] = s.infra[p.code] || {};
      news.push({ t: 'good', m: `${o.name} ist eröffnet. Er ist jetzt deine Basis, ohne Slot-Pflicht und ohne Konkurrenz. Er übernimmt 40 % der Nachfrage von ${AP[o.of].city}.` });
    } else {
      const inf = (s.infra[p.code] = s.infra[p.code] || {});
      inf[p.kind] = (inf[p.kind] || 0) + 1;
      if (AP[p.code].slot && (p.kind === 'terminal' || p.kind === 'runway')) {
        const n = p.kind === 'terminal' ? 8 : 25, o = (s.slots[p.code] = s.slots[p.code] || emptySlots());
        o.M += n; o.T += n; o.A += n;
        if (p.kind === 'runway' && !curfewOf(p.code)) o.N += 5;
      }
      news.push({ t: 'good', m: `${MODULES[p.kind].name}${MODULES[p.kind].max > 1 ? ' Stufe ' + inf[p.kind] : ''} in ${AP[p.code].city} ist fertig.` });
    }
    s.projects = s.projects.filter(x => x !== p);
    applyInfra(s);
    useCache.clear();
  }
  // Einnahmen eigener Flughäfen: Gebühren der Konkurrenz
  function airportIncome(s) {
    let v = 0;
    for (const code in s.ownAirports) {
      if (!s.ownAirports[code].done) continue;
      const use = compSlotUse(s, code);
      v += WIN_KEYS.reduce((x, w) => x + use[w], 0) * 2 * (600 + 8 * 170) * (0.7 + 0.3 * AP[code].w);
    }
    return v;
  }

  // ---------- Allianzen ----------
  // Mitglieder vereinfacht nach Stand 2026; im Spiel zählen nur Airlines, die in den Routendaten vorkommen
  const ALLIANCES = {
    star: { name: 'Star Alliance', fee: 15e6, rep: 60, routes: 8, members: ['Lufthansa', 'SWISS', 'Austrian Airlines', 'Brussels Airlines', 'United Airlines', 'Air Canada', 'Turkish Airlines', 'Singapore Airlines', 'All Nippon Airways', 'ANA', 'Thai Airways International', 'Air India', 'Ethiopian Airlines', 'EgyptAir', 'LOT Polish Airlines', 'TAP Air Portugal', 'Air China', 'Asiana Airlines', 'Avianca', 'Copa Airlines', 'Shenzhen Airlines', 'Air New Zealand', 'Aegean Airlines', 'Croatia Airlines', 'EVA Air', 'South African Airways'] },
    oneworld: { name: 'oneworld', fee: 15e6, rep: 60, routes: 8, members: ['British Airways', 'Iberia', 'American Airlines', 'Qatar Airways', 'Cathay Pacific', 'Japan Airlines', 'Qantas', 'Finnair', 'Malaysia Airlines', 'Royal Jordanian', 'Royal Air Maroc', 'SriLankan Airlines', 'Alaska Airlines', 'Fiji Airways'] },
    skyteam: { name: 'SkyTeam', fee: 12e6, rep: 55, routes: 6, members: ['Air France', 'KLM', 'Delta Air Lines', 'Korean Air', 'China Eastern Airlines', 'Kenya Airways', 'Saudia', 'Middle East Airlines', 'Vietnam Airlines', 'Garuda Indonesia', 'Aeromexico', 'Air Europa', 'Aerolineas Argentinas', 'China Airlines', 'Xiamen Airlines', 'TAROM', 'Scandinavian Airlines', 'SAS', 'Virgin Atlantic'] },
  };
  (function () {
    const all = root.CARRIERS.map(n => n.toLowerCase());
    for (const id in ALLIANCES) {
      const A = ALLIANCES[id];
      A.present = root.CARRIERS.filter((n, i) => A.members.some(m => all[i] === m.toLowerCase()));
    }
  })();
  const IN_BIG = id => name => ALLIANCES[id].present.includes(name);
  function allianceOf(name) { for (const id in ALLIANCES) if (IN_BIG(id)(name)) return id; return null; }
  function allianceMembers(s) {
    if (!s.alliance) return [];
    return s.alliance.id === 'own' ? s.alliance.members : ALLIANCES[s.alliance.id].present;
  }
  function isAllied(s, name) { return (!!s.alliance && allianceMembers(s).includes(name)) || (!!s.stakes && codeshare(s, name)) || boardSeat(s, name); }
  // Konflikt: eine deiner Basen ist Heimat eines Mitglieds
  function hubConflicts(s, id) {
    const out = [];
    for (const b in s.bases) for (const n of ALLIANCES[id].present) if (isHubOf(n, b)) out.push(`${n} in ${AP[b].city}`);
    return out;
  }
  function joinChance(s, id) {
    const A = ALLIANCES[id];
    let p = 0.9;
    const conf = hubConflicts(s, id);
    if (conf.length) p -= 0.35;
    if (s.routes.length < A.routes * 1.5) p -= 0.15;
    p += clamp((s.rep - A.rep) / 100, 0, 0.1);
    if (s.ipo) p += 0.15; // Prestige: börsenkotierte Airlines sind begehrte Partner (Phase 4b)
    return { p: clamp(p, 0.05, 0.95), conf };
  }
  // Airlines, die du in deine eigene Allianz einladen kannst
  function inviteCandidates(s) {
    const cnt = {};
    // Airlines an deinen Basen und an allen Flughäfen, die du anfliegst
    const aps = new Set([...Object.keys(s.bases), ...s.routes.flatMap(r => [r.a, r.b])]);
    for (const b of aps) for (const k of AP_PAIRS[b] || []) for (const i of root.COMP[k] || []) { const n = root.CARRIERS[i]; cnt[n] = (cnt[n] || 0) + (s.bases[b] ? 2 : 1); }
    const al = s.alliance && s.alliance.id === 'own' ? s.alliance : null, mem = al ? al.members || [] : [], tried = al ? al.tried || {} : {};
    return Object.keys(cnt).filter(n => !mem.includes(n) && !/comlux|private|charter|cargo|jet aviation/i.test(n)).sort((x, y) => cnt[y] - cnt[x]).slice(0, 40)
      .map(n => ({ name: n, routes: cnt[n], type: carrierType(n), other: allianceOf(n), chance: inviteChance(s, n), wait: tried[n] && s.week - tried[n] < 13 ? tried[n] + 13 : 0 }));
  }
  function inviteChance(s, n) {
    let p = { lcc: 0.05, leisure: 0.3, full: 0.45, premium: 0.3 }[carrierType(n)];
    p *= clamp(s.rep / 65, 0.4, 1.3);
    if (allianceOf(n)) p -= 0.3;
    if (GROUP_OF[n]) { const st = stakeOf(s, GROUP_OF[n]); if (st >= 0.2) p += 0.6; else if (st >= 0.1) p += 0.4; else if (st >= 0.03) p += 0.2; }
    const mem = s.alliance && s.alliance.members ? s.alliance.members.length : 0;
    p += Math.min(0.15, mem * 0.03);
    return clamp(p, 0.02, 0.95);
  }
  // Städtepaare, auf denen Partner Passagiere zu deinen Routen bringen
  const feedCache = new Map();
  function feedNodes(s, h) {
    const key = h + '|' + (s.alliance ? s.alliance.id + (s.alliance.members || []).length : '-') + '|' + (s.cmpRev || 0);
    if (feedCache.has(key)) return feedCache.get(key);
    const out = [];
    const keys = new Set(AP_PAIRS[h] || []);
    for (const k in s.compExtra || {}) { const [a, b] = k.split('-'); if (a === h || b === h) keys.add(k); }
    for (const k of keys) {
      const [a, b] = k.split('-'), o = a === h ? b : a;
      if (carriersOn(s, h, o).some(n => isAllied(s, n))) out.push(o);
    }
    out.sort((x, y) => baseDemand(h, y) - baseDemand(h, x));
    const res = out.slice(0, 30);
    if (feedCache.size > 200) feedCache.clear();
    feedCache.set(key, res);
    return res;
  }
  // Nachtrag 4 G: Allianz-Zubringer. Partner bringen Umsteiger aus ihrem ganzen Netz. Mehr Partner, gemeinsame Hubs
  // (Partner hat ein Drehkreuz an deiner Basis oder fliegt von seinem Drehkreuz zu dir) und Anschlüsse = mehr Gäste.
  // Nur auf Plätzen, die deine eigenen Gäste frei lassen. Kosten: Allianz-Beitrag (siehe woche.js cost.alliance).
  const ALLY = { perPartner: 0.15, maxPartner: 30, perHub: 1.0, perConn: 0.02, max: 16, q0: 0.06, qPer: 0.006, qMax: 0.25 };
  const allyCache = { k: '', v: null };
  function allyFactor(s) {
    if (!s.alliance) return { f: 1, P: 0, hubs: 0, conn: 0 };
    const mem = allianceMembers(s), k = s.week + '|' + s.alliance.id + mem.length + '|' + Object.keys(s.bases).join() + '|' + (s.cmpRev || 0);
    if (allyCache.k === k) return allyCache.v;
    const hubs = new Set(); let conn = 0;
    for (const b in s.bases) {
      for (const m of mem) if ((HUB_OF[m] || []).includes(b)) hubs.add(b);
      const fn = feedNodes(s, b); conn += fn.length;
      for (const x of fn) if (mem.some(m => (HUB_OF[m] || []).includes(x))) hubs.add(x);
    }
    const P = Math.min(mem.length, ALLY.maxPartner);
    const f = clamp(1 + ALLY.perPartner * P + ALLY.perHub * hubs.size + ALLY.perConn * conn, 1, ALLY.max);
    allyCache.k = k; allyCache.v = { f, P: mem.length, hubs: hubs.size, conn };
    return allyCache.v;
  }
  function feedPairs(s, ctx, routes) {
    if (!s.alliance) return [];
    const out = [], seen = new Set();
    for (const r of routes) for (const h of [r.a, r.b]) {
      if (!s.bases[h]) continue;
      const y = r.a === h ? r.b : r.a;
      for (const x of feedNodes(s, h)) {
        if (x === y || ctx.nodeSet.has(x)) continue;
        for (const [p, q] of [[x, y], [y, x]]) { const k = p + q; if (!seen.has(k)) { seen.add(k); out.push([p, q]); } }
      }
    }
    return out;
  }
