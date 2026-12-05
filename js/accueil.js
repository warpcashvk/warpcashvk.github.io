// =====================================================================
//  Accueil : la maquette 3D du Warp Cash en plein écran.
//  - un repère sur chaque boutique (clic = fiche avec vendeur, items, prix)
//  - recherche d'objet : les boutiques qui l'ont s'allument
//  - visite guidée sur rails (étapes dans js/config.js → visite)
//  Les shops viennent de js/app.js (window.WC.shops + événement « wc:shops »).
// =====================================================================
import { lanceMaquette } from "./maquette.js?v=54";

const C = window.CONFIG;
const WC = window.WC;
const $ = s => document.querySelector(s);
const racine = document.documentElement, corps = document.body;
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
const large = () => innerWidth > 900;
const esc = WC.esc;

// plan de départ : l'île entière, qui tourne doucement
const ACCUEIL = { cible: [127, 32, 322], az: -0.6, el: 0.4, dist: 250 };
// où placer l'île à l'écran selon ce qui est ouvert (fractions de l'écran)
const DECALAGE = {
  accueil: () => (large() ? [0.27, 0.02] : [0, -0.27]),
  fiche: () => (large() ? [-0.17, 0] : [0, -0.27]),
  visite: () => (large() ? [0.1, -0.02] : [0, -0.2]),
};
// écran en hauteur (téléphone) : le champ de vision est étroit, on recule la caméra
const recul = () => {
  const r = innerWidth / Math.max(1, innerHeight);
  return r >= 1.2 ? 1 : Math.min(2, Math.sqrt(1.6 / r));
};
const plan = p => ({ ...p, dist: p.dist * recul() });
const DUREE_ETAPE = 10;   // secondes par étape de la visite

const scene = $("#scene"), charge = $("#charge"), reperes = $("#reperes");
const fiche = $("#fiche"), visite = $("#visite"), champ = $("#cherche"), resultats = $("#resultats");
const etat = { vue: "accueil", shops: [], groupes: [], trouves: null, actif: null, visite: null };
let M = null;

const ambiance = () => (racine.dataset.mode === "sombre" ? "nuit" : "moderne");
const tourne = v => { if (M) M.cam.vitesse = reduit ? 0 : v; };
const vue = v => { etat.vue = v; M?.setDecalage(DECALAGE[v]()); };

// ---------- Lancement de la 3D ----------
lanceMaquette(scene, {
  mode: "cinema", ambiance: ambiance(), decalage: DECALAGE.accueil(), surveille: $("#hero"),
  surImage: placeReperes,
  surAvance: a => { charge.textContent = `Construction de la maquette 3D… ${Math.round(a * 100)} %`; },
}).then(m => {
  M = m;
  if (/[?&]debug3d\b/.test(location.search)) window.M3D = m;   // réglages à la main dans la console
  m.cam.cible.set(...ACCUEIL.cible);
  Object.assign(m.cam, { az: ACCUEIL.az, el: ACCUEIL.el, dist: ACCUEIL.dist * recul() });
  scene.classList.add("pret");
  charge.classList.add("fini");
  if (WC.shops) recoit(WC.shops);
}).catch(e => {
  console.error(e);
  charge.textContent = "3D indisponible sur cet appareil";
  $("#visiteBtn").hidden = true;
  $("#chercher").hidden = true;
});

document.addEventListener("wc:mode", () => M?.setAmbiance(ambiance(), 1.6));
document.addEventListener("wc:shops", e => recoit(e.detail));
document.addEventListener("wc:panier", () => { if (etat.actif) remplitFiche(); });
addEventListener("resize", () => M?.setDecalage(DECALAGE[etat.vue]()));

