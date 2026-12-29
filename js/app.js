// =====================================================================
//  Warp Cash — logique du site. Les réglages sont dans js/config.js.
// =====================================================================
(() => {
"use strict";

const C = window.CONFIG;
const $ = (s, r = document) => r.querySelector(s);
const OWNERS = C.fondateurs.map(f => f.pseudo.toLowerCase());
const TEX = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.1/assets/minecraft/textures/";
const FULL_STOCK = 3456;   // un double coffre plein (54 stacks)
const LOW_STOCK = 64;
const PAGE = document.body.dataset.page || "accueil";
// chemins d'images de config.js (écrits sans « / » au début) : valables sur toutes les pages
const asset = p => (/^(https?:)?\/|^data:/.test(p) ? p : "/" + p);

// anciens liens du site en une seule page (/#shops…) → nouvelles pages
const OLD_ANCHORS = { zones: "/zones/", shops: "/prix/", carte: "/carte/", equipe: "/equipe/", classements: "/classements/", gestion: "/gestion/" };
if (PAGE === "accueil" && OLD_ANCHORS[location.hash.slice(1)]) location.replace(OLD_ANCHORS[location.hash.slice(1)]);

// ---------- Petits utilitaires ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n, d = 0) => Number(n).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const money = n => {
  if (n == null) return "—";
  const a = Math.abs(n);
  // les petits prix gardent leurs décimales (0,0052 $) pour que les comparaisons restent lisibles
  const s = a >= 1000 ? num(n) : a >= 1 || a === 0 ? num(n, 2)
    : Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return s + " " + C.monnaie;
};
const unit = s => s.price / (s.stackAmount || 1);
const int = v => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
const median = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const isOurs = name => OWNERS.includes(String(name).toLowerCase());
const ago = sec => {
  if (sec < 90) return "à l'instant";
  if (sec < 3600) return `il y a ${Math.round(sec / 60)} min`;
  if (sec < 86400) return `il y a ${Math.round(sec / 3600)} h`;
  return `il y a ${Math.round(sec / 86400)} j`;
};
const store = {
  get(k, fallback) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove("show"), 1800);
}
async function copy(text, label) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea"); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand("copy"); } catch { /* rien */ } ta.remove();
  }
  toast(`${label || text} copié !`);
}

// ---------- Icônes d'items (textures Minecraft) ----------
const ICON_OVERRIDE = {
  GRASS_BLOCK: "block/grass_block_side", CACTUS: "block/cactus_side", TIPPED_ARROW: "item/arrow",
  SHULKER_BOX: "item/shulker_shell", POPPY: "block/poppy", WITHER_ROSE: "block/wither_rose",
  CLOCK: "item/clock_00", COMPASS: "item/compass_00", PLAYER_HEAD: "item/player_head",
};
function iconUrls(material) {
  const k = String(material).toLowerCase();
  return [ICON_OVERRIDE[material], "item/" + k, "block/" + k, "block/" + k + "_side", "block/" + k + "_top", "block/" + k + "_front"]
    .filter(Boolean).map(p => TEX + p + ".png");
}
function icon(material, size) {
  const u = iconUrls(material);
  return `<img src="${u[0]}" data-alt="${u.slice(1).join("|")}" alt="" loading="lazy" ${size ? `width="${size}" height="${size}"` : ""}>`;
}
// Si une texture n'existe pas, on essaie la suivante (item → block → …)
document.addEventListener("error", e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || img.dataset.alt === undefined) return;
  const rest = img.dataset.alt.split("|").filter(Boolean);
  if (rest.length) { img.src = rest.shift(); img.dataset.alt = rest.join("|"); }
  else { delete img.dataset.alt; img.src = TEX + "item/barrier.png"; }
}, true);
// ---------- Skins des fondateurs : tête et perso dessinés à partir du PNG du skin ----------
const SKINS = {};   // pseudo en minuscules → { head, body } en data URL
function drawSkin(img) {
  const legacy = img.height === 32, S = 10;
  const src = document.createElement("canvas"); src.width = 64; src.height = 64;
  const sx = src.getContext("2d"); sx.drawImage(img, 0, 0);
  const slim = !legacy && sx.getImageData(54, 20, 1, 1).data[3] === 0;   // bras fins (modèle Alex)
  const aw = slim ? 3 : 4;
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w * S; c.height = h * S; const x = c.getContext("2d"); x.imageSmoothingEnabled = false; return [c, x]; };
  const [b, bx] = canvas(16, 32), [h, hx] = canvas(8, 8);
  // vue de face : (x, y, largeur, hauteur) dans le skin → (x, y) sur le perso
  const P = (x, y, w, ht, dx, dy, mirror) => {
    if (!mirror) { bx.drawImage(src, x, y, w, ht, dx * S, dy * S, w * S, ht * S); return; }
    bx.save(); bx.translate((dx + w) * S, dy * S); bx.scale(-1, 1);
    bx.drawImage(src, x, y, w, ht, 0, 0, w * S, ht * S); bx.restore();
  };
  P(8, 8, 8, 8, 4, 0); P(20, 20, 8, 12, 4, 8);
  P(44, 20, aw, 12, 4 - aw, 8);
  legacy ? P(44, 20, 4, 12, 12, 8, true) : P(36, 52, aw, 12, 12, 8);
  P(4, 20, 4, 12, 4, 20);
  legacy ? P(4, 20, 4, 12, 8, 20, true) : P(20, 52, 4, 12, 8, 20);
  P(40, 8, 8, 8, 4, 0);   // chapeau
  if (!legacy) { P(20, 36, 8, 12, 4, 8); P(44, 36, aw, 12, 4 - aw, 8); P(52, 52, aw, 12, 12, 8); P(4, 36, 4, 12, 4, 20); P(4, 52, 4, 12, 8, 20); }
  hx.drawImage(src, 8, 8, 8, 8, 0, 0, 8 * S, 8 * S);
  hx.drawImage(src, 40, 8, 8, 8, 0, 0, 8 * S, 8 * S);
  return { body: b.toDataURL(), head: h.toDataURL() };
}
// Skin du compte en direct (mc-heads.net), sinon null : le fichier de img/skins/ sert alors de secours.
// mc-heads renvoie le skin par défaut quand il ne trouve pas le compte : on le reconnaît à son empreinte.
const SKIN_DEFAUT = 3477703952;
function empreinte(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) s = (s * 31 + (d[i] >> 3) * 1024 + (d[i + 1] >> 3) * 32 + (d[i + 2] >> 3)) >>> 0;
  return s;
}
const chargeImg = (src, distant) => new Promise(ok => {
  const i = new Image();
  if (distant) i.crossOrigin = "anonymous";
  i.onload = () => ok(i); i.onerror = () => ok(null);
  i.src = src;
});
const skins = {};   // pseudo en minuscules → { direct, secours } : deux promesses d'image (ou null)
function loadSkins() {
  const tranche = Math.floor(Date.now() / 216e5);   // nouvelle adresse toutes les 6 h : pas de vieux skin gardé en cache
  for (const f of C.fondateurs) {
    const k = f.pseudo.toLowerCase();
    let enDirect = false;
    const pose = img => {
      const s = SKINS[k] = drawSkin(img);
      document.querySelectorAll("img[data-head]").forEach(i => { if (i.dataset.head === k) i.src = s.head; });
      document.querySelectorAll("img[data-body]").forEach(i => { if (i.dataset.body === k) i.src = s.body; });
    };
    const secours = f.skin ? chargeImg(asset(f.skin)) : Promise.resolve(null);
    const direct = chargeImg(`https://mc-heads.net/skin/${encodeURIComponent(f.compte || f.pseudo)}?t=${tranche}`, true)
      .then(img => { try { return img && empreinte(img) !== SKIN_DEFAUT ? img : null; } catch { return null; } });
    secours.then(img => { if (img && !enDirect) pose(img); });
    direct.then(img => { if (img) { enDirect = true; pose(img); } });
    skins[k] = { direct, secours };
  }
}
const head = (name, size = 16) => {
  const k = String(name).toLowerCase();
  return `<img src="${SKINS[k]?.head || `https://mc-heads.net/avatar/${encodeURIComponent(name)}/${size}`}" data-head="${esc(k)}" alt="" width="${size}" height="${size}">`;
};
const bodySrc = name => SKINS[name.toLowerCase()]?.body || `https://mc-heads.net/body/${encodeURIComponent(name)}/240`;

