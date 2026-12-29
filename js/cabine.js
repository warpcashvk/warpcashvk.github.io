// =====================================================================
//  Cabine d'essayage : le skin du joueur en 3D + les armures du serveur.
//  Les armures viennent de data/cabine.json (généré par outils/cabine.py).
//  Unités : 1 = 1 pixel de skin (un joueur fait 32 de haut).
// =====================================================================
import * as THREE from "./vendor/three.module.min.js";

const $ = s => document.querySelector(s);
const WC = window.WC || {};
const esc = WC.esc || (s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`));
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TEX = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.1/assets/minecraft/textures/";
const PIECES = [
  ["casque", "Casque", "item/leather_helmet"],
  ["plastron", "Plastron", "item/leather_chestplate"],
  ["jambieres", "Jambières", "item/leather_leggings"],
  ["bottes", "Bottes", "item/leather_boots"],
];
const PSEUDO_OK = /^[A-Za-z0-9_]{3,16}$/;
// icône vanilla de chaque type d'outil (le bouclier n'en a pas : dessiné en CSS)
const ICONES_OUTILS = {
  sword: "item/iron_sword", greatsword: "item/netherite_sword", axe: "item/iron_axe", pickaxe: "item/iron_pickaxe",
  shovel: "item/iron_shovel", hoe: "item/iron_hoe", hammer: "item/mace", mace: "item/mace", scythe: "item/netherite_hoe",
  spear: "item/arrow", trident: "item/trident", staff: "item/blaze_rod", bow: "item/bow",
  crossbow: "item/crossbow_standby", fishing_rod: "item/fishing_rod",
};
const icoOutil = o => ICONES_OUTILS[o]
  ? `<img src="${TEX + ICONES_OUTILS[o]}.png" alt="" width="28" height="28">`
  : `<span class="ico-bouclier" aria-hidden="true"></span>`;
const mainDe = o => (o === "shield" ? "gauche" : "droite");

const vue = $("#cabineVue"), charge = $("#cabineCharge"), etatPseudo = $("#pseudoEtat");
const champ = $("#pseudo"), filtre = $("#filtre"), liste = $("#tenues"), portee = $("#portee");
let tenues = [], nomsOutils = {}, onglet = "armures", typeOutil = "sword";
const porte = { casque: null, plastron: null, jambieres: null, bottes: null };   // id de la tenue par pièce
const mains = { droite: null, gauche: null, tete: null, dos: null };   // { id: tenue, o: objet } par main, et cosmétiques portés
const EMPLACEMENTS = { droite: "Main droite", gauche: "Main gauche", tete: "Sur la tête", dos: "Dans le dos" };
let cartes = {}, typeCosm = "tete";   // cartes légendaires (tenues dans la main droite)

// ---------- 3D ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
vue.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 1, 400);
camera.position.set(0, 17, 92);
camera.lookAt(0, 14.5, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 2.1));
const soleil = new THREE.DirectionalLight(0xffffff, 1.4);
soleil.position.set(-30, 50, 60);
scene.add(soleil);

// ombre douce au sol
{
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  sol.rotation.x = -Math.PI / 2; sol.position.y = -0.6;
  scene.add(sol);
}

// UV « en boîte » de Minecraft (même découpage que les skins et les armures)
function boite(w, h, d, u, v, gonfle, tw, th) {
  const g = new THREE.BoxGeometry(w + gonfle * 2, h + gonfle * 2, d + gonfle * 2);
  const f = (x1, y1, x2, y2) => [[x1 / tw, 1 - y2 / th], [x2 / tw, 1 - y2 / th], [x2 / tw, 1 - y1 / th], [x1 / tw, 1 - y1 / th]];
  const dessus = f(u + d, v, u + d + w, v + d), dessous = f(u + d + w, v, u + d + w * 2, v + d);
  const gauche = f(u, v + d, u + d, v + d + h), face = f(u + d, v + d, u + d + w, v + d + h);
  const droite = f(u + d + w, v + d, u + d * 2 + w, v + d + h), dos = f(u + d * 2 + w, v + d, u + d * 2 + w * 2, v + d + h);
  const ordre = q => [q[3], q[2], q[0], q[1]];
  const faces = [ordre(droite), ordre(gauche), ordre(dessus), [dessous[0], dessous[1], dessous[3], dessous[2]], ordre(face), ordre(dos)];
  g.setAttribute("uv", new THREE.Float32BufferAttribute(faces.flat(2), 2));
  return g;
}
const matTexture = tex => new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.1, side: THREE.DoubleSide });
const pixel = tex => { tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; return tex; };

// articulations : tête, corps, bras et jambes (le joueur regarde vers +z, sa droite est en -x)
const joueur = new THREE.Group();
scene.add(joueur);
const os = {
  tete: new THREE.Group(), corps: new THREE.Group(),
  brasD: new THREE.Group(), brasG: new THREE.Group(), jambeD: new THREE.Group(), jambeG: new THREE.Group(),
};
os.tete.position.set(0, 24, 0); os.corps.position.set(0, 24, 0);
os.brasD.position.set(-5, 22, 0); os.brasG.position.set(5, 22, 0);
os.jambeD.position.set(-1.9, 12, 0); os.jambeG.position.set(1.9, 12, 0);
Object.values(os).forEach(o => joueur.add(o));

const calques = { skin: [], haut: [], bas: [] };
const vide = (k) => { calques[k].forEach(m => { m.parent.remove(m); m.geometry.dispose(); }); calques[k] = []; };
const pose = (k, parent, geo, mat, x, y, z, miroir = false) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (miroir) m.scale.x = -1;
  parent.add(m);
  calques[k].push(m);
  return m;
};

// ---------- Skin ----------
let skinMat = null, fin = false;
function construitSkin(img) {
  vide("skin");
  const tw = 64, th = img.height >= 64 ? 64 : 32, ancien = th === 32;
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const k = img.width / 64;
  // bras fins (Alex) : la dernière colonne du bras droit est transparente
  fin = !ancien && x.getImageData(54 * k, 20 * k, 1, 1).data[3] === 0 && x.getImageData(55 * k, 31 * k, 1, 1).data[3] === 0;
  const tex = pixel(new THREE.CanvasTexture(c));
  skinMat?.map?.dispose();
  skinMat = matTexture(tex);
  const b = (w, h, d, u, v, g = 0) => boite(w, h, d, u, v, g, tw, th);
  const bw = fin ? 3 : 4, bx = fin ? 0.5 : 1;
  pose("skin", os.tete, b(8, 8, 8, 0, 0), skinMat, 0, 4, 0);
  pose("skin", os.tete, b(8, 8, 8, 32, 0, 0.5), skinMat, 0, 4, 0);
  pose("skin", os.corps, b(8, 12, 4, 16, 16), skinMat, 0, -6, 0);
  pose("skin", os.brasD, b(bw, 12, 4, 40, 16), skinMat, -bx, -4, 0);
  pose("skin", os.jambeD, b(4, 12, 4, 0, 16), skinMat, 0, -6, 0);
  if (ancien) {
    // vieux skin 64×32 : le côté gauche est le reflet du côté droit
    pose("skin", os.brasG, b(4, 12, 4, 40, 16), skinMat, 1, -4, 0, true);
    pose("skin", os.jambeG, b(4, 12, 4, 0, 16), skinMat, 0, -6, 0, true);
  } else {
    pose("skin", os.corps, b(8, 12, 4, 16, 32, 0.25), skinMat, 0, -6, 0);
    pose("skin", os.brasD, b(bw, 12, 4, 40, 32, 0.25), skinMat, -bx, -4, 0);
    pose("skin", os.brasG, b(bw, 12, 4, 32, 48), skinMat, bx, -4, 0);
    pose("skin", os.brasG, b(bw, 12, 4, 48, 48, 0.25), skinMat, bx, -4, 0);
    pose("skin", os.jambeD, b(4, 12, 4, 0, 32, 0.25), skinMat, 0, -6, 0);
    pose("skin", os.jambeG, b(4, 12, 4, 16, 48), skinMat, 0, -6, 0);
    pose("skin", os.jambeG, b(4, 12, 4, 0, 48, 0.27), skinMat, 0, -6, 0);
  }
}

// ---------- Armures (calques « haut » = casque/plastron/bottes, « bas » = jambières) ----------
const textures = new Map();
const chargeTex = url => {
  if (!textures.has(url)) textures.set(url, new THREE.TextureLoader().loadAsync(url).then(t => matTexture(pixel(t))));
  return textures.get(url);
};
let tour = 0;
async function construitArmure() {
  const n = ++tour;
  const dossier = id => `/img/cabine/${id}/`;
  const haut = {}, bas = porte.jambieres ? await chargeTex(dossier(porte.jambieres) + "bas.png") : null;
  for (const p of ["casque", "plastron", "bottes"]) if (porte[p]) haut[p] = await chargeTex(dossier(porte[p]) + "haut.png");
  if (n !== tour) return;   // un autre choix est arrivé entre-temps
  vide("haut"); vide("bas");
  // les armures gardent des bras larges, comme en jeu
  // pièces qui se touchent (jambe contre jambe, bras contre torse) : chacune est gonflée d'un poil
  // de plus que sa voisine, sinon leurs faces sont dans le même plan et scintillent
  const b = (w, h, d, u, v, g) => boite(w, h, d, u, v, g, 64, 32);
  // un chapeau prend la place du casque
  if (haut.casque && !mains.tete) pose("haut", os.tete, b(8, 8, 8, 0, 0, 1), haut.casque, 0, 4, 0);
  if (haut.plastron) {
    pose("haut", os.corps, b(8, 12, 4, 16, 16, 1), haut.plastron, 0, -6, 0);
    pose("haut", os.brasD, b(4, 12, 4, 40, 16, 1.04), haut.plastron, -1, -4, 0);
    pose("haut", os.brasG, b(4, 12, 4, 40, 16, 1.07), haut.plastron, 1, -4, 0, true);
  }
  if (haut.bottes) {
    pose("haut", os.jambeD, b(4, 12, 4, 0, 16, 1.015), haut.bottes, 0, -6, 0);
    pose("haut", os.jambeG, b(4, 12, 4, 0, 16, 1.03), haut.bottes, 0, -6, 0, true);
  }
  if (bas) {
    pose("bas", os.corps, b(8, 12, 4, 16, 16, 0.5), bas, 0, -6, 0);
    pose("bas", os.jambeD, b(4, 12, 4, 0, 16, 0.52), bas, 0, -6, 0);
    pose("bas", os.jambeG, b(4, 12, 4, 0, 16, 0.54), bas, 0, -6, 0, true);
  }
}

// ---------- Objets en main (modèles Blockbench du pack) ----------
// main = groupe accroché au bras, placé et tourné comme en jeu (ItemInHandLayer)
const main = {};
for (const [cote, bras, sx] of [["droite", os.brasD, -1], ["gauche", os.brasG, 1]]) {
  const g = new THREE.Group();
  g.position.set(sx, -10, 2);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  bras.add(g);
  main[cote] = g;
}
// cosmétiques : posés comme un objet « sur la tête » en jeu (CustomHeadLayer) ; ceux du dos suivent le corps
for (const [ou, parent] of [["tete", os.tete], ["dos", os.corps]]) {
  const g = new THREE.Group();
  g.position.set(0, 4, 0);
  g.rotation.y = Math.PI;
  g.scale.setScalar(0.625);
  parent.add(g);
  main[ou] = g;
}
const modeles = new Map(), texOutils = new Map();
const chargeModele = url => {
  if (!modeles.has(url)) modeles.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); }));
  return modeles.get(url);
};
const matOutil = (url, images, recto) => {
  if (!texOutils.has(url)) texOutils.set(url, new THREE.TextureLoader().loadAsync(url).then(t => {
    pixel(t);
    if (images > 1) { t.repeat.set(1, 1 / images); t.offset.set(0, 1 - 1 / images); }   // texture animée : 1re image
    const mat = matTexture(t);
    if (recto) mat.side = THREE.FrontSide;
    return mat;
  }));
  return texOutils.get(url);
};
// coins de chaque face (haut-gauche, haut-droite, bas-droite, bas-gauche), comme Minecraft
const COINS = {
  north: (a, b) => [[b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], a[2]], [b[0], a[1], a[2]]],
  south: (a, b) => [[a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]],
  east: (a, b) => [[b[0], b[1], b[2]], [b[0], b[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]]],
  west: (a, b) => [[a[0], b[1], a[2]], [a[0], b[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], a[2]]],
  up: (a, b) => [[a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]],
  down: (a, b) => [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]]],
};
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
async function construitObjet(base, m) {
  const parTex = {};
  for (const e of m.elements) {
    let tourne = null;
    if (e.rotation) {
      const o = new THREE.Vector3(...e.rotation.origin);
      const q = new THREE.Quaternion().setFromAxisAngle(AXES[e.rotation.axis], e.rotation.angle * Math.PI / 180);
      tourne = p => p.sub(o).applyQuaternion(q).add(o);
    }
    for (const [nom, f] of Object.entries(e.faces)) {
      const coins = COINS[nom]?.(e.from, e.to);
      if (!coins) continue;
      const [u1, v1, u2, v2] = f.uv;
      const uv = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]];
      const k = ((f.r || 0) / 90) & 3;
      const t = (parTex[f.t] ||= { pos: [], uv: [] });
      const sommets = coins.map((c, i) => {
        const p = new THREE.Vector3(...c);
        if (tourne) tourne(p);
        return { p, uv: uv[(i - k + 4) % 4] };
      });
      for (const i of [0, 3, 2, 0, 2, 1]) {
        t.pos.push(sommets[i].p.x, sommets[i].p.y, sommets[i].p.z);
        t.uv.push(sommets[i].uv[0] / 16, 1 - sommets[i].uv[1] / 16);
      }
    }
  }
  const g = new THREE.Group();
  for (const [cle, d] of Object.entries(parTex)) {
    const tx = m.textures[cle];
    if (!tx) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(d.pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, await matOutil(base + tx.url, tx.images, m.recto));
    mesh.position.set(-8, -8, -8);
    g.add(mesh);
  }
  return g;
}
// ---------- Vignettes : chaque objet dessiné comme dans l'inventaire du jeu ----------
const vignettes = new Map(), pretes = new Map();   // "id.outil" → promesse d'image / image prête (data URL)
let peintre = null, fileVignettes = Promise.resolve();
function prepPeintre() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(96, 96, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xffffff, 0x9aa0aa, 2.2));
  const l = new THREE.DirectionalLight(0xffffff, 1.2);
  l.position.set(-1, 2, 3);
  s.add(l);
  return { r, s, cam: new THREE.OrthographicCamera(-8, 8, 8, -8, -100, 100) };
}
function vignette(id, o) {
  const cle = `${id}.${o}`;
  if (!vignettes.has(cle)) {
    // une seule à la fois : les modèles se chargent et se dessinent à la file
    const p = fileVignettes.then(async () => {
      const base = `/img/cabine/${id}/`;
      const m = await chargeModele(`${base}outils/${o}.json`);
      const objet = await construitObjet(base, m);
      const d = m.gui || {};
      const t = d.translation || [0, 0, 0], r = d.rotation || [0, 0, 0], sc = d.scale || [1, 1, 1], rad = Math.PI / 180;
      const g = new THREE.Group();
      g.position.set(...t);
      g.rotation.set(r[0] * rad, r[1] * rad, r[2] * rad, "XYZ");
      g.scale.set(...sc);
      g.add(objet);
      peintre ||= prepPeintre();
      peintre.s.add(g);
      // cadrage sur l'objet (certains dépassent la case de l'inventaire)
      g.updateMatrixWorld(true);
      const boite = new THREE.Box3().setFromObject(g), c = boite.getCenter(new THREE.Vector3()), dim = boite.getSize(new THREE.Vector3());
      const demi = Math.max(dim.x, dim.y) / 2 * 1.08 || 8;
      Object.assign(peintre.cam, { left: c.x - demi, right: c.x + demi, top: c.y + demi, bottom: c.y - demi });
      peintre.cam.position.set(0, 0, 50);
      peintre.cam.updateProjectionMatrix();
      peintre.r.render(peintre.s, peintre.cam);
      const url = peintre.r.domElement.toDataURL("image/png");
      peintre.s.remove(g);
      g.traverse(x => x.geometry?.dispose());
      pretes.set(cle, url);
      return url;
    });
    fileVignettes = p.catch(() => {});
    vignettes.set(cle, p);
  }
  return vignettes.get(cle);
}
// remplace les icônes génériques par la vraie vignette, au fur et à mesure qu'elles arrivent à l'écran
const guetteur = new IntersectionObserver(entrees => {
  for (const e of entrees) {
    if (!e.isIntersecting) continue;
    guetteur.unobserve(e.target);
    const [id, o] = e.target.dataset.vignette.split("|");
    vignette(id, o).then(url => {
      const img = document.createElement("img");
      img.src = url; img.alt = ""; img.width = img.height = 40; img.className = "vignette";
      if (e.target.isConnected) e.target.replaceWith(img);
    }).catch(() => {});
  }
}, { rootMargin: "200px" });
const icoArme = (id, o) => pretes.has(`${id}.${o}`)
  ? `<img class="vignette" src="${pretes.get(`${id}.${o}`)}" alt="" width="40" height="40">`
  : `<span class="vignette-attente" data-vignette="${esc(id)}|${o}">${icoOutil(o)}</span>`;
const guetteVignettes = racine => racine.querySelectorAll("[data-vignette]").forEach(el => guetteur.observe(el));

let tourMains = 0;
async function construitMains() {
  const n = ++tourMains;
  const prets = {};
  for (const cote in mains) {
    const h = mains[cote];
    if (!h) continue;
    try {
      const base = `/img/cabine/${h.id}/`;
      const m = await chargeModele(`${base}outils/${h.o}.json`);
      const objet = await construitObjet(base, m);
      // réglage « en main » du modèle ; la main gauche est le miroir de la droite
      const d = m.porte || (cote === "droite" ? m.droite : m.gauche || m.droite) || {};
      const t = d.translation || [0, 0, 0], r = d.rotation || [0, 0, 0], s = d.scale || [1, 1, 1];
      const g = cote === "gauche" ? -1 : 1, rad = Math.PI / 180;
      const affichage = new THREE.Group();
      affichage.position.set(t[0] * g, t[1], t[2]);
      affichage.rotation.set(r[0] * rad, r[1] * rad * g, r[2] * rad * g, "XYZ");
      affichage.scale.set(...s);
      affichage.add(objet);
      prets[cote] = affichage;
    } catch (e) { console.warn("objet introuvable", h, e); }
  }
  if (n !== tourMains) return;
  resize();
  for (const cote in mains) {
    main[cote].children.forEach(c => { c.traverse(o => o.geometry?.dispose()); main[cote].remove(c); });
    if (prets[cote]) main[cote].add(prets[cote]);
  }
}

// ---------- Rotation à la souris / au doigt, animation ----------
let angle = -0.45, vitesse = 0, glisse = null, inactif = 0, marche = false, tMarche = 0;
renderer.domElement.style.touchAction = "pan-y";
renderer.domElement.addEventListener("pointerdown", e => { glisse = { x: e.clientX, a: angle, t: performance.now() }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener("pointermove", e => {
  if (!glisse) return;
  const a = glisse.a + (e.clientX - glisse.x) * 0.012;
  vitesse = (a - angle) / Math.max(0.016, (performance.now() - glisse.t) / 1000);
  glisse.t = performance.now();
  angle = a; glisse.a = a; glisse.x = e.clientX;
});
const lache = () => { glisse = null; inactif = 0; };
renderer.domElement.addEventListener("pointerup", lache);
renderer.domElement.addEventListener("pointercancel", lache);

const resize = () => {
  const w = Math.max(1, vue.clientWidth), h = Math.max(1, vue.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // sur un écran étroit, on recule pour garder le perso entier
  // … et un peu plus avec un chapeau ou des ailes
  camera.position.z = (mains.tete || mains.dos ? 110 : 92) * Math.max(1, 0.75 / camera.aspect);
  camera.updateProjectionMatrix();
};
new ResizeObserver(resize).observe(vue);
resize();

let visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(vue);
const horloge = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, horloge.getDelta()), t = horloge.elapsedTime;
  if (!visible || document.hidden) return;
  if (!glisse) {
    inactif += dt;
    angle += vitesse * dt;
    vitesse *= Math.pow(0.04, dt);
    if (inactif > 2.5 && !reduit) angle += dt * 0.35;   // tourne doucement tout seul
  }
  joueur.rotation.y = angle;
  // un bras qui tient un objet se lève un peu vers l'avant, comme en jeu (plus haut pour montrer une carte)
  const leveD = mains.droite ? (mains.droite.id === "cartes" ? -1.25 : -0.314) : 0, leveG = mains.gauche ? -0.314 : 0;
  if (marche && !reduit) {
    tMarche += dt * 6;
    const s = Math.sin(tMarche) * 0.7;
    os.brasD.rotation.x = s * (leveD ? 0.5 : 1) + leveD; os.brasG.rotation.x = -s * (leveG ? 0.5 : 1) + leveG;
    os.jambeD.rotation.x = -s; os.jambeG.rotation.x = s;
  } else {
    const r = reduit ? 0 : Math.sin(t * 1.6) * 0.05;
    for (const o of [os.jambeD, os.jambeG]) o.rotation.x *= 0.85;
    os.brasD.rotation.x = leveD + (os.brasD.rotation.x - leveD) * 0.85;
    os.brasG.rotation.x = leveG + (os.brasG.rotation.x - leveG) * 0.85;
    os.brasD.rotation.z = -0.06 - r; os.brasG.rotation.z = 0.06 + r;
  }
  os.tete.rotation.y = reduit ? 0 : Math.sin(t * 0.7) * 0.12;
  renderer.render(scene, camera);
});

if (new URLSearchParams(location.search).has("debug3d")) {
  window.CAB = { os, main, set angle(a) { angle = a; vitesse = 0; inactif = -1e9; }, get angle() { return angle; } };
}

// ---------- Pseudo → skin ----------
const chargeImage = url => new Promise((ok, ko) => {
  const i = new Image();
  i.crossOrigin = "anonymous";
  i.onload = () => ok(i); i.onerror = () => ko(new Error("skin"));
  i.src = url;
});
async function chargeSkin(pseudo) {
  if (!PSEUDO_OK.test(pseudo)) { etatPseudo.textContent = "Un pseudo Minecraft fait 3 à 16 caractères : lettres, chiffres et _ seulement."; etatPseudo.className = "cabine-etat erreur"; return; }
  etatPseudo.textContent = `Chargement du skin de ${pseudo}…`; etatPseudo.className = "cabine-etat";
  try {
    const img = await chargeImage(`https://mc-heads.net/skin/${encodeURIComponent(pseudo)}`);
    construitSkin(img);
    etatPseudo.textContent = `Skin de ${pseudo}${fin ? " (bras fins)" : ""}.`;
    if (pseudo === champ.value.trim()) try { localStorage.setItem("wc_pseudo", pseudo); } catch {}
    majLien();
  } catch {
    etatPseudo.textContent = `Skin introuvable pour « ${pseudo} ». Vérifie l'orthographe (les comptes Bedrock ne sont pas pris en charge).`;
    etatPseudo.className = "cabine-etat erreur";
  }
}
$("#pseudoForm").addEventListener("submit", e => { e.preventDefault(); chargeSkin(champ.value.trim()); });

