// Airlinespieli – Kern: Grunddaten, Personal-Grundwerte, Börsen-Grundlagen, Distanz, Grundnachfrage, Hilfen (fmt, money)
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';
const root = typeof window !== 'undefined' ? window : globalThis;

  // ---------- Hilfen ----------
  const nf = new Intl.NumberFormat('de-CH');
  function fmt(x) { return nf.format(Math.round(x)); }
  function money(x) {
    const a = Math.abs(x), sign = x < 0 ? '−' : '';
    if (a >= 1e12) return sign + '$' + nf.format(Math.round(a / 1e12)) + ' Bio.';
    if (a >= 1e9) return sign + '$' + (a / 1e9).toFixed(a >= 1e11 ? 0 : 1).replace('.', ',') + ' Mrd.';
    if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.', ',') + ' Mio.';
    if (a >= 1e3) return sign + '$' + nf.format(Math.round(a / 1e3)) + 'k';
    return sign + '$' + nf.format(Math.round(a));
  }
  function weekLabel(s, w) {
    w = w == null ? s.week : w;
    return `KW ${((w - 1) % 52) + 1}/${s.startYear + Math.floor((w - 1) / 52)}`;
  }
  function dur(h) { if (!isFinite(h)) return '–'; const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; }

  // ---------- Grunddaten ----------
  const AP = {};
  for (const r of root.AIRPORTS) {
    AP[r[0]] = { code: r[0], city: r[1], cc: r[2], cont: r[3], lat: r[4], lon: r[5], pop: r[6], w: r[7], t: r[8], slot: r[9], tz: r[10] || 'UTC', rwy: r[11] || 0, elev: r[12] || 0, est: !!r[13] };
  }
  const CODES = Object.keys(AP);
  const AC = root.AIRCRAFT;

  // ---------- Personal ----------
  const STAFF = {
    pil: { name: 'Cockpit', wage: 260000, hire: 40000, info: 'Pilotinnen und Piloten' },
    cab: { name: 'Kabine', wage: 85000, hire: 8000, info: 'Flugbegleiterinnen und Flugbegleiter' },
    tech: { name: 'Technik', wage: 120000, hire: 15000, info: 'Mechaniker und Ingenieure' },
    gnd: { name: 'Boden', wage: 75000, hire: 5000, info: 'Check-in, Gate, Abfertigung' },
    adm: { name: 'Verwaltung', wage: 115000, hire: 6000, info: 'Planung, Vertrieb, Finanzen' },
  };
  const prodOf = sat => 1.15 - 0.3 * sat / 100;

  // ---------- Börse ----------
  const STOCKS = root.STOCKS || { list: [], asof: '' };
  const STOCK = {}, GROUP_OF = {};
  for (const st of STOCKS.list) { STOCK[st.id] = st; for (const c of st.carriers) GROUP_OF[c] = st.id; }
  const sharesOut = id => STOCK[id].cap / STOCK[id].price;
  function stakeOf(s, id) { const h = s.port && s.port[id]; return h && STOCK[id] ? h.sh / sharesOut(id) : 0; }
  function initStocks() {
    const o = {};
    for (const st of STOCKS.list) o[st.id] = { p: st.price, hist: [st.price] };
    return o;
  }
  const isPartner = (s, carrier, lvl) => !!(GROUP_OF[carrier] && stakeOf(s, GROUP_OF[carrier]) >= (lvl || 0.03));

  // Länder im europäischen Emissionshandel (EU, EWR, Schweiz; UK vereinfacht dazugenommen)
  const ETS = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS NO LI CH GB'.split(' '));

  // Grosse Umsteigeflughäfen der Konkurrenz
  const HUBS = ['IST', 'DXB', 'DOH', 'AUH', 'FRA', 'MUC', 'CDG', 'AMS', 'LHR', 'VIE', 'ZRH', 'MAD', 'LIS', 'CPH', 'HEL', 'BRU',
    'ADD', 'NBO', 'CAI', 'CMN', 'JED', 'RUH', 'DEL', 'BKK', 'SIN', 'KUL', 'HKG', 'ICN', 'PVG', 'PEK', 'HND', 'NRT',
    'JFK', 'ATL', 'ORD', 'YYZ', 'GRU', 'PTY', 'MEX', 'SYD'];

  // Besondere Verbindungen zwischen Ländern (Diaspora, Pilgerreisen, Geschäft)
  const GCC = ['AE', 'QA', 'SA', 'KW', 'BH', 'OM'];
  const REL = [
    [['CH'], ['XK', 'MK', 'AL', 'RS'], 4.0, 'Diaspora'],
    [['CH'], ['PT', 'IT', 'ES', 'TR', 'TN', 'MA'], 1.3, 'Diaspora'],
    [['DE', 'AT'], ['TR', 'XK', 'RS', 'HR'], 1.6, 'Diaspora'],
    [['FR', 'BE'], ['MA', 'DZ', 'TN', 'SN', 'CI'], 1.8, 'Diaspora'],
    [['GB'], ['IN', 'PK', 'BD', 'NG', 'GH', 'US'], 1.5, 'Diaspora/Geschäft'],
    [GCC, ['IN', 'PK', 'BD', 'PH', 'LK', 'NP', 'EG'], 2.0, 'Arbeitsmigration'],
    [['SA'], ['TR', 'PK', 'BD', 'ID', 'MY', 'EG', 'DZ', 'MA', 'TN', 'NG', 'SN', 'GB', 'FR', 'DE', 'JO', 'AE', 'KW', 'IN'], 1.4, 'Pilgerreisen'],
    [['US', 'CA'], ['GB', 'IE', 'IN', 'MX', 'IT', 'DE', 'FR', 'CH'], 1.2, 'Geschäft/Familie'],
    [['NL'], ['TR', 'MA', 'ID'], 1.4, 'Diaspora'],
  ];

  const EARTH = 6371;
  const rad = x => x * Math.PI / 180;
  const distCache = new Map();
  function dist(a, b) {
    const k = a < b ? a + b : b + a;
    let v = distCache.get(k);
    if (v !== undefined) return v;
    const A = AP[a], B = AP[b];
    const dLat = rad(B.lat - A.lat), dLon = rad(B.lon - A.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(A.lat)) * Math.cos(rad(B.lat)) * Math.sin(dLon / 2) ** 2;
    v = Math.round(2 * EARTH * Math.asin(Math.sqrt(h)));
    distCache.set(k, v);
    return v;
  }
  // ---------- Pisten ----------
  // Startstrecke (AC[t].rwy, m) gilt bei Höchstgewicht auf Meereshöhe. Kurze Strecken = leichter = kürzer.
  // Höhe und heisse Zonen verlängern den Bedarf leicht. Flughafen ohne Pistenangabe (rwy 0): keine Prüfung.
  const RWY = { load0: 0.6, loadK: 0.4, per300m: 0.03, hot: 1.05, hotLat: 30 };
  function rwyNeed(type, code, d) {
    const t = AC[type], A = AP[code];
    if (!t || !t.rwy || !A) return 0;
    const load = RWY.load0 + RWY.loadK * Math.min(1, (d || t.range) / t.range);
    const alt = 1 + RWY.per300m * Math.max(0, A.elev) / 300;
    const hot = Math.abs(A.lat) < RWY.hotLat ? RWY.hot : 1;
    return Math.round(t.rwy * load * alt * hot / 10) * 10;
  }
  // Grund, warum ein Typ eine Strecke nicht fliegen kann ('' = geht)
  function cantFly(type, a, b) {
    const t = AC[type], d = dist(a, b);
    if (!t) return 'Unbekannter Flugzeugtyp';
    if (t.range < d) return `${type} hat zu wenig Reichweite (${fmt(t.range)} km, nötig ${fmt(d)} km)`;
    for (const c of [a, b]) {
      const have = AP[c].rwy, need = rwyNeed(type, c, d);
      if (have && need > have) return `Piste in ${AP[c].city} zu kurz für ${type} (${fmt(have)} m, nötig ${fmt(need)} m)`;
    }
    return '';
  }
  const canFly = (type, a, b) => !cantFly(type, a, b);
  const pairKey = (a, b) => a < b ? a + '-' + b : b + '-' + a;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

  function relation(a, b) {
    const ca = AP[a].cc, cb = AP[b].cc;
    if (ca === cb) return { f: 1.4, why: 'Inland' };
    let best = { f: 1, why: '' };
    for (const [x, y, f, why] of REL) {
      if ((x.includes(ca) && y.includes(cb)) || (x.includes(cb) && y.includes(ca))) if (f > best.f) best = { f, why };
    }
    return best;
  }
  function distFactor(d) {
    if (d < 300) return 0.08;
    if (d < 700) return 0.08 + 0.92 * (d - 300) / 400;
    return Math.pow(d / 800, -0.85);
  }
  const leisureShare = (a, b) => clamp(((AP[a].t + AP[b].t) / 2 - 0.8) / 1.2, 0, 1);

  // Grundnachfrage pro Richtung und Woche (Gravitationsmodell)
  const K = 720;
  function baseDemand(a, b) {
    const A = AP[a], B = AP[b];
    const g = Math.pow(A.pop * A.w, 0.75) * Math.pow(B.pop * B.w, 0.75);
    return K * g * distFactor(dist(a, b)) * ((A.t + B.t) / 2) * relation(a, b).f;
  }
  function seasonFactor(week, a, b) {
    const wy = ((week - 1) % 52) + 1;
    let s = 1 + 0.3 * leisureShare(a, b) * Math.cos(2 * Math.PI * (wy - 29) / 52);
    if (wy >= 51 || wy <= 1) s += 0.15;
    return s * specialSeason(week, a, b).f;
  }
