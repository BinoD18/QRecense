const $ = id => document.getElementById(id);
const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
function fileToDataURL(file, max = 1400) {           // redimensionne pour alléger
  return new Promise(res => { const img = new Image(); img.onload = () => {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    res(c.toDataURL('image/jpeg', .85)); }; img.src = URL.createObjectURL(file); });
}
function initScan() {
  const v = $('cam'), prev = $('preview');
  $('openCam').onclick = async () => {
    v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } });
    v.hidden = false; $('shoot').hidden = false; };
  $('shoot').onclick = () => { const c = $('snap'), k = Math.min(1, 2000 / Math.max(v.videoWidth, v.videoHeight));
    c.width = v.videoWidth * k; c.height = v.videoHeight * k; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    $('scan_data').value = prev.src = c.toDataURL('image/jpeg', .9); prev.hidden = false; v.hidden = true; v.srcObject.getTracks().forEach(t => t.stop()); };
  $('scanFile').onchange = async e => {   // photo de galerie : réduite avant envoi (3G/4G)
    $('scan_data').value = prev.src = await fileToDataURL(e.target.files[0], 2000); prev.hidden = false; e.target.value = ''; };
  $('scanForm').onsubmit = e => { if (!$('scan_data').value) { e.preventDefault(); alert('Prenez ou choisissez d\'abord la photo de la fiche.'); return; }
    $('readBtn').disabled = true; $('reading').hidden = false; };
}
function initForm() {
  $('photoIn').onchange = async e => { const d = await fileToDataURL(e.target.files[0], 600);
    $('photo_data').value = $('photoPrev').src = d; $('photoPrev').hidden = false; e.target.value = ''; };
  $('gps').onclick = () => navigator.geolocation.getCurrentPosition(
    p => { $('lat').value = p.coords.latitude.toFixed(6); $('lng').value = p.coords.longitude.toFixed(6); },
    e => alert('Position indisponible : ' + e.message), { enableHighAccuracy: true });
  const pad = $('pad'), ctx = pad.getContext('2d'); let drawing = false, dirty = false;
  ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#1B3C8C';
  const pos = e => { const r = pad.getBoundingClientRect();
    return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
  pad.onpointerdown = e => { drawing = dirty = true; ctx.beginPath(); ctx.moveTo(...pos(e)); pad.setPointerCapture(e.pointerId); };
  pad.onpointermove = e => { if (drawing) { ctx.lineTo(...pos(e)); ctx.stroke(); } };
  pad.onpointerup = () => drawing = false;
  $('clear').onclick = () => { ctx.clearRect(0, 0, pad.width, pad.height); dirty = false; };
  pad.closest('form').onsubmit = () => { $('signature_data').value = dirty ? pad.toDataURL('image/png') : ''; };
}
async function initMap() {
  const map = L.map('map').setView([5.2560, -3.9260], 15);   // Port-Bouët
  const osm = L.tileLayer(OSM_URL, { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  const sat = L.tileLayer(SAT_URL, { maxZoom: 20, maxNativeZoom: 19, attribution: 'Imagery © Esri' });
  L.control.layers({ 'Plan': osm, 'Satellite': sat }).addTo(map);
  if (HAS_PLAN) {   // ajustez ces coins aux limites réelles du lotissement
    const plan = L.imageOverlay('/static/assets/plan.png', [[5.2530, -3.9300], [5.2590, -3.9220]], { opacity: .6 }).addTo(map);
    $('planT').onchange = e => e.target.checked ? plan.addTo(map) : plan.remove();
  }
  const pts = await (await fetch('/api/points')).json(), b = [];
  pts.forEach(p => { const ll = [+p.lat, +p.lng]; b.push(ll);
    L.marker(ll).addTo(map).bindPopup(`<b>${p.nom} ${p.prenoms}</b><br>Lot ${p.lots} · Îlot ${p.ilot}<br>${p.dimension || '?'} m²<br>Précision GPS : ${isNaN(+p.precision_m) || !p.precision_m ? (p.precision_m || 'n/d') : '±' + p.precision_m + ' m'}<br><a href="/fiche/${p.id}">Voir la fiche</a>`);
    if (+p.precision_m > 0) L.circle(ll, { radius: +p.precision_m, weight: 1, opacity: .6, fillOpacity: .12 }).addTo(map); });
  if (b.length) map.fitBounds(b, { padding: [40, 40] });
  else { const lf = GPSC.last(); if (lf) map.setView([lf.lat, lf.lng], 17); }
  let active = OSM_URL; map.on('baselayerchange', e => active = e.name === 'Satellite' ? SAT_URL : OSM_URL);
  const tile = (lat, lng, z) => { const n = 2 ** z, r = lat * Math.PI / 180;
    return [Math.floor((lng + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)]; };
  $('dl').onclick = async () => {
    const bd = map.getBounds(), z0 = map.getZoom(), urls = [], st = $('dlst');
    for (let z = z0; z <= Math.min(z0 + 2, 19); z++) { const [x1, y1] = tile(bd.getNorth(), bd.getWest(), z), [x2, y2] = tile(bd.getSouth(), bd.getEast(), z);
      for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) urls.push(active.replace('{z}', z).replace('{x}', x).replace('{y}', y)); }
    if (urls.length > 300) { st.textContent = `Zone trop grande (${urls.length} tuiles) : zoomez davantage.`; return; }
    let done = 0; const worker = async () => { while (urls.length) { const u = urls.pop(); try { await fetch(u, { mode: 'cors' }); } catch (x) {} st.textContent = `Téléchargement… ${++done}`; } };
    await Promise.all([worker(), worker(), worker(), worker(), worker()]); st.textContent = `Zone enregistrée (${done} tuiles). Disponible hors connexion.`; };
  map.locate({ setView: !b.length }).on('locationfound', e => L.circleMarker(e.latlng, { radius: 7 }).addTo(map).bindPopup('Vous êtes ici'));
}

/* ---------- File d'attente hors connexion (IndexedDB) ---------- */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('gdd', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('queue', { keyPath: 'client_uid' });
  r.onsuccess = () => res(r.result); r.onerror = rej; });
const store = async mode => (await idb()).transaction('queue', mode).objectStore('queue');
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = rej; });
const queueAll = async () => req((await store('readonly')).getAll());
async function sendOne(rec) {
  const r = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) });
  if (r.status === 422) { const er = new Error('invalide'); er.details = (await r.json()).errors; throw er; }
  if (!r.ok) throw new Error(r.status === 401 ? 'reconnexion' : 'serveur'); return (await r.json()).id;
}
async function refreshBadge() {
  const n = (await queueAll()).length, b = $('syncBtn'); if (!b) return;
  b.hidden = !n; b.textContent = `${n} en attente · Envoyer`;
  $('net').hidden = navigator.onLine;
}
async function flush() {
  let sent = 0, bad = null;
  for (const rec of await queueAll()) {
    try { await sendOne(rec); await req((await store('readwrite')).delete(rec.client_uid)); sent++; }
    catch (e) {
      if (e.message === 'reconnexion') { location.href = '/login?next=/'; return; }
      if (e.message === 'invalide') {   // refusée par le serveur : on la garde et on propose de la corriger
        rec.erreur = Object.values(e.details).join(' '); await req((await store('readwrite')).put(rec)); bad = rec; continue; }
      break; }
  }
  await refreshBadge();
  if (bad) { const n = $('net'); n.hidden = false; n.innerHTML = 'Fiche refusée par le serveur : ' + bad.erreur + ' <a href="/nouveau?brouillon=' + encodeURIComponent(bad.client_uid) + '">Corriger</a>'; }
  else if (sent && location.pathname === '/') location.reload();
}
function initSync() {
  const b = $('syncBtn'); if (b) b.onclick = flush;
  const lo = $('logout'); if (lo) lo.onclick = async e => { e.preventDefault();
    if ((await queueAll()).length && !navigator.onLine) { $('net').hidden = false; $('net').textContent = 'Des inscriptions ne sont pas encore envoyées : reconnectez-vous au réseau avant de vous déconnecter.'; return; }
    await flush(); for (const k of await caches.keys()) await caches.delete(k); location.href = '/logout'; };
  addEventListener('online', flush); addEventListener('offline', refreshBadge);
  refreshBadge(); if (navigator.onLine) flush();
}
// Envoi du formulaire : en ligne → serveur ; sinon → file d'attente locale
const _initForm = initForm;
initForm = function () {
  _initForm(); const form = $('pad').closest('form'), base = form.onsubmit;
  $('client_uid').value = crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random();
  form.onsubmit = async e => {
    e.preventDefault(); base();
    const rec = Object.fromEntries(new FormData(form)); delete rec.photo; rec.cree_le = new Date().toISOString();
    try { const id = await sendOne(rec); location.href = rec.source === 'scan' ? '/scanner?ok=' + id : '/fiche/' + id; }
    catch (err) {
      await req((await store('readwrite')).put(rec)); await refreshBadge();
      form.reset(); $('pad').getContext('2d').clearRect(0, 0, 500, 160); $('photoPrev').hidden = true;
      $('client_uid').value = crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random();
      $('net').hidden = false; $('net').textContent = err.message === 'reconnexion'
        ? 'Session expirée : fiche gardée sur l\'appareil. Reconnectez-vous puis touchez « Envoyer ».'
        : 'Fiche gardée sur l\'appareil. Elle sera envoyée au retour du réseau. Vous pouvez inscrire la suivante.';
      scrollTo(0, 0);
    }
  };
};