// ---------- Boutiques de la maquette ----------
function recoit(liste) {
  if (!M || !Array.isArray(liste)) return;
  const [ox, oy, oz] = M.info.monde, [sx, sy, sz] = M.taille;
  etat.shops = liste
    .filter(s => s.world === "world" && s.x >= ox && s.x < ox + sx && s.y >= oy && s.y < oy + sy && s.z >= oz && s.z < oz + sz)
    .map(s => ({ ...s, p: [s.x - ox, s.y - oy, s.z - oz] }));
  const cle = etat.actif?.cle;
  regroupe();
  construitReperes();
  const n = etat.shops.length, stock = etat.shops.filter(s => s.remainingStock > 0).length;
  $("#nbShops").textContent = `${n} boutique${n > 1 ? "s" : ""} sur l'île · ${stock} en stock`;
  if (champ.value) cherche();
  if (cle) {
    etat.actif = etat.groupes.find(g => g.cle === cle) || null;
    if (etat.actif) { remplitFiche(); marque(); } else fermeFiche();
  }
}

// coffres voisins (4 blocs) = une seule boutique à l'écran
function regroupe() {
  const g = [];
  const tries = [...etat.shops].sort((a, b) => a.p[2] - b.p[2] || a.p[0] - b.p[0]);
  for (const s of tries) {
    const proche = g.find(G => G.shops.some(o => Math.abs(o.p[0] - s.p[0]) + Math.abs(o.p[2] - s.p[2]) <= 4 && Math.abs(o.p[1] - s.p[1]) <= 3));
    if (proche) proche.shops.push(s); else g.push({ shops: [s] });
  }
  for (const G of g) {
    const n = G.shops.length, moy = i => G.shops.reduce((a, s) => a + s.p[i], 0) / n + 0.5;
    G.centre = [moy(0), moy(1), moy(2)];
    G.rayon = Math.max(...G.shops.map(s => Math.hypot(s.p[0] + 0.5 - G.centre[0], s.p[2] + 0.5 - G.centre[2])));
    G.ancre = new M.THREE.Vector3(G.centre[0], Math.max(...G.shops.map(s => s.p[1])) + 1.8, G.centre[2]);
    G.cle = G.shops.map(s => s.id).sort().join(",");
    G.tete = [...G.shops].sort((a, b) => (b.type === "sell") - (a.type === "sell") || (b.remainingStock > 0) - (a.remainingStock > 0))[0];
  }
  etat.groupes = g;
}

const noms = G => {
  const n = [...new Set(G.shops.map(s => s.name))];
  return n.length > 3 ? n.slice(0, 3).join(", ") + "…" : n.join(", ");
};

function construitReperes() {
  reperes.textContent = "";
  for (const G of etat.groupes) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "repere cache";
    b.innerHTML = WC.icon(G.tete.material) + (G.shops.length > 1 ? `<i>${G.shops.length}</i>` : "") + `<span>${esc(noms(G))}</span>`;
    b.setAttribute("aria-label", `Boutique : ${noms(G)}`);
    b.addEventListener("click", () => ouvreGroupe(G));
    G.el = b; G.vu = false; G.montre = false; b.tabIndex = -1;
    reperes.append(b);
  }
  marque();
}

// à chaque image : chaque repère suit sa boutique à l'écran. Quand deux repères se
// chevauchent, on garde le plus proche (la boutique ouverte et les résultats de recherche d'abord) :
// les autres réapparaissent quand la caméra s'approche.
const ECART = 34;
function placeReperes(camera) {
  if (!etat.groupes.length || !M) return;
  const [W, H] = M.taillePx();
  const cand = [];
  for (const G of etat.groupes) {
    const p = G.ancre.clone().project(camera);
    G.x = (p.x + 1) / 2 * W; G.y = (1 - p.y) / 2 * H; G.z = p.z;
    G.rang = G === etat.actif ? 0 : G.el.classList.contains("trouve") ? 1 : 2;
    if (p.z < 1 && G.x > -30 && G.x < W + 30 && G.y > 40 && G.y < H + 40) cand.push(G);
    else G.montre = false;
  }
  // les repères déjà affichés passent en premier et ne cèdent leur place que s'ils sont presque
  // recouverts : sans ça, deux repères voisins s'échangent sans arrêt (ils « tremblent »)
  cand.sort((a, b) => a.rang - b.rang || (b.vu - a.vu) || a.z - b.z);
  const poses = [];
  for (const G of cand) {
    const e = G.vu ? ECART - 12 : ECART + 6;
    G.montre = !poses.some(o => Math.abs(o.x - G.x) < e && Math.abs(o.y - G.y) < e);
    if (G.montre) poses.push(G);
  }
  for (const G of etat.groupes) {
    if (G.montre !== G.vu) { G.vu = G.montre; G.el.classList.toggle("cache", !G.vu); G.el.tabIndex = G.vu ? 0 : -1; }
    // au pixel près : une icône pixelisée posée entre deux pixels scintille
    if (G.vu) {
      const t = `translate(${Math.round(G.x)}px, ${Math.round(G.y)}px) translate(-50%, calc(-100% - 10px))`;
      if (t !== G.t) { G.t = t; G.el.style.transform = t; }
    }
  }
}

