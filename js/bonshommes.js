// =====================================================================
//  Accueil : les deux fondateurs en 3D, avec leur skin du moment.
//  Ils font coucou, suivent la souris du regard, saluent quand on les
//  survole et sautent en parlant quand on clique (phrases : js/config.js → coucous).
//  Unités : 1 = 1 pixel de skin (un joueur fait 32 de haut), il regarde vers +z.
// =====================================================================
import * as THREE from "./vendor/three.module.min.js";

const C = window.CONFIG, WC = window.WC;
const reduit = matchMedia("(prefers-reduced-motion: reduce)");
const etroit = matchMedia("(max-width: 860px)");
const VUE = { l: 60, h: 54 };   // ce que montre le canevas, en pixels de skin (place pour les bras et le saut)
const ECART = 11.5;             // distance de chaque perso au centre

// UV « en boîte » de Minecraft (même découpage que js/cabine.js)
function boite(w, h, d, u, v, gonfle, th) {
  const g = new THREE.BoxGeometry(w + gonfle * 2, h + gonfle * 2, d + gonfle * 2);
  const f = (x1, y1, x2, y2) => [[x1 / 64, 1 - y2 / th], [x2 / 64, 1 - y2 / th], [x2 / 64, 1 - y1 / th], [x1 / 64, 1 - y1 / th]];
  const o = q => [q[3], q[2], q[0], q[1]];
  const bas = f(u + d + w, v, u + d + w * 2, v + d);
  g.setAttribute("uv", new THREE.Float32BufferAttribute([
    o(f(u + d + w, v + d, u + d * 2 + w, v + d + h)), o(f(u, v + d, u + d, v + d + h)),
    o(f(u + d, v, u + d + w, v + d)), [bas[0], bas[1], bas[3], bas[2]],
    o(f(u + d, v + d, u + d + w, v + d + h)), o(f(u + d * 2 + w, v + d, u + d * 2 + w * 2, v + d + h)),
  ].flat(2), 2));
  return g;
}

function creePerso() {
  const racine = new THREE.Group(), os = {};
  for (const [nom, x, y] of [["tete", 0, 24], ["corps", 0, 24], ["brasD", -5, 22], ["brasG", 5, 22], ["jambeD", -1.9, 12], ["jambeG", 1.9, 12]]) {
    os[nom] = new THREE.Group(); os[nom].position.set(x, y, 0); racine.add(os[nom]);
  }
  let mat = null;
  const habille = img => {
    for (const o of Object.values(os)) { o.children.forEach(m => m.geometry.dispose()); o.clear(); }
    mat?.map.dispose(); mat?.dispose();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const ancien = img.height < img.width, th = ancien ? 32 : 64, k = img.width / 64;
    const fin = !ancien && x.getImageData(54 * k, 20 * k, 1, 1).data[3] === 0;   // bras fins (Alex)
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.1, side: THREE.DoubleSide });
    const p = (nom, w, h, d, u, v, g, px, py, miroir) => {
      const m = new THREE.Mesh(boite(w, h, d, u, v, g, th), mat);
      m.position.set(px, py, 0); if (miroir) m.scale.x = -1;
      os[nom].add(m);
    };
    const l = fin ? 3 : 4, bx = fin ? 0.5 : 1;
    p("tete", 8, 8, 8, 0, 0, 0, 0, 4); p("tete", 8, 8, 8, 32, 0, 0.5, 0, 4);
    p("corps", 8, 12, 4, 16, 16, 0, 0, -6);
    p("brasD", l, 12, 4, 40, 16, 0, -bx, -4); p("jambeD", 4, 12, 4, 0, 16, 0, 0, -6);
    if (ancien) {
      p("brasG", 4, 12, 4, 40, 16, 0, 1, -4, true); p("jambeG", 4, 12, 4, 0, 16, 0, 0, -6, true);
    } else {
      p("corps", 8, 12, 4, 16, 32, 0.25, 0, -6);
      p("brasD", l, 12, 4, 40, 32, 0.25, -bx, -4);
      p("brasG", l, 12, 4, 32, 48, 0, bx, -4); p("brasG", l, 12, 4, 48, 48, 0.25, bx, -4);
      p("jambeD", 4, 12, 4, 0, 32, 0.25, 0, -6);
      p("jambeG", 4, 12, 4, 16, 48, 0, 0, -6); p("jambeG", 4, 12, 4, 0, 48, 0.27, 0, -6);
    }
  };
  return { racine, os, habille };
}