// ---------- API (limite serveur : 2 requêtes/s, rafale de 20) ----------
const bucket = { tokens: 14, last: performance.now() };
async function takeToken() {
  for (;;) {
    const now = performance.now();
    bucket.tokens = Math.min(14, bucket.tokens + (now - bucket.last) / 1000 * 1.8);
    bucket.last = now;
    if (bucket.tokens >= 1) { bucket.tokens -= 1; return; }
    await sleep((1 - bucket.tokens) / 1.8 * 1000 + 20);
  }
}
async function api(path, tries = 3) {
  await takeToken();
  const r = await fetch(C.api + path);
  if (r.status === 429 && tries > 0) {
    await sleep((Number(r.headers.get("Retry-After")) || 2) * 1000);
    return api(path, tries - 1);
  }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API ${r.status} sur ${path}`);
  return (await r.json()).data;
}

// ---------- État ----------
const S = {
  all: [],        // tous les shops du serveur, le temps de comparer les prix
  market: [],     // HDV, prix agrégés par item, idem
  base: [],       // nos shops avec leur comparaison de prix (gardés en cache entre les pages)
  ours: [],       // les mêmes, avec catégorie, note et promo (data/items.json)
  players: {},    // profils des fondateurs
  playersLoaded: false,
  items: { categories: ["Divers"], items: {} },   // data/items.json : catégories, notes, promos
  itemsLock: 0,   // après un enregistrement, on garde la version locale le temps que GitHub publie
  refreshed: null,
  view: { mode: "sell", q: "", cat: "", sort: "nom", hideEmpty: false },
  cart: {},       // id du shop → { q: quantité, n: nom, m: material, u: prix unitaire, o: proprio, max: stock }
  staff: false,   // Espace équipe ouvert (jeton GitHub vérifié), en mémoire seulement
};

// Items dont le même MATERIAL cache des variantes très différentes : pas de comparaison de prix
const VARIANTS = new Set(["POTION", "SPLASH_POTION", "LINGERING_POTION", "TIPPED_ARROW", "ENCHANTED_BOOK",
  "PLAYER_HEAD", "FIREWORK_ROCKET", "SUSPICIOUS_STEW", "WRITTEN_BOOK", "FILLED_MAP", "GOAT_HORN", "SHULKER_BOX"]);

function sector(s) {
  let best = null, bestD = Infinity;
  for (const z of C.secteurs) {
    const d = Math.hypot(s.x - z.x, s.z - z.z);
    if (d <= z.rayon && d < bestD) { best = z.nom; bestD = d; }
  }
  return best || "Hors secteur";
}

function compare(s) {
  if (VARIANTS.has(s.material)) return { verdict: "variante" };
  const others = S.all.filter(o => o.material === s.material && o.type === s.type && !isOurs(o.ownerName) && o.price > 0 && o.remainingStock > 0).map(unit);
  const hdv = s.type === "sell" ? S.market.filter(m => m.material === s.material) : [];
  const hdvMin = hdv.length ? Math.min(...hdv.map(m => m.minUnitPrice)) : null;
  const med = median(others), u = unit(s);
  const c = { n: others.length, med, min: others.length ? Math.min(...others) : null, max: others.length ? Math.max(...others) : null, hdvMin, hdvN: hdv.reduce((a, m) => a + m.listings, 0) };
  if (s.type === "sell") {
    const refs = [med, hdvMin].filter(v => v != null);
    if (!refs.length) { c.verdict = "seul"; return c; }
    c.ref = Math.min(...refs);
    // « Moins cher du serveur » : strictement sous TOUS les autres shops et sous l'HDV
    const lowest = Math.min(...[c.min, hdvMin].filter(v => v != null));
    c.verdict = u < lowest ? "moins" : u > Math.max(...refs) * 1.03 ? "plus" : "marche";
  } else {
    if (!others.length) { c.verdict = "seul"; return c; }
    c.ref = med;
    c.verdict = u > c.max * 1.001 ? "mieux" : u < med * 0.97 ? "moins-bien" : "marche";
  }
  return c;
}

function compareTip(s) {
  const c = s.cmp;
  if (c.verdict === "variante") return "Prix non comparable :\nl'effet ou l'enchantement change tout.";
  const lines = [];
  if (c.n) lines.push(`Autres shops : médiane ${money(c.med)} (${c.n} shop${c.n > 1 ? "s" : ""})`, `de ${money(c.min)} à ${money(c.max)}`);
  else lines.push(s.type === "sell" ? "Aucun autre shop ne le vend." : "Aucun autre shop ne le rachète.");
  if (s.type === "sell") lines.push(c.hdvMin != null ? `HDV : dès ${money(c.hdvMin)} (${c.hdvN} annonce${c.hdvN > 1 ? "s" : ""})` : "HDV : aucune annonce.");
  return lines.join("\n");
}

function publicBadge(s) {
  const v = s.cmp.verdict;
  if (s.type === "sell" && v === "moins") return `<span class="badge b-cheap">Moins cher du serveur</span>`;
  if (s.type === "sell" && v === "seul") return `<span class="badge b-only">Exclusif</span>`;
  if (s.type === "buy" && v === "mieux") return `<span class="badge b-best">Meilleur rachat</span>`;
  if (s.type === "buy" && v === "seul") return `<span class="badge b-only">Exclusif</span>`;
  return "";
}
function staffBadge(s) {
  return {
    moins: `<span class="badge b-cheap">Le moins cher</span>`, marche: `<span class="badge b-market">Dans le marché</span>`,
    plus: `<span class="badge b-pricey">Plus cher</span>`, seul: `<span class="badge b-only">Seul vendeur</span>`,
    mieux: `<span class="badge b-best">Meilleur rachat</span>`, "moins-bien": `<span class="badge b-pricey">Rachat plus bas</span>`,
    variante: `<span class="badge b-market">Non comparable</span>`,
  }[s.cmp.verdict] || "";
}

// ---------- Nettoyage des données reçues ----------
// L'API est un service tiers : on ne garde que les champs utiles, avec le bon type,
// pour qu'aucune valeur inattendue ne puisse injecter du HTML dans la page.
const MATERIAL_RE = /^[A-Z0-9_]{1,64}$/;
const cleanMaterial = m => (MATERIAL_RE.test(m) ? m : "BARRIER");
const cleanShop = s => ({
  id: String(s?.id ?? ""),
  name: String(s?.name ?? "?"),
  ownerName: String(s?.ownerName ?? ""),
  material: cleanMaterial(s?.material),
  type: s?.type === "buy" ? "buy" : "sell",
  price: Math.max(0, Number(s?.price) || 0),
  stackAmount: Math.max(1, int(s?.stackAmount)),
  remainingStock: Math.max(0, int(s?.remainingStock)),
  world: String(s?.world ?? ""),
  x: int(s?.x), y: int(s?.y), z: int(s?.z),
});
const cleanEntry = e => ({ position: Math.max(0, int(e?.position)), playerName: String(e?.playerName ?? ""), formattedScore: String(e?.formattedScore ?? "") });
const txt = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
function cleanItems(d) {
  const categories = [...new Set((Array.isArray(d?.categories) ? d.categories : []).map(c => txt(c, 40)).filter(Boolean))];
  if (!categories.includes("Divers")) categories.push("Divers");
  const items = {};
  for (const [m, v] of Object.entries(d?.items && typeof d.items === "object" ? d.items : {})) {
    if (!MATERIAL_RE.test(m)) continue;
    const e = {}, cat = txt(v?.categorie, 40), note = txt(v?.note, 80), promo = txt(v?.promo, 20);
    if (cat) e.categorie = categories.includes(cat) ? cat : "Divers";
    if (note) e.note = note;
    if (promo) e.promo = promo;
    if (Object.keys(e).length) items[m] = e;
  }
  return { categories, items };
}

// ---------- Chargement des données ----------
async function loadShops() {
  const first = await api("/module/shop/shops?limit=500&offset=0");
  const total = Math.min(int(first.stats?.shops), 20000);
  const pages = [Promise.resolve(first.shops)];
  for (let o = 500; o < total; o += 500) pages.push(api(`/module/shop/shops?limit=500&offset=${o}`).then(d => d.shops));
  S.all = (await Promise.all(pages)).flat().filter(Boolean).map(cleanShop);
  S.refreshed = first.stats?.lastRefresh ?? null;
}
async function loadMarket() {
  const out = [];
  for (let o = 0; o < 5000; o += 250) {
    const d = await api(`/module/hdv/market?limit=250&offset=${o}`);
    const page = Array.isArray(d?.market) ? d.market : [];
    out.push(...page.map(m => ({ material: cleanMaterial(m?.material), listings: Math.max(0, int(m?.listings)), minUnitPrice: Math.max(0, Number(m?.minUnitPrice) || 0) })));
    if (page.length < 250) break;
  }
  S.market = out;
}
async function loadPlayers() {
  const res = await Promise.all(C.fondateurs.map(f => api(`/module/playerinfo/players/${encodeURIComponent(f.pseudo)}`).catch(() => null)));
  C.fondateurs.forEach((f, i) => { S.players[f.pseudo] = res[i]; });
}

async function loadItems() {
  if (Date.now() < S.itemsLock) return;
  const r = await fetch(`/data/items.json?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`items.json ${r.status}`);
  S.items = cleanItems(await r.json());
}

function computeBase() {
  S.base = S.all.filter(s => isOurs(s.ownerName)).map(s => {
    const o = { ...s, sector: sector(s) };
    o.cmp = compare(o);
    return o;
  });
  S.all = []; S.market = [];   // plus besoin une fois les comparaisons faites
}
function enrich() {
  S.ours = S.base.map(s => {
    const extra = S.items.items[s.material] || {};
    return { ...s, cat: extra.categorie || "Divers", note: extra.note || "", promo: extra.promo || "" };
  });
}

// ---------- Cache entre les pages (3 min) : changer de page ne relance pas tout le chargement ----------
const CACHE_MS = 180e3;
function cacheGet(k) {
  try { const v = JSON.parse(sessionStorage.getItem("wc_" + k)); return v && Date.now() - v.t < CACHE_MS ? v.d : null; }
  catch { return null; }
}
function cacheSet(k, d) { try { sessionStorage.setItem("wc_" + k, JSON.stringify({ t: Date.now(), d })); } catch { /* stockage plein ou indisponible */ } }
const VERDICTS = new Set(["moins", "plus", "marche", "seul", "mieux", "moins-bien", "variante"]);
const numOrNull = v => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const cleanCmp = c => ({
  verdict: VERDICTS.has(c?.verdict) ? c.verdict : "variante", n: int(c?.n), hdvN: int(c?.hdvN),
  med: numOrNull(c?.med), min: numOrNull(c?.min), max: numOrNull(c?.max), hdvMin: numOrNull(c?.hdvMin), ref: numOrNull(c?.ref),
});

// Ce que chaque page doit charger depuis l'API
const NEEDS = { accueil: ["shops", "players"], prix: ["shops"], carte: ["shops"], equipe: ["players"], gestion: ["shops", "players"] };
async function loadShopData(useCache) {
  const c = useCache && cacheGet("shops");
  if (c) {
    S.base = (Array.isArray(c.base) ? c.base : []).map(s => ({ ...cleanShop(s), sector: txt(s?.sector, 40) || "Hors secteur", cmp: cleanCmp(s?.cmp) }));
    S.refreshed = c.refreshed ?? null;
    return;
  }
  await Promise.all([loadShops(), loadMarket().catch(() => { S.market = []; })]);
  computeBase();
  cacheSet("shops", { base: S.base, refreshed: S.refreshed });
}
async function loadPlayerData(useCache) {
  const c = useCache && cacheGet("players");
  if (c && typeof c === "object") S.players = c;
  else { await loadPlayers(); cacheSet("players", S.players); }
  S.playersLoaded = true;
}

async function loadAll(first) {
  const need = NEEDS[PAGE] || [];
  try {
    await Promise.all([
      loadItems().catch(console.error),
      need.includes("shops") ? loadShopData(first) : null,
      need.includes("players") ? loadPlayerData(first) : null,
    ]);
    enrich();
    renderAll();
  } catch (err) {
    console.error(err);
    if (!first) return;
    const box = $("#shopList") || $("#deals") || $("#team") || $("#dash");
    if (!box) return;
    box.innerHTML = `<div class="empty panel">Impossible de joindre l'API VikingCraft pour l'instant.<br><br><button class="btn" id="retry" type="button">Réessayer</button></div>`;
    $("#retry").addEventListener("click", () => { box.innerHTML = `<p class="loading">Chargement…</p>`; loadAll(true); });
  }
}

function renderAll() {
  if ($("#stShops")) renderHeroStats();
  if ($("#shopList")) { renderFilters(); renderShops(); }
  if ($("#deals")) renderDeals();
  if ($("#team")) renderTeam();
  if ($("#teamPeek")) renderTeamPeek();
  if ($("#coords")) renderCoords();
  renderCart();
  if (PAGE === "gestion" && staffUnlocked()) { renderDash(); if (!E.dirty) renderEditor(); }
  // la maquette 3D de l'accueil (js/accueil.js) lit les shops ici
  WC.shops = S.ours;
  document.dispatchEvent(new CustomEvent("wc:shops", { detail: S.ours }));
  const up = $("#shopsUpdated");
  if (up && S.base.length) {
    const t = S.refreshed ? new Date(S.refreshed) : new Date();
    up.textContent = `Mis à jour à ${t.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.`;
  }
}

// ---------- Accueil ----------
function renderWarps() {
  if (!$("#warps")) return;
  $("#warps").innerHTML = C.warps.map(w =>
    `<button class="warp" type="button" data-copy="${esc(w.commande)}" title="Copier ${esc(w.commande)}"><b>${esc(w.commande)}</b><small>${esc(w.texte)} · clique pour copier</small></button>`).join("");
}
function renderHeroStats() {
  const sells = S.ours.filter(s => s.type === "sell");
  $("#stShops").textContent = num(S.ours.filter(s => s.remainingStock > 0).length);
  $("#stStock").textContent = num(sells.reduce((a, s) => a + s.remainingStock, 0));
  const online = C.fondateurs.filter(f => S.players[f.pseudo]?.seen?.online).length;
  $("#stOnline").textContent = S.playersLoaded ? `${online} / ${C.fondateurs.length}` : "…";
  $("#stCheap").textContent = num(sells.filter(s => s.cmp.verdict === "moins" && s.remainingStock > 0).length);
}