/* ---------- Pièce d'identité : photos + contrôle des doublons ---------- */
const _initForm2 = initForm;
initForm = function () {
  _initForm2();
  ['recto', 'verso'].forEach(s => $(s + 'In').onchange = async e => {
    $(s + '_data').value = $(s + 'Prev').src = await fileToDataURL(e.target.files[0], 1400); $(s + 'Prev').hidden = false; });
  $('cni').onchange = async () => {
    const box = $('dupe'); box.hidden = true; if (!navigator.onLine || !$('cni').value.trim()) return;
    try {
      const rows = await (await fetch('/api/piece?num=' + encodeURIComponent($('cni').value))).json();
      if (rows.length) { box.hidden = false;
        box.innerHTML = `Cette pièce est déjà inscrite (${rows.length} lot${rows.length > 1 ? 's' : ''}) : ` +
          rows.map(r => `<a href="/fiche/${r.id}" target="_blank">${r.nom} ${r.prenoms}, lot ${r.lots} îlot ${r.ilot}</a>`).join(' ; ') +
          '. Vérifiez qu’il ne s’agit pas d’une double attribution avant d’enregistrer.'; }
    } catch (e) {}
  };
};

/* ---------- Caméra en direct dans le formulaire d'inscription ---------- */
const _initForm3 = initForm;
initForm = function () {
  _initForm3();
  const dlg = $('camDlg'), vid = $('camVid'), msg = $('camMsg');
  let stream = null, facing = 'user', target = null;
  const stop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  async function start() {
    stop(); msg.hidden = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      vid.srcObject = stream; vid.classList.toggle('mirror', facing === 'user');
    } catch (e) {
      msg.hidden = false;
      msg.textContent = !window.isSecureContext ? 'La caméra exige une connexion sécurisée (HTTPS).'
        : e.name === 'NotAllowedError' ? 'Accès à la caméra refusé : autorisez-le dans les réglages du navigateur.'
        : 'Aucune caméra disponible. Utilisez « Fichier ».';
    }
  }
  document.querySelectorAll('.cam').forEach(b => b.onclick = () => {
    target = b.dataset.target; facing = b.dataset.facing;
    $('camFrame').className = target === 'photo' ? 'frame-face' : 'frame-card';   // guide de cadrage
    dlg.showModal(); start();
  });
  $('camFlip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; start(); };
  $('camClose').onclick = () => dlg.close();
  dlg.addEventListener('close', stop);
  $('camShot').onclick = () => {
    if (!stream) return;
    const w = vid.videoWidth, h = vid.videoHeight, c = document.createElement('canvas'), x = c.getContext('2d');
    if (target === 'photo') {                 // portrait 3:4 centré, comme une photo d'identité
      const ch = h, cw = Math.round(h * 3 / 4); c.width = Math.min(cw, 600); c.height = Math.round(c.width * 4 / 3);
      if (facing === 'user') { x.translate(c.width, 0); x.scale(-1, 1); }
      x.drawImage(vid, (w - cw) / 2, 0, cw, ch, 0, 0, c.width, c.height);
    } else {                                  // pièce d'identité : image complète, max 1400 px
      const k = Math.min(1, 1400 / Math.max(w, h)); c.width = w * k; c.height = h * k; x.drawImage(vid, 0, 0, c.width, c.height);
    }
    const d = c.toDataURL('image/jpeg', .88);
    $(target + '_data').value = $(target + 'Prev').src = d; $(target + 'Prev').hidden = false;
    dlg.close();
  };
};