// La caméra s'arrête quand on vise un repère : souris à moins de 130 px d'un repère,
// doigt posé sur la 3D (et 3 s après), ou repère atteint au clavier.
const hero = $("#hero");
let viseSouris = false, viseDoigt = false, viseClavier = false, doigtT = 0;
function majGel() { M?.gel(viseSouris || viseDoigt || viseClavier || !!etat.actif); }
hero.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  const b = reperes.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top - 31;
  const pres = etat.groupes.some(G => G.vu && Math.abs(G.x - x) < 130 && Math.abs(G.y - y) < 130);
  if (pres !== viseSouris) { viseSouris = pres; majGel(); }
});
hero.addEventListener("pointerleave", () => { viseSouris = false; majGel(); });
hero.addEventListener("pointerdown", e => {
  if (e.pointerType === "mouse") return;
  clearTimeout(doigtT); viseDoigt = true; majGel();
});
addEventListener("pointerup", e => {
  if (e.pointerType === "mouse" || !viseDoigt) return;
  clearTimeout(doigtT); doigtT = setTimeout(() => { viseDoigt = false; majGel(); }, 3000);
});
reperes.addEventListener("focusin", () => { viseClavier = true; majGel(); });
reperes.addEventListener("focusout", () => { viseClavier = false; majGel(); });

function marque() {
  for (const G of etat.groupes) {
    const trouve = !!etat.trouves && G.shops.some(s => etat.trouves.has(s.id));
    G.el.classList.toggle("trouve", trouve);
    G.el.classList.toggle("eteint", !!etat.trouves && !trouve);
    G.el.classList.toggle("actif", G === etat.actif);
  }
}

// ---------- Fiche d'une boutique ----------
function ouvreGroupe(G) {
  if (!M) return;
  quitteVisite(false);
  etat.actif = G;
  corps.classList.add("en-fiche");
  remplitFiche();
  fiche.hidden = false;
  fiche.focus({ preventScroll: true });
  marque();
  vue("fiche");
  majGel();   // la carte ne tourne plus tant que la fiche est ouverte
  const ph = photoDe(G);
  // sans photo : vue presque d'en haut, et une coupe assez large pour que rien ne cache la
  // boutique (tout ce qui dépasse le plafond est retiré entre la caméra et le coffre).
  // avec photo : la caméra plonge vers la boutique sous l'angle de la photo, puis la photo prend le relais
  const p = ph?.vue
    ? { cible: G.centre, az: ph.vue.az, el: ph.vue.el ?? 0.25, dist: ph.vue.dist ?? 20 }
    : plan({ cible: G.centre, el: 1.12, dist: Math.max(30, 24 + G.rayon * 1.6) });
  const duree = 1.8;
  M.vole(p, duree);
  const sousMer = G.centre[1] < M.info.mer + 1;
  M.setCoupe(G.centre, 3.2, Math.max(G.rayon + 8, p.dist * Math.cos(p.el) + 8), sousMer);
  montrePhoto(ph, duree);
}

// ---------- Photo en jeu d'une boutique (fausse 3D) ----------
const photo = document.createElement("div");
photo.className = "photo-shop";
photo.setAttribute("aria-hidden", "true");
photo.innerHTML = "<img alt='' decoding='async'>";
scene.after(photo);
const photoImg = photo.firstChild;
let photoT = 0, photoN = 0;