// ---------- Zones ----------
function renderZones() {
  const grid = $("#zonesGrid");
  if (!grid) return;
  const limit = int(grid.dataset.limit) || C.zones.length;
  grid.innerHTML = C.zones.slice(0, limit).map((z, i) => `
    <figure class="zone panel" tabindex="0" data-zone="${i}">
      <img src="${esc(asset(z.image))}" alt="${esc(z.titre)}" loading="lazy">
      <figcaption><h3>${esc(z.titre)}</h3><p>${esc(z.texte)}</p></figcaption>
    </figure>`).join("");
}
function openZone(i) {
  const z = C.zones[i], dlg = $("#lightbox");
  $("#lbImg").src = asset(z.image); $("#lbImg").alt = z.titre;
  $("#lbCap").textContent = `${z.titre} — ${z.texte}`;
  dlg.showModal();
}

// ---------- Liste des prix : grille de cartes rangée par catégorie ----------
// Ordre d'affichage : celui choisi dans l'Espace équipe, puis les catégories inconnues, « Divers » en dernier
function catOrder(cats) {
  const ref = S.items.categories;
  const rank = c => (c === "Divers" && ref.indexOf(c) === ref.length - 1 ? 1e6 : ref.includes(c) ? ref.indexOf(c) : 1e5);
  return [...cats].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "fr"));
}
function visibleShops(withCat) {
  const v = S.view, q = v.q.trim().toLowerCase();
  return S.ours.filter(s => s.type === v.mode
    && (!withCat || !v.cat || s.cat === v.cat)
    && (!v.hideEmpty || s.remainingStock > 0)
    && (!q || s.name.toLowerCase().includes(q) || s.material.toLowerCase().includes(q) || s.cat.toLowerCase().includes(q)));
}
function renderFilters() {
  const list = visibleShops(false);
  const count = c => list.filter(s => s.cat === c).length;
  const cats = catOrder(new Set(S.ours.filter(s => s.type === S.view.mode).map(s => s.cat)));
  if (S.view.cat && !cats.includes(S.view.cat)) S.view.cat = "";
  const chip = (c, label, n) => `<button class="chip${S.view.cat === c ? " on" : ""}" type="button" data-cat="${esc(c)}"${n ? "" : " disabled"}>${esc(label)} <small>${n}</small></button>`;
  $("#cats").innerHTML = chip("", "Tout", list.length) + cats.map(c => chip(c, c, count(c))).join("");
  $("#nSell").textContent = `(${S.ours.filter(s => s.type === "sell").length})`;
  $("#nBuy").textContent = `(${S.ours.filter(s => s.type === "buy").length})`;
}

// Ligne de comparaison des cartes publiques : affichée seulement quand elle est à notre
// avantage (choix de l'équipe). Si c'est moins cher ou pareil ailleurs, rien n'est affiché.
// L'Espace équipe garde toutes les comparaisons.
function cmpLine(s) {
  const c = s.cmp, u = unit(s);
  if (c.verdict === "variante") return null;
  if (s.type === "sell") {
    const lows = [c.min, c.hdvMin].filter(v => v != null);
    if (!lows.length) return { cls: "good", txt: "Personne d'autre n'en vend" };
    const low = Math.min(...lows);
    return u < low ? { cls: "good", txt: `Ailleurs dès ${money(low)}` } : null;
  }
  if (!c.n) return { cls: "good", txt: "Personne d'autre ne le rachète" };
  return u > c.max ? { cls: "good", txt: `Ailleurs jusqu'à ${money(c.max)}` } : null;
}

const addTitre = (nom, dedans) => `aria-label="${dedans ? "Retirer" : "Ajouter"} ${esc(nom)} ${dedans ? "du" : "au"} panier" title="${dedans ? "Dans le panier (cliquer pour retirer)" : "Ajouter au panier"}"`;
function shopCard(s) {
  const sell = s.type === "sell", out = s.remainingStock <= 0, u = unit(s);
  const pct = Math.min(100, s.remainingStock / Math.max(FULL_STOCK, s.remainingStock) * 100);
  const barCls = out ? "zero" : s.remainingStock <= LOW_STOCK ? "low" : "";
  const stockTxt = sell
    ? (out ? `<span class="badge b-out">Rupture</span>` : `${num(s.remainingStock)} en stock`)
    : (out ? `<span class="badge b-out">Complet</span>` : `Encore ${num(s.remainingStock)}`);
  const cmp = cmpLine(s), inCart = S.cart[s.id];
  return `
  <article class="card panel${out ? " out" : ""}" data-id="${esc(s.id)}">
    <div class="card-top">
      <span class="slot">${icon(s.material)}</span>
      <div class="card-badges">${s.promo ? `<span class="badge b-promo">${esc(s.promo)}</span>` : ""}${publicBadge(s)}</div>
    </div>
    <h4 class="card-name">${esc(s.name)}</h4>
    ${s.note ? `<p class="card-note">${esc(s.note)}</p>` : ""}
    <div class="card-price"><b>${money(u)}</b><small>/ unité</small></div>
    <div class="card-stack">x64 : <b>${money(u * 64)}</b></div>
    ${cmp ? `<div class="card-cmp tip ${cmp.cls}" tabindex="0" data-tip="${esc(compareTip(s))}">${esc(cmp.txt)}</div>` : ""}
    <div class="card-foot">
      <div class="card-stock">${stockTxt}<div class="bar ${barCls}"><i style="width:${pct}%"></i></div></div>
      ${sell ? `<button class="add${inCart ? " in" : ""}" type="button" data-add="${esc(s.id)}" data-nom="${esc(s.name)}" ${out ? "disabled" : ""} ${addTitre(s.name, !!inCart)}><span class="add-txt">Ajouter au panier</span><svg class="add-ok" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15.5" pathLength="1"/><path d="m13.2 20.6 4.7 4.7 9.2-10" pathLength="1"/></svg></button>` : ""}
    </div>
  </article>`;
}

function renderShops() {
  const v = S.view;
  const sorters = {
    nom: (a, b) => a.name.localeCompare(b.name, "fr") || unit(a) - unit(b),
    prix: (a, b) => unit(a) - unit(b),
    "prix-desc": (a, b) => unit(b) - unit(a),
    stock: (a, b) => b.remainingStock - a.remainingStock,
  };
  const list = visibleShops(true).sort(sorters[v.sort]);
  $("#modeHint").textContent = v.mode === "sell"
    ? "Ce que tu peux acheter sur nos shops. Survole « Ailleurs dès » (quand il apparaît) pour le détail des autres shops et de l'HDV."
    : "Ce qu'on te rachète : viens vendre tes items sur ces shops.";
  const html = !list.length ? `<p class="empty panel">Aucun shop ne correspond.</p>` : catOrder(new Set(list.map(s => s.cat))).map(c => {
    const g = list.filter(s => s.cat === c);
    // ruptures en fin de groupe
    const sorted = [...g.filter(s => s.remainingStock > 0), ...g.filter(s => s.remainingStock <= 0)];
    return `<section class="cat-group"><h3 class="cat-title" data-id="cat:${esc(c)}">${esc(c)} <small>${g.length}</small></h3>
      <div class="cards">${sorted.map(shopCard).join("")}</div></section>`;
  }).join("");
  glisseListe($("#shopList"), html);
}

// Remplace la liste en faisant glisser les cartes restantes vers leur nouvelle place ;
// les nouvelles arrivent en fondu, les autres s'effacent. Une carte identique est réutilisée
// telle quelle (son image ne clignote pas).
const calme = matchMedia("(prefers-reduced-motion: reduce)");
function glisseListe(box, html) {
  box.querySelectorAll(".fantome").forEach(f => f.remove());
  const avant = new Map(), origine = box.getBoundingClientRect();
  const visible = r => r.bottom > -100 && r.top < innerHeight + 100;
  for (const el of box.querySelectorAll("[data-id]")) avant.set(el.dataset.id, { el, r: el.getBoundingClientRect() });
  box.innerHTML = html;
  for (const el of [...box.querySelectorAll("[data-id]")]) {
    const src = el.outerHTML, a = avant.get(el.dataset.id);
    if (a?.el._src === src) { a.el.getAnimations().forEach(x => x.cancel()); el.replaceWith(a.el); }
    else el._src = src;
  }
  if (!avant.size || calme.matches) return;
  const bouge = [];
  for (const el of box.querySelectorAll("[data-id]")) {
    const a = avant.get(el.dataset.id), r = el.getBoundingClientRect();
    avant.delete(el.dataset.id);
    const dx = a ? a.r.left - r.left : 0, dy = a ? a.r.top - r.top : 0;
    if (!visible(r) && !(a && visible(a.r))) continue;
    if (a && !dx && !dy) continue;
    // un trajet plus long que l'écran se lirait comme un éclair : simple fondu
    bouge.push([el, a && Math.hypot(dx, dy) < innerHeight ? [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }]
      : [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }]]);
  }
  for (const { el, r } of avant.values()) {
    if (!visible(r)) continue;
    el.getAnimations().forEach(x => x.cancel());
    el.classList.add("fantome"); el.inert = true;
    delete el.dataset.id;
    Object.assign(el.style, { left: `${r.left - origine.left}px`, top: `${r.top - origine.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    box.append(el);
    el.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.96)" }], { duration: 150, easing: "ease-in", fill: "forwards" }).finished.then(() => el.remove(), () => {});
  }
  for (const [el, pas] of bouge) el.animate(pas, { duration: 250, easing: "cubic-bezier(.2, .7, .2, 1)" });
}
function refreshList() { renderFilters(); renderShops(); }

// ---------- Aperçus de l'accueil ----------
function renderDeals() {
  const sells = S.ours.filter(s => s.type === "sell" && s.remainingStock > 0);
  const score = s => (s.cmp.verdict === "seul" ? 0.5 : s.cmp.ref ? unit(s) / s.cmp.ref : 1);   // plus c'est bas, meilleure est l'affaire
  let list = sells.filter(s => s.cmp.verdict === "moins" || s.cmp.verdict === "seul").sort((a, b) => score(a) - score(b));
  if (list.length < 4) list = [...list, ...sells.filter(s => !list.includes(s)).sort((a, b) => b.remainingStock - a.remainingStock)];
  $("#deals").innerHTML = list.length ? list.slice(0, 4).map(shopCard).join("") : `<p class="empty panel">Aucun shop en stock pour l'instant.</p>`;
}
function renderTeamPeek() {
  $("#teamPeek").innerHTML = C.fondateurs.map(f => {
    const p = S.players[f.pseudo], online = !!p?.seen?.online;
    return `
    <div class="peek-member panel">
      ${head(f.pseudo, 48)}
      <div class="peek-who"><b>${esc(f.pseudo)}</b>
        <div class="online"><span class="dot${online ? " on" : ""}"></span>${p ? (online ? "En ligne" : `Vu ${ago(p.seen?.lastSeenSecondsAgo ?? 0)}`) : "Profil introuvable"}</div>
      </div>
    </div>`;
  }).join("");
}
// Le panier a changé : seuls les boutons changent d'état (la page n'est pas redessinée,
// l'animation se joue et le bouton garde le focus)
function refreshCards() {
  for (const b of document.querySelectorAll("[data-add]")) {
    const dedans = !!S.cart[b.dataset.add];
    if (b.classList.contains("in") === dedans) continue;
    b.classList.toggle("in", dedans);
    b.setAttribute("aria-label", `${dedans ? "Retirer" : "Ajouter"} ${b.dataset.nom} ${dedans ? "du" : "au"} panier`);
    b.title = dedans ? "Dans le panier (cliquer pour retirer)" : "Ajouter au panier";
  }
}

