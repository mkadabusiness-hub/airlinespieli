// Airlinespieli – Drehkreuz/Destination, Heimatmarkt, Länderfonds, Revenue Management
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Drehkreuz: Destination, Stopover, Drehkreuz-Note (Emirates-Prinzip) ----------
  // Destination: Stufe 1 Kampagne (+15 %), Stufe 2 Hotels und Infrastruktur (+25 %, schaltet Stopover frei),
  // Stufe 3 Mega-Event (+50 % für 13 Wochen). Die Wirkung baut sich langsam auf und genauso langsam wieder ab.
  const DEST = {
    1: { name: 'Tourismus-Werbung', boost: 0.15, weekly: 250000, capex: 0, info: 'Werbung mit der Tourismusbehörde weltweit: Die Stadt wird als Reiseziel bekannt.' },
    2: { name: 'Hotels und Infrastruktur', boost: 0.25, weekly: 150000, capex: 40e6, info: 'Partnerhotels, Strände, Altstadt, Museen. Mehr Ferien- und Geschäftsreisende, und das Stopover-Programm wird möglich.' },
    3: { name: 'Mega-Event', boost: 0.5, weekly: 0, capex: 60e6, weeks: 13, cool: 52, info: 'Expo, Formel 1 oder Wirtschaftsforum: 3 Monate lang ein Nachfrage-Schub, danach klingt er ab. Danach 1 Jahr Pause.' },
  };
  const destSize = b => clamp(Math.pow(AP[b].pop * Math.max(0.3, AP[b].w), 0.35), 0.6, 2.2);
  const destShare = b => clamp(0.15 + ((RULES[regionOf(b)] || {}).subsidy || 0) + (EFF.fund[AP[b].cc] === 2 ? 0.15 : 0), 0.15, 0.65); // Anteil, den der Staat zahlt
  const hubOf = (s, b) => (s.hubx = s.hubx || {})[b] = s.hubx[b] || { lvl: 0, boost: 0, ev: 0, evUntil: 0, evCool: 0, stop: { on: false, price: 99 } };
  function destTarget(s, b) {
    const H = s.hubx && s.hubx[b]; if (!H) return 0;
    let t = 0;
    if (H.lvl >= 1) t += DEST[1].boost;
    if (H.lvl >= 2) t += DEST[2].boost;
    return t;
  }
  // Nachfrage-Zuschlag für eine Reise von/nach einer Basis (Economy voll, Business und First halb)
  function destBoost(s, a, b, cls) {
    const X = s.hubx; if (!X) return 1;
    let f = 1;
    for (const c of [a, b]) { const H = X[c]; if (H && (H.boost > 0.001 || H.ev > 0.001)) f *= 1 + (H.boost + H.ev) * (cls === 'Y' || cls === 'W' ? 1 : 0.5); }
    return f;
  }
  // Stopover: Umsteiger bleiben 2 Nächte. Günstig = viele Gäste, kleine oder negative Marge; teuer = wenige, hohe Marge.
  const stopConv = price => clamp(0.12 * Math.exp(-(price - 49) / 60), 0.004, 0.12);
  const hotelMult = cc => EFF.fund[cc] ? FUND_TIER[EFF.fund[cc]].hotel : 1;
  const stopCost = b => Math.round((2 * (30 + 40 * AP[b].w) * hotelMult(AP[b].cc) + 20)); // zwei Hotelnächte zum Partnerpreis plus Transfer und Visum
  function stopU(s, hub) {
    const H = s.hubx && s.hubx[hub]; if (!H || !H.stop.on || H.lvl < 2) return 0;
    return 0.25 * stopConv(H.stop.price) / 0.12 * clamp(AP[hub].t / 1.2, 0.5, 1.5);
  }
  // Drehkreuz-Note 0-100: Pünktlichkeit und Wellen 30 %, Umsteigezeit 30 %, Lounge und Shopping 20 %, Netz 20 %
  function hubScore(s, b) {
    const fx = staffFx(s), rs = s.routes.filter(r => r.a === b || r.b === b);
    let cw = 0, cn = 0;
    for (const r of rs) for (const c of connections(s, r)) if (c.hub === b) { cn++; if (Math.min(c.waitOut, c.waitBack) <= 3) cw++; }
    const good = cn ? cw / cn : 0;
    const p1 = clamp(0.5 * clamp((fx.punct - 0.45) / 0.4, 0, 1) + 0.5 * good, 0, 1);
    const mct = mctOf(b), p2 = clamp((1.3 - mct) / 0.9, 0, 1);
    const inf = (s.infra[b] || {});
    const p3 = clamp(((inf.lounge || 0) / 2 * 0.4) + (luxTier(s, 'lounge', b) / 3 * 0.35) + (luxTier(s, 'mall', b) / 3 * 0.25), 0, 1);
    const dests = new Set(rs.map(r => r.a === b ? r.b : r.a)).size, p4 = clamp(dests / 60, 0, 1);
    const score = Math.round(100 * (0.3 * p1 + 0.3 * p2 + 0.2 * p3 + 0.2 * p4));
    return { score, parts: [
      { k: 'Pünktlichkeit und Wellen', w: 30, v: p1, tip: good < 0.5 ? `Nur ${Math.round(good * 100)} % der Anschlüsse unter 3 Stunden. «Abflugzeiten automatisch abstimmen» (Routen → Basis) hilft.` : fx.punct < 0.6 ? 'Pünktlichkeit schwach: Cockpit, Boden und Technik zufriedener machen (Personal).' : '' },
      { k: 'Umsteigezeit', w: 30, v: p2, tip: p2 < 0.7 ? `Mindestumsteigezeit ${Math.round(mct * 60)} Minuten. Ein Transferzentrum (Flughäfen) verkürzt sie.` : '' },
      { k: 'Lounge und Shopping', w: 20, v: p3, tip: p3 < 0.5 ? 'Lounge (Flughäfen), Flagship-Lounge oder Mall (Premium) bauen.' : '' },
      { k: 'Netz', w: 20, v: p4, tip: p4 < 0.6 ? `${dests} Ziele ab hier. Mehr Ziele machen Umsteigen attraktiver.` : '' },
    ], good, dests };
  }
  // Umweg-Toleranz: ab Note 40 schrumpft der Umsteige-Malus, ab 85 um 40 %
  const hubRed = sc => 0.4 * clamp((sc - 40) / 45, 0, 1);
  function hubWeek(s, stats, news) {
    let cost = 0, rev = 0, guests = 0;
    for (const b in s.hubx || {}) {
      const H = s.hubx[b]; if (!s.bases[b]) continue;
      // Destination: Wirkung nähert sich dem Ziel (6 % pro Woche), Mega-Event klingt nach Ende ab
      H.boost += (destTarget(s, b) - H.boost) * 0.06;
      if (s.week <= H.evUntil) H.ev += (DEST[3].boost - H.ev) * 0.35; else H.ev *= 0.8;
      if (H.ev < 0.002) H.ev = 0;
      const sz = destSize(b), share = destShare(b);
      if (H.lvl >= 1) cost += DEST[1].weekly * sz * (1 - share);
      if (H.lvl >= 2) cost += DEST[2].weekly * sz * (1 - share);
      // Stopover
      H.stop.guests = 0; H.stop.net = 0;
      if (H.stop.on && H.lvl >= 2) {
        const tr = ((stats.base || {})[b] || {}).aH || 0;
        const g = tr * stopConv(H.stop.price) * clamp(AP[b].t / 1.2, 0.5, 1.5);
        const net = g * (H.stop.price - stopCost(b));
        H.stop.guests = g; H.stop.net = net; guests += g;
        if (net >= 0) rev += net; else cost -= net;
      }
    }
    // Drehkreuz-Note aller Basen (wirkt ab der nächsten Woche auf die Wahl der Umsteiger)
    for (const b in s.bases) { const sc = hubScore(s, b).score; if (sc >= 40 || (s.hubx && s.hubx[b])) hubOf(s, b).score = sc; }
    return { cost, rev, guests };
  }

  // ---------- Heimatmarkt: Einheimische fliegen lieber mit dir ----------
  // Investitionen in lokale Partner, Hotels, Infrastruktur machen dich zur «eigenen» Airline der Region.
  // Wirkt auf Reisende, die an dieser Basis starten: mehr Marktanteil gegen die Konkurrenz, weniger Einbruch in Krisen.
  const HOME = {
    1: { name: 'Lokale Partner und Reisebüros', weekly: 60000, capex: 0, u: 0.1, crisis: 0.05, info: 'Kooperationen mit lokalen Reisebüros und Firmen. Die Einheimischen nehmen dich als Airline überhaupt erst wahr.' },
    2: { name: 'Hotel-Beteiligungen und Joint Ventures', weekly: 150000, capex: 25e6, u: 0.25, crisis: 0.12, info: 'Beteiligungen an lokalen Hotels und gemeinsame Angebote. Einheimische buchen ihre Auslandsreisen bevorzugt bei dir.' },
    3: { name: 'Infrastruktur mitfinanzieren', weekly: 300000, capex: 80e6, u: 0.45, crisis: 0.2, info: 'Du finanzierst Strassen, Bahn zum Flughafen und Regionalflughäfen mit. Die Region sieht dich als ihre Airline, ausländische Airlines verlieren Anteile.' },
    4: { name: 'Rückgrat der Region', weekly: 600000, capex: 200e6, u: 0.7, crisis: 0.3, info: 'Stiftungen, Ausbildung, Sport, Kultur: Du bist die Heimat-Airline. Fast alle Einheimischen fliegen mit dir, auch in Krisen.' },
  };
  // Treue: nähert sich langsam der Stufe (4 % pro Woche), sinkt genauso langsam
  const homeU = (s, x) => { const H = s.hubx && s.hubx[x]; return H && H.loyal ? H.loyal : 0; };
  function homeWeek(s, homeSt) {
    let cost = 0;
    for (const b in s.hubx || {}) {
      const H = s.hubx[b]; if (!s.bases[b]) continue;
      const lv = H.home || 0, tgt = lv ? HOME[lv].u : 0;
      H.loyal = (H.loyal || 0) + (tgt - (H.loyal || 0)) * 0.04;
      if (H.loyal < 0.002) H.loyal = 0;
      if (lv) cost += HOME[lv].weekly * destSize(b);
      const st = homeSt[b]; H.homeShare = st && st.T ? st.mine / st.T : 0;
    }
    return cost;
  }

  // ---------- Länderfonds ----------
  // Tourismus- und Infrastrukturfonds pro Land. Der Kurs folgt deinem Verkehr ins Land, deiner Destination und den Krisen.
  const FUND_TIER = {
    1: { min: 0.05, name: 'Mitsprache', fee: 0.85, hotel: 0.85, info: 'Flughafengebühren im Land −15 %, Hotels für Stopover und Pauschalreisen −15 %.' },
    2: { min: 0.15, name: 'Staatspartner', fee: 0.7, hotel: 0.7, info: 'Gebühren −30 %, Hotels −30 %, Slots im Land 40 % günstiger, der Staat zahlt 15 % mehr an deine Destination, Unruhen treffen dich schwächer.' },
  };
  const FUND_CC = {};
  const FUND_AP = {};
  function fundAps(cc) {
    const k = cc + ':' + CODES.length;
    return FUND_AP[k] || (FUND_AP[k] = CODES.filter(c => AP[c].cc === cc));
  }
  let CCN = null;
  function ccName(cc) {
    try { if (!CCN) CCN = new Intl.DisplayNames(['de'], { type: 'region' }); return CCN.of(cc) || cc; } catch (e) { return cc; }
  }
  // Fondsvolumen in Dollar bei Kurs 100
  function fundCap(cc) {
    if (FUND_CC[cc]) return FUND_CC[cc];
    let x = 0;
    for (const c of fundAps(cc)) { const A = AP[c]; if (!A.custom) x += A.pop * (0.5 + 0.5 * A.w) * (0.4 + 0.6 * A.t); }
    return (FUND_CC[cc] = Math.max(150e6, Math.round(x * 1.2e8 / 1e6) * 1e6));
  }
  const fundUnits = cc => fundCap(cc) / 100;
  const fundStake = (s, cc) => s.funds && s.funds[cc] ? s.funds[cc].u / fundUnits(cc) : 0;
  const fundTier = (s, cc) => { const k = fundStake(s, cc); return k >= FUND_TIER[2].min - 1e-9 ? 2 : k >= FUND_TIER[1].min - 1e-9 ? 1 : 0; };
  const fundSig = () => Object.keys(EFF.fund).map(c => c + EFF.fund[c]).join('');
  // Länder, in die du fliegst oder in denen du eine Basis hast, plus alle, an denen du beteiligt bist
  function fundCountries(s) {
    const set = new Set();
    for (const r of s.routes) { set.add(AP[r.a].cc); set.add(AP[r.b].cc); }
    for (const b in s.bases) set.add(AP[b].cc);
    for (const cc in s.funds || {}) set.add(cc);
    return [...set].filter(cc => cc && fundAps(cc).length);
  }
  // Was den Fonds treibt (für Kurs und Anzeige)
  function fundDrivers(s, cc) {
    const aps = new Set(fundAps(cc));
    let pax = 0;
    for (const r of s.routes) if (aps.has(r.a) || aps.has(r.b)) pax += r.last ? (r.last.local || 0) + (r.last.transit || 0) : 0;
    let pop = 0, tt = 0; for (const c of aps) if (!AP[c].custom) { pop += AP[c].pop; tt = Math.max(tt, AP[c].t); }
    const ref = 2500 * Math.max(0.5, pop);
    const traffic = 0.35 * (1 - Math.exp(-pax / ref));
    let dest = 0, home = 0;
    for (const b in s.hubx || {}) if (aps.has(b) && s.bases[b]) { const H = s.hubx[b]; dest += 0.6 * (H.boost + H.ev); home = Math.max(home, 0.04 * (H.home || 0)); }
    const tw = clamp(tt / 1.2, 0.4, 1.6);
    let crisis = 1; const why = [];
    for (const c of s.crises || []) {
      if (c.until < s.week) continue;
      if (c.type === 'country' && c.cc === cc) { crisis *= 0.72; why.push('Unruhen im Land'); }
      if (c.type === 'pandemic') { crisis *= 1 - 0.3 * tw; why.push('Pandemie'); }
      if (c.type === 'oil') { crisis *= 0.93; why.push('Ölpreisschock'); }
      if (c.type === 'airspace' && c.cc.includes(cc)) { crisis *= 0.85; why.push('Luftraum gesperrt'); }
    }
    for (const e of s.events || []) if (e.type === 'boom' && aps.has(e.ap)) { crisis *= 1.05; why.push('Grossanlass'); }
    const fuel = 1 - 0.12 * tw * (s.market.fuel / 780 - 1);
    const grow = 1 + 0.02 * s.week / 52;
    const fair = 100 * grow * (1 + traffic + dest + home) * crisis * fuel;
    return { pax, traffic, dest, home, crisis, fuel, fair, why };
  }
  function fundIdx(s, cc) {
    if (!s.fundIdx) s.fundIdx = {};
    if (!s.fundIdx[cc]) { const p = Math.round(fundDrivers(s, cc).fair * 100) / 100; s.fundIdx[cc] = { p, hist: [p] }; }
    return s.fundIdx[cc];
  }
  function fundValue(s) {
    let v = 0;
    for (const cc in s.funds || {}) v += s.funds[cc].u * fundIdx(s, cc).p;
    return v;
  }
  function fundWeek(s, r, news) {
    const ccs = fundCountries(s);
    let div = 0;
    for (const cc of ccs) {
      const q = fundIdx(s, cc), D = fundDrivers(s, cc);
      q.p = Math.max(5, q.p * Math.exp(0.07 * Math.log(D.fair / q.p) + gauss(r) * 0.012));
      q.hist.push(Math.round(q.p * 100) / 100); if (q.hist.length > 52) q.hist.shift();
      const h = (s.funds || {})[cc];
      if (h && s.week % 13 === 0) div += h.u * q.p * 0.045 / 4 * (D.crisis < 0.9 ? 0.3 : 1);
    }
    for (const cc in s.fundIdx) if (!ccs.includes(cc)) delete s.fundIdx[cc];
    if (div > 0) { s.cash += div; s.fundDivs = (s.fundDivs || 0) + div; news.push({ t: 'good', m: `Ausschüttung deiner Länderfonds: ${money(div)}.` }); }
  }

  // ---------- Revenue Management ----------
  // RM-System: holt auf vollen Flügen höhere Preise (späte Buchungsklassen) und füllt leere Flüge mit Spartarifen.
  // Überbuchung: verkauft mehr Tickets als Sitze, weil ein Teil nicht erscheint (No-Shows). Zu viel: abgewiesene Passagiere.
  const RM_SYS = {
    none: { name: 'Feste Preise', cost: 0, up: 0, u: 0, info: 'Ein Preis pro Klasse, egal wie voll der Flug ist.' },
    basic: { name: 'Buchungsklassen', cost: 120000, up: 0.06, u: 0.03, info: 'Mehrere Buchungsklassen: früh günstig, spät teuer. Bis zu 6 % mehr Ertrag auf vollen Flügen, etwas mehr Nachfrage dank Spartarifen.' },
    pro: { name: 'Dynamische Preise', cost: 350000, up: 0.11, u: 0.06, info: 'Prognose und dynamische Preise je Flug und Abfahrtstag. Bis zu 11 % mehr Ertrag auf vollen Flügen, mehr Nachfrage dank gezielter Spartarife.' },
  };
  const rmOf = s => RM_SYS[(s.rm && s.rm.sys) || 'none'];
  const rmMult = (s, lf) => 1 + rmOf(s).up * clamp((lf - 0.65) / 0.35, 0, 1);
  const noShow = (a, b) => 0.03 + 0.07 * (1 - leisureShare(a, b));
  const obOf = s => (s.rm && s.rm.ob) || 0;
  // Zusätzliche verkaufte Plätze und erwartete Abweisungen (Anteil der Sitze) auf einem vollen Flug
  function overbook(s, a, b) {
    const ob = obOf(s); if (!ob) return { k: 1, den: 0, comp: 0 };
    const ns = noShow(a, b), d = dist(a, b);
    return { k: 1 + Math.min(ob, ns), den: 0.25 * ob * ob / ns + Math.max(0, ob - ns) * 0.5, comp: d < 1500 ? 250 : d < 3500 ? 400 : 600, ns };
  }

  // Zusatznutzen deiner Angebote durch Werbung, Sponsoring und Service
  function brandU(s, x, y, cls) {
    const ax = (s.awareness && s.awareness[x]) || 0, ay = (s.awareness && s.awareness[y]) || 0;
    const sx = sponsorAw(s, x), sy = sponsorAw(s, y);
    const sv = SERVICE[(s.service || {})[cls] || 'std'].u[cls];
    return ax + 0.5 * ay + sx.v + 0.5 * sy.v + ((cls === 'J' || cls === 'F') ? sx.p : 0) + sv;
  }
