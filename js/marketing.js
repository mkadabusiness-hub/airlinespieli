// Airlinespieli – Ratenkauf, Wartung, Fracht, Marketing, Sponsoring, Bordservice, Zusatzverkäufe, Geschäftsmodell
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Ratenkauf ohne Zinsen ----------
  // Fester Aufpreis, von Anfang an bekannt; Raten wachsen nie an
  const PLANS = { 52: 0.08, 104: 0.15, 208: 0.25 };
  const planLeft = s => s.fleet.reduce((x, a) => x + (a.plan ? a.plan.left : 0), 0);

  // ---------- Wartung und Alter ----------
  const CHECK = { narrow: { C: [5000, 2, 1.2e6], D: [5, 5e6] }, wide: { C: [6000, 3, 3e6], D: [5, 12e6] } };
  const ageY = a => a.age / 52;
  function checkInfo(a) {
    const k = AC[a.type].wide ? 'wide' : 'narrow', C = CHECK[k].C;
    const nextD = (a.dDue != null ? a.dDue : (Math.floor(a.age / 312) + 1) * 312) - a.age;
    const chk = AC[a.type].chk || 1;
    return { thr: C[0], left: Math.max(0, C[0] - (a.bh || 0)), weeks: C[1], cost: C[2] * chk * (1 + 0.03 * ageY(a)), dWeeks: nextD, dCost: CHECK[k].D[1] * chk };
  }
  const isDown = (s, a) => !!(a.mnt && a.mnt.until >= s.week);

  // ---------- Fracht ----------
  function cargoDemand(a, b) {
    const A = AP[a], B = AP[b], d = dist(a, b);
    const g = Math.pow(A.pop * A.w, 0.7) * Math.pow(B.pop * B.w, 0.7);
    return 30 * g * (d < 500 ? 0.3 : Math.min(1.6, Math.pow(d / 1500, 0.25)));
  }
  const cargoYield = (a, b) => 500 + 0.25 * dist(a, b);
  function compCargoCap(s, a, b) {
    const d = dist(a, b), cm = cmpGet(s, a, b);
    let k = 0;
    for (const n in cm) k += cm[n].f * (d > 3000 ? 18 : 1.5);
    if (d > 2500) k += 0.5 * cargoDemand(a, b);
    return k;
  }
  // Fracht pro Richtung und Woche bei gegebener eigener Kapazität (Tonnen)
  function cargoFlow(s, r, cap) {
    const D = cargoDemand(r.a, r.b) * crisisDemand(s, r.a, r.b);
    if (!cap || !D) return { D, carried: 0, rev: 0, share: 0 };
    const pC = r.pC || 1, w = Math.pow(pC, -2.5), Kc = compCargoCap(s, r.a, r.b);
    const share = cap * w / (cap * w + Kc + 1e-9);
    const carried = Math.min(cap, D * share * clamp(Math.pow(pC, -0.6), 0.5, 1.5));
    return { D, carried, rev: carried * cargoYield(r.a, r.b) * pC, share };
  }
  function routeCargoCap(s, r, down, subs) {
    let k = 0;
    for (const id in (r.alloc || {})) {
      const a = acById(s, id); if (!a) continue;
      if (!(down && down.has(a.id))) k += r.alloc[id] * bellyOf(a.type);
      else if (subs && subs[a.id]) k += r.alloc[id] * bellyOf(subs[a.id].type);
    }
    return k;
  }

  // ---------- Marketing, Sponsoring, Bordservice ----------
  const CAMP = { S: { name: 'Klein', cost: 60000, u: 0.10 }, M: { name: 'Mittel', cost: 160000, u: 0.20 }, L: { name: 'Gross', cost: 400000, u: 0.32 } };
  const SPONSORS = [
    { id: 'fussball', name: 'Fussballklub der Super League', info: 'Trikotwerbung bei einem Schweizer Spitzenklub. Stark in der Schweiz.', cc: ['CH'], cost: 4e6, rep: 2, aw: 0.12 },
    { id: 'ski', name: 'Ski-Weltcup', info: 'Banden und Startnummern im Alpen-Weltcup. Schweiz und Nachbarländer.', cc: ['CH', 'AT', 'DE', 'IT', 'FR'], cost: 8e6, rep: 3, aw: 0.08 },
    { id: 'festival', name: 'Grosses Musikfestival', info: 'Hauptsponsor eines Sommerfestivals. Junges Publikum im Deutschsprachigen Raum.', cc: ['CH', 'DE', 'AT'], cost: 2e6, rep: 1, aw: 0.06 },
    { id: 'tennis', name: 'Internationales Tennisturnier', info: 'Premium-Publikum weltweit. Stärkt First und Business.', global: true, cost: 10e6, rep: 3, aw: 0.03, prem: 0.1 },
    { id: 'f1', name: 'Formel-1-Team', info: 'Weltweite Bekanntheit, sehr teuer.', global: true, cost: 40e6, rep: 6, aw: 0.06, prem: 0.05 },
    { id: 'golfturnier', name: 'Golfturnier am Persischen Golf', info: 'Sichtbarkeit in den Golfstaaten.', cc: ['AE', 'QA', 'SA', 'KW', 'BH', 'OM'], cost: 6e6, rep: 2, aw: 0.12, prem: 0.05 },
    { id: 'afrika', name: 'Afrika-Fussballmeisterschaft', info: 'Sichtbarkeit in ganz Afrika.', cont: 'AF', cost: 5e6, rep: 2, aw: 0.12 },
    { id: 'esport', name: 'E-Sport-Liga', info: 'Günstig, junge Reisende weltweit.', global: true, cost: 3e6, rep: 1, aw: 0.03 },
  ];
  const SPON = {}; for (const x of SPONSORS) SPON[x.id] = x;
  const activeSponsors = s => (s.sponsors || []).filter(x => x.until >= s.week).map(x => SPON[x.id]).filter(Boolean);
  function sponsorAw(s, code) {
    const A = AP[code]; let v = 0, p = 0;
    for (const x of activeSponsors(s)) if (x.global || (x.cc && x.cc.includes(A.cc)) || (x.cont && x.cont === A.cont)) { v += x.aw; p += x.prem || 0; }
    return { v, p };
  }
  const SERVICE = {
    basic: { name: 'Einfach', cost: { F: 60, J: 20, W: 5, Y: 0 }, u: { F: -0.35, J: -0.3, W: -0.2, Y: -0.12 }, rep: -3 },
    std: { name: 'Standard', cost: { F: 120, J: 45, W: 12, Y: 6 }, u: { F: 0, J: 0, W: 0, Y: 0 }, rep: 0 },
    prem: { name: 'Premium', cost: { F: 250, J: 90, W: 25, Y: 15 }, u: { F: 0.35, J: 0.3, W: 0.2, Y: 0.12 }, rep: 3 },
  };
  // ---------- Zusatzverkäufe (Ancillaries) ----------
  // Richtwerte aus dem CarTrawler Yearbook of Ancillary Revenue 2024: Jet2 rund $96 pro Passagier, Spirit $69, United $58
  // (inkl. Vielfliegerprogramm). Bei den aggressivsten Airlines macht das bis etwa 50 % vom Umsatz aus.
  const ANC = {
    bag: { name: 'Aufgabegepäck', min: 10, max: 120, step: 5, def: 35, rep: -2, cls: 'Economy',
      info: 'Der Koffer kostet in Economy extra. Bringt viel Umsatz, die Gäste empfinden es aber als Preiserhöhung, besonders auf der Langstrecke. Lohnt sich vor allem auf vollen Strecken.' },
    seat: { name: 'Sitzplatzwahl', min: 3, max: 60, step: 1, def: 12, rep: 0, cls: 'Economy',
      info: 'Wunschplatz gegen Gebühr. Familien und Ferienreisende kaufen am ehesten, kaum Nachteile.' },
    meal: { name: 'Kaufmenüs statt Gratis-Essen', min: 5, max: 40, step: 1, def: 12, rep: -2, cls: 'Economy',
      info: 'Essen und Getränke in Economy nur gegen Bezahlung. Spart drei Viertel der Bordservice-Kosten in Economy. Auf kurzen Flügen kaum ein Problem, auf langen unbeliebt.' },
    prio: { name: 'Priority Boarding und Fast Lane', min: 5, max: 50, step: 1, def: 15, rep: 0, cls: 'Economy',
      info: 'Zuerst einsteigen und schneller durch die Kontrolle. Kaufen vor allem Geschäftsreisende in Economy. In Business inklusive.' },
    wifi: { name: 'WLAN an Bord', min: 0, max: 40, step: 1, def: 10, rep: 0, cls: 'alle',
      info: 'Die Technik kostet etwa $25 pro Flugstunde. Business und First surfen gratis. Bei $0 ist es für alle gratis: kein Umsatz, aber Gäste mögen es.' },
    upg: { name: 'Upgrade-Angebote', min: 15, max: 90, step: 5, def: 40, rep: 0, unit: '%', cls: 'Economy → Business',
      info: 'Freie Business-Sitze werden Economy-Gästen angeboten, Preis in % des Preisunterschieds. Zu billig: Manche buchen nicht mehr Business, sondern warten aufs Upgrade.' },
    partner: { name: 'Hotel, Mietwagen, Versicherung', noPrice: true, rep: 0, cls: 'alle',
      info: 'Provision von Partnern, wenn Gäste bei der Buchung dazubuchen. Ohne Nachteil für die Gäste.' },
  };
  const WIFI_BH = 25; // Technikkosten pro Blockstunde
  function defaultAnc() { const o = {}; for (const k in ANC) o[k] = { on: false, price: ANC[k].def }; return o; }
  function ancOf(s, k) { const a = s.anc && s.anc[k]; return a && a.on ? a : null; }
  const svcCost = (s, c) => SERVICE[s.service[c] || 'std'].cost[c] * (c === 'Y' && ancOf(s, 'meal') ? 0.25 : 1);
  // Pro Passagier und Flugabschnitt: Erlös (netto), gefühlter Aufpreis (pen, in $) und direkter Nutzen (du)
  const ancCache = new Map();
  const ANC_NONE = { rev: 0, pen: 0, du: 0, by: {}, take: {}, miles: 0 };
  function ancPax(s, a, b, cls) {
    const sig = (s.ancSig || (s.ancSig = JSON.stringify(s.anc || {}))) + (s.tour && s.tour.on ? 'T' + s.tour.margin : '') + (s.ffp && s.ffp.on ? 'F' + Math.round((s.ffp.members || 0) / 20000) + '_' + s.routes.length : '') + CURM.name + fundSig() + konzSig(s);
    if (sig.indexOf('"on":true') < 0 && !(s.tour && s.tour.on) && !(s.ffp && s.ffp.on)) return ANC_NONE;
    const key = sig + '|' + a + b + cls;
    const hit = ancCache.get(key); if (hit) return hit;
    const d = dist(a, b), blk = d / 850 + 0.6, ls = leisureShare(a, b);
    const out = { rev: 0, pen: 0, du: 0, by: {}, take: {}, miles: 0 };
    const add = (k, take, price, net) => { const v = take * price * (net || 1); out.by[k] = v; out.take[k] = take; out.rev += v; };
    const curve = (price, ref) => clamp(1.6 - 0.6 * price / ref, 0.03, 1.6);
    const eco = cls === 'Y', lowCls = cls === 'Y' || cls === 'W';
    let x;
    if (eco && (x = ancOf(s, 'bag'))) {
      const need = clamp(0.3 + 0.45 * ls + (d > 3000 ? 0.2 : 0), 0.2, 0.95), P0 = 30 + 0.006 * d;
      add('bag', need * Math.exp(-0.9 * x.price / P0), x.price);
      out.pen += need * Math.min(x.price, 2 * P0) * 0.5 * (d > 3000 ? 1.4 : 1);
    }
    if (eco && (x = ancOf(s, 'seat'))) {
      const base = 0.08 + 0.12 * ls + (d > 3000 ? 0.05 : 0);
      add('seat', base * curve(x.price, 8 + 0.003 * d), x.price);
      out.pen += 0.25 * base * x.price;
    }
    if (eco && (x = ancOf(s, 'meal'))) {
      add('meal', clamp(0.15 + 0.08 * blk, 0.15, 0.7) * curve(x.price, 6 + 1.5 * blk) / 1.6, x.price, 0.65);
      out.du -= Math.min(0.5, 0.03 + 0.045 * blk);
    }
    if (eco && (x = ancOf(s, 'prio'))) add('prio', (0.03 + 0.05 * (1 - ls)) * curve(x.price, 15) / 1.6, x.price);
    if ((x = ancOf(s, 'wifi')) && blk > 1.5) {
      if (!lowCls || x.price <= 0) out.du += 0.04;
      else add('wifi', clamp(0.05 + 0.025 * blk, 0, 0.35) * curve(x.price, 6 + blk) / 1.6, x.price);
    }
    if (ancOf(s, 'partner')) add('partner', 1, lowCls ? 1 + 3 * ls : 2);
    // Pauschalreisen (Reiseveranstalter): Flug plus Hotel, Marge auf den Hotelpreis am Ferienziel
    const T = s.tour;
    if (T && T.on && lowCls && ls > 0.25) {
      const dest = AP[a].t >= AP[b].t ? a : b, hotel = 45 + 70 * AP[dest].w, nights = d > 4000 ? 10 : 7;
      const take = (0.03 + 0.18 * ls) * CURM.pkg * clamp(1.6 - 3 * T.margin, 0.3, 1.3) * konzFx(s).pkg;
      add('pkg', take / 2, nights * hotel * (T.margin + 1 - hotelMult(AP[dest].cc)));
      out.du += 0.04 * ls * CURM.pkg;
    }
    // Vielfliegerprogramm: Meilen kosten pro Passagier, machen dich aber attraktiver
    if (s.ffp && s.ffp.on) {
      out.miles = lowCls ? 0.8 + d / 6000 : 3 + d / 2000;
      out.du += ffpU(s, cls);
    }
    if (ancCache.size > 20000) ancCache.clear();
    ancCache.set(key, out);
    return out;
  }
  // Vielfliegerprogramm: Nutzen wächst mit der Zahl der Mitglieder und der Ziele im Netz
  function ffpU(s, cls) {
    const F = s.ffp; if (!F || !F.on) return 0;
    const mature = Math.min(1, (F.members || 0) / 250000), net = Math.min(1, new Set(s.routes.map(r => r.b)).size / 40);
    return ((cls === 'J' || cls === 'F') ? 0.2 : 0.08) * (0.4 + 0.6 * mature) * (0.5 + 0.5 * net) * (CURM === MODELS.lcc ? 0.5 : 1) * konzFx(s).ffp;
  }
  // Upgrades: freie Business-Sitze an Economy-Gäste (beide Richtungen zusammen)
  function ancUpgrade(s, a, b, paxY, paxJ, capJ) {
    const x = ancOf(s, 'upg'); if (!x || capJ <= 0) return { rev: 0, n: 0, lost: 0 };
    const pct = x.price / 100, gap = Math.max(0, refFare(a, b, 'J') - refFare(a, b, 'Y'));
    const rate = clamp(0.05 * Math.exp(-3 * (pct - 0.25)), 0.004, 0.12);
    const n = Math.min(0.7 * Math.max(0, capJ - paxJ), paxY * rate);
    const lost = paxJ * refFare(a, b, 'J') * 0.25 * Math.max(0, 0.45 - pct);
    return { rev: n * pct * gap - lost, n, lost };
  }
  // Ruf: unbeliebte Gebühren drücken das Image
  const ancRep = s => Object.keys(ANC).reduce((x, k) => x + (ancOf(s, k) ? ANC[k].rep : 0), 0);

  // ---------- Geschäftsmodell (nach dem Airline Business Model Framework aus dem Kurs) ----------
  const MODELS = {
    network: { name: 'Netzwerk-Airline', dens: 1, turn: 1, yld: 1, crew: 1, staff: 1, fee: 1, ovh: 1, uY: 0.03, uJ: 0.12, biz: 0.08, anc: 1, transit: 0.08, rep: 1, pkg: 1,
      info: 'Drehkreuz mit Umsteigeverkehr, alle Klassen, voller Service. Umsteiger und Geschäftsreisende mögen dich, Gebühren werden kritisch gesehen. Beispiel: SWISS, Lufthansa.' },
    hybrid: { name: 'Hybrid', dens: 1.06, turn: 0.85, yld: 0.95, crew: 0.93, staff: 0.94, fee: 0.96, ovh: 0.9, uY: -0.05, uJ: -0.15, biz: 0, anc: 0.75, transit: 0.03, rep: -1, pkg: 1.1,
      info: 'Schlanker als eine Netzwerk-Airline, etwas mehr Sitze, Business light. Gäste akzeptieren Gebühren eher. Beispiel: Aer Lingus, JetBlue.' },
    lcc: { name: 'Billigairline', dens: 1.15, turn: 0.65, yld: 0.84, crew: 0.8, staff: 0.82, fee: 0.85, ovh: 0.7, uY: -0.1, uJ: -0.8, biz: -0.1, anc: 0.45, transit: -0.15, rep: -3, pkg: 1,
      info: 'Viele Sitze, kurze Bodenzeiten (mehr Flüge pro Flugzeug), tiefe Kosten, Punkt-zu-Punkt. Gebühren sind normal, Umsteiger und Business-Gäste meiden dich. Beispiel: easyJet, Ryanair.' },
    leisure: { name: 'Ferienairline', dens: 1.1, turn: 0.9, yld: 0.9, crew: 0.9, staff: 0.9, fee: 0.95, ovh: 0.85, uY: -0.02, uJ: -0.25, biz: 0, anc: 0.7, transit: -0.05, rep: 0, pkg: 1.6, leisure: true,
      info: 'Spezialisiert auf Ferienziele: auf Ferienstrecken beliebter, auf Geschäftsstrecken schwächer. Pauschalreisen verkaufen sich besonders gut. Beispiel: Edelweiss, Condor, Jet2.' },
  };
  // Phase 3b: Regionalairline (nur als Marke sinnvoll): günstige Crews auf kleinen Jets, teuer auf grossen und auf Langstrecke unbeliebt
  MODELS.regional = { name: 'Regionalairline', dens: 1, turn: 0.8, yld: 1.04, crew: 0.82, crewBig: 1.2, staff: 0.9, fee: 0.92, ovh: 0.85, uY: 0.02, uJ: -0.3, biz: 0.04, anc: 0.85, transit: 0.12, rep: 0, pkg: 0.8, regional: true,
    info: 'Kurze, dünne Strecken mit kleinen Jets (bis 160 Sitze), Zubringer fürs Drehkreuz. Crews auf kleinen Jets günstig, auf grossen teurer; über 2500 km unbeliebt. Beispiel: Helvetic, Air Dolomiti.' };
  // CURM = Modell, mit dem gerade gerechnet wird; MAINM = Modell der Hauptmarke; BRM = Modelle der weiteren Marken (s.brands)
  let CURM = MODELS.network, MAINM = MODELS.network, BRM = {}, WITH = 0;
  const syncModel = s => {
    MAINM = MODELS[(s && s.model) || 'network'] || MODELS.network; BRM = {};
    if (s && s.brands) for (const b of s.brands) BRM[b.id] = MODELS[b.model] || MODELS.network;
    if (!WITH) CURM = MAINM;
    if (s) luxSync(s); return CURM;
  };
  const mOfB = id => (id && id !== 'main' && BRM[id]) || MAINM;
  const mOfR = r => mOfB(r && r.brand);
  const mOfAc = a => mOfB(a && a.brand);
  // Rechnet fn mit dem Modell m (z. B. einer Route der zweiten Marke)
  function withM(m, fn) { const o = CURM; CURM = m; WITH++; try { return fn(); } finally { WITH--; CURM = o; } }
  // Crew-Faktor: Regionalairline nur auf kleinen Jets günstig
  const mCrew = (m, t) => m.regional ? ((t.units || 0) <= 160 ? m.crew : m.crewBig) : m.crew;
  // Konzernweite Werte (Personal, Verwaltung, Ruf) gewichtet nach Flugzeugen pro Marke
  function mAvg(s, k) {
    if (!s || !s.brands || !s.brands.length) return MAINM[k];
    const n = {}; for (const a of s.fleet) { const b = a.brand && BRM[a.brand] ? a.brand : 'main'; n[b] = (n[b] || 0) + 1; }
    const N = s.fleet.length; if (!N) return MAINM[k];
    let v = 0; for (const b in n) v += n[b] / N * mOfB(b)[k];
    return v;
  }
  // Nutzen deines Angebots je nach Modell (für Economy hängt die Ferienairline vom Ferienanteil ab)
  function modelU(x, y, cls, stops, mm) {
    const m = mm || CURM;
    let u = (cls === 'Y' || cls === 'W') ? m.uY : m.uJ;
    const ls = leisureShare(x, y);
    if (m.leisure && (cls === 'Y' || cls === 'W')) u += 0.3 * (ls - 0.5);
    if (m.biz) u += m.biz * (1 - ls); // Geschäftsreisende: Vielfliegerstatus, Lounges, dichter Flugplan
    if (stops) u += m.transit;
    if (m.regional && dist(x, y) > 2500) u -= 0.3;
    return u;
  }

  // Flottenvielfalt: jede zusätzliche Flugzeugfamilie kostet Ausbildung, Ersatzteile und Werkzeuge
  const FAMILY = t => /^A22/.test(t) ? 'A220' : /^A3[12]/.test(t) ? 'A320' : /^A33/.test(t) ? 'A330' : /^A35/.test(t) ? 'A350' : /^A38/.test(t) ? 'A380' : /^737/.test(t) ? '737' : /^77/.test(t) ? '777' : /^78/.test(t) ? '787' : /^74/.test(t) ? '747' : /^76/.test(t) ? '767' : t;
  const fleetFamilies = s => [...new Set(s.fleet.map(a => FAMILY(a.type)))];
  const fleetMixCost = s => Math.max(0, fleetFamilies(s).length - 2) * 120000;
