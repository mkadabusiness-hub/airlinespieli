// Flugzeugtypen (nur Airbus und Boeing). Werte sind Spielwerte in realistischer Grössenordnung.
// units   = Kabinenplatz in Economy-Sitzen. Ein Business-Sitz braucht "jf" Economy-Plätze.
// range   = Reichweite in km, speed = Reisegeschwindigkeit km/h, burn = Kerosin t pro Blockstunde
// price   = Kaufpreis in Mio. USD, lease = Leasing in 1000 USD pro Woche
// crew/mx = Crew- und Wartungskosten in USD pro Blockstunde, turn = Bodenzeit in Stunden
// rwy     = Startstrecke in m bei Höchstgewicht, Meereshöhe, Normaltemperatur (Herstellerangaben, gerundet)
// CO₂     = Kerosin × 3,16
// belly   = Fracht im Bauch eines Passagierflugzeugs in Tonnen (sonst automatisch: Schmalrumpf 2 t, Grossraum 18 t)
window.AIRCRAFT = {
  'A220-300':   {maker:'Airbus', units:145, jdef:12, jf:2,   range:6300,  speed:830, burn:1.9,  price:38,  lease:72,  crew:1400, mx:800,  turn:0.7, wide:false, rwy:1900},
  'A320neo':    {maker:'Airbus', units:180, jdef:16, jf:2,   range:6300,  speed:840, burn:2.3,  price:52,  lease:90,  crew:1600, mx:900,  turn:0.75,wide:false, rwy:2000},
  'A321neo':    {maker:'Airbus', units:220, jdef:20, jf:2,   range:7400,  speed:840, burn:2.6,  price:60,  lease:100, crew:1700, mx:950,  turn:0.8, wide:false, rwy:2200},
  'A321XLR':    {maker:'Airbus', units:210, jdef:20, jf:2.5, range:8700,  speed:840, burn:2.6,  price:68,  lease:110, crew:1800, mx:1000, turn:0.8, wide:false, rwy:2500},
  'A330-900':   {maker:'Airbus', units:300, jdef:30, jf:3,   range:13300, speed:870, burn:5.8,  price:120, lease:200, crew:2700, mx:1700, turn:1.5, wide:true, rwy:2800},
  'A350-900':   {maker:'Airbus', units:330, jdef:36, jf:3,   range:15000, speed:900, burn:6.0,  price:155, lease:260, crew:2900, mx:1800, turn:1.5, wide:true, rwy:2600},
  'A350-1000':  {maker:'Airbus', units:380, jdef:40, jf:3,   range:16100, speed:900, burn:6.8,  price:180, lease:300, crew:3000, mx:1900, turn:1.6, wide:true, rwy:2800},
  'A380 (gebraucht)': {maker:'Airbus', units:560, jdef:70, jf:3, range:14800, speed:900, burn:11.5, price:90, lease:250, crew:4100, mx:3800, chk:1.4, turn:2.0, wide:true, note:'Ersatzteile werden knapp, seit Airbus die Produktion 2021 eingestellt hat: Wartung und Checks teurer.', rwy:3000},
  '737 MAX 8':  {maker:'Boeing', units:180, jdef:16, jf:2,   range:6500,  speed:840, burn:2.3,  price:50,  lease:88,  crew:1600, mx:900,  turn:0.75,wide:false, rwy:2500},
  '737 MAX 10': {maker:'Boeing', units:210, jdef:18, jf:2,   range:5700,  speed:840, burn:2.4,  price:58,  lease:98,  crew:1700, mx:950,  turn:0.8, wide:false, rwy:2700},
  '787-8':      {maker:'Boeing', units:250, jdef:24, jf:3,   range:13600, speed:900, burn:4.9,  price:115, lease:190, crew:2700, mx:1600, turn:1.4, wide:true, rwy:2600},
  '787-9':      {maker:'Boeing', units:300, jdef:30, jf:3,   range:14000, speed:900, burn:5.4,  price:140, lease:230, crew:2800, mx:1700, turn:1.5, wide:true, rwy:2800},
  '787-10':     {maker:'Boeing', units:340, jdef:34, jf:3,   range:11900, speed:900, burn:5.9,  price:155, lease:250, crew:2900, mx:1800, turn:1.5, wide:true, rwy:2900},
  '777-300ER (gebraucht)': {maker:'Boeing', units:400, jdef:42, jf:3, range:13600, speed:900, burn:7.5, price:70, lease:220, crew:3400, mx:2800, chk:1.15, turn:1.7, wide:true, rwy:3100},
  '777-9':      {maker:'Boeing', units:430, jdef:46, jf:3,   range:13500, speed:900, burn:7.4,  price:210, lease:330, crew:3400, mx:2100, turn:1.7, wide:true, rwy:3000},
  // Frachtflugzeuge: payload = Nutzlast in Tonnen, keine Passagiersitze
  'A330-200F':  {maker:'Airbus', units:0,   jdef:0,  jf:3,   range:7400,  speed:860, burn:6.1,  price:95,  lease:170, crew:1500, mx:1800, turn:2.0, wide:true, freighter:true, payload:61, rwy:2500},
  'A350F':      {maker:'Airbus', units:0,   jdef:0,  jf:3,   range:8700,  speed:900, burn:7.0,  price:220, lease:340, crew:1500, mx:2000, turn:2.0, wide:true, freighter:true, payload:109, rwy:2800},
  '767-300F':   {maker:'Boeing', units:0,   jdef:0,  jf:3,   range:6000,  speed:850, burn:5.5,  price:80,  lease:150, crew:1500, mx:1800, turn:2.0, wide:true, freighter:true, payload:52, rwy:2600},
  '777F':       {maker:'Boeing', units:0,   jdef:0,  jf:3,   range:9000,  speed:900, burn:7.8,  price:175, lease:300, crew:1500, mx:2200, turn:2.0, wide:true, freighter:true, payload:102, rwy:2800},
};