function photoDe(G) {
  const liste = C.photosShops || [];
  return liste.find(ph => ph.coffre && G.shops.some(s => s.x === ph.coffre[0] && s.y === ph.coffre[1] && s.z === ph.coffre[2])) || null;
}

// la photo arrive en fondu vers la fin du vol, en continuant le zoom de la caméra
async function montrePhoto(ph, duree) {
  cachePhoto(false);
  const n = photoN;
  if (!ph) return;
  photoImg.style.objectPosition = ph.cadre || "";
  photoImg.src = ph.image;
  const charge = photoImg.decode().catch(() => null);
  photoT = setTimeout(async () => {
    await charge;
    if (n !== photoN || !photoImg.complete || !photoImg.naturalWidth) return;
    photo.classList.add("vue");
    hero.classList.add("en-photo");
    photoActive = ph;
    // une fois la photo opaque, inutile de dessiner la 3D derrière ; les objets deviennent cliquables
    photoT = setTimeout(() => { if (n !== photoN) return; M?.veille(true); construitPoints(); }, reduit ? 0 : 1300);
  }, reduit ? 0 : duree * 600);
}

function cachePhoto(vite = true) {
  photoN++;
  clearTimeout(photoT);
  M?.veille(false);
  photo.classList.toggle("vite", vite);
  photo.classList.remove("vue");
  hero.classList.remove("en-photo");
  photoActive = null;
  bulleShop = null;
  points.textContent = "";
  points.classList.remove("vus");
}

// ---------- Objets cliquables sur la photo → bulle avec les infos du shop ----------
const points = document.createElement("div");
points.className = "points-photo";
hero.append(points);
let photoActive = null, bulleShop = null;
const memeCoffre = (s, c) => c && s.x === c[0] && s.y === c[1] && s.z === c[2];

// position d'un point de la photo (en %) à l'écran : la photo est recadrée (object-fit: cover)
function surPhoto(x, y) {
  const W = photo.clientWidth, H = photo.clientHeight, w = photoImg.naturalWidth, h = photoImg.naturalHeight;
  const s = Math.max(W / w, H / h), dw = w * s, dh = h * s;
  const [px, py] = getComputedStyle(photoImg).objectPosition.split(" ").map(v => parseFloat(v) / 100);
  return { x: photo.offsetLeft + (W - dw) * px + dw * x / 100, y: photo.offsetTop + (H - dh) * py + dh * y / 100, taille: dw };
}

function construitPoints() {
  points.textContent = "";
  const ph = photoActive, G = etat.actif;
  if (!ph?.points || !G) return;
  for (const pt of ph.points) {
    const s = G.shops.find(o => memeCoffre(o, pt.coffre));
    if (!s) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "point-photo";
    b.setAttribute("aria-label", `${s.name} : voir le prix`);
    b.addEventListener("click", e => { e.stopPropagation(); ouvreBulle(s, pt, b); });
    b._pt = pt;
    points.append(b);
  }
  placePoints();
  requestAnimationFrame(() => points.classList.add("vus"));
}

function placePoints() {
  // un objet caché sous la fiche n'est pas cliquable (la fiche passe devant)
  const h = hero.getBoundingClientRect(), f = fiche.hidden ? null : fiche.getBoundingClientRect();
  const sousFiche = (x, y) => f && x > f.left - h.left - 6 && x < f.right - h.left + 6 && y > f.top - h.top - 6 && y < f.bottom - h.top + 6;
  for (const b of points.querySelectorAll(".point-photo")) {
    const p = surPhoto(b._pt.x, b._pt.y), d = Math.max(34, Math.round(p.taille * 0.042));
    Object.assign(b.style, { left: `${Math.round(p.x)}px`, top: `${Math.round(p.y)}px`, width: `${d}px`, height: `${d}px` });
    b.hidden = sousFiche(p.x, p.y) || p.y < 70 || p.x < 0 || p.x > h.width;
  }
  const bulle = points.querySelector(".bulle-photo");
  if (bulle) placeBulle(bulle);
}