export async function lanceBonshommes(hero) {
  const boiteEl = document.createElement("div");
  boiteEl.className = "potes";
  boiteEl.setAttribute("role", "group");
  boiteEl.setAttribute("aria-label", "Les fondateurs du Warp Cash");
  const cadre = document.createElement("div");
  cadre.className = "potes-cadre";
  boiteEl.append(cadre);

  const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
  rendu.domElement.setAttribute("aria-hidden", "true");
  cadre.append(rendu.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 2.2));
  const soleil = new THREE.DirectionalLight(0xffffff, 1.4);
  soleil.position.set(-30, 50, 60); scene.add(soleil);
  const recul = 170, camera = new THREE.PerspectiveCamera(2 * Math.atan(VUE.h / 2 / recul) * 180 / Math.PI, VUE.l / VUE.h, 10, 400);
  camera.position.set(0, VUE.h / 2 - 2, recul);

  // ombre douce sous les pieds
  const o = document.createElement("canvas"); o.width = o.height = 64;
  const ox = o.getContext("2d"), deg = ox.createRadialGradient(32, 32, 0, 32, 32, 32);
  deg.addColorStop(0, "rgba(0,0,0,.45)"); deg.addColorStop(1, "rgba(0,0,0,0)");
  ox.fillStyle = deg; ox.fillRect(0, 0, 64, 64);
  const matOmbre = () => new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(o), transparent: true, depthWrite: false });

  const persos = C.fondateurs.slice(0, 2).map((f, i) => {
    const p = creePerso(), cote = i ? 1 : -1;
    p.racine.position.x = cote * ECART; scene.add(p.racine);
    p.ombre = new THREE.Mesh(new THREE.PlaneGeometry(20, 5), matOmbre());
    p.ombre.position.set(cote * ECART, 0, -6); scene.add(p.ombre);
    // chacun salue du bras extérieur
    Object.assign(p, { f, cote, bras: i ? p.os.brasG : p.os.brasD, autre: i ? p.os.brasD : p.os.brasG, leve: 0, salueFin: 0, saut: -9, lacet: 0, tangage: 0, mot: 0, survol: false });
    const b = p.bouton = document.createElement("button");
    b.type = "button"; b.className = "pote";
    b.style.left = `${50 + (cote * ECART) / VUE.l * 100}%`;
    b.setAttribute("aria-label", `Dire coucou à ${f.pseudo}`);
    b.innerHTML = `<span class="pote-bulle" aria-live="polite"></span><span class="pote-nom">${WC.esc(f.pseudo)}</span>`;
    p.bulle = b.firstChild;
    b.addEventListener("pointerenter", () => { p.survol = true; reveille(); });
    b.addEventListener("pointerleave", () => { p.survol = false; });
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) p.survol = true; reveille(); });
    b.addEventListener("blur", () => { p.survol = false; });
    b.addEventListener("click", () => {
      p.saut = temps(); p.salueFin = temps() + 2.6;
      const phrase = C.coucous[p.mot++ % C.coucous.length];
      setTimeout(() => parle(p, phrase), reduit.matches ? 0 : 600);   // à l'atterrissage
      reveille();
    });
    cadre.append(b);
    return p;
  });

  function parle(p, texte, duree = 2600) {
    for (const q of persos) if (q !== p) q.bulle.classList.remove("vu");   // une bulle à la fois
    p.bulle.textContent = texte.replace("{pseudo}", p.f.pseudo);
    p.bulle.classList.add("vu");
    clearTimeout(p.minuteur);
    p.minuteur = setTimeout(() => p.bulle.classList.remove("vu"), duree);
  }

  // skin en direct ; s'il tarde, le fichier de secours s'affiche et le vrai skin le remplace à son arrivée
  await Promise.all(persos.map(async p => {
    const s = WC.skins[p.f.pseudo.toLowerCase()];
    let img = await Promise.race([s.direct, new Promise(r => setTimeout(r, 2500, null))]);
    if (!img) {
      img = await s.secours;
      s.direct.then(d => { if (d) { p.habille(d); reveille(); } });
    }
    if (img) p.habille(img); else { p.racine.visible = p.ombre.visible = false; p.bouton.hidden = true; }
  }));

  // ordinateur : en bas à droite de la 3D ; téléphone : debout sur l'étiquette au-dessus du titre
  const place = () => { etroit.matches ? hero.querySelector(".hero-txt").prepend(boiteEl) : hero.append(boiteEl); taille(); };
  function taille() {
    const l = cadre.clientWidth, h = cadre.clientHeight;
    if (l && h) { rendu.setSize(l, h, false); reveille(); }
  }

  // ---------- regard ----------
  let souris = null;
  addEventListener("pointermove", e => { if (e.pointerType !== "touch") souris = { x: e.clientX, y: e.clientY }; }, { passive: true });
  addEventListener("pointerdown", e => { souris = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { souris = null; });

  // ---------- animation ----------
  const temps = () => performance.now() / 1000;
  let visible = false, boucle = 0, avant = temps();
  const cache = () => document.body.matches(".en-visite, .en-fiche");
  const lisse = (a, b, v, dt) => a + (b - a) * (1 - Math.exp(-v * dt));

  function anime(t, dt, rect) {
    persos.forEach((p, i) => {
      const { os } = p, calme = reduit.matches;
      // tête et buste vers la souris ; sans souris, un regard qui se promène
      let lac = Math.sin(t * 0.5 + i * 2) * 0.35 - 0.25, tan = Math.sin(t * 0.37 + i) * 0.08;
      if (souris) {
        const x = rect.left + rect.width * (0.5 + p.cote * ECART / VUE.l), y = rect.top + rect.height * (1 - 30 / VUE.h);
        lac = Math.max(-1.25, Math.min(1.25, Math.atan((souris.x - x) / 260)));
        tan = Math.max(-0.4, Math.min(0.4, Math.atan((souris.y - y) / 600)));
      }
      if (calme) { lac = -0.2; tan = 0; }
      p.lacet = calme ? lac : lisse(p.lacet, lac, 7, dt); p.tangage = calme ? tan : lisse(p.tangage, tan, 7, dt);
      os.tete.rotation.set(p.tangage, p.lacet * 0.65, 0, "YXZ");

      // saut avec un tour complet
      const s = calme ? 1 : Math.min(1, (t - p.saut) / 0.75), enAir = s < 1;
      p.racine.position.y = enAir ? 4 * 9 * s * (1 - s) : 0;
      p.racine.rotation.y = p.lacet * 0.35 + (enAir ? p.cote * Math.PI * 2 * (1 - (1 - s) ** 3) : 0);
      p.ombre.material.opacity = 1 - p.racine.position.y / 14;

      // coucou
      const salue = p.survol || t < p.salueFin;
      p.leve = calme ? 1 : lisse(p.leve, salue ? 1 : 0, 10, dt);
      const souffle = calme ? 0 : Math.sin(t * 1.8 + i) * 0.03;
      p.bras.rotation.set(0, 0, p.cote * (0.06 + souffle + p.leve * (2.55 + (calme ? 0 : Math.sin(t * 11) * 0.32))));
      p.autre.rotation.set(calme ? 0 : Math.sin(t * 1.3 + i) * 0.05, 0, -p.cote * (0.06 + souffle + (enAir ? Math.sin(s * Math.PI) * 1.5 : 0)));
      const pas = enAir ? Math.sin(s * Math.PI) * 0.5 : 0;
      os.jambeD.rotation.x = pas; os.jambeG.rotation.x = -pas;
      os.corps.rotation.z = calme ? 0 : Math.sin(t * 1.8 + i) * 0.008;
    });
  }
  function image() {
    boucle = 0;
    const t = temps(), dt = Math.min(0.1, t - avant); avant = t;
    anime(t, dt, cadre.getBoundingClientRect());
    rendu.render(scene, camera);
    if (visible && !cache() && !reduit.matches) boucle = requestAnimationFrame(image);
  }
  function reveille() { if (!boucle && visible) boucle = requestAnimationFrame(image); }

  place();
  etroit.addEventListener("change", place);
  reduit.addEventListener("change", reveille);
  new ResizeObserver(taille).observe(cadre);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; reveille(); }).observe(cadre);
  new MutationObserver(reveille).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  // entrée : ils apparaissent, puis saluent l'un après l'autre
  requestAnimationFrame(() => boiteEl.classList.add("pret"));
  persos.forEach((p, i) => setTimeout(() => {
    p.salueFin = temps() + 3;
    if (!cache()) parle(p, C.coucous[0], 2000);
    p.mot = 1;
    reveille();
  }, 700 + i * 2100));
}