/* ---------- Cache GPS : préchauffage, relevés récents réutilisés, dernière position mémorisée ---------- */
const GPSC = {
  fixes: [], watch: null, timer: null,
  warm() {
    if (this.watch !== null || !navigator.geolocation) return;
    const go = () => {
      this.watch = navigator.geolocation.watchPosition(p => {
        this.fixes.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp }); this.fixes = this.fixes.slice(-40); },
        () => this.stop(), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
      this.timer = setTimeout(() => this.stop(), 45000);   // économie de batterie : le préchauffage s'arrête seul
    };
    if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(s => { if (s.state !== 'denied') go(); }).catch(go); else go();
  },
  stop() { if (this.watch !== null) navigator.geolocation.clearWatch(this.watch); this.watch = null; clearTimeout(this.timer); },
  recent() {   // relevés de moins de 90 s ET à moins de 25 m du dernier (l'agent n'a pas bougé)
    const now = Date.now(), r = this.fixes.filter(f => now - f.t < 90000); if (!r.length) return [];
    const L = r[r.length - 1], d = f => Math.hypot((f.lat - L.lat) * 111320, (f.lng - L.lng) * 111320 * Math.cos(L.lat * Math.PI / 180));
    return r.filter(f => d(f) < 25).map(f => ({ lat: f.lat, lng: f.lng, acc: f.acc }));
  },
  remember(e) { try { localStorage.setItem('gdd_lastfix', JSON.stringify({ lat: e.lat, lng: e.lng, acc: e.acc, t: Date.now() })); } catch (x) {} },
  last() { try { return JSON.parse(localStorage.getItem('gdd_lastfix')); } catch (x) { return null; } }   // sert à centrer la carte, jamais à remplir une fiche
};
/* ---------- GPS de précision : plusieurs relevés, moyenne pondérée, carte satellite ---------- */
const _initForm4 = initForm;
initForm = function () {
  _initForm4(); GPSC.warm();
  const btn = $('gps'), st = $('gpsStatus'); let watch = null, timer = null, fixes = [], map = null, marker = null, circle = null;
  const qual = a => a <= 10 ? ['Excellente', 'ok'] : a <= 25 ? ['Bonne', 'mid'] : ['Faible : sortez à ciel ouvert, éloignez-vous des murs', 'bad'];
  const say = (t, c = '') => { st.className = 'gpsstat ' + c; st.textContent = t; };
  function estimate() {              // relevés proches du meilleur, pondérés par 1/précision²
    const b = Math.min(...fixes.map(f => f.acc)), use = fixes.filter(f => f.acc <= Math.max(b * 2, b + 5));
    let w = 0, la = 0, ln = 0; use.forEach(f => { const k = 1 / (f.acc * f.acc); w += k; la += f.lat * k; ln += f.lng * k; });
    return { lat: la / w, lng: ln / w, acc: b, n: use.length };
  }
  function place(lat, lng, acc) {
    $('lat').value = (+lat).toFixed(6); $('lng').value = (+lng).toFixed(6); showMap(lat, lng, acc);
  }
  function showMap(lat, lng, acc) {
    if (typeof L === 'undefined' || !navigator.onLine) return;
    $('gpsMap').hidden = $('gpsHint').hidden = false;
    if (!map) {
      map = L.map('gpsMap', { maxZoom: 20 }).setView([lat, lng], 19);
      const osm = L.tileLayer(OSM_URL, { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
      const sat = L.tileLayer(SAT_URL, { maxZoom: 20, maxNativeZoom: 19, attribution: 'Imagery © Esri' }).addTo(map);
      L.control.layers({ 'Satellite': sat, 'Plan': osm }, null, { collapsed: true }).addTo(map);
      marker = L.marker([lat, lng], { draggable: true }).addTo(map);
      const manual = ll => { marker.setLatLng(ll); $('lat').value = ll.lat.toFixed(6); $('lng').value = ll.lng.toFixed(6);
        $('precision_m').value = 'manuel'; if (circle) { circle.remove(); circle = null; } say('Position corrigée à la main sur la carte.', 'mid'); };
      marker.on('dragend', () => manual(marker.getLatLng())); map.on('click', e => manual(e.latlng));
    }
    marker.setLatLng([lat, lng]); map.setView([lat, lng], 19);
    if (circle) circle.remove(); circle = acc ? L.circle([lat, lng], { radius: acc, weight: 1, fillOpacity: .15 }).addTo(map) : null;
    setTimeout(() => map.invalidateSize(), 150);
  }
  function stop(reason) {
    if (watch !== null) navigator.geolocation.clearWatch(watch); clearTimeout(timer); watch = null; btn.textContent = '📍 Capturer la position';
    if (!fixes.length) { say(reason || 'Aucune position reçue. Activez le GPS et l\'accès à la position.', 'bad'); return; }
    const e = estimate(), [q, c] = qual(e.acc);
    GPSC.remember(e); place(e.lat, e.lng, e.acc); $('precision_m').value = Math.round(e.acc);
    say(`Précision ±${Math.round(e.acc)} m (${q}) · ${fixes.length} relevés`, c);
  }
  btn.onclick = () => {
    if (watch !== null) return stop();
    if (!navigator.geolocation) return say('GPS non disponible sur cet appareil.', 'bad');
    GPSC.stop(); fixes = GPSC.recent(); btn.textContent = '⏹ Arrêter'; say('Recherche du signal GPS…', 'mid');
    if (fixes.length >= 4 && Math.min(...fixes.map(f => f.acc)) <= 5) return stop();   // préchauffage suffisant : résultat immédiat
    watch = navigator.geolocation.watchPosition(p => {
      fixes.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
      const b = Math.min(...fixes.map(f => f.acc)); say(`Mesure en cours : meilleure précision ±${Math.round(b)} m · ${fixes.length} relevés`, qual(b)[1]);
      if (b <= 5 && fixes.length >= 4) stop();
    }, e => { stop(e.code === 1 ? 'Accès à la position refusé : autorisez-le dans les réglages du navigateur.' : 'Position indisponible : ' + e.message); fixes = []; },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    timer = setTimeout(() => stop(), 25000);
  };
  ['lat', 'lng'].forEach(i => $(i).onchange = () => { if ($('lat').value && $('lng').value) { $('precision_m').value = 'manuel'; showMap(+$('lat').value, +$('lng').value, 0); } });
};
/* ---------- Installation Android ---------- */
let _evt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); _evt = e; const b = $('installBtn'); if (b) { b.hidden = false; b.onclick = async () => { _evt.prompt(); await _evt.userChoice; b.hidden = true; }; } });