function ouvreBulle(s, pt, b) {
  points.querySelector(".bulle-photo")?.remove();
  points.querySelectorAll(".point-photo.actif").forEach(o => o.classList.remove("actif"));
  b.classList.add("actif");
  bulleShop = { s, pt, b };
  const bulle = document.createElement("div");
  bulle.className = "bulle-photo";
  bulle.setAttribute("role", "dialog");
  bulle.setAttribute("aria-label", s.name);
  bulle.innerHTML = `<button class="icon-btn bulle-x" type="button" data-fermer-bulle aria-label="Fermer">✕</button>${WC.shopCard(s)}`;
  // pas de stopPropagation : le bouton « + » du panier est géré au niveau du document (app.js)
  bulle.addEventListener("click", e => { if (e.target.closest("[data-fermer-bulle]")) fermeBulle(true); });
  points.append(bulle);
  placeBulle(bulle);
  bulle.querySelector(".bulle-x").focus({ preventScroll: true });
}

// au-dessus de l'objet, sinon en dessous ; jamais sous la fiche (à droite sur grand écran)
function placeBulle(bulle) {
  if (!bulleShop) return;
  const p = surPhoto(bulleShop.pt.x, bulleShop.pt.y), r = Math.max(34, p.taille * 0.042) / 2;
  const L = hero.clientWidth, bw = bulle.offsetWidth, bh = bulle.offsetHeight;
  const droite = large() && !fiche.hidden ? fiche.offsetLeft - 12 : L - 8;
  const x = Math.min(Math.max(8, p.x - bw / 2), Math.max(8, droite - bw));
  let y = p.y - r - 12 - bh;
  if (y < 76) y = p.y + r + 12;
  Object.assign(bulle.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
}

function fermeBulle(rendFocus = false) {
  const b = bulleShop?.b;
  points.querySelector(".bulle-photo")?.remove();
  points.querySelectorAll(".point-photo.actif").forEach(o => o.classList.remove("actif"));
  bulleShop = null;
  if (rendFocus) b?.focus({ preventScroll: true });
}

hero.addEventListener("click", e => { if (bulleShop && !e.target.closest(".bulle-photo, .point-photo")) fermeBulle(); });
addEventListener("resize", () => { if (photoActive) placePoints(); });
document.addEventListener("wc:panier", () => {
  // le panier a changé : on redessine la carte de la bulle (quantités)
  const bulle = points.querySelector(".bulle-photo");
  if (!bulle || !bulleShop) return;
  const s = (WC.shops || []).find(o => o.id === bulleShop.s.id) || bulleShop.s;
  bulleShop.s = s;
  bulle.querySelector(".card")?.remove();
  bulle.insertAdjacentHTML("beforeend", WC.shopCard(s));
});

function remplitFiche() {
  const G = etat.actif;
  if (!G) return;
  const proprios = [...new Set(G.shops.map(s => s.ownerName))];
  const titre = G.shops.length === 1 ? G.shops[0].name : `${G.shops.length} shops`;
  const tri = [...G.shops].sort((a, b) => (b.type === "sell") - (a.type === "sell") || (b.remainingStock > 0) - (a.remainingStock > 0) || a.name.localeCompare(b.name, "fr"));
  const s0 = G.shops[0];
  fiche.setAttribute("tabindex", "-1");
  fiche.classList.remove("reduite");
  fiche.innerHTML = `
    <div class="fiche-tete">
      <div>
        <p class="over">${proprios.length === 1 ? "Boutique de " : "Boutiques de "}${proprios.map(esc).join(" et ")}</p>
        <h2 id="ficheTitre">${esc(titre)}</h2>
        <p>Coffre en <button class="coord fiche-coords" type="button" data-copy="${s0.x} ${s0.y} ${s0.z}" title="Copier les coordonnées">${s0.x} ${s0.y} ${s0.z}</button></p>
      </div>
      <div class="fiche-btns">
        <button class="icon-btn" type="button" data-reduire aria-expanded="true" aria-controls="ficheCorps" aria-label="Liste des produits" title="Réduire ou afficher la liste"><span aria-hidden="true">−</span></button>
        <button class="icon-btn" type="button" data-fermer aria-label="Fermer la fiche">✕</button>
      </div>
    </div>
    <div class="fiche-corps" id="ficheCorps">${tri.map(WC.shopCard).join("")}</div>`;
}

function fermeFiche(retour = true) {
  if (!etat.actif && fiche.hidden) return;
  const el = etat.actif?.el;
  etat.actif = null;
  cachePhoto();
  fiche.hidden = true;
  corps.classList.remove("en-fiche");
  marque();
  majGel();
  if (!retour || !M) return;
  M.setCoupe(null);
  vue("accueil");
  tourne(0.035);
  M.vole(plan({ cible: ACCUEIL.cible, el: ACCUEIL.el, dist: ACCUEIL.dist }), 2.2);
  el?.focus({ preventScroll: true });
}
fiche.addEventListener("click", e => {
  if (e.target.closest("[data-fermer]")) return fermeFiche();
  const r = e.target.closest("[data-reduire]");
  if (!r) return;
  const reduite = fiche.classList.toggle("reduite");
  r.firstElementChild.textContent = reduite ? "+" : "−";
  r.setAttribute("aria-expanded", String(!reduite));
  if (photoActive) placePoints();   // les objets cachés sous la fiche redeviennent cliquables
});

// ---------- Recherche d'objet ----------
const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const effacer = $("#effacer");

function cherche() {
  const q = norm(champ.value);
  effacer.hidden = !q;
  if (!q) { etat.trouves = null; resultats.hidden = true; marque(); return; }
  const ok = s => norm(s.name).includes(q) || norm(s.material.replace(/_/g, " ")).includes(q) || norm(s.cat).includes(q);
  const ici = etat.shops.filter(ok).sort((a, b) => (b.type === "sell") - (a.type === "sell") || (b.remainingStock > 0) - (a.remainingStock > 0) || WC.unit(a) - WC.unit(b));
  const ailleurs = (WC.shops || []).filter(ok).length - ici.length;
  etat.trouves = new Set(ici.map(s => s.id));
  marque();
  let h = "";
  if (!WC.shops) h = `<p class="res-vide">Chargement des boutiques…</p>`;
  else if (!ici.length) h = `<p class="res-vide">Rien sur l'île pour « ${esc(champ.value.trim())} ».</p>`;
  else h = `<ul class="res-liste" role="list">${ici.slice(0, 8).map(s => `<li><button class="res" type="button" data-shop="${esc(s.id)}">
      ${WC.icon(s.material)}<b>${esc(s.name)}</b>
      <small>${s.type === "buy" ? "On rachète" : s.remainingStock > 0 ? `${WC.num(s.remainingStock)} en stock` : "Rupture"} · ${esc(s.ownerName)}</small>
      <em>${WC.money(WC.unit(s))}</em></button></li>`).join("")}</ul>`;
  if (ici.length > 8) h += `<p class="res-plus">et ${ici.length - 8} autre${ici.length - 8 > 1 ? "s" : ""}, allumé${ici.length - 8 > 1 ? "s" : ""} sur la maquette</p>`;
  if (ailleurs > 0) h += `<p class="res-plus">${ailleurs} autre${ailleurs > 1 ? "s" : ""} de nos shops hors de l'île · <a href="/prix/?q=${encodeURIComponent(champ.value.trim())}">voir les prix</a></p>`;
  resultats.innerHTML = h;
  resultats.hidden = false;
}
champ.addEventListener("input", cherche);
champ.addEventListener("focus", () => { if (champ.value) cherche(); });
effacer.addEventListener("click", () => { champ.value = ""; cherche(); champ.focus(); });
resultats.addEventListener("click", e => {
  const b = e.target.closest("[data-shop]");
  if (!b) return;
  const G = etat.groupes.find(g => g.shops.some(s => s.id === b.dataset.shop));
  resultats.hidden = true;
  if (G) ouvreGroupe(G);
});
$("#chercher").addEventListener("submit", e => {
  e.preventDefault();
  resultats.querySelector("[data-shop]")?.click();
});
document.addEventListener("click", e => { if (!e.target.closest("#chercher")) resultats.hidden = true; });

// ---------- Visite guidée ----------
function lanceVisite() {
  if (!M || !C.visite?.length) return;
  fermeFiche(false);
  resultats.hidden = true;
  corps.classList.add("en-visite");
  $("#chercher").classList.add("ferme");
  vue("visite");
  tourne(0.008);
  etat.visite = { i: -1, pause: false, minuteur: 0, debut: 0, reste: DUREE_ETAPE };
  etape(0);
  visite.hidden = false;
  visite.querySelector("[data-v=suiv]")?.focus({ preventScroll: true });
}

function etape(i) {
  const v = etat.visite, E = C.visite;
  if (!v) return;
  if (i >= E.length) { quitteVisite(); return; }
  v.i = Math.max(0, i);
  const e = E[v.i];
  M.vole(plan(e), v.i === 0 ? 2.4 : 3);
  M.setCoupe(e.coupe ? e.cible : null, e.coupe || 4, 24);
  const fin = v.i === E.length - 1;
  visite.classList.toggle("pause", v.pause);
  visite.style.setProperty("--duree", DUREE_ETAPE + "s");
  visite.innerHTML = `
    <p class="over">Visite guidée · ${v.i + 1} / ${E.length}</p>
    <h2>${esc(e.titre)}</h2>
    <p>${esc(e.texte)}</p>
    <div class="visite-etapes" aria-hidden="true">${E.map((_, k) => `<i class="${k < v.i ? "fait" : k === v.i ? "encours" : ""}"></i>`).join("")}</div>
    <div class="visite-btns">
      <button class="icon-btn" type="button" data-v="prec" aria-label="Étape précédente"${v.i === 0 ? " disabled" : ""}>‹</button>
      <button class="btn btn-accent" type="button" data-v="suiv">${fin ? "Terminer" : "Suivant ›"}</button>
      <button class="icon-btn" type="button" data-v="pause" aria-label="${v.pause ? "Reprendre" : "Pause"}">${v.pause ? "▶" : "❚❚"}</button>
      <button class="btn btn-sm fermer" type="button" data-v="quitter">Quitter</button>
    </div>`;
  v.reste = DUREE_ETAPE;
  programme();
}

function programme() {
  const v = etat.visite;
  clearTimeout(v.minuteur);
  if (v.pause) return;
  v.debut = performance.now();
  v.minuteur = setTimeout(() => etape(v.i + 1), v.reste * 1000);
}

function pause() {
  const v = etat.visite;
  v.pause = !v.pause;
  if (v.pause) { clearTimeout(v.minuteur); v.reste = Math.max(0.5, v.reste - (performance.now() - v.debut) / 1000); }
  else programme();
  visite.classList.toggle("pause", v.pause);
  const b = visite.querySelector("[data-v=pause]");
  b.textContent = v.pause ? "▶" : "❚❚";
  b.setAttribute("aria-label", v.pause ? "Reprendre" : "Pause");
}

function quitteVisite(retour = true) {
  const v = etat.visite;
  if (!v) return;
  clearTimeout(v.minuteur);
  etat.visite = null;
  visite.hidden = true;
  corps.classList.remove("en-visite");
  $("#chercher").classList.remove("ferme");
  if (!retour) return;
  M.setCoupe(null);
  vue("accueil");
  tourne(0.035);
  M.vole(plan({ cible: ACCUEIL.cible, el: ACCUEIL.el, dist: ACCUEIL.dist }), 2.6);
  $("#visiteBtn").focus({ preventScroll: true });
}

visite.addEventListener("click", e => {
  const b = e.target.closest("[data-v]");
  if (!b || !etat.visite) return;
  const a = b.dataset.v;
  if (a === "suiv") etape(etat.visite.i + 1);
  else if (a === "prec") etape(etat.visite.i - 1);
  else if (a === "pause") pause();
  else quitteVisite();
});
$("#visiteBtn").addEventListener("click", lanceVisite);

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!resultats.hidden) { resultats.hidden = true; return; }
  if (bulleShop) { fermeBulle(true); return; }
  if (etat.visite) quitteVisite();
  else if (etat.actif) fermeFiche();
});
