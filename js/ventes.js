// =====================================================================
//  MEILLEURES VENTES (/ventes/)
//  Shops : /shop/prices donne les ventes des 24 h et des 7 jours, sans le nom des objets.
//  HDV   : l'API ne donne que les 30 dernières minutes. Le relevé automatique
//          (.github/workflows/ventes-hdv.yml) garde 7 jours dans la branche « donnees ».
// =====================================================================
const { api, money, num, esc, icon, isOurs } = window.WC;
const $ = s => document.querySelector(s);
const HISTORIQUE = `https://raw.githubusercontent.com/${window.CONFIG.github.depot}/donnees/ventes-hdv.json`;
const SIMPLE = "44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a";   // clé d'un objet sans nom ni enchantement
const JOUR = 864e5, COURT = 15;
// Nom des groupes d'objets spéciaux qu'on ne sait pas distinguer
const GROUPES = {
  ENCHANTED_BOOK: "Livres enchantés", POTION: "Potions et boosters", TIPPED_ARROW: "Flèches à effet",
  COD: "Poissons spéciaux (morue)", SALMON: "Poissons spéciaux (saumon)",
  PUFFERFISH: "Poissons spéciaux (poisson-globe)", TROPICAL_FISH: "Poissons spéciaux (tropical)",
};
const V = { periode: "24h", tri: "ventes", tout: { shops: false, hdv: false }, prix: null, hdv: null, depuis: null, nous: new Map() };

const pos = v => Math.max(0, Number(v) || 0);
const materiau = m => (/^[A-Z0-9_]{1,64}$/.test(m) ? m : "BARRIER");
const lisible = m => { const t = m.toLowerCase().replace(/_/g, " "); return t[0].toUpperCase() + t.slice(1); };
const s = (n, mot) => `${num(n)} ${mot}${n > 1 ? "s" : ""}`;
const mediane = l => { const t = [...l].sort((a, b) => a - b); return t[t.length >> 1]; };

async function toutLire(chemin, cle, pas, max) {
  const out = [];
  for (let o = 0; o < max; o += pas) {
    const page = (await api(`${chemin}?limit=${pas}&offset=${o}`))?.[cle];
    if (!Array.isArray(page)) throw new Error(`${chemin} : réponse inattendue`);
    out.push(...page);
    if (page.length < pas) break;
  }
  return out;
}

// Retrouve le nom d'un objet spécial : le seul nom, parmi les shops du même matériau, dont les
// prix collent aux prix mini et maxi annoncés. Sinon null : mieux vaut un groupe qu'un faux nom.
function nomSpecial(p, noms) {
  const lo = pos(p.currentLowestPrice), hi = pos(p.currentHighestPrice), e = [...noms];
  if (!lo || e.length < 2) return null;
  const egal = (a, b) => Math.abs(a - b) <= 1e-3 + b * 1e-4;
  const exacts = e.filter(([, l]) => l.some(x => egal(x.u, lo)) && l.some(x => egal(x.u, hi))
    && l.every(x => !x.actif || (x.u >= lo * .9999 && x.u <= hi * 1.0001)));
  if (exacts.length) return exacts.length === 1 ? exacts[0][0] : null;
  const proches = e.filter(([, l]) => { const m = mediane(l.map(x => x.u)); return m >= lo / 2 && m <= hi * 2; });
  return proches.length === 1 ? proches[0][0] : null;
}