// ---------- Liste des tenues ----------
const icone = (t, p) => (t.pieces[p] ? `/img/cabine/${t.id}/${p}.png` : TEX + PIECES.find(x => x[0] === p)[2] + ".png");
const typesOutils = $("#typesOutils"), astuce = $("#astuce");
// nom et collection d'un objet porté (outil, cosmétique ou carte)
function decrit(h, cote) {
  if (h.id === "cartes") return `Carte ${cartes[h.o] || h.o}`;
  const t = tenues.find(x => x.id === h.id);
  const c = (cote === "tete" || cote === "dos") && t?.cosmetiques?.find(x => x.o === h.o);
  return `${c ? c.nom : nomsOutils[h.o] || h.o} ${t?.nom || ""}`;
}
const COMMUNES = new Set(["slimelab", "noel_cosmetiques"]);   // pas une tenue : on met le nom de l'objet en premier
const existe = (h, cote) => {
  if (h.id === "cartes") return cote === "droite" && h.o in cartes;
  const t = tenues.find(x => x.id === h.id);
  if (cote === "tete" || cote === "dos") return !!t?.cosmetiques?.some(c => c.o === h.o && c.ou === cote);
  return mainDe(h.o) === cote && !!t?.outils?.includes(h.o);
};
const bouton = (id, o, cote, nom, detail) => {
  const h = mains[cote], oui = !!h && h.id === id && h.o === o;
  return `<button type="button" class="arme${oui ? " portee-ok" : ""}" data-arme="${esc(id)}" data-objet="${esc(o)}" data-cote="${cote}" aria-pressed="${oui}">
        ${icoArme(id, o)}<span><b>${esc(nom)}</b><small>${esc(oui ? (cote === "tete" || cote === "dos" ? "Porté" : "En main") : detail)}</small></span></button>`;
};
function dessineTypes() {
  if (onglet === "cosmetiques") {
    typesOutils.innerHTML = [["tete", "Tête"], ["dos", "Dos"]].map(([k, nom]) =>
      `<button type="button" class="type-outil type-texte" data-type="${k}" aria-pressed="${k === typeCosm}"><span>${nom}</span></button>`).join("");
    return;
  }
  const dispo = Object.keys(nomsOutils).filter(o => tenues.some(t => t.outils?.includes(o)));
  typesOutils.innerHTML = dispo.map(o =>
    `<button type="button" class="type-outil" data-type="${o}" aria-pressed="${o === typeOutil}">${icoOutil(o)}<span>${esc(nomsOutils[o])}</span></button>`).join("");
}
function dessineListe() {
  const q = filtre.value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const contient = nom => !q || nom.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q);
  const cherche = t => contient(t.nom);
  if (onglet === "cosmetiques" || onglet === "cartes") {
    const vus = onglet === "cartes"
      ? Object.entries(cartes).filter(([, nom]) => contient(nom)).map(([o, nom]) => bouton("cartes", o, "droite", nom, "Légendaire"))
      : tenues.flatMap(t => (t.cosmetiques || []).filter(c => c.ou === typeCosm && contient(`${c.nom} ${t.nom}`)).map(c => bouton(t.id, c.o, c.ou, ...(COMMUNES.has(t.id) ? [c.nom, t.nom] : [t.nom, c.nom]))));
    $("#nbTenues").textContent = vus.length;
    liste.innerHTML = vus.join("") || `<p class="cabine-vide">Rien ne correspond.</p>`;
    guetteVignettes(liste);
    return;
  }
  if (onglet === "outils") {
    const vus = tenues.filter(t => t.outils?.includes(typeOutil) && cherche(t));
    $("#nbTenues").textContent = vus.length;
    liste.innerHTML = vus.map(t => bouton(t.id, typeOutil, mainDe(typeOutil), t.nom, EMPLACEMENTS[mainDe(typeOutil)])).join("") || `<p class="cabine-vide">Aucune collection ne correspond.</p>`;
    guetteVignettes(liste);
    return;
  }
  const vus = tenues.filter(t => Object.keys(t.pieces).length && cherche(t));
  $("#nbTenues").textContent = vus.length;
  liste.innerHTML = vus.map(t => {
    const complet = PIECES.every(([p]) => !(p in t.pieces) || porte[p] === t.id);
    return `<article class="tenue${complet ? " portee-ok" : ""}">
      <button class="tenue-nom" type="button" data-tout="${esc(t.id)}" aria-pressed="${complet}">${esc(t.nom)}<small>${complet ? "Portée" : "Tout mettre"}</small></button>
      <div class="tenue-pieces">${PIECES.filter(([p]) => p in t.pieces).map(([p, nom]) =>
        `<button class="piece" type="button" data-tenue="${esc(t.id)}" data-piece="${p}" aria-pressed="${porte[p] === t.id}" title="${esc(nom)} ${esc(t.nom)}">
          <img src="${icone(t, p)}" alt="${esc(nom)}" width="32" height="32" loading="lazy"></button>`).join("")}</div>
    </article>`;
  }).join("") || `<p class="cabine-vide">Aucune collection ne correspond.</p>`;
}
function dessinePortee() {
  portee.innerHTML = PIECES.map(([p, nom]) => {
    const t = tenues.find(x => x.id === porte[p]);
    return `<div class="porte${t ? " pleine" : ""}">
      <img src="${t ? icone(t, p) : TEX + PIECES.find(x => x[0] === p)[2] + ".png"}" alt="" width="28" height="28">
      <span><b>${esc(nom)}</b><small>${t ? esc(t.nom) : "Rien"}</small></span>
      ${t ? `<button class="porte-x" type="button" data-retire="${p}" aria-label="Retirer : ${esc(nom)}">✕</button>` : ""}
    </div>`;
  }).join("") + Object.entries(EMPLACEMENTS).map(([cote, nom]) => {
    const t = mains[cote], h = t;
    const videIco = { droite: "sword", gauche: "shield" }[cote];
    return `<div class="porte${t ? " pleine" : ""}">
      ${t ? icoArme(h.id, h.o) : videIco ? icoOutil(videIco) : `<img src="${TEX}${cote === "tete" ? "block/carved_pumpkin" : "item/elytra"}.png" alt="" width="28" height="28">`}
      <span><b>${nom}</b><small>${t ? esc(decrit(h, cote)) : "Rien"}</small></span>
      ${t ? `<button class="porte-x" type="button" data-retire="${cote}" aria-label="Retirer : ${nom}">✕</button>` : ""}
    </div>`;
  }).join("") + `<button class="btn btn-sm porte-tout" type="button" data-retire="tout">Tout retirer</button>`;
  guetteVignettes(portee);
}
function maj() { dessineListe(); dessinePortee(); construitArmure(); construitMains(); majLien(); }
function changeOnglet(o) {
  onglet = o;
  document.querySelectorAll("[data-onglet]").forEach(b => b.setAttribute("aria-pressed", b.dataset.onglet === o));
  typesOutils.hidden = o === "armures" || o === "cartes";
  astuce.textContent = {
    armures: "Clique sur le nom pour mettre toute la tenue, ou sur une pièce pour la mettre seule.",
    outils: "Choisis un type d'objet, puis une collection. Le bouclier va dans la main gauche, le reste dans la droite.",
    cosmetiques: "Un chapeau remplace le casque. Les ailes, sacs et capes vont dans le dos.",
    cartes: "Les cartes à collectionner légendaires, à tenir dans la main droite.",
  }[o];
  liste.classList.toggle("armes", o !== "armures");
  $("#titreListe").textContent = { cosmetiques: "Cosmétiques", cartes: "Cartes" }[o] || "Collections";
  filtre.placeholder = o === "cartes" ? "Chercher une carte…" : "Chercher une collection…";
  filtre.setAttribute("aria-label", filtre.placeholder.slice(0, -1));
  filtre.value = "";
  dessineTypes();
  dessineListe();
}
document.querySelector(".cabine-onglets").addEventListener("click", e => {
  const b = e.target.closest("[data-onglet]");
  if (b) changeOnglet(b.dataset.onglet);
});
typesOutils.addEventListener("click", e => {
  const b = e.target.closest("[data-type]");
  if (!b) return;
  if (onglet === "cosmetiques") typeCosm = b.dataset.type; else typeOutil = b.dataset.type;
  dessineTypes(); dessineListe();
});