// L'icône de l'objet vole de sa carte au bouton du panier, puis le compteur rebondit
function voleAuPanier(bouton) {
  const img = bouton?.closest(".card")?.querySelector(".slot img"), but = $("#cartBtn img"), n = $("#cartCount");
  if (calme.matches || !img || !but) return;
  const a = img.getBoundingClientRect(), b = but.getBoundingClientRect();
  const o = img.cloneNode();
  o.className = "vol-objet"; o.removeAttribute("loading"); o.setAttribute("aria-hidden", "true");
  Object.assign(o.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(o);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
  const haut = Math.min(0, dy) * .75 - 40;   // la trajectoire monte d'abord, puis file vers le panier
  o.animate([
    { transform: "none", opacity: 1 },
    { transform: `translate(${dx * .4}px, ${haut}px) scale(1.15)`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px, ${dy}px) scale(.35)`, opacity: .6 },
  ], { duration: 620, easing: "cubic-bezier(.45, .05, .4, 1)" }).finished.catch(() => {}).then(() => {
    o.remove();
    n.animate([{ transform: "scale(1)" }, { transform: "scale(1.45)" }, { transform: "scale(.92)" }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" });
  });
}

// ---------- Panier ----------
function saveCart() { store.set("wc_cart", S.cart); }
// Chaque ligne garde un instantané (nom, prix…) pour s'afficher aussi sur les pages sans liste des prix
function loadCart() {
  const out = {};
  for (const [id, v] of Object.entries(store.get("wc_cart", {}) || {})) {
    if (typeof v === "number") { if (v > 0) out[String(id)] = { q: int(v) }; continue; }   // ancien format
    if (!v || typeof v !== "object" || !(int(v.q) > 0)) continue;
    out[String(id)] = { q: int(v.q), n: txt(v.n, 64), m: cleanMaterial(v.m), u: Math.max(0, Number(v.u) || 0), o: txt(v.o, 32), max: Math.max(1, int(v.max)) };
  }
  return out;
}
const snap = (s, q) => ({ q, n: s.name, m: s.material, u: unit(s), o: s.ownerName, max: Math.max(1, s.remainingStock) });
function addToCart(id, bouton) {
  const s = S.ours.find(x => x.id === id); if (!s) return;
  if (S.cart[id]) { delete S.cart[id]; toast(`${s.name} retiré du panier`); }
  else { S.cart[id] = snap(s, Math.min(64 * (s.stackAmount || 1), s.remainingStock)); toast(`${s.name} ajouté au panier`); voleAuPanier(bouton); }
  saveCart(); renderCart(); refreshCards();
}
// Avec des données fraîches : prix et stocks à jour, shops disparus oubliés
function syncCart() {
  if (!S.base.length) return;
  for (const [id, l] of Object.entries(S.cart)) {
    const s = S.ours.find(x => x.id === id);
    if (s) S.cart[id] = snap(s, Math.min(l.q, Math.max(1, s.remainingStock)));
    else delete S.cart[id];
  }
  saveCart();
}
const cartLines = () => Object.entries(S.cart).filter(([, l]) => l.n).map(([id, l]) => ({ id, ...l }));
function renderCart() {
  syncCart();
  const lines = cartLines();
  $("#cartCount").textContent = lines.length;
  $("#cartItems").innerHTML = lines.length ? lines.map(l => `
    <div class="cart-line">
      <span class="slot">${icon(l.m)}</span>
      <div class="nm">${esc(l.n)}<small>${money(l.u)} l'unité · ${esc(l.o)}</small></div>
      <input type="number" min="1" max="${l.max}" value="${int(l.q)}" data-qty="${esc(l.id)}" aria-label="Quantité de ${esc(l.n)}">
      <button class="cart-del" type="button" data-del="${esc(l.id)}" aria-label="Retirer ${esc(l.n)} du panier" title="Retirer">✕</button>
    </div>`).join("") : `<p class="hint">Ton panier est vide. Ajoute des items depuis <a href="/prix/">la liste des prix</a>.</p>`;
  $("#cartTotal").textContent = money(lines.reduce((a, l) => a + l.u * l.q, 0));
}
function cartText() {
  const lines = cartLines();
  const total = lines.reduce((a, l) => a + l.u * l.q, 0);
  return [`Commande Warp Cash :`, ...lines.map(l => `- ${num(l.q)} × ${l.n} (${money(l.u)}) = ${money(l.u * l.q)}`), `Total : ${money(total)}`].join("\n");
}

// ---------- Coordonnées des shops, rangées par secteur ----------
// (L'ancienne carte utilisait les tuiles de VkAnalyzer, qui bloque désormais les autres sites.)
function renderCoords() {
  const box = $("#coords");
  if (!S.ours.length) return;
  const groups = new Map();
  for (const s of S.ours) {
    const k = s.world && s.world !== "world" ? `Autre monde (${s.world})` : s.sector;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  // secteurs dans l'ordre de config.js, puis « Hors secteur » et les autres mondes
  const order = C.secteurs.map(z => z.nom);
  const rank = k => (order.includes(k) ? order.indexOf(k) : order.length + (k === "Hors secteur" ? 0 : 1));
  const keys = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "fr"));
  box.innerHTML = keys.map(k => {
    const list = groups.get(k).sort((a, b) => a.name.localeCompare(b.name, "fr") || a.type.localeCompare(b.type));
    const z = C.secteurs.find(x => x.nom === k);
    return `
    <section class="coord-group panel">
      <header class="coord-head">
        <h2>${esc(k)}</h2>
        <span class="muted">${list.length} shop${list.length > 1 ? "s" : ""}${z ? ` · centre <span class="coord" data-copy="${z.x} ~ ${z.z}" title="Copier">X ${z.x} · Z ${z.z}</span>` : ""}</span>
      </header>
      <div class="table-wrap"><table class="table">
        <tr><th>Item</th><th>Coordonnées <small>(X Y Z)</small></th><th>Type</th><th class="num">Prix / unité</th><th class="num">Stock</th><th>Shop de</th></tr>
        ${list.map(s => {
          const out = s.remainingStock <= 0;
          return `<tr${out ? ' class="row-out"' : ""}>
          <td>${icon(s.material, 20)}${esc(s.name)}</td>
          <td><span class="coord" data-copy="${s.x} ${s.y} ${s.z}" title="Copier">${s.x} ${s.y} ${s.z}</span></td>
          <td>${s.type === "sell" ? "Vente" : "Rachat"}</td>
          <td class="num">${money(unit(s))}</td>
          <td class="num">${out ? `<span class="badge b-out">${s.type === "sell" ? "Rupture" : "Complet"}</span>` : num(s.remainingStock)}</td>
          <td>${esc(s.ownerName)}</td>
        </tr>`;
        }).join("")}
      </table></div>
    </section>`;
  }).join("");
}

// ---------- Équipe ----------
function renderTeam() {
  $("#team").innerHTML = C.fondateurs.map(f => {
    const p = S.players[f.pseudo];
    const online = !!p?.seen?.online;
    const hours = p?.playtime ? Math.round(p.playtime.recordedSeconds / 3600) : null;
    return `
    <article class="member panel">
      <img class="skin" src="${bodySrc(f.pseudo)}" data-body="${esc(f.pseudo.toLowerCase())}" alt="Skin de ${esc(f.pseudo)}">
      <div>
        <h3>${esc(f.pseudo)}</h3>
        <span class="badge b-promo role">${esc(f.role)}</span>
        <div class="online"><span class="dot${online ? " on" : ""}"></span>${p ? (online ? "En ligne en ce moment" : `Hors ligne · vu ${ago(p.seen?.lastSeenSecondsAgo ?? 0)}`) : "Profil introuvable"}</div>
        ${p ? `<dl class="kv">
          <dt>Grade</dt><dd>Niveau ${num(p.serverlevel ?? 0)}</dd>
          <dt>Temps de jeu</dt><dd>${hours != null ? num(hours) + " h" : "—"}</dd>
          <dt>Argent</dt><dd>${money(p.money)}</dd>
          <dt>Recommandations</dt><dd>${esc(p.recommandation ?? "—")}</dd>
        </dl>` : ""}
      </div>
    </article>`;
  }).join("");
  $("#contact").innerHTML = `
    <h3>Nous contacter</h3>
    <p><b>Sur Discord</b>, ajoute l'un de nous en ami et envoie-nous un message (on ne répond pas en jeu) :</p>
    <div class="discord-list" data-discord></div>
    ${/^https:\/\//.test(C.discord) ? `<p><a class="btn btn-sm" href="${esc(C.discord)}" target="_blank" rel="noopener">Rejoindre le serveur Discord</a></p>` : ""}
    ${MAIL ? `<p><b>Par mail :</b> <a data-mail href="#"></a></p>` : ""}`;
  renderMail();
  renderDiscord();
}

// ---------- Pseudos Discord (boutons « copier », sans dire qui est qui) ----------
const DISCORD = (C.discordPseudos || []).map(String).filter(p => /^[\w.]{2,32}$/.test(p));
function renderDiscord() {
  document.querySelectorAll("[data-discord]").forEach(el => {
    el.innerHTML = DISCORD.length
      ? DISCORD.map(p => `<button class="cmdline" type="button" data-copy="${esc(p)}" title="Copier le pseudo Discord"><span>${esc(p)}</span><small>copier</small></button>`).join("")
      : "Discord bientôt disponible.";
  });
}

// ---------- Adresse mail (écrite ici pour ne pas être dans le HTML brut) ----------
const MAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(C.email || "") ? C.email : "";
function renderMail() {
  document.querySelectorAll("[data-mail]").forEach(a => {
    if (!MAIL) { a.replaceWith(document.createTextNode("en jeu uniquement pour l'instant")); return; }
    a.href = "mailto:" + MAIL;
    a.textContent = MAIL;
  });
}

// ---------- Classements ----------
const BOARD_INFO = {
  slimeeco_balance_value: ["Fortune", "item/gold_ingot"],
  level: ["Niveau", "item/experience_bottle"],
  statistic_hours_played: ["Heures de jeu", "item/clock_00"],
  slimedata_player_shopcouronnes: ["Couronnes", "item/gold_nugget"],
  slimebp_palier: ["Passe de combat", "item/map"],
  slimedata_player_recommandation: ["Recommandations", "item/emerald"],
  quests_completed: ["Quêtes terminées", "item/writable_book"],
  statistic_mob_kills: ["Mobs tués", "item/iron_sword"],
  statistic_player_kills: ["Joueurs tués", "item/diamond_sword"],
  statistic_fish_caught: ["Poissons pêchés", "item/cod"],
  statistic_hours_since_death: ["Heures sans mourir", "item/totem_of_undying"],
  statistic_kill_entity_ender_dragon: ["Ender Dragons tués", "item/dragon_breath"],
  skill_power: ["Puissance", "item/blaze_powder"],
  skill_donjon: ["Compétence donjon", "item/trial_key"],
  slimedata_player_donjonskills: ["Points de donjon", "item/ominous_trial_key"],
  slimedata_player_eventkill: ["Kills en event", "item/bow"],
  slimedata_player_slimeevents_chatgames_wins: ["Jeux du chat gagnés", "item/name_tag"],
  slimejobs_collection_levels_total: ["Collections (total)", "item/book"],
  slimejobs_collection_levels_farming: ["Collection fermier", "item/wheat"],
  slimejobs_collection_levels_mining: ["Collection mineur", "item/iron_pickaxe"],
  slimejobs_collection_levels_fighting: ["Collection combat", "item/stone_sword"],
  slimejobs_collection_levels_fishing: ["Collection pêche", "item/fishing_rod"],
  slimejobs_collection_levels_foraging: ["Collection bûcheron", "item/iron_axe"],
  slimejobs_collection_levels_enchanting: ["Collection enchanteur", "item/lapis_lazuli"],
  slimejobs_collection_levels_dungeon: ["Collection donjon", "item/trial_key"],
};
const GAME_NAMES = { combo: "Combo", deacoudre: "Dé à coudre", duel: "Duel", spleef: "Spleef", sumo: "Sumo", tnttag: "TNT Tag" };
const HOUSE_NAMES = { armurier: "Armurier", bucheron: "Bûcheron", chasseur: "Chasseur", enchanteur: "Enchanteur", fermier: "Fermier", mineur: "Mineur", pecheur: "Pêcheur" };
// l'outil du métier de chaque maison
const HOUSE_ICONS = {
  armurier: "item/iron_chestplate", bucheron: "item/iron_axe", chasseur: "item/bow", enchanteur: "item/enchanted_book",
  fermier: "item/wheat", mineur: "item/iron_pickaxe", pecheur: "item/fishing_rod",
};
const EVENT_NAMES = { noel: "Noël", halloween: "Halloween", paques: "Pâques", ete: "Été", christmas: "Noël" };
// « noel-2026 » → « Noël 2026 »
const eventName = s => String(s).split(/[-_]/).map(p => EVENT_NAMES[p] || (/^\d+$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ");
function boardInfo(id, apiName) {
  if (BOARD_INFO[id]) return BOARD_INFO[id];
  let m = id.match(/slimegames_(\w+?)_wins$/); if (m) return [`Victoires ${GAME_NAMES[m[1]] || m[1]}`, "item/golden_sword"];
  m = id.match(/house_(\w+?)_participations$/); if (m) return [`Maison ${HOUSE_NAMES[m[1]] || m[1]}`, HOUSE_ICONS[m[1]] || "item/oak_door"];
  m = id.match(/cosmeticdust_(\w+)$/); if (m) return [`Poussière ${m[1] === "christmas" ? "de Noël" : m[1] === "halloween" ? "d'Halloween" : m[1]}`, "item/glowstone_dust"];
  m = id.match(/^slimebp_palier_(.+)$/); if (m) return [`Passe de combat · ${eventName(m[1])}`, "item/map"];
  m = id.match(/^slimetycoon_(.+)_delivered$/); if (m) return [`Tycoon ${eventName(m[1])} · livraisons`, "item/chest_minecart"];
  m = id.match(/^slimetycoon_(.+)_level$/); if (m) return [`Tycoon ${eventName(m[1])} · niveau`, "item/experience_bottle"];
  if (/afktickets$/.test(id)) return ["Tickets AFK", "item/paper"];
  return [apiName, "item/paper"];
}
// rubriques de la page, dans l'ordre d'affichage
const BOARD_CATS = [
  ["eco", "Économie"], ["jeux", "Mini-jeux"], ["event", "Événements"], ["maison", "Maisons"],
  ["collection", "Collections"], ["aventure", "Aventure"], ["autre", "Autres"],
];
function boardCat(id) {
  if (/balance|shopcouronnes|afktickets/.test(id)) return "eco";
  if (/slimegames_|chatgames|eventkill/.test(id)) return "jeux";
  if (/^slimebp_|^slimetycoon_|cosmeticdust/.test(id)) return "event";
  if (/house_/.test(id)) return "maison";
  if (/collection_levels|donjonskills|^skill_/.test(id)) return "collection";
  if (/^level$|^statistic_|quests|recommandation/.test(id)) return "aventure";
  return "autre";
}

// LB : liste des classements, leurs entrées (top 100), le classement affiché
const LB = { list: [], entries: new Map(), sel: null, cat: null, q: "", complet: false };
const monPseudo = () => { try { return (localStorage.getItem("wc_pseudo") || "").toLowerCase(); } catch { return ""; } };
let lbStarted = false;
async function loadBoards() {
  if (lbStarted) return; lbStarted = true;
  bindBoards();
  const cached = store.get("wc_boards2", null);
  if (cached && Array.isArray(cached.list) && Date.now() - cached.t < 3600e3) {
    LB.list = cached.list.map(b => ({ id: String(b.id), name: String(b.name) }));
    for (const [id, rows] of Object.entries(cached.entries || {}))
      LB.entries.set(id, rows.map(([position, playerName, formattedScore]) => cleanEntry({ position, playerName, formattedScore })));
    LB.complet = true;
    renderBoards();
    return;
  }
  const prog = $("#lbProgress"); prog.hidden = false;
  try {
    const list = [...((await api("/module/leaderboard/boards?limit=100"))?.boards || [])].map(b => ({ id: String(b.id), name: String(b.name) }));
    const prio = id => (BOARD_INFO[id] ? Object.keys(BOARD_INFO).indexOf(id) : 100);
    list.sort((a, b) => prio(a.id) - prio(b.id));
    LB.list = list;
    renderBoards();
    let done = 0;
    await Promise.all(list.map(async b => {
      const d = await api(`/module/leaderboard/boards/${encodeURIComponent(b.id)}/entries?limit=100`).catch(() => null);
      LB.entries.set(b.id, (Array.isArray(d?.entries) ? d.entries : []).map(cleanEntry).sort((x, y) => x.position - y.position));
      done++;
      $("#lbBar").style.width = `${done / list.length * 100}%`;
      $("#lbText").textContent = `Lecture des classements… ${done} / ${list.length}`;
      if (b.id === LB.sel || done % 10 === 0) renderBoards();
    }));
    LB.list = list.filter(b => LB.entries.get(b.id)?.length);   // on retire les classements vides
    LB.complet = true;
    const compact = {};
    for (const [id, rows] of LB.entries) if (rows.length) compact[id] = rows.map(e => [e.position, e.playerName, e.formattedScore]);
    store.set("wc_boards2", { t: Date.now(), list: LB.list, entries: compact });
    prog.hidden = true;
    renderBoards();
  } catch (err) {
    console.error(err);
    $("#lbText").textContent = "Classements indisponibles pour le moment.";
  }
}
// rang → classe de couleur : or / argent / bronze, top 10, reste
const rangCls = p => (p === 1 ? "or" : p === 2 ? "argent" : p === 3 ? "bronze" : p <= 10 ? "top10" : "");
function bindBoards() {
  const box = $("#boards");
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-board],[data-lbcat]");
    if (!b) return;
    if (b.dataset.lbcat) { LB.cat = b.dataset.lbcat; LB.sel = LB.list.find(x => boardCat(x.id) === LB.cat)?.id || LB.sel; }
    else { LB.sel = b.dataset.board; LB.cat = boardCat(LB.sel); }
    renderBoards();
    if (b.dataset.board && b.closest(".forts")) $("#lbTable")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  box.addEventListener("input", e => {
    if (e.target.id !== "lbCherche") return;
    LB.q = e.target.value.trim().toLowerCase();
    renderTable();
  });
}
function renderBoards() {
  const box = $("#boards");
  if (!LB.list.length) { box.innerHTML = ""; return; }
  if (!LB.sel) { LB.sel = LB.list[0].id; LB.cat = boardCat(LB.sel); }
  const fonds = C.fondateurs;

  // nos meilleures places, tous classements confondus (une tuile par classement)
  const tous = [];
  for (const b of LB.list) for (const h of LB.entries.get(b.id) || []) {
    const f = fonds.find(x => x.pseudo.toLowerCase() === h.playerName.toLowerCase());
    if (f) tous.push({ b, f, h });
  }
  const tops = [...tous].sort((a, b) => a.h.position - b.h.position).filter((x, i, t) => t.findIndex(o => o.b === x.b) === i).slice(0, 4);
  const podiums = tous.filter(x => x.h.position <= 3).length;
  const forts = tops.map(({ b, f, h }) => {
    const [label, ico] = boardInfo(b.id, b.name);
    return `<button type="button" class="fort ${rangCls(h.position)}" data-board="${esc(b.id)}" title="Voir ce classement">
      <div class="fort-rang"><small>#</small>${h.position}</div>
      <p class="fort-titre"><img src="${TEX + ico}.png" alt="">${esc(label)}</p>
      <p class="fort-qui">${head(f.pseudo, 22)}<span>${esc(f.pseudo)}</span><b>${esc(h.formattedScore)}</b></p>
    </button>`;
  }).join("");

  const cats = BOARD_CATS.filter(([cle]) => LB.list.some(b => boardCat(b.id) === cle));
  const boards = LB.list.filter(b => boardCat(b.id) === LB.cat);
  box.innerHTML = `
    ${tous.length ? `<h2 class="rubrique-titre">Nos meilleures places</h2>
    <p class="bilan">On apparaît dans <b>${new Set(tous.map(x => x.b)).size}</b> classement${tous.length > 1 ? "s" : ""} · <b>${podiums}</b> podium${podiums > 1 ? "s" : ""}${LB.complet ? "" : " · <span class='muted'>lecture en cours…</span>"}</p>
    <div class="forts">${forts}</div>` : ""}
    <div class="lb-choix" id="lbTable">
      <div class="lb-cats" role="group" aria-label="Catégorie">${cats.map(([cle, nom]) =>
        `<button type="button" class="lb-cat" data-lbcat="${cle}" aria-pressed="${cle === LB.cat}">${esc(nom)}</button>`).join("")}</div>
      <div class="lb-boards" role="group" aria-label="Classement">${boards.map(b => {
        const [label, ico] = boardInfo(b.id, b.name);
        return `<button type="button" class="lb-board" data-board="${esc(b.id)}" aria-pressed="${b.id === LB.sel}"><img src="${TEX + ico}.png" alt="">${esc(label)}</button>`;
      }).join("")}</div>
    </div>
    <div class="lb-tableau" id="lbTableau"></div>`;
  renderTable();
}
function renderTable() {
  const zone = $("#lbTableau");
  if (!zone) return;
  const b = LB.list.find(x => x.id === LB.sel);
  const [label, ico] = boardInfo(b.id, b.name);
  const rows = LB.entries.get(b.id);
  const moi = monPseudo();
  const garde = document.activeElement?.id === "lbCherche";
  let corps;
  if (!rows) corps = `<p class="lb-vide">Chargement du classement…</p>`;
  else {
    const vus = rows.filter(h => !LB.q || h.playerName.toLowerCase().includes(LB.q));
    corps = vus.length ? `<ol class="lb-liste">${vus.map(h => {
      const k = h.playerName.toLowerCase(), nous = isOurs(k), toi = moi && k === moi;
      return `<li class="lb-ligne${nous ? " nous" : ""}${toi ? " toi" : ""}">
        <span class="rang ${rangCls(h.position)}">#${h.position}</span>
        <span class="lb-joueur">${head(h.playerName, 24)}<b>${esc(h.playerName)}</b>${nous ? `<em>Warp Cash</em>` : toi ? `<em>Toi</em>` : ""}</span>
        <span class="lb-score">${esc(h.formattedScore)}</span></li>`;
    }).join("")}</ol>` : `<p class="lb-vide">Aucun joueur ne correspond dans ce top 100.</p>`;
  }
  const nos = (rows || []).filter(h => isOurs(h.playerName));
  zone.innerHTML = `<div class="lb-tete">
      <h2><img src="${TEX + ico}.png" alt="">${esc(label)}</h2>
      <p>${nos.length ? nos.map(h => `<span class="lb-nous">${esc(h.playerName)} <b>#${h.position}</b></span>`).join("") : `<span class="muted">On n'est pas dans ce top 100… pour l'instant.</span>`}</p>
      <input class="field lb-cherche" id="lbCherche" type="search" placeholder="Chercher un joueur…" aria-label="Chercher un joueur" value="${esc(LB.q)}">
    </div>${corps}`;
  const statut = $("#lbStatut");
  if (statut) statut.textContent = rows && LB.q ? `${(rows.filter(h => h.playerName.toLowerCase().includes(LB.q))).length} joueur(s) trouvé(s)` : "";
  if (garde) { const i = $("#lbCherche"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
// ---------- Espace équipe ----------
// On entre avec son jeton GitHub : GitHub dit si le compte peut modifier le dépôt.
// Rien de secret n'est écrit dans le code du site, et l'état « connecté » ne vit qu'en mémoire.
const staffUnlocked = () => S.staff === true;
const ghHeaders = token => ({ Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" });
async function checkToken(token) {
  let r;
  try { r = await fetch(`https://api.github.com/repos/${C.github.depot}`, { headers: ghHeaders(token), cache: "no-store" }); }
  catch { return { ok: false, net: true, err: "Impossible de joindre GitHub. Réessaie dans un instant." }; }
  if (r.status === 401) return { ok: false, err: "Jeton refusé par GitHub (expiré ou mal copié)." };
  if (!r.ok) return { ok: false, err: "Ce jeton n'a pas accès au dépôt du site." };
  const repo = await r.json().catch(() => ({}));
  return repo.permissions?.push === true ? { ok: true } : { ok: false, err: "Ce compte ne peut pas modifier le dépôt du site." };
}
function loginError(t) { const p = $("#loginErr"); p.textContent = t; p.hidden = !t; }
async function login(token, remember, auto) {
  const btn = $("#lockForm button[type=submit]");
  btn.disabled = true; if (!auto) loginError("");
  const res = await checkToken(token);
  btn.disabled = false;
  if (!res.ok) {
    if (!res.net) tokenSet("");   // jeton enregistré mais refusé : on l'oublie
    loginError(auto ? "Ton jeton enregistré ne marche plus : " + res.err : res.err);
    return;
  }
  tokenSet(token, remember);
  S.staff = true; $("#ghLogin").value = ""; loginError(""); showStaff();
}
function logout() { tokenSet(""); S.staff = false; E.draft = null; E.dirty = false; keyReset(); showStaff(); }
function showStaff() {
  if (PAGE !== "gestion") return;
  const ok = staffUnlocked();
  $("#lockForm").hidden = ok; $("#keygen").hidden = !ok; $("#dash").hidden = !ok; $("#editor").hidden = !ok;
  if (ok) { renderDash(); renderEditor(); } else setTimeout(() => $("#ghLogin").focus(), 50);
}
// ---------- Générateur de noms de clés (casino) ----------
// Un nom = des signes de la police de base de Minecraft (atlas bitmap : étroits, toujours affichables, un seul
// caractère Java chacun), tirés avec crypto.getRandomValues. Le code est une empreinte du nom : on le retrouve
// toujours depuis le nom. Rien n'est envoyé ni gardé : la liste ne vit qu'en mémoire, le temps de la page.
// Largeurs d'affichage en pixels (espacement compris) → liste de points de code en hexadécimal.
const KEY_GLYPHS = {
  2: "a6,1c0,1c3,456,16c1,1d09,23fd",
  3: "26d,3b9,56c,16f5,a781",
  4: "19a,1c1,234,268,26a,287-288,399,406,4c0,16a8,16ad-16ae,16b2,16bd,16bf,16c2,16c6,16ca,16cd,16d0,16d3,16d9-16da,2052,2225,22c6,23f4-23f5,23f8,25d8,2640,2669,266d-266e",
  5: "138,236,25f,26c,29e,3ba,433,43a,53c,552,567,582,10ef,16a0,16a6-16a7,16a9-16ab,16b1,16b3-16b4,16b9,16c8,16d1-16d2,16d4-16d5,16db,16e9,16f4,1e9c-1e9d,1efd,2201,2321,258c,25cf,a75b",
  6: "ac,d7-d8,de-df,f0,f7-f8,fe,186,18e-190,192,19b,19e-19f,1a7-1aa,1b2,1b7-1b9,1bb-1bf,1c2,1dd,1f7,21c-21d,220,224-225,23a-23c,23e,241-242,245-246,250-255,258-259,25b-25c,25e,261-262,264-267,26b,26e-271,274-275,278-27a,27c,27e-281,285,28a-28f,291-29a,29c-29d,29f,2a1-2a2,2ac,391-398,39a-3a1,3a3-3a9,3b1-3b8,3bb-3c2,3c4-3c8,3db,404-405,408,410-413,415,417-418,41a-423,425,427,42c-42d,42f-432,435-438,43b-448,44c-44d,44f,454-455,458,472-473,493,49b,4ae-4b1,4ba-4bb,4d8-4d9,4e8-4e9,500,531-532,535-538,53b,53e-541,543,545-54b,54d-551,553-556,560-562,565,568-569,56b,56e-571,573,575,577-57d,580-581,585-586,10a0,10a3-10a4,10a8-10a9,10ac,10b1-10b2,10b4-10ba,10bc-10bf,10c1-10c4,10c7,10cd,10d0-10d9,10db-10ee,10f0,10f2-10fa,10fd-10ff,15e1,15fa,1614,16a2-16a5,16ac,16af-16b0,16b6-16b8,16ba-16bc,16be,16c0,16c4-16c5,16c7,16c9,16cb,16ce-16cf,16d6-16d8,16dc-16de,16e1,16e3-16e6,16e8,16f1-16f2,16f6-16f8,1d00,1d04-1d05,1d07,1d0a-1d0b,1d0d,1d0f,1d18,1d1a-1d1c,1d20-1d22,1d77,1e9e-1e9f,1efc,1efe,2132,2141,2144,214b,2191,2193,2202-2204,2208-2209,220b-220c,2211,2227-2229,222b,222e,2260,2264-2265,2282-2287,22a2,22a4-22a5,22a8,22bb-22bd,22c3,23cf,23f6-23f7,23f9-23fa,2502,2510,2518,2524,2555,255b,2561,25a0-25a1,25b2-25b3,25bc-25bd,25c6-25c7,25cb,2630-2637,2639-263a,2642,2660-2667,266a,266f,26a1,26a5,2763,27d8,295d,2c66,2c6d,2c6f,2d00,2d03-2d05,2d07-2d0d,2d10-2d1c,2d1e-2d25,3012,3125,a726-a727,a730-a731,a75a,a779,a780,a7a9,a7af-a7b0",
  7: "184-185,189,191,23d,243,247-24d,256-257,260,272-273,27b,284,286,29b,2a0,3c3,40a-40b,414,426,42a,434,449-44b,45a,462-463,474-475,492,497,49a,4a2-4a3,533-534,539-53a,53d,542,544,54c,563-564,566,56a,56d,572,574,576,57e,584,588,10ab,10af,10f1,16c3,16df,1d91,1eff,21f5,221a,221d,2248,2261-2262,23e9-23ea,23ef,25b6-25b7,25c0-25c1,26c4,2714,2718,274c,2c65,2d01-2d02,2d06,2d0e-2d0f,2d1d,a729,a7a8",
  8: "a9,ae,181,221,235,244,24e-24f,25a,25d,277,289,3c9,402,409,416,424,428,42b,42e,44e,459,57f,583,10a1-10a2,10a5-10a7,10aa,10ad-10ae,10b0,10b3,10bb,10c0,10c5,10da,16e0,16e2,16ea,16f3,2117,2190,2192,21c4,2200,2205,221b-221c,221e,2254,2300,2302,2318,231a-231b,2320,23ed-23ee,23f3,23fb-23fc,2551,2556-2557,255c-255d,2562-2563,2591,25ce,2602-2606,2608,2614,2620,263b,266b-266c,2680-2685,2690-2691,2693-2694,2697,26e8,2702,2709,270e,2744,2764,29c8,2b50,2b58,2bea-2beb,2c71,a728,fffd",
};
const KEY_MIN = 8, KEY_MAX = 50;   // l'enclume accepte 50 caractères au plus
const KEY_CODE_ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // 32 signes, sans O/0 ni I/1
const KEY = { chars: [], width: new Map(), list: [], cur: null, unsaved: false };
for (const [w, spec] of Object.entries(KEY_GLYPHS)) {
  for (const part of spec.split(",")) {
    const [a, b = a] = part.split("-").map(h => parseInt(h, 16));
    for (let cp = a; cp <= b; cp++) { const c = String.fromCodePoint(cp); KEY.chars.push(c); KEY.width.set(c, +w); }
  }
}
function randBelow(n) {   // tirage uniforme, sans biais de modulo
  const lim = Math.floor(2 ** 32 / n) * n, buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= lim);
  return buf[0] % n;
}
const keyName = len => Array.from({ length: len }, () => KEY.chars[randBelow(KEY.chars.length)]).join("");
const keyWidth = name => [...name].reduce((a, c) => a + (KEY.width.get(c) || 0), 0);
const keyIsOurs = name => name.length >= KEY_MIN && name.length <= KEY_MAX && [...name].every(c => KEY.width.has(c));
async function keyCode(name) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("warpcash-cle:" + name)));
  const code = Array.from({ length: 8 }, (_, i) => KEY_CODE_ALPHA[h[i] & 31]).join("");
  return code.slice(0, 4) + "-" + code.slice(4);
}
function keyReset() { KEY.list = []; KEY.cur = null; KEY.unsaved = false; if (PAGE === "gestion") renderKeys(); }
function renderKeys() {
  const cur = KEY.cur;
  $("#kgResult").hidden = !cur;
  if (!cur) { $("#kgName").textContent = ""; $("#kgMeta").textContent = ""; $("#kgCode").textContent = ""; $("#kgFind").value = ""; $("#kgFound").textContent = ""; }
  if (cur) {
    $("#kgName").textContent = cur.name;
    $("#kgMeta").textContent = `${cur.name.length}/${KEY_MAX} caractères · largeur ≈ ${keyWidth(cur.name)} px (échelle d'interface 1, ×2 ou ×3 selon l'écran)`;
    $("#kgCode").textContent = cur.code;
  }
  $("#kgList").hidden = !KEY.list.length;
  $("#kgCount").textContent = `${KEY.list.length} clé${KEY.list.length > 1 ? "s" : ""} générée${KEY.list.length > 1 ? "s" : ""}`;
  $("#kgRows").innerHTML = KEY.list.map((k, i) => `<tr>
    <td><span class="kg-code-sm">${esc(k.code)}</span></td>
    <td class="kg-cell-name" dir="ltr" title="${esc(k.name)}">${esc(k.name)}</td>
    <td><button class="btn btn-sm" type="button" data-kg-copy="${i}">Copier le nom</button></td>
  </tr>`).reverse().join("");
}
async function keyGenerate() {
  if (!window.crypto?.subtle) { toast("Ouvre le site en https pour générer"); return; }
  const len = Math.min(KEY_MAX, Math.max(KEY_MIN, +$("#kgLen").value || 30));
  let name;
  do name = keyName(len); while (KEY.list.some(k => k.name === name));
  KEY.cur = { name, code: await keyCode(name) };
  KEY.list.push(KEY.cur); KEY.unsaved = true;
  renderKeys();
  toast(`Clé ${KEY.cur.code} générée`);
}
function keyDownload() {
  if (!KEY.list.length) return;
  const text = KEY.list.map(k => `${k.code}\t${k.name}`).join("\n") + "\n";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.download = `cles-casino-${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  KEY.unsaved = false;
  toast("Liste téléchargée");
}
async function keyFind() {
  const name = $("#kgFind").value.trim(), out = $("#kgFound");
  if (!name) { out.textContent = ""; return; }
  if (!window.crypto?.subtle) { out.textContent = "Ouvre le site en https pour calculer un code."; return; }
  out.textContent = keyIsOurs(name)
    ? `Code de cette clé : ${await keyCode(name)}`
    : "Ce nom ne ressemble pas à une clé de ce générateur (signes ou longueur différents).";
}
function bindKeygen() {
  $("#kgLen").addEventListener("input", e => { $("#kgLenVal").textContent = e.target.value; });
  $("#kgGen").addEventListener("click", keyGenerate);
  $("#kgCopyName").addEventListener("click", () => KEY.cur && copy(KEY.cur.name, "Nom de la clé"));
  $("#kgCopyCode").addEventListener("click", () => KEY.cur && copy(KEY.cur.code, "Code"));
  $("#kgDownload").addEventListener("click", keyDownload);
  $("#kgClear").addEventListener("click", () => {
    if (KEY.unsaved && !confirm("Vider la liste ? Les clés non téléchargées seront perdues.")) return;
    keyReset();
  });
  $("#kgRows").addEventListener("click", e => {
    const b = e.target.closest("[data-kg-copy]"); if (!b) return;
    const k = KEY.list[+b.dataset.kgCopy]; if (k) copy(k.name, `Nom de la clé ${k.code}`);
  });
  $("#kgFind").addEventListener("input", keyFind);
}

function renderDash() {
  if (!S.ours.length) { $("#dash").innerHTML = `<p class="loading">Chargement…</p>`; return; }
  const sells = S.ours.filter(s => s.type === "sell"), buys = S.ours.filter(s => s.type === "buy");
  const empty = S.ours.filter(s => s.remainingStock <= 0);
  const low = sells.filter(s => s.remainingStock > 0 && s.remainingStock <= LOW_STOCK);
  const pricey = S.ours.filter(s => ["plus", "moins-bien"].includes(s.cmp.verdict));
  const money2 = C.fondateurs.reduce((a, f) => a + (S.players[f.pseudo]?.money || 0), 0);
  const tile = (n, l) => `<div class="stat panel-dark"><b>${n}</b><span>${l}</span></div>`;
  const where = s => `${esc(s.sector)} · <span class="coord" data-copy="${s.x} ${s.y} ${s.z}">${s.x} ${s.y} ${s.z}</span>`;
  const todo = [...empty, ...low].sort((a, b) => a.remainingStock - b.remainingStock);
  $("#dash").innerHTML = `
  <div class="dash">
    <div class="dash-grid">
      ${tile(S.ours.length, "shops au total")}
      ${tile(empty.length, "vides ou complets")}
      ${tile(low.length, `stock bas (≤ ${LOW_STOCK})`)}
      ${tile(pricey.length, "prix à revoir")}
      ${tile(money(money2), "argent cumulé")}
    </div>
    <p class="muted">Données API du ${S.refreshed ? new Date(S.refreshed).toLocaleString("fr-FR") : "—"}. La page se met à jour toute seule toutes les 3 minutes.</p>

    <h3>À remplir / à vider</h3>
    <div class="panel table-wrap"><table class="table">
      <tr><th>Item</th><th>Type</th><th>Proprio</th><th class="num">Stock</th><th>Où</th></tr>
      ${todo.map(s => `<tr><td>${icon(s.material, 20)}${esc(s.name)}</td><td>${s.type === "sell" ? "Vente" : "Rachat"}</td><td>${esc(s.ownerName)}</td>
        <td class="num">${s.remainingStock <= 0 ? `<span class="badge b-out">${s.type === "sell" ? "Rupture" : "Complet"}</span>` : num(s.remainingStock)}</td><td>${where(s)}</td></tr>`).join("") || `<tr><td colspan="5">Rien à faire, tout est rempli.</td></tr>`}
    </table></div>

    <h3>Nos prix face au marché</h3>
    <div class="panel table-wrap"><table class="table">
      <tr><th>Item</th><th>Type</th><th class="num">Notre prix /u</th><th class="num">Médiane autres shops</th><th class="num">HDV dès</th><th>Verdict</th></tr>
      ${[...sells, ...buys].sort((a, b) => a.name.localeCompare(b.name, "fr")).map(s => `<tr>
        <td>${icon(s.material, 20)}${esc(s.name)}</td><td>${s.type === "sell" ? "Vente" : "Rachat"}</td>
        <td class="num">${money(unit(s))}</td>
        <td class="num">${s.cmp.med != null ? `${money(s.cmp.med)} <span class="muted">(${s.cmp.n})</span>` : "—"}</td>
        <td class="num">${s.cmp.hdvMin != null ? money(s.cmp.hdvMin) : "—"}</td>
        <td>${staffBadge(s)}</td></tr>`).join("")}
    </table></div>
  </div>`;
}

// ---------- Espace équipe : catégories, notes et promos des items ----------
// Les modifications sont faites sur un brouillon, puis écrites dans data/items.json
// sur GitHub avec un jeton personnel (GitHub Pages republie le site tout seul).
const E = { draft: null, dirty: false };
const TOKEN_KEY = "wc_gh_token";
const tokenGet = () => { try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; } };
function tokenSet(t, remember) {
  try {
    localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY);
    if (t) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, t);
  } catch { /* stockage indisponible */ }
}
const remembered = () => { try { return !!localStorage.getItem(TOKEN_KEY); } catch { return false; } };

function edStart() { E.draft = JSON.parse(JSON.stringify(S.items)); E.dirty = false; }
function edTouch() { E.dirty = true; const m = $("#edState"); if (m) { m.textContent = "Modifications non enregistrées"; m.classList.remove("ok"); } }
function edMaterials() {
  const names = new Map();
  for (const s of S.ours) if (!names.has(s.material)) names.set(s.material, s.name);
  return [...names].sort((a, b) => a[1].localeCompare(b[1], "fr"));
}

function renderEditor() {
  const box = $("#editor");
  if (!box || box.hidden) return;
  if (!S.ours.length) { box.innerHTML = ""; return; }
  if (!E.draft || !E.dirty) edStart();
  const d = E.draft, cats = d.categories;
  const opt = cur => cats.map(c => `<option${c === cur ? " selected" : ""}>${esc(c)}</option>`).join("");
  box.innerHTML = `
  <div class="dash">
    <h3>Catégories et textes des items</h3>
    <p class="muted">Change ce que tu veux, puis « Enregistrer sur le site » : tout le monde voit le changement 1 à 2 minutes plus tard.</p>

    <div class="ed-grid">
      <div class="panel ed-cats">
        <h4>Catégories <small class="muted">dans l'ordre d'affichage</small></h4>
        ${cats.map((c, i) => `
        <div class="ed-cat">
          <input class="field" value="${esc(c)}" maxlength="40" data-ed-rename="${i}" aria-label="Nom de la catégorie ${esc(c)}"${c === "Divers" ? ` disabled title="Catégorie par défaut, non modifiable"` : ""}>
          <button class="btn btn-sm" type="button" data-ed-move="${i}:-1" ${i === 0 ? "disabled" : ""} aria-label="Monter">↑</button>
          <button class="btn btn-sm" type="button" data-ed-move="${i}:1" ${i === cats.length - 1 ? "disabled" : ""} aria-label="Descendre">↓</button>
          <button class="btn btn-sm" type="button" data-ed-del="${i}" ${c === "Divers" ? "disabled" : ""} aria-label="Supprimer ${esc(c)}">✕</button>
        </div>`).join("")}
        <form class="ed-cat" id="edAdd">
          <input class="field" id="edNew" maxlength="40" placeholder="Nouvelle catégorie" autocomplete="off">
          <button class="btn btn-sm" type="submit">Ajouter</button>
        </form>
        <p class="muted ed-help">Supprimer une catégorie range ses items dans « Divers ».</p>
      </div>

      <div class="panel ed-save">
        <h4>Enregistrer</h4>
        <button class="btn btn-accent" type="button" id="edSave">Enregistrer sur le site</button>
        <button class="btn btn-sm" type="button" id="edReset">Annuler mes changements</button>
        <p class="ed-state${E.dirty ? "" : " ok"}" id="edState" role="status">${E.dirty ? "Modifications non enregistrées" : "À jour"}</p>
        <p class="muted ed-help">Connecté avec ton jeton GitHub${remembered() ? ", retenu sur cet appareil" : " pour cet onglet"}. Ne le donne à personne.</p>
        <button class="btn btn-sm" type="button" id="edLogout">Se déconnecter</button>
      </div>
    </div>

    <div class="panel table-wrap"><table class="table ed-table">
      <tr><th>Item</th><th>Catégorie</th><th>Note <small>(sous le nom)</small></th><th>Promo <small>(badge)</small></th></tr>
      ${edMaterials().map(([m, name]) => {
        const it = d.items[m] || {};
        return `<tr>
          <td>${icon(m, 20)}${esc(name)}</td>
          <td><select class="field" data-ed-m="${m}" data-ed-f="categorie" aria-label="Catégorie de ${esc(name)}">${opt(it.categorie || "Divers")}</select></td>
          <td><input class="field" data-ed-m="${m}" data-ed-f="note" maxlength="80" value="${esc(it.note || "")}" aria-label="Note de ${esc(name)}"></td>
          <td><input class="field ed-promo" data-ed-m="${m}" data-ed-f="promo" maxlength="20" value="${esc(it.promo || "")}" placeholder="ex. -20 %" aria-label="Promo de ${esc(name)}"></td>
        </tr>`;
      }).join("")}
    </table></div>
  </div>`;
}

function edSetField(m, f, v) {
  const d = E.draft, it = { ...(d.items[m] || {}) };
  v = txt(v, f === "categorie" ? 40 : f === "note" ? 80 : 20);
  if (v && !(f === "categorie" && v === "Divers")) it[f] = v; else delete it[f];
  if (Object.keys(it).length) d.items[m] = it; else delete d.items[m];
  edTouch();
}
function edRenameCat(i, name) {
  const d = E.draft, old = d.categories[i];
  name = txt(name, 40);
  if (!name || name === old || old === "Divers") { renderEditor(); return; }
  if (d.categories.includes(name)) { toast("Cette catégorie existe déjà"); renderEditor(); return; }
  d.categories[i] = name;
  for (const it of Object.values(d.items)) if (it.categorie === old) it.categorie = name;
  edTouch(); renderEditor();
}
function edDelCat(i) {
  const d = E.draft, c = d.categories[i];
  if (c === "Divers") return;
  d.categories.splice(i, 1);
  for (const [m, it] of Object.entries(d.items)) if (it.categorie === c) { delete it.categorie; if (!Object.keys(it).length) delete d.items[m]; }
  edTouch(); renderEditor();
}
function edMoveCat(i, dir) {
  const c = E.draft.categories, j = i + dir;
  if (j < 0 || j >= c.length) return;
  [c[i], c[j]] = [c[j], c[i]];
  edTouch(); renderEditor();
}

const b64 = str => { let bin = ""; for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b); return btoa(bin); };
async function edSave() {
  const msg = t => { $("#edState").textContent = t; };
  const token = tokenGet();
  if (!token) { logout(); return; }
  const g = C.github, url = `https://api.github.com/repos/${g.depot}/contents/${g.fichier}`;
  const headers = ghHeaders(token);
  $("#edSave").disabled = true; msg("Enregistrement…");
  try {
    const cur = await fetch(`${url}?ref=${encodeURIComponent(g.branche)}`, { headers, cache: "no-store" });
    if (cur.status === 401) throw new Error("Jeton refusé par GitHub (expiré ou mal copié).");
    if (cur.status === 403 || cur.status === 404) throw new Error("Ce jeton n'a pas accès au dépôt du site.");
    if (!cur.ok) throw new Error(`GitHub répond ${cur.status}.`);
    const { sha } = await cur.json();
    const data = cleanItems(E.draft);
    const body = {
      message: "Items mis à jour depuis l'Espace équipe",
      content: b64(JSON.stringify(data, null, 2) + "\n"),
      sha, branch: g.branche,
      committer: { name: "Warp Cash", email: g.email },
    };
    const r = await fetch(url, { method: "PUT", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (r.status === 403 || r.status === 404) throw new Error("Ce jeton ne peut pas écrire sur le dépôt (droit « Contents : Read and write »).");
    if (r.status === 409 || r.status === 422) throw new Error("Le fichier a changé entre-temps. Recharge la page puis recommence.");
    if (!r.ok) throw new Error(`GitHub répond ${r.status}.`);
    S.items = data; S.itemsLock = Date.now() + 5 * 60e3;
    E.dirty = false;
    enrich(); renderDash(); renderEditor();
    msg("Enregistré ! Visible pour tout le monde dans 1 à 2 minutes."); $("#edState").classList.add("ok");
    toast("Enregistré sur le site");
  } catch (err) {
    msg(err.message || "Impossible de joindre GitHub.");
  } finally {
    const b = $("#edSave"); if (b) b.disabled = false;
  }
}

function bindEditor() {
  const box = $("#editor");
  box.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.edM) edSetField(t.dataset.edM, t.dataset.edF, t.value);
    else if (t.dataset.edRename !== undefined) edRenameCat(+t.dataset.edRename, t.value);
  });
  box.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.edMove) { const [i, dir] = t.dataset.edMove.split(":").map(Number); edMoveCat(i, dir); }
    else if (t.dataset.edDel !== undefined) edDelCat(+t.dataset.edDel);
    else if (t.id === "edSave") edSave();
    else if (t.id === "edReset") { E.dirty = false; renderEditor(); }
    else if (t.id === "edLogout" && ((!E.dirty && !KEY.unsaved) || confirm("Tes modifications ou tes clés non téléchargées seront perdues. Se déconnecter ?"))) logout();
  });
  box.addEventListener("submit", e => {
    if (e.target.id !== "edAdd") return;
    e.preventDefault();
    const name = txt($("#edNew").value, 40), c = E.draft.categories;
    if (!name) return;
    if (c.includes(name)) { toast("Cette catégorie existe déjà"); return; }
    c.splice(Math.max(0, c.indexOf("Divers")), 0, name);
    edTouch(); renderEditor();
  });
  window.addEventListener("beforeunload", e => { if ((E.dirty || KEY.unsaved) && staffUnlocked()) e.preventDefault(); });
}