function rangeShops(prix, shops) {
  const parMat = new Map();
  V.nous = new Map();
  for (const x of shops) {
    const m = materiau(x?.material), nom = String(x?.name || lisible(m)), u = pos(x?.price) / Math.max(1, pos(x?.stackAmount));
    if (!parMat.has(m)) parMat.set(m, new Map());
    const noms = parMat.get(m);
    if (!noms.has(nom)) noms.set(nom, []);
    noms.get(nom).push({ u, actif: pos(x?.remainingStock) > 0 });
    if (x?.type === "sell" && isOurs(x?.ownerName) && pos(x?.remainingStock) > 0) V.nous.set(`${m}|${nom}`, nom);
  }
  const lignes = new Map();
  for (const p of prix) {
    if (!pos(p?.sales7d)) continue;
    const [brut, cle] = String(p.itemKey).split(":"), m = materiau(brut.toUpperCase());
    const noms = parMat.get(m) || new Map();
    const courant = [...noms].sort((a, b) => b[1].length - a[1].length)[0]?.[0] || lisible(m);
    const special = cle === SIMPLE ? null : nomSpecial(p, noms);
    const nom = cle === SIMPLE ? courant : special || GROUPES[m] || (noms.size > 1 ? `${courant} (spécial)` : courant);
    const id = `${m}|${nom}`;
    const l = lignes.get(id) || { id, m, nom, "24h": { ventes: 0, qte: 0, argent: 0 }, "7j": { ventes: 0, qte: 0, argent: 0 } };
    for (const [k, suf] of [["24h", "24h"], ["7j", "7d"]]) {
      l[k].ventes += pos(p[`sales${suf}`]); l[k].qte += pos(p[`volume${suf}`]);
      l[k].argent += pos(p[`volume${suf}`]) * pos(p[`average${suf}`]);
    }
    lignes.set(id, l);
  }
  return [...lignes.values()];
}