/* ---------- Validation des formulaires (mêmes règles que le serveur) ---------- */
const NAME_RX = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ' \-]{1,59}$/, GEO = { lat: [5.0, 5.6], lng: [-4.4, -3.6] };
const RULES = {
  nom: v => NAME_RX.test(v) ? '' : 'Nom : lettres uniquement, 2 caractères minimum.',
  prenoms: v => NAME_RX.test(v) ? '' : 'Prénoms : lettres uniquement, 2 caractères minimum.',
  date_lieu_naissance: v => { const m = v.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/); if (!m) return 'Format : JJ/MM/AAAA à Lieu.';
    const d = new Date(+m[3], +m[2] - 1, +m[1]); if (d.getMonth() !== m[2] - 1) return 'Date de naissance invalide.';
    const age = (Date.now() - d) / 31557600000; if (age < 18 || age > 110) return 'Âge hors limites (18 à 110 ans).';
    return v.slice(m.index + m[0].length).replace(/[\s,;\-]/g, '').length < 2 ? 'Indiquez aussi le lieu de naissance.' : ''; },
  cni: (v, f) => { const n = v.replace(/[\s.\-\/]/g, '').toUpperCase();
    return f.elements.type_piece.value === 'PERMIS' ? (/^[A-Z0-9]{6,15}$/.test(n) ? '' : 'Permis : 6 à 15 lettres ou chiffres.')
      : (/^[A-Z0-9]{8,15}$/.test(n) && (n.match(/\d/g) || []).length >= 6 ? '' : 'CNI : 8 à 15 caractères dont au moins 6 chiffres.'); },
  cel: v => { const parts = v.split(/[\/;,]/).map(p => { let d = p.replace(/\D/g, ''); if (d.startsWith('225') && d.length > 10) d = d.slice(3); return d; }).filter(Boolean);
    return parts.length && parts.every(d => d.length === 10 || d.length === 8) ? '' : 'Téléphone : 8 ou 10 chiffres par numéro, séparés par « / ».'; },
  nationalite: v => v.length >= 3 ? '' : 'Nationalité : à renseigner.',
  adresse: v => v.length >= 3 ? '' : 'Adresse : à renseigner.',
  situation_matrimoniale: v => v ? '' : 'Situation matrimoniale : à choisir.',
  lots: v => /^[0-9A-Za-z ,;\/&+\-]+$/.test(v) ? '' : 'Lot(s) : chiffres ou lettres, séparés par des virgules.',
  ilot: v => /^[0-9A-Za-z\-]{1,10}$/.test(v) ? '' : 'Îlot : 1 à 10 caractères.',
  dimension: v => { const n = parseFloat(v.replace(',', '.')); return n > 0 && n <= 100000 ? '' : 'Dimension : nombre supérieur à 0 (m²).'; },
  delai_mois: v => { const n = +(v || 12); return Number.isInteger(n) && n >= 1 && n <= 60 ? '' : 'Délai : 1 à 60 mois.'; },
  lat: (v, f) => { const lo = f.elements.lng.value.trim(); if (!v && !lo) return '';
    const a = parseFloat(v.replace(',', '.')), b = parseFloat(lo.replace(',', '.')); if (isNaN(a) || isNaN(b)) return 'Latitude et longitude : nombres, les deux ensemble.';
    return a >= GEO.lat[0] && a <= GEO.lat[1] && b >= GEO.lng[0] && b <= GEO.lng[1] ? '' : 'Position hors de la zone d\'Abidjan : refaites la mesure GPS.'; }
};
function showErr(el, msg) {
  let s = el.parentElement.querySelector('.err'); if (!s) { s = document.createElement('small'); s.className = 'err'; s.setAttribute('role', 'alert'); el.insertAdjacentElement('afterend', s); }
  s.textContent = msg; el.setAttribute('aria-invalid', msg ? 'true' : 'false');
}
const isScan = () => !!document.querySelector('[name=source][value=scan]');   // ancienne fiche : règles allégées
const SCAN_REQUIRED = ['nom', 'prenoms', 'lots', 'ilot'];
function validateAll(form) {
  let first = null, n = 0;
  for (const [k, rule] of Object.entries(RULES)) { const el = form.elements[k]; if (!el) continue;
    const msg = isScan() && !SCAN_REQUIRED.includes(k) ? '' : rule(el.value.trim(), form); showErr(el, msg); if (msg) { n++; if (!first) first = el; } }
  let box = $('formErr'); if (!box) { box = document.createElement('div'); box.id = 'formErr'; box.className = 'warn'; box.setAttribute('role', 'alert'); form.prepend(box); }
  box.hidden = !n; box.textContent = n ? `${n} champ${n > 1 ? 's' : ''} à corriger (en rouge) avant d'enregistrer.` : '';
  return first;
}
function initValidation(form, media) {
  if (!form) return;
  form.addEventListener('focusout', e => { const n = e.target.name, r = RULES[n]; if (r && e.target.value !== undefined) showErr(e.target, isScan() && !SCAN_REQUIRED.includes(n) ? '' : r(e.target.value.trim(), form)); });
  form.addEventListener('change', e => {   // mise en forme automatique
    const el = e.target; if (el.name === 'nom') el.value = el.value.toUpperCase();
    if (el.name === 'cel') el.value = el.value.split(/[\/;,]/).map(p => { let d = p.replace(/\D/g, ''); if (d.startsWith('225') && d.length > 10) d = d.slice(3); return d.length === 10 || d.length === 8 ? d.replace(/(\d{2})(?=\d)/g, '$1 ') : p.trim(); }).filter(Boolean).join(' / '); });
  const old = form.onsubmit;
  form.onsubmit = e => {
    const first = validateAll(form); let mediaErr = '';
    if (media && !document.querySelector('[name=source][value=scan]')) {
      const pad = $('pad'), px = pad.getContext('2d').getImageData(0, 0, pad.width, pad.height).data; let empty = true;
      for (let i = 3; i < px.length; i += 4) if (px[i]) { empty = false; break; }
      const need = [!$('photo_data').value && 'la photo d\'identité', empty && 'la signature'].filter(Boolean); mediaErr = need.length ? 'Il manque : ' + need.join(' et ') + '.' : '';
      let box = $('mediaErr'); if (!box) { box = document.createElement('p'); box.id = 'mediaErr'; box.className = 'err'; box.setAttribute('role', 'alert'); $('clear').insertAdjacentElement('afterend', box); }
      box.textContent = mediaErr; }
    if (first || mediaErr) { e.preventDefault(); (first || $('mediaErr')).scrollIntoView({ block: 'center' }); if (first) first.focus(); return false; }
    return old ? old.call(form, e) : true;
  };
}
const _initForm5 = initForm;
initForm = async function () {
  _initForm5(); initValidation($('pad').closest('form'), true);
  const lw = $('lotWarn'), chk = async () => {   // lot déjà attribué ? (en ligne)
    const il = $('ilot').value.trim(), lo = $('lots').value.trim(); lw.hidden = true; if (!il || !lo || !navigator.onLine) return;
    try { const rows = await (await fetch(`/api/lot?ilot=${encodeURIComponent(il)}&lots=${encodeURIComponent(lo)}`)).json();
      if (rows.length) { lw.hidden = false; lw.innerHTML = 'Ce lot est déjà attribué : ' + rows.map(r => `<a href="/fiche/${r.id}" target="_blank">${r.nom} ${r.prenoms} (lot ${r.lots})</a>`).join(' ; ') + '. Vous pouvez enregistrer : le cas sera signalé à l\'administrateur.'; } } catch (x) {} };
  ['lots', 'ilot'].forEach(n => document.querySelector(`[name=${n}]`).addEventListener('change', chk));
  const uid = new URLSearchParams(location.search).get('brouillon');   // reprise d'une fiche refusée
  if (uid) { const rec = await req((await store('readonly')).get(uid)); if (rec) { const f = $('pad').closest('form');
    for (const [k, v] of Object.entries(rec)) if (f.elements[k] && f.elements[k].type !== 'file' && v) f.elements[k].value = v;
    if (rec.photo_data) { $('photoPrev').src = rec.photo_data; $('photoPrev').hidden = false; }
    await req((await store('readwrite')).delete(uid)); $('net').hidden = false; $('net').textContent = 'Fiche reprise : corrigez-la, puis enregistrez. Pensez à refaire la signature.'; validateAll(f); } }
};

RULES.date_attribution = v => !v || /^\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*\d{2,4}$/.test(v) ? '' : 'Date d\'attribution : JJ/MM/AAAA.';
/* ---------- Scan : champs douteux en jaune + loupe sur la fiche ---------- */
const _initForm6 = initForm;
initForm = async function () {
  await _initForm6(); const f = $('pad').closest('form');
  (window.INCERTAINS || []).forEach(k => { const el = f.elements[k]; if (el && el.value) { el.classList.add('uncertain'); el.addEventListener('input', () => el.classList.remove('uncertain'), { once: true }); } });
  if ($('loupe')) { const open = () => $('loupeDlg').showModal(); $('loupe').onclick = open; $('scanimg').onclick = open; $('loupeClose').onclick = () => $('loupeDlg').close(); }
};