liste.addEventListener("click", e => {
  const tout = e.target.closest("[data-tout]"), piece = e.target.closest("[data-piece]"), arme = e.target.closest("[data-arme]");
  if (arme) {
    const { arme: id, objet: o, cote } = arme.dataset, h = mains[cote];
    mains[cote] = h && h.id === id && h.o === o ? null : { id, o };
  } else if (tout) {
    const t = tenues.find(x => x.id === tout.dataset.tout);
    const deja = PIECES.every(([p]) => !(p in t.pieces) || porte[p] === t.id);
    for (const [p] of PIECES) if (p in t.pieces) porte[p] = deja ? null : t.id;
  } else if (piece) {
    const p = piece.dataset.piece;
    porte[p] = porte[p] === piece.dataset.tenue ? null : piece.dataset.tenue;
  } else return;
  maj();
});
portee.addEventListener("click", e => {
  const b = e.target.closest("[data-retire]");
  if (!b) return;
  const r = b.dataset.retire;
  if (r === "tout") { for (const p in porte) porte[p] = null; for (const c in mains) mains[c] = null; }
  else if (r in mains) mains[r] = null; else porte[r] = null;
  maj();
});
filtre.addEventListener("input", dessineListe);

// ---------- Boutons sous la 3D, lien à partager ----------
$("#marche").addEventListener("click", e => { marche = !marche; e.currentTarget.setAttribute("aria-pressed", marche); e.currentTarget.textContent = marche ? "Arrêter" : "Marcher"; });
$("#face").addEventListener("click", () => { angle = Math.round(angle / (Math.PI * 2)) * Math.PI * 2; vitesse = 0; inactif = -4; });
function lien() {
  const u = new URL(location.href);
  u.search = "";
  if (PSEUDO_OK.test(champ.value.trim())) u.searchParams.set("pseudo", champ.value.trim());
  for (const [p] of PIECES) if (porte[p]) u.searchParams.set(p, porte[p]);
  for (const cote in mains) if (mains[cote]) u.searchParams.set(cote, `${mains[cote].id}.${mains[cote].o}`);
  return u.toString();
}
function majLien() { history.replaceState(null, "", lien()); }
$("#partage").addEventListener("click", () => (WC.copy ? WC.copy(lien(), "Lien") : navigator.clipboard?.writeText(lien())));