// ---------- Menu ☰ (téléphone) ----------
function bindMenu() {
  const bar = $("#topbar"), btn = $("#menuBtn");
  if (!bar || !btn) return;
  const set = open => {
    bar.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
    document.documentElement.classList.toggle("menu-ouvert", open);   // la page ne défile plus derrière
  };
  btn.addEventListener("click", () => set(!bar.classList.contains("open")));
  bar.addEventListener("focusout", e => { if (bar.classList.contains("open") && e.relatedTarget && !bar.contains(e.relatedTarget)) set(false); });
  // catégories (PC) : s'ouvrent au survol ou au clic, une seule à la fois
  const grps = [...bar.querySelectorAll("[data-grp]")];
  const survol = matchMedia("(hover: hover) and (min-width: 861px)");
  const ouvre = (g, oui) => {
    g.classList.toggle("ouvert", oui);
    g.querySelector(".nav-btn").setAttribute("aria-expanded", String(oui));
  };
  const fermeTout = (sauf) => grps.forEach(g => g !== sauf && ouvre(g, false));
  for (const g of grps) {
    let minuteur = 0;
    g.querySelector(".nav-btn").addEventListener("click", () => { fermeTout(g); ouvre(g, !g.classList.contains("ouvert")); });
    g.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse" || !survol.matches) return; clearTimeout(minuteur); fermeTout(g); ouvre(g, true); });
    g.addEventListener("pointerleave", e => { if (e.pointerType !== "mouse" || !survol.matches) return; minuteur = setTimeout(() => ouvre(g, false), 160); });
    g.addEventListener("focusout", e => { if (!g.contains(e.relatedTarget)) ouvre(g, false); });
  }
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const g = grps.find(x => x.classList.contains("ouvert"));
    if (g) { ouvre(g, false); g.querySelector(".nav-btn").focus(); }
    const dedans = bar.classList.contains("open") && bar.contains(document.activeElement);
    set(false);
    if (dedans) btn.focus();   // le focus revient au bouton du menu
  });
  document.addEventListener("click", e => {
    if (!bar.contains(e.target)) { set(false); fermeTout(); }
  });
}

