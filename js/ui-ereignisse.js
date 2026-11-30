// Airlinespieli – Oberfläche: Simulation, Ereignisse, Fenster
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Simulation ----------
  function stopAuto(msg, bad) { if (!autoOn) return; autoOn = false; clearTimeout(autoT); renderTop(); if (msg) toast(msg, bad); }
  function autoTick() {
    if (!autoOn) return;
    if (!sheetFn) {
      const res = G.simulateWeek(S);
      save(); render();
      const cr = (res.news || []).find(x => x.crisis && !/Fluglotsen/.test(x.m));
      if (cr) { stopAuto(cr.m, true); return; }
      // Wochen-Rückblick im Auto-Modus nur bei Bedarf: neues ernstes Problem
      const sev = G.newSevere(S, G.weekProblems(S, res));
      if (sev) { save(); stopAuto('Auto-Modus pausiert: ' + sev.t, true); openSheet(() => sheetReport(Object.assign({}, res, { sum: null }), 1)); return; }
      if (S.cash < 0 && !S.debt) { stopAuto('Auto-Modus pausiert: Die Kasse ist im Minus.', true); return; }
      const bad = (res.news || []).find(x => x.t === 'bad');
      toast(`${G.weekLabel(S, res.week)}: ${money(res.profit)}${bad ? ' · ' + bad.m : ''}`, res.profit < 0);
    }
    autoT = setTimeout(autoTick, SPEEDS[autoSpeed]);
  }
  function sim(n) {
    let res, sum = 0;
    const c0 = S.cash, news = [];
    stopAuto();
    for (let i = 0; i < n; i++) { res = G.simulateWeek(S); sum += res.profit; news.push(...res.news); }
    save(); render();
    if (res && S.showReport !== false) { const r2 = Object.assign({}, res, { news, sum: n > 1 ? sum : null }); openSheet(() => sheetReport(r2, n)); return; }
    if (res) toast(n > 1 ? `${n} Wochen: Ergebnis ${money(sum)}, Kasse ${S.cash >= c0 ? '+' : ''}${money(S.cash - c0)}` : `${G.weekLabel(S, res.week)}: ${fmt(res.pax)} Passagiere, Ergebnis ${money(res.profit)}`, (n > 1 ? sum : res.profit) < 0);
  }

  // ---------- Ereignisse ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (!el) return;
    const a = el.dataset.a;
    if (el.tagName === 'A') e.preventDefault();
    if (a === 'pickac') return; // per change-Ereignis
    switch (a) {
      case 'go': view = el.dataset.v; if (el.dataset.ft) fleetTab = el.dataset.ft; closeSheet(); render(); window.scrollTo(0, 0); break;
      case 'ftab': fleetTab = el.dataset.t; render(); break;
      case 'rtab': routeTab = el.dataset.t; $('#sheetbody').innerHTML = sheetFn(); break;
      case 'setdep': {
        const nx = G.withDep(S, draftHypo(), draft.legK, +el.dataset.h);
        draft.dep = nx.dep; draft.deps = nx.deps || null;
        const b = $('#sheetbody'), st = b.scrollTop; b.innerHTML = sheetFn(); b.scrollTop = st; break;
      }
      case 'legk': {
        draft.legK = el.dataset.k === '' ? null : +el.dataset.k;
        if (draft.legK == null) draft.deps = null; // wieder gleichmässig verteilt
        const b = $('#sheetbody'), st = b.scrollTop; b.innerHTML = sheetFn(); b.scrollTop = st; break;
      }
      case 'leasefor': case 'buyfor': {
        const r = a === 'leasefor' ? G.act.lease(S, el.dataset.t) : G.act.buy(S, el.dataset.t);
        result(r, x => { draft.ac = (draft.ac || []).concat(x.ac.id); draft.freq = 0; draft.auto = false; });
        break;
      }
      case 'close': closeSheet(); break;
      case 'sim': sim(+el.dataset.n); break;
      case 'region': region = el.dataset.r; mapSave(); render(); break;
      case 'mapf': mapF[el.dataset.k] = el.dataset.v; mapSave(); render(); break;
      case 'newroute': filterText = ''; openSheet(destList); break;
      case 'newroutefrom': destFrom = el.dataset.c; filterText = ''; openSheet(destList); break;
      case 'pickfrom': destFrom = el.dataset.c; $('#sheetbody').innerHTML = sheetFn(); break;
      case 'dest': openSheet(sheetDest(el.dataset.c, el.dataset.from)); break;
      case 'base': openSheet(() => sheetBase(el.dataset.c)); break;
      case 'finder': openSheet(sheetFinder); break;
      case 'finderfrom': destFrom = el.dataset.c; $('#sheetbody').innerHTML = sheetFn(); break;
      case 'usefind': {
        const r = finderCache && finderCache.list.find(x => x.c === el.dataset.c); if (!r) break;
        const from = finderCache.from, code = r.c;
        draft = { from, dest: code, ac: r.acId ? [r.acId] : [], freq: r.freq, pY: 100, pJ: 100, pW: 100, pF: 100, dep: r.dep };
        if (!r.acId) toast(`Kein freies Flugzeug mit genug Reichweite. Lease zuerst eine ${r.type} unter Flotte.`, true);
        openSheet(() => sheetOpen());
        break;
      }
      case 'optbase': {
        const o = G.optimizeBase(S, el.dataset.c);
        save(); render();
        toast(o.changed ? `${o.changed} Abflugzeiten angepasst. Geschätzt ${o.gain >= 0 ? '+' : ''}${money(o.gain)} pro Woche.` : 'Die Abflugzeiten passen schon gut.');
        break;
      }
      case 'newbase': filterText = ''; openSheet(sheetNewBase); break;
      case 'openbase': if (result(G.act.openBase(S, el.dataset.c))) { const c = el.dataset.c; openSheet(() => sheetBase(c)); } break;
      case 'closebase': {
        const c = el.dataset.c;
        if (confirmKey !== 'cb' + c) { confirmKey = 'cb' + c; el.textContent = 'Wirklich schliessen?'; break; }
        if (result(G.act.closeBase(S, c))) closeSheet();
        break;
      }
      case 'slotap': openSheet(() => sheetSlots(el.dataset.c)); break;
      case 'build': result(G.act.build(S, el.dataset.c, el.dataset.k)); break;
      case 'buildap': result(G.act.buildAirport(S, el.dataset.c)); break;
      case 'rush': result(G.act.rush(S, +el.dataset.id)); break;
      case 'slotbuy': result(G.act.buySlots(S, el.dataset.c, el.dataset.w, +el.dataset.n)); break;
      case 'slotsell': result(G.act.sellSlots(S, el.dataset.c, el.dataset.w, 1)); break;
      case 'bestdep': {
        const hypo = draft.rid ? Object.assign({}, S.routes.find(r => r.id === draft.rid), { ac: draft.ac.slice(), freq: draft.freq }, hypoPrices())
          : Object.assign({ id: -1, a: draft.from, b: draft.dest, ac: draft.ac.slice(), freq: draft.freq || 7 }, hypoPrices());
        let b = G.bestDeparture(S, hypo);
        if (!b && !draft.rid) { const acs = draft.ac.map(id => S.fleet.find(x => x.id === id)).filter(Boolean); const ap = G.autoPlan(S, hypo, acs, null); if (ap) { draft.freq = ap.freq; b = { dep: ap.dep, profit: 0 }; } }
        if (!b) { toast('Keine machbare Abflugzeit für diese Frequenz. Fliege seltener.', true); break; }
        draft.dep = b.dep; draft.deps = null; draft.legK = null;
        toast(`Beste Abflugzeit: ${G.hm(b.dep)} (geschätzt ${money(b.profit)} pro Woche${b.slotCost ? `, Slots ${money(b.slotCost)}` : ''})`);
        { const bd = $('#sheetbody'), st = bd.scrollTop; bd.innerHTML = sheetFn(); bd.scrollTop = st; }
        break;
      }
      case 'route': draft = {}; routeTab = el.dataset.tab || 'plan'; openSheet(() => sheetRoute(+el.dataset.id)); break;
      case 'doopen': {
        const pr = hypoPrices();
        const r = G.act.openRoute(S, draft.from, draft.dest, draft.ac, draft.freq, pr.pY, pr.pJ, draft.dep, pr.pW, pr.pF, draft.deps || null, draft.brand || null);
        if (result(r)) { const id = r.route.id; draft = {}; openSheet(() => sheetRoute(id)); }
        break;
      }
      case 'saveroute': {
        const id = +el.dataset.id;
        result(G.act.updateRoute(S, id, Object.assign({ ac: draft.ac, freq: draft.freq, dep: draft.dep, deps: draft.deps || null }, hypoPrices())), () => { draft = {}; });
        break;
      }
      case 'closeroute': {
        const id = +el.dataset.id;
        if (confirmKey !== 'close' + id) { confirmKey = 'close' + id; $('#sheetbody').innerHTML = sheetFn(); break; }
        if (result(G.act.closeRoute(S, id))) closeSheet();
        break;
      }
      case 'catalog': openSheet(sheetCatalog); break;
      case 'maker': makerFilter = el.dataset.m; $('#sheetbody').innerHTML = sheetFn(); break;
      case 'lease': result(G.act.lease(S, el.dataset.t)); break;
      case 'buy': result(G.act.buy(S, el.dataset.t)); break;
      case 'buyplan': result(G.act.buyPlan(S, el.dataset.t, +el.dataset.w)); break;
      case 'payoff': result(G.act.payoffPlan(S, +el.dataset.id)); break;
      case 'checknow': result(G.act.checkNow(S, +el.dataset.id)); break;
      case 'auto': if (autoOn) stopAuto(); else { autoOn = true; if (sheetFn) closeSheet(); renderTop(); autoT = setTimeout(autoTick, 300); } break;
      case 'speed': autoSpeed = +el.dataset.v; renderTop(); break;
      case 'mklvl': mkLvl = el.dataset.v; render(); break;
      case 'mkweeks': mkWeeks = +el.dataset.v; render(); break;
      case 'campaign': { const sel = $('#mkcity'); if (sel) mkCity = sel.value; result(G.act.campaign(S, mkCity, mkLvl, mkWeeks)); break; }
      case 'stopcamp': result(G.act.stopCampaign(S, el.dataset.c)); break;
      case 'sponsor': result(G.act.sponsor(S, el.dataset.id)); break;
      case 'unsponsor': result(G.act.cancelSponsor(S, el.dataset.id)); break;
      case 'service': result(G.act.setService(S, el.dataset.c, el.dataset.v)); break;
      case 'setmodel': result(G.act.setModel(S, el.dataset.v)); break;
      case 'hubsel': hubSel = el.dataset.v; render(); break;
      case 'homeset': result(G.act.homeSet(S, el.dataset.b, +el.dataset.v)); break;
      case 'destup': result(G.act.destUp(S, el.dataset.v)); break;
      case 'deststop': result(G.act.destStop(S, el.dataset.v)); break;
      case 'destevent': result(G.act.destEvent(S, el.dataset.v)); break;
      case 'stopon': { const b = el.dataset.v, H = (S.hubx || {})[b]; result(G.act.setStop(S, b, { on: !(H && H.stop.on) })); break; }
      case 'luxstudy': result(G.act.luxStudy(S, el.dataset.k, el.dataset.b || null)); break;
      case 'luxscale': case 'luxpartner': { const id = +el.dataset.id; luxSel[id] = luxSel[id] || {}; luxSel[id][a === 'luxscale' ? 'scale' : 'partner'] = el.dataset.v; render(); break; }
      case 'luxsign': { const id = +el.dataset.id, sel = luxSel[id] || {}; result(G.act.luxContract(S, id, sel.scale, sel.partner || 'ops')); break; }
      case 'luxrush': result(G.act.luxRush(S, +el.dataset.id)); break;
      case 'lauxlaunch': result(G.act.luxLaunch(S, +el.dataset.id)); break;
      case 'luxup': result(G.act.luxUpgrade(S, +el.dataset.id)); break;
      case 'luxclose': { const id = +el.dataset.id; if (confirmKey !== 'lux' + id) { confirmKey = 'lux' + id; render(); break; } confirmKey = null; result(G.act.luxClose(S, id)); break; }
      case 'tour': result(G.act.setTour(S, { on: !(S.tour && S.tour.on) })); break;
      case 'ffp': result(G.act.setFFP(S, { on: !(S.ffp && S.ffp.on) })); break;
      case 'rmsys': result(G.act.setRM(S, { sys: el.dataset.v })); break;
      case 'anc': { const k = el.dataset.k; result(G.act.setAnc(S, k, !S.anc[k].on)); break; }
      case 'ipo': result(G.act.ipo(S, +el.dataset.v)); break;
      case 'issue': result(G.act.issue(S, +el.dataset.v)); break;
      case 'buyback': result(G.act.buyback(S, +el.dataset.v)); break;
      case 'payout': result(G.act.setPayout(S, +el.dataset.v)); break;
      case 'crisisset': result(G.act.setSetting(S, 'crises', el.dataset.v)); break;
      case 'ac': draft = {}; openSheet(() => sheetAc(+el.dataset.id)); break;
      case 'acadd': case 'acdel': {
        const id = +el.dataset.id;
        draft.ac = draft.ac || [];
        if (a === 'acadd') { if (!draft.ac.includes(id)) draft.ac.push(id); } else draft.ac = draft.ac.filter(x => x !== id);
        if (draft.dest) { draft.freq = 0; draft.auto = false; }
        else if (draft.rid != null) {
          // Bestehende Route: Frequenz passend mitziehen (beim Dazunehmen bis zu 7 Flüge mehr)
          const q = S.fleet.find(x => x.id === id), rt = S.routes.find(r => r.id === draft.rid);
          if (q && rt) {
            const acs = draft.ac.map(i => S.fleet.find(z => z.id === i)).filter(Boolean);
            const h = Object.assign({}, rt, { ac: draft.ac, freq: draft.freq, dep: draft.dep, deps: draft.deps || null });
            const mx = acs.length ? G.capFor(S, acs, h, rt.id) : 0;
            if (a === 'acadd') { const can = Math.floor(G.freeHours(S, id, rt.id) / G.routeRt(S, h, q.type) + 1e-9); draft.freq = Math.max(1, Math.min(mx || draft.freq, draft.freq + Math.min(7, can))); }
            else draft.freq = Math.max(1, Math.min(draft.freq, mx || 1));
          }
        }
        const b = $('#sheetbody'), st = b.scrollTop; b.innerHTML = sheetFn(); b.scrollTop = st;
        break;
      }
      case 'gsort': ganttSort = el.dataset.v; render(); break;
      case 'cmptypes': draft.cmp = true; { const b = $('#sheetbody'), st = b.scrollTop; b.innerHTML = sheetFn(); b.scrollTop = st; } break;
      case 'swap': {
        const id = +el.dataset.id;
        result(G.act.swapType(S, id, el.dataset.t, el.dataset.m, +el.dataset.f, !!draft.dropOld), () => { draft = {}; });
        break;
      }
      case 'addtoroute': result(G.act.addToRoute(S, +el.dataset.ac, +el.dataset.id, +el.dataset.n)); break;
      case 'rmfromroute': result(G.act.removeFromRoute(S, +el.dataset.ac, +el.dataset.id)); break;
      case 'seats': result(G.act.setSeats(S, +el.dataset.id, { F: draft.F || 0, J: draft.J || 0, W: draft.W || 0 })); break;
      case 'cabpre': {
        const q = S.fleet.find(x => x.id === draft.acid); if (!q) break;
        const t = AC[q.type], u = t.units, sp = c => G.space(t, c);
        const P = { leisure: { F: 0, J: 0, W: t.wide ? u * 0.05 : 0 }, std: G.defaultCab(q.type), biz: { F: 0, J: u * 0.3 / sp('J'), W: u * 0.1 / sp('W') }, lux: { F: u * 0.12 / sp('F'), J: u * 0.25 / sp('J'), W: u * 0.08 / sp('W') } }[el.dataset.p];
        draft.F = Math.round(P.F); draft.J = Math.round(P.J); draft.W = Math.round(P.W);
        $('#sheetbody').innerHTML = sheetFn();
        break;
      }
      case 'joinal': result(G.act.joinAlliance(S, el.dataset.id)); break;
      case 'foundal': result(G.act.foundAlliance(S, $('#alname').value)); break;
      case 'invite': result(G.act.invite(S, el.dataset.n)); break;
      case 'leaveal': {
        if (confirmKey !== 'leaveal') { confirmKey = 'leaveal'; render(); break; }
        confirmKey = null; result(G.act.leaveAlliance(S)); break;
      }
      case 'release': {
        const id = +el.dataset.id;
        if (confirmKey !== 'rel' + id) { confirmKey = 'rel' + id; $('#sheetbody').innerHTML = sheetFn(); break; }
        if (result(G.act.releaseAircraft(S, id))) closeSheet();
        break;
      }
      case 'buyfuel': result(G.act.buyFuel(S, +$('#fuelq').value)); break;
      case 'fillfuel': result(G.act.buyFuel(S, Math.min(S.fuel.tank - S.fuel.stock, Math.floor(S.cash / S.market.fuel)))); break;
      case 'tank': result(G.act.upgradeTank(S)); break;
      case 'buyco2': result(G.act.buyCO2(S, +$('#co2q').value)); break;
      case 'mtab': marketTab = el.dataset.t; render(); break;
      case 'rsort': routeSort = el.dataset.k; render(); break;
      case 'bonus': result(G.act.bonus(S, el.dataset.k)); break;
      case 'stock': openSheet(() => sheetStock(el.dataset.id)); break;
      case 'amt': $('#stockamt').value = el.dataset.v; break;
      case 'fund': openSheet(() => sheetFund(el.dataset.id)); break;
      case 'fundbuy': result(G.act.fundBuy(S, el.dataset.id, +$('#stockamt').value)); break;
      case 'fundsell': result(G.act.fundSell(S, el.dataset.id, +el.dataset.f)); break;
      case 'buystock': result(G.act.buyStock(S, el.dataset.id, +$('#stockamt').value)); break;
      case 'sellstock': result(G.act.sellStock(S, el.dataset.id, +el.dataset.f)); break;
      case 'syncq': result(G.act.syncQuotes(S)); break;
      case 'loanamt': $('#loanamt').value = el.dataset.v; break;
      case 'borrow': result(G.act.borrow(S, +$('#loanamt').value)); break;
      case 'repay': result(G.act.repay(S, +$('#loanamt').value)); break;
      case 'setmode': result(G.act.setMode(S, el.dataset.v)); break;
      case 'careerreset': if (confirmKey !== 'creset') { confirmKey = 'creset'; toast('Nochmals tippen zum Bestätigen: Kasse und Schulden werden neu gesetzt.'); break; } confirmKey = null; result(G.act.careerReset(S)); break;
      case 'export': openSheet(sheetExport); break;
      case 'import': openSheet(sheetImport); break;
      case 'copy': {
        const ta = $('#exportcode');
        const p = navigator.clipboard && navigator.clipboard.writeText(ta.value);
        if (p) p.then(() => toast('Code kopiert'), () => { ta.select(); toast('Markiert. Jetzt kopieren.'); });
        else { ta.select(); toast('Markiert. Jetzt kopieren.'); }
        break;
      }
      case 'doimport': {
        try {
          const s = JSON.parse(decodeURIComponent(escape(atob($('#importcode').value.trim()))));
          if (!s || !(s.v >= 1 && s.v <= G.SAVE_V) || !s.routes) throw new Error();
          S = G.upgrade(s); save(); closeSheet(); render(); toast('Spielstand geladen');
        } catch (x) { toast('Der Code ist ungültig. Kopiere ihn vollständig.', true); }
        break;
      }
      case 'scen': {
        const k = el.dataset.v;
        if (confirmKey !== 'scen' + k) { confirmKey = 'scen' + k; render(); break; }
        const name = ($('#newname').value || '').trim() || 'Alpine Sky';
        S = G.newScenario(k, name); confirmKey = null; view = 'home'; save(); render(); window.scrollTo(0, 0); toast('Szenario gestartet');
        break;
      }
      case 'newgame': {
        if (confirmKey !== 'new') { confirmKey = 'new'; render(); break; }
        const name = ($('#newname').value || '').trim() || 'Alpine Sky';
        S = G.newGame(name); confirmKey = null; view = 'home'; save(); render(); toast('Neues Spiel gestartet');
        break;
      }
    }
  });
  document.addEventListener('input', e => {
    if (e.target && e.target.id === 'mapq') { mapF.q = e.target.value; mapSave(); clearTimeout(window._mapT); window._mapT = setTimeout(() => { render(); const i = document.getElementById('mapq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset && el.dataset.stopp) { const y = window.scrollY; result(G.act.setStop(S, el.dataset.stopp, { price: +el.value })); window.scrollTo(0, y); return; }
    if (el.dataset && el.dataset.tourm) { const y = window.scrollY; result(G.act.setTour(S, { margin: +el.value / 100 })); window.scrollTo(0, y); return; }
    if (el.dataset && el.dataset.ffpcard) { result(G.act.setFFP(S, { card: el.checked })); return; }
    if (el.dataset && el.dataset.rmob) { const y = window.scrollY; result(G.act.setRM(S, { ob: +el.value / 100 })); window.scrollTo(0, y); return; }
    if (el.dataset && el.dataset.gtype) { ganttType = el.value; render(); return; }
    if (el.dataset && el.dataset.dropold) { draft.dropOld = el.checked; return; }
    if (el.dataset && el.dataset.maint) { result(G.act.setMaint(S, el.checked)); return; }
    if (el.dataset && el.dataset.wage) { result(G.act.setWage(S, el.dataset.wage, +el.value / 100)); return; }
    if (el.dataset && el.dataset.anc) { const y = window.scrollY; result(G.act.setAnc(S, el.dataset.anc, null, +el.value)); window.scrollTo(0, y); return; }
    if (el.dataset && el.dataset.pref === 'report') { S.showReport = el.checked; save(); return; }
    if (el.id === 'mkcity') { mkCity = el.value; return; }
    if (el.dataset && el.dataset.auto) { result(G.act.setAuto(S, { [el.dataset.auto]: el.checked })); return; }
    if (el.dataset && el.dataset.automax) { const v = +el.value; if (v > 0) result(G.act.setAuto(S, { [el.dataset.automax]: v })); return; }
    if (el.dataset && el.dataset.a === 'pickac') {
      const id = +el.dataset.id;
      draft.ac = draft.ac || [];
      if (el.checked) { if (!draft.ac.includes(id)) draft.ac.push(id); } else draft.ac = draft.ac.filter(x => x !== id);
      if (draft.dest) { draft.freq = 0; draft.auto = false; }
      const b = $('#sheetbody'), st = b.scrollTop; b.innerHTML = sheetFn(); b.scrollTop = st;
    }
  });
  document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.keep; if (k) draft[k] = e.target.open; }, true);
  let liveT = null;
  document.addEventListener('input', e => {
    const el = e.target, k = el.dataset && el.dataset.live;
    if (el.dataset && el.dataset.stopp) { const l = $('#stop-l'); if (l) l.textContent = '$' + el.value; return; }
    if (el.dataset && el.dataset.tourm) { const l = $('#tm-l'); if (l) l.textContent = el.value + ' %'; return; }
    if (el.dataset && el.dataset.rmob) { const l = $('#rmob-l'); if (l) l.textContent = el.value + ' %'; return; }
    if (el.dataset && el.dataset.anc) { const l = $('#al-' + el.dataset.anc); if (l) l.textContent = ancLabel(el.dataset.anc, +el.value); return; }
    if (el.dataset && el.dataset.wage) { const g = el.dataset.wage, l = $('#wl-' + g); if (l) l.textContent = `${el.value} % · ${money(G.STAFF[g].wage * el.value / 100)}/Jahr`; return; }
    if (el.dataset && el.dataset.search === 'infra') {
      infraQ = el.value; clearTimeout(liveT);
      liveT = setTimeout(() => { const pos = el.selectionStart; render(); const n = $('#apq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { } } }, 200);
      return;
    }
    if (!k) return;
    if (k === 'destq') {
      filterText = el.value;
      clearTimeout(liveT);
      liveT = setTimeout(() => {
        const pos = el.selectionStart;
        $('#sheetbody').innerHTML = sheetFn();
        const n = $('#destq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { } }
      }, 150);
      return;
    }
    if (k === 'freq' && Math.ceil((draft.freq || 1) / 7) !== Math.ceil(+el.value / 7)) { draft.deps = null; draft.legK = null; }
    draft[k] = +el.value;
    if (k === 'dep') { const l = $('#lv-dep'); if (l) l.textContent = G.hm(draft.dep); }
    clearTimeout(liveT);
    liveT = setTimeout(() => {
      const body = $('#sheetbody'), st = body.scrollTop;
      body.innerHTML = sheetFn();
      body.scrollTop = st;
      const n = $('#sl-' + k); if (n) n.focus();
    }, 120);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sheetFn) closeSheet();
    if (e.key === ' ' && !sheetFn && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) && !e.target.matches('g[data-a]')) { e.preventDefault(); $('#autobtn').click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('g[data-a]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  document.querySelectorAll('.nav button').forEach(b => b.addEventListener('click', () => { const g = b.dataset.view; view = GROUPS[g] ? (lastSub[g] || GROUPS[g].tabs[0][0]) : g; closeSheet(); render(); window.scrollTo(0, 0); }));