// ---------- Démarrage ----------
(async () => {
  try {
    const d = await fetch("/data/cabine.json", { cache: "no-cache" }).then(r => r.json());
    tenues = d.tenues || [];
    nomsOutils = d.outils || {};
    cartes = d.cartes || {};
    const q = new URLSearchParams(location.search);
    for (const [p] of PIECES) { const id = q.get(p); if (id && tenues.some(t => t.id === id)) porte[p] = id; }
    for (const cote in mains) {
      const v = q.get(cote) || "", i = v.lastIndexOf(".");
      const id = v.slice(0, i), o = v.slice(i + 1);
      if (existe({ id, o }, cote)) mains[cote] = { id, o };
    }
    dessineTypes();
    const enMain = mains.droite || mains.gauche;
    if (enMain?.id === "cartes") changeOnglet("cartes");
    else if (enMain) { typeOutil = enMain.o; changeOnglet("outils"); }
    else if (mains.tete || mains.dos) { typeCosm = mains.tete ? "tete" : "dos"; changeOnglet("cosmetiques"); }
    const pseudo = q.get("pseudo") || (() => { try { return localStorage.getItem("wc_pseudo"); } catch { return null; } })() || "";
    champ.value = PSEUDO_OK.test(pseudo) ? pseudo : "";
    maj();
    await chargeSkin(champ.value || "MHF_Steve").catch(() => {});
    if (!champ.value) { etatPseudo.textContent = "Tape ton pseudo pour voir ton skin."; etatPseudo.className = "cabine-etat"; }
    charge.hidden = true;
  } catch (e) {
    console.error(e);
    charge.textContent = "La cabine n'a pas pu se charger.";
  }
})();