// ---------- HDV : historique + 30 dernières minutes ----------
async function chargeHdv() {
  const [hist, direct] = await Promise.all([
    fetch(HISTORIQUE, { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    toutLire("/module/hdv/sales", "sales", 250, 5000).catch(() => null),
  ]);
  if (!hist && !direct) throw new Error("HDV injoignable");
  const ventes = new Map();
  for (const v of Array.isArray(hist?.ventes) ? hist.ventes : []) {
    ventes.set(String(v?.id), { t: Date.parse(v?.t), nom: String(v?.n || ""), m: materiau(v?.m), q: Math.max(1, pos(v?.q)), p: pos(v?.p) });
  }
  for (const v of direct || []) {
    const p = pos(v?.price), u = pos(v?.unitPrice);
    ventes.set(String(v?.saleId ?? v?.id), { t: Date.parse(v?.soldAt), nom: String(v?.name || ""), m: materiau(v?.material), q: Math.max(1, pos(v?.amount) || (u ? Math.round(p / u) : 1)), p });
  }
  V.hdv = [...ventes.values()].filter(v => Number.isFinite(v.t));
  V.depuis = Number.isFinite(Date.parse(hist?.depuis)) ? Date.parse(hist.depuis) : null;
}
function rangeHdv() {
  const debut = Date.now() - (V.periode === "24h" ? JOUR : 7 * JOUR), lignes = new Map();
  for (const v of V.hdv) {
    if (v.t < debut) continue;
    const nom = v.nom || lisible(v.m), id = `${v.m}|${nom}`;
    const l = lignes.get(id) || { id, m: v.m, nom, [V.periode]: { ventes: 0, qte: 0, argent: 0 } };
    const c = l[V.periode];
    c.ventes++; c.qte += v.q; c.argent += v.p;
    lignes.set(id, l);
  }
  return [...lignes.values()];
}

// ---------- Affichage ----------
function ligne(l, i, max) {
  const c = l[V.periode], prix = c.qte ? c.argent / c.qte : null, nous = V.nous.get(l.id);
  const [fort, reste] = V.tri === "ventes" ? [s(c.ventes, "vente"), s(c.qte, "objet")]
    : V.tri === "qte" ? [s(c.qte, "objet"), s(c.ventes, "vente")]
      : [money(Math.round(c.argent)), s(c.ventes, "vente")];
  return `<li class="vt-ligne">
    <span class="vt-rang${i < 3 ? ` vt-r${i + 1}` : ""}">${i + 1}</span>
    <span class="slot">${icon(l.m === "PLAYER_HEAD" ? "BUNDLE" : l.m)}</span>
    <div class="vt-nom"><b>${esc(l.nom)}</b>
      <small>${prix != null ? `${money(prix)} en moyenne` : ""}${nous ? ` · <a href="/prix/?q=${encodeURIComponent(nous)}">On en vend</a>` : ""}</small>
      <i class="vt-barre" style="width:${Math.max(2, c[V.tri] / max * 100).toFixed(1)}%"></i></div>
    <div class="vt-chiffre"><b>${fort}</b><small>${reste}</small></div>
  </li>`;
}
function dessine(boite, cle, lignes, vide) {
  const k = V.periode, t = V.tri;
  const liste = lignes.filter(l => l[k].ventes > 0).sort((a, b) => b[k][t] - a[k][t] || b[k].argent - a[k].argent || a.nom.localeCompare(b.nom, "fr"));
  if (!liste.length) { boite.innerHTML = `<p class="empty">${vide}</p>`; return; }
  const vue = V.tout[cle] ? liste : liste.slice(0, COURT);
  boite.innerHTML = `<ol class="vt-liste">${vue.map((l, i) => ligne(l, i, liste[0][k][t] || 1)).join("")}</ol>`
    + (liste.length > COURT ? `<button class="btn btn-sm vt-plus" type="button" data-vt-tout="${cle}">${V.tout[cle] ? "Voir moins" : `Voir les ${num(liste.length)} objets`}</button>` : "");
}
const ERREUR = `Impossible de joindre l'API VikingCraft pour l'instant.<br><br><button class="btn" type="button" data-vt-retry>Réessayer</button>`;
function affiche() {
  const mots = V.periode === "24h" ? "ces dernières 24 heures" : "ces 7 derniers jours";
  if (V.prix) { dessine($("#vtShops"), "shops", V.prix, `Aucune vente ${mots}.`); $("#vtInfoShops").textContent = `Tous les shops du serveur, ${mots}`; }
  if (V.hdv) {
    const plein = V.depuis && Date.now() - V.depuis >= (V.periode === "24h" ? JOUR : 7 * JOUR);
    dessine($("#vtHdv"), "hdv", rangeHdv(), V.depuis ? "Aucune vente relevée pour l'instant." : "Aucune vente dans les 30 dernières minutes.");
    // on dit toujours ce que le classement couvre vraiment
    $("#vtInfoHdv").textContent = plein ? `Ventes relevées ${mots}`
      : V.depuis ? `Ventes relevées depuis le ${new Date(V.depuis).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`
        : "Ventes des 30 dernières minutes seulement";
  }
}

async function charge() {
  const shops = Promise.all([toutLire("/module/shop/prices", "prices", 250, 10000), toutLire("/module/shop/shops", "shops", 500, 20000)])
    .then(([p, l]) => { V.prix = rangeShops(p, l); })
    .catch(e => { console.error(e); if (!V.prix) $("#vtShops").innerHTML = `<p class="empty">${ERREUR}</p>`; });
  const hdv = chargeHdv().catch(e => { console.error(e); if (!V.hdv) $("#vtHdv").innerHTML = `<p class="empty">${ERREUR}</p>`; });
  shops.then(affiche); hdv.then(affiche);
  await Promise.all([shops, hdv]);
  if (V.prix || V.hdv) $("#vtMaj").textContent = `Mis à jour à ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.`;
}

$("#main").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.vtPeriode) V.periode = d.vtPeriode;
  else if (d.vtTri) V.tri = d.vtTri;
  else if (d.vtTout) V.tout[d.vtTout] = !V.tout[d.vtTout];
  else if (d.vtRetry !== undefined) { charge(); return; }
  else return;
  for (const x of document.querySelectorAll("[data-vt-periode],[data-vt-tri]")) {
    const on = x.dataset.vtPeriode === V.periode || x.dataset.vtTri === V.tri;
    x.classList.toggle("on", on); x.setAttribute("aria-pressed", on);
  }
  affiche();
  if (d.vtTout) $(`[data-vt-tout="${d.vtTout}"]`)?.focus({ preventScroll: true });
});
charge();
setInterval(() => { if (!document.hidden) charge(); }, 300e3);