// ---------- Événements ----------
function bind() {
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-copy],[data-add],[data-zone],[data-cat],[data-sort],.seg-btn[data-mode]");
    if (!t) return;
    if (t.dataset.copy) copy(t.dataset.copy.trim());
    else if (t.dataset.add) addToCart(t.dataset.add, t);
    else if (t.dataset.zone) openZone(+t.dataset.zone);
    else if (t.dataset.cat !== undefined) { S.view.cat = t.dataset.cat; refreshList(); [...document.querySelectorAll("[data-cat]")].find(b => b.dataset.cat === S.view.cat)?.focus({ preventScroll: true }); }
    else if (t.dataset.sort) {
      document.querySelectorAll("[data-sort]").forEach(b => b.classList.toggle("on", b === t));
      S.view.sort = t.dataset.sort; renderShops();
    } else if (t.classList.contains("seg-btn")) {
      document.querySelectorAll(".seg-btn").forEach(b => b.classList.toggle("on", b === t));
      S.view.mode = t.dataset.mode; refreshList();
    }
  });
  $("#zonesGrid")?.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset.zone) openZone(+e.target.dataset.zone); });
  $("#q")?.addEventListener("input", e => { S.view.q = e.target.value; refreshList(); });
  $("#hideEmpty")?.addEventListener("change", e => { S.view.hideEmpty = e.target.checked; refreshList(); });

  $("#cartBtn").addEventListener("click", () => { $("#cart").hidden = !$("#cart").hidden; });
  $("#cartClose").addEventListener("click", () => { $("#cart").hidden = true; });
  $("#cartClear").addEventListener("click", () => { S.cart = {}; saveCart(); renderCart(); refreshCards(); });
  $("#cartCopy").addEventListener("click", () => cartLines().length ? copy(cartText(), "Liste") : toast("Le panier est vide"));
  $("#cartItems").addEventListener("change", e => {
    const l = S.cart[e.target.dataset.qty]; if (!l) return;
    const v = Math.max(1, Math.min(l.max || 1, Math.round(+e.target.value || 1)));
    l.q = v; e.target.value = v; saveCart(); renderCart();
  });

  $("#cartItems").addEventListener("click", async e => {
    const b = e.target.closest("[data-del]"); if (!b || b.disabled) return;
    b.disabled = true;
    const ligne = b.closest(".cart-line"), rang = [...ligne.parentNode.children].indexOf(ligne);
    if (!calme.matches) {
      ligne.style.overflow = "hidden";
      await ligne.animate([{ height: `${ligne.offsetHeight}px`, opacity: 1 }, { height: 0, marginBottom: "-8px", opacity: 0, transform: "translateX(24px)" }], { duration: 180, easing: "ease-in" }).finished.catch(() => {});
    }
    delete S.cart[b.dataset.del];
    saveCart(); renderCart(); refreshCards();
    const suite = $("#cartItems").querySelectorAll("[data-del]");
    (suite[Math.min(rang, suite.length - 1)] || $("#cartClose")).focus();
  });

  $("#lbClose").addEventListener("click", () => $("#lightbox").close());
  $("#lightbox").addEventListener("click", e => { if (e.target.id === "lightbox") $("#lightbox").close(); });

  $("#lockForm")?.addEventListener("submit", e => {
    e.preventDefault();
    const token = $("#ghLogin").value.trim();
    if (!token) { loginError("Colle ton jeton GitHub."); $("#ghLogin").focus(); return; }
    login(token, $("#ghLoginRemember").checked, false);
  });
  if (PAGE === "gestion") {
    bindEditor();
    bindKeygen();
    const saved = tokenGet();
    if (saved) login(saved, remembered(), true);   // jeton déjà enregistré : on revérifie auprès de GitHub
  }
}

// ---------- Démarrage ----------
// Outils partagés avec les modules de page (js/accueil.js)
const WC = window.WC = { shops: null, api, isOurs, shopCard, money, unit, icon, esc, num, copy, toast, skins };
S.cart = loadCart();
// /prix/?q=sucre : recherche déjà remplie (lien depuis la recherche de l'accueil)
{
  const q0 = txt(new URLSearchParams(location.search).get("q"), 40);
  if (q0 && $("#q")) { $("#q").value = q0; S.view.q = q0; }
}
loadSkins();
renderWarps();
renderZones();
renderMail();
renderDiscord();
bind();
bindMenu();
showStaff();
renderCart();
if (PAGE === "classements") loadBoards();
if (NEEDS[PAGE]) {
  loadAll(true);
  setInterval(() => { if (!document.hidden) loadAll(false); }, 180e3);
}

})();
