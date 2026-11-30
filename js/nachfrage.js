// Airlinespieli – Nachfrage: Saisons (Hajj, Ramadan, Ski), Klassen, Tarife, Zeitzonen, Nachtflugverbote, Konkurrenz und ihre Flugpläne, Reisezeiten
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Besondere Reisezeiten: Hajj, Ramadan, Eid, Skisaison ----------
  // Islamischer Kalender: ein Jahr hat rund 354,37 Tage. Ramadan 2027 beginnt um den 8. Februar.
  const ISLAM_BASE = Date.UTC(2027, 1, 8), ISLAM_YEAR = 354.367;
  const MUSLIM = new Set(['SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'TN', 'MA', 'DZ', 'EG', 'TR', 'JO', 'PK', 'ID', 'MY', 'BD', 'IR', 'IQ', 'SN', 'LY', 'SD', 'AF', 'UZ', 'KZ', 'AZ', 'MV', 'BN', 'YE', 'SY', 'LB', 'XK', 'AL', 'BA', 'KG', 'TJ', 'TM', 'MR', 'DJ', 'SO', 'NE', 'ML']);
  const HOLY = new Set(['JED', 'MED']);
  const SKI = new Set(['ZRH', 'GVA', 'LYS', 'MUC', 'INN', 'SZG', 'TRN']);
  const SKI_FROM = new Set(['GB', 'IE', 'NL', 'BE', 'DK', 'SE', 'NO', 'FI', 'US', 'IL', 'AE', 'QA', 'SA', 'KW', 'PL', 'CZ', 'IS', 'LU']);
  function islamPhase(week) {
    const t = weekDate(week).getTime() + 3 * 86400000; // Mitte der Woche
    return (((t - ISLAM_BASE) / 86400000) % ISLAM_YEAR + ISLAM_YEAR) % ISLAM_YEAR;
  }
  const ssCache = new Map();
  function specialSeason(week, a, b) {
    const k = week + a + b;
    let r = ssCache.get(k); if (r) return r;
    const p = islamPhase(week), A = AP[a], B = AP[b], f0 = [];
    let f = 1;
    const muslimEnd = MUSLIM.has(A.cc) || MUSLIM.has(B.cc), holy = HOLY.has(a) || HOLY.has(b);
    const otherMuslim = holy && (MUSLIM.has(HOLY.has(a) ? B.cc : A.cc));
    const ramadan = p < 29.5, eidF = p >= 29.5 && p < 37, hajj = p >= 80 && p < 113, eidA = p >= 99 && p < 106;
    if (holy && hajj) { f *= otherMuslim ? 1.8 : 1.3; f0.push('Hajj'); }
    else if (holy && ramadan) { f *= p > 19 ? 1.45 : 1.2; f0.push('Umrah im Ramadan'); }
    else if (muslimEnd && ramadan) { f *= 0.88; f0.push('Ramadan'); }
    if (muslimEnd && eidF) { f *= 1.3; f0.push('Eid al-Fitr'); }
    if (muslimEnd && !holy && eidA) { f *= 1.2; f0.push('Eid al-Adha'); }
    const d = weekDate(week), m = d.getUTCMonth(), day = d.getUTCDate();
    const winter = m === 0 || m === 1 || m === 2 || (m === 11 && day >= 15);
    if (winter && ((SKI.has(a) && SKI_FROM.has(B.cc)) || (SKI.has(b) && SKI_FROM.has(A.cc)))) { f *= 1.2; f0.push('Skisaison'); }
    r = { f, names: f0 };
    if (ssCache.size > 50000) ssCache.clear();
    ssCache.set(k, r);
    return r;
  }
  function jShare(a, b) {
    return clamp(0.04 + 0.07 * (AP[a].w + AP[b].w) / 2 - 0.04 * leisureShare(a, b), 0.03, 0.18);
  }
  // Vier Klassen: First, Business, Premium Economy, Economy
  const CLS = ['F', 'J', 'W', 'Y'];
  const CLS_NAME = { F: 'First', J: 'Business', W: 'Premium Economy', Y: 'Economy' };
  function classShares(a, b) {
    const d = dist(a, b), j = jShare(a, b);
    const f = d > 4000 ? j * clamp(0.08 + 0.1 * ((AP[a].w + AP[b].w) / 2 - 0.8), 0.04, 0.2) : 0;
    const w = (1 - j) * (d > 1500 ? 0.12 : 0.05);
    return { F: f, J: j - f, W: w, Y: 1 - j - w };
  }
  function refFare(a, b, cls) {
    const d = dist(a, b);
    const m = fareMarket(a, b);
    const y = (70 + 0.11 * Math.pow(d, 0.93)) * m.Y;
    const jf = (70 + 0.11 * Math.pow(d, 0.93)) * (d > 2500 ? 4.3 : 3.0) * m.J;
    return cls === 'Y' ? y : cls === 'W' ? y * 1.6 : cls === 'J' ? jf : jf * 2.1;
  }
  // Preisniveau eines Markts: Wohlstand, Anteil Geschäftsreisende und Billigairlines bestimmen, was Tickets kosten.
  // Normiert, sodass die Märkte ab Zürich im Schnitt bei 100 % liegen (Spielbalance wie bisher).
  const fareCache = new Map();
  let FARE_NORM = null;
  function fareRaw(a, b) {
    const w = (AP[a].w + AP[b].w) / 2, ls = leisureShare(a, b);
    const wealth = clamp(0.66 + 0.26 * w, 0.72, 1.12), biz = 1 + 0.08 * (1 - ls);
    const ids = (root.COMP && root.COMP[pairKey(a, b)]) || [];
    const nL = ids.filter(i => LCC.test(root.CARRIERS[i])).length;
    const lcc = 1 - 0.07 * Math.min(2, nL);
    return { Y: wealth * biz * lcc, J: Math.pow(wealth, 0.7) * biz, w, ls, nL };
  }
  function fareMarket(a, b) {
    const k = pairKey(a, b);
    let f = fareCache.get(k); if (f) return f;
    if (FARE_NORM == null) {
      let sw = 0, sy = 0, sj = 0;
      for (const p in root.COMP || {}) { const [x, y] = p.split('-'); if (!AP[x] || !AP[y] || (x !== 'ZRH' && y !== 'ZRH')) continue; const r = fareRaw(x, y), g = Math.sqrt(baseDemand(x, y)); sw += g; sy += g * r.Y; sj += g * r.J; }
      FARE_NORM = sw ? { Y: sy / sw, J: sj / sw } : { Y: 1, J: 1 };
    }
    const r = fareRaw(a, b);
    f = { Y: r.Y / FARE_NORM.Y, J: r.J / FARE_NORM.J, nL: r.nL, w: r.w, ls: r.ls };
    fareCache.set(k, f);
    return f;
  }

  // ---------- Zeit, Zeitzonen, Nachtflugverbote ----------
  // Nachtflugverbot [Beginn, Ende] in Ortszeit (vereinfacht)
  const CURFEW = {
    ZRH: [23, 6], GVA: [0, 6], BSL: [23, 6], FRA: [23, 5], MUC: [0, 5], BER: [0, 5], HAM: [23, 6], DUS: [23, 6],
    STR: [23.5, 6], LHR: [23.5, 4.5], LGW: [23.5, 5], ORY: [23.5, 6], NCE: [23.5, 6], LYS: [0, 5], CPH: [0, 5],
    NRT: [0, 6], SYD: [23, 6], KIX: [0, 0], HND: [0, 0],
  };
  // Mindestumsteigezeit in Stunden
  const MCT = { ZRH: 0.67, VIE: 0.5, MUC: 0.5, FRA: 0.75, DXB: 1.0, DOH: 0.75, IST: 1.25, LHR: 1.5, CDG: 1.25, AMS: 0.83, JFK: 1.5 };
  // Wirksame Werte nach deinen Flughafen-Ausbauten (werden von applyInfra gesetzt)
  const EFF = { curfew: {}, mct: {}, lounge: {}, feeMult: {}, fund: {} };
  const mctOf = c => EFF.mct[c] != null ? EFF.mct[c] : (MCT[c] || 0.83);
  const curfewOf = c => (c in EFF.curfew) ? EFF.curfew[c] : (CURFEW[c] || null);
  const mod24 = h => ((h % 24) + 24) % 24;
  const hm = h => { const m = Math.round(mod24(h) * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  function inCurfew(code, h) {
    const c = curfewOf(code); if (!c || c[0] === c[1]) return false;
    h = mod24(h);
    return c[0] > c[1] ? (h >= c[0] || h < c[1]) : (h >= c[0] && h < c[1]);
  }
  // Zeitfenster für Slots
  const WIN = { M: 'Morgen 06–10', T: 'Tag 10–16', A: 'Abend 16–23', N: 'Nacht 23–06' };
  const WIN_KEYS = ['M', 'T', 'A', 'N'];
  function windowOf(h) { h = mod24(h); return h < 6 || h >= 23 ? 'N' : h < 10 ? 'M' : h < 16 ? 'T' : 'A'; }
  // Beliebte Abflugzeiten: früh morgens und am frühen Abend
  function tod(h) { h = mod24(h); if ((h >= 6 && h < 9.5) || (h >= 16 && h < 20)) return 1; if (h >= 22 || h < 5) return -1; return 0; }

  const tzCache = new Map();
  function weekDate(week) { return new Date(Date.UTC(2027, 0, 4 + (week - 1) * 7, 12)); }
  const monOfWeek = [];
  function tzOff(code, week) {
    const w = week || 1, tz = AP[code].tz;
    let mo = monOfWeek[w]; if (mo === undefined) mo = monOfWeek[w] = weekDate(w).getUTCMonth();
    const key = tz + mo;
    if (tzCache.has(key)) return tzCache.get(key);
    const date = weekDate(w);
    let off = 0;
    try {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      const p = {}; for (const x of f.formatToParts(date)) p[x.type] = x.value;
      off = (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - date.getTime()) / 3600000;
    } catch (e) { off = Math.round(AP[code].lon / 15); }
    tzCache.set(key, off);
    return off;
  }

  // ---------- Airlines der Konkurrenz ----------
  const LCC = /ryanair|easyjet|wizz|vueling|transavia|eurowings|pegasus|ajet|jet2|norwegian|volotea|flydubai|air arabia|indigo|scoot|jetstar|airasia|cebu|vietjet|spirit|frontier|flynas|flyadeal|spicejet|akasa|lauda|buzz|sky express|peach|zipair|play$/i;
  const PREMIUM = /^(emirates|qatar airways|singapore airlines|cathay pacific|etihad airways|swiss|all nippon|ana$|japan airlines|korean air|eva air|turkish airlines|qantas)/i;
  const LEISURE = /edelweiss|condor|corendon|sunexpress|tui|discover|smartwings|nouvelair|enter air|marabu|chair|neos|jet2holidays/i;
  const TYPES = {
    lcc: { label: 'Billigairline', pf: 0.78, q: -0.4, j: false },
    leisure: { label: 'Ferienairline', pf: 0.85, q: -0.1, j: false },
    full: { label: 'Netzwerk-Airline', pf: 1.0, q: 0, j: true },
    premium: { label: 'Premium-Airline', pf: 1.08, q: 0.25, j: true },
  };
  function carrierType(name) { return LCC.test(name) ? 'lcc' : PREMIUM.test(name) ? 'premium' : LEISURE.test(name) ? 'leisure' : 'full'; }
  // Heimat-Hubs der Airlines aus den echten Routen ableiten
  const HUB_OF = {};
  (function () {
    const cnt = {};
    for (const k in root.COMP) {
      const [a, b] = k.split('-');
      for (const i of root.COMP[k]) { const n = root.CARRIERS[i]; cnt[n] = cnt[n] || {}; cnt[n][a] = (cnt[n][a] || 0) + 1; cnt[n][b] = (cnt[n][b] || 0) + 1; }
    }
    for (const n in cnt) {
      const max = Math.max(...Object.values(cnt[n]));
      HUB_OF[n] = Object.keys(cnt[n]).filter(c => cnt[n][c] >= Math.max(6, max * 0.35));
    }
  })();
  const isHubOf = (name, code) => (HUB_OF[name] || []).includes(code);

  function carriersOn(s, a, b) {
    const k = pairKey(a, b);
    const out = (s && s.cmpOut && s.cmpOut[k]) || [];
    const names = (root.COMP[k] || []).map(i => root.CARRIERS[i]).filter(n => !out.includes(n));
    const extra = ((s && s.compExtra[k]) || []).filter(n => !out.includes(n) && !names.includes(n));
    return names.concat(extra);
  }
  // Angebot einer Airline auf einer Strecke (Flüge pro Woche und Richtung, Sitze, Preisniveau)
  function carrierDefault(name, a, b) {
    const d = dist(a, b), tp = carrierType(name), hub = isHubOf(name, a) || isHubOf(name, b);
    const f = d < 1500 ? (hub ? 21 : tp === 'lcc' ? 7 : 10) : d < 5000 ? (hub ? 14 : 7) : (hub ? 7 : 4);
    const seats = d < 3000 ? (tp === 'lcc' ? 186 : 160) : d < 7000 ? 240 : (tp === 'premium' ? 360 : 290);
    const jSeats = TYPES[tp].j ? Math.round(seats * (d < 3000 ? 0.08 : 0.12)) : 0;
    const wSeats = TYPES[tp].j && d > 2500 ? Math.round(seats * 0.08) : 0;
    const fSeats = tp === 'premium' && d > 5000 ? Math.round(seats * 0.02) : 0;
    return { f, f0: f, pf: TYPES[tp].pf, pf0: TYPES[tp].pf, seats, jSeats, wSeats, fSeats, type: tp, hub, low: 0 };
  }
  function cmpGet(s, a, b) {
    const k = pairKey(a, b);
    const st = s.cmp[k] || (s.cmp[k] = {});
    const names = carriersOn(s, a, b);
    for (const n of names) if (!st[n]) st[n] = carrierDefault(n, a, b);
    for (const n in st) if (!names.includes(n)) delete st[n];
    return st;
  }
  // Speicher sparen: Konkurrenz-Einträge mit reinen Standardwerten werden bei Bedarf neu erzeugt und nicht gespeichert
  function compact(s) {
    let removed = 0;
    for (const k in s.cmp) {
      const st = s.cmp[k];
      for (const n in st) { const c = st[n]; if (c.f === c.f0 && Math.abs(c.pf - c.pf0) < 1e-9 && !c.low) { delete st[n]; removed++; } }
      if (!Object.keys(st).length) delete s.cmp[k];
    }
    return removed;
  }
  // ---------- Flugpläne der Konkurrenz ----------
  function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const BANKS = [7, 10.5, 13.5, 17, 19.5];
  function fixCurfew(code, h) { h = mod24(h); return inCurfew(code, h) ? mod24(curfewOf(code)[1] + 0.5) : h; }
  const depCache = new Map();
  // Abflüge einer Airline in x (Ortszeit) Richtung y: Hub-Airlines in Wellen, andere über den Tag verteilt
  function compDeps(name, x, y, f) {
    const perDay = clamp(Math.round(f / 7), 1, 8);
    const key = name + '|' + x + '|' + y + '|' + perDay;
    if (depCache.has(key)) return depCache.get(key);
    let out;
    const hh = hashStr(name + x + y);
    if (isHubOf(name, x) || !isHubOf(name, y)) {
      out = [];
      if (isHubOf(name, x)) {
        const step = BANKS.length / perDay;
        for (let k = 0; k < perDay; k++) out.push(BANKS[Math.floor(k * step) % BANKS.length] + (hh % 3) * 0.25 + Math.floor(k * step / BANKS.length) * 0.75);
      } else {
        const first = 6.5 + (hh % 9) * 0.6, sp = perDay > 1 ? 14 / perDay : 0;
        for (let k = 0; k < perDay; k++) out.push(first + k * sp);
      }
      out = out.map(h => fixCurfew(x, h));
    } else {
      // Rückflüge zum Hub der Airline: Abflug in x nach Ankunft und Bodenzeit
      const blk = dist(x, y) / 850 + 0.5, dz = tzOff(x, 1) - tzOff(y, 1);
      out = compDeps(name, y, x, f).map(h => fixCurfew(x, h + blk + dz + 1.2));
    }
    out.sort((p, q) => p - q);
    depCache.set(key, out);
    return out;
  }

  // ---------- Wann die Leute reisen wollen ----------
  // Zeitfenster (Mitte in Ortszeit des Abflugorts) und Anteil der Reisenden je Fenster
  const BANDS = [6, 8, 10, 12, 14, 16, 18, 20, 22];
  const P_J = [0.10, 0.22, 0.12, 0.08, 0.08, 0.12, 0.18, 0.08, 0.02];
  const P_L = [0.05, 0.11, 0.14, 0.14, 0.13, 0.13, 0.12, 0.11, 0.07];
  const profCache = new Map();
  function profile(x, y, cls) {
    const key = x + y + cls;
    if (profCache.has(key)) return profCache.get(key);
    const ls = leisureShare(x, y);
    let p = cls === 'J' || cls === 'F' ? P_J.slice() : P_L.map((v, i) => ls * v + (1 - ls) * (0.5 * v + 0.5 * P_J[i]));
    if (dist(x, y) > 4000) p = p.map(v => 0.5 * v + 0.5 / BANDS.length);
    const t = p.reduce((a, b) => a + b, 0);
    p = p.map(v => v / t);
    profCache.set(key, p);
    return p;
  }
  function delayTo(deps, h) {
    if (!deps || !deps.length) return 4;
    let best = 24;
    for (let i = 0; i < deps.length; i++) { const x = Math.abs(((deps[i] % 24) + 24) % 24 - h); if (x < best) best = x; if (24 - x < best) best = 24 - x; }
    return best;
  }

  // Umsteigeverbindungen der Konkurrenz über ihre Hubs
  const connCache = new Map();
  function compConnections(a, b) {
    const k = pairKey(a, b);
    if (connCache.has(k)) return connCache.get(k);
    const d = dist(a, b), out = [];
    for (const h of HUBS) {
      if (h === a || h === b || !AP[h]) continue;
      const l1 = root.COMP[pairKey(a, h)], l2 = root.COMP[pairKey(h, b)];
      if (!l1 || !l2) continue;
      const det = (dist(a, h) + dist(h, b)) / d;
      if (det > 1.45) continue;
      const both = l1.filter(i => l2.includes(i)).map(i => root.CARRIERS[i]);
      const who = both.find(n => isHubOf(n, h)) || both[0] || null;
      out.push({ hub: h, detour: det, d1: dist(a, h), d2: dist(h, b), who });
    }
    out.sort((x, y) => x.detour - y.detour);
    const res = out.slice(0, 2);
    connCache.set(k, res);
    return res;
  }
  function competitionLevel(n, conns) {
    if (n >= 4) return { lvl: 4, label: 'sehr stark' };
    if (n >= 2) return { lvl: 3, label: 'stark' };
    if (n === 1) return { lvl: 2, label: 'mittel' };
    if (conns > 0) return { lvl: 1, label: 'gering' };
    return { lvl: 0, label: 'keine' };
  }
