// Codes couleurs : l'armor stand du jeu (texture officielle) sur un îlot japonais flottant,
// devant une photo du warp Cash. Glisser fait tourner l'îlot ; pétales de cerisier qui tombent.
// L'animation ne tourne que quand l'aperçu est à l'écran, et pas du tout si le joueur
// a demandé moins d'animations (une seule image fixe).
import * as THREE from "./vendor/three.module.min.js";

const TEX = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.1/assets/minecraft/textures/";
const B = 16; // un bloc = 16 pixels de jeu
const pixel = t => { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; };

/* Un pavé avec le dépliage UV de Minecraft : texOffs (u, v), taille (w, h, d), texture tw × th */
function pave(u, v, w, h, d, tw, th) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const r = (x, y, lw, lh) => [x / tw, 1 - y / th, (x + lw) / tw, 1 - (y + lh) / th];
  const faces = [r(u + d + w, v + d, d, h), r(u, v + d, d, h), r(u + d, v, w, d), r(u + d + w, v, w, d), r(u + d, v + d, w, h), r(u + 2 * d + w, v + d, w, h)];
  faces.forEach(([x0, y0, x1, y1], f) => { const b = f * 4; uv.setXY(b, x0, y0); uv.setXY(b + 1, x1, y0); uv.setXY(b + 2, x0, y1); uv.setXY(b + 3, x1, y1); });
  return g;
}

export function lanceStand(boite) {
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  rendu.outputColorSpace = THREE.SRGBColorSpace;
  rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.15;
  rendu.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  rendu.domElement.className = "couleurs-stand-3d";
  boite.append(rendu.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x2a2238, 1.5));           // clair de lune
  const lune = new THREE.DirectionalLight(0xc9d6ff, 1.3); lune.position.set(-60, 120, 80); scene.add(lune);
  const face = new THREE.DirectionalLight(0xffe2b8, 0.9); face.position.set(30, 40, 160); scene.add(face);

  const cam = new THREE.PerspectiveCamera(34, 1, 1, 2000);
  const ile = new THREE.Group(); scene.add(ile);
  let angle = -0.5, pret = false, vu = true, boucle = 0;
  const t0 = performance.now();
  let petales = null;
  const halos = [];

  function dessine(t = performance.now()) {
    if (!pret) return;
    const w = boite.clientWidth, h = boite.clientHeight; if (!w || !h) return;
    if (rendu.domElement.width !== Math.round(w * rendu.getPixelRatio())) rendu.setSize(w, h, false);
    cam.aspect = w / h;
    const dist = 340 / Math.min(1, cam.aspect / 1.35);
    cam.position.set(0, 95, dist); cam.lookAt(0, 12, 0); cam.updateProjectionMatrix();
    const s = (t - t0) / 1000;
    ile.rotation.y = angle;
    ile.position.y = calme ? 0 : Math.sin(s * 0.8) * 1.2;           // l'îlot flotte doucement
    if (petales) {
      const p = petales.geometry.attributes.position, v = petales.userData.v;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - v[i];
        if (y < -60) y = 110;
        p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(s * 1.3 + i) * 0.06);
      }
      p.needsUpdate = true;
    }
    halos.forEach((hl, i) => { hl.material.opacity = 0.75 + Math.sin(s * 3 + i * 2) * 0.12; });
    rendu.render(scene, cam);
  }
  function anime(t) { boucle = 0; dessine(t); if (vu && !calme) boucle = requestAnimationFrame(anime); }
  const relance = () => { if (!boucle && vu && !calme && pret) boucle = requestAnimationFrame(anime); };

  const charge = n => new THREE.TextureLoader().loadAsync(TEX + n + ".png").then(pixel);
  const noms = ["entity/armorstand/wood", "block/grass_block_top", "block/grass_block_side", "block/dirt", "block/stone",
    "block/cherry_planks", "block/red_concrete", "block/dark_oak_planks", "block/stone_bricks", "block/glowstone",
    "block/cherry_log", "block/cherry_log_top", "block/cherry_leaves"];
  Promise.all(noms.map(charge)).then(([bois, herbeH, herbeC, terre, pierre, cerisier, rouge, chene, briques, lumi, tronc, troncH, feuilles]) => {
    const lam = (map, o = {}) => new THREE.MeshLambertMaterial({ map, ...o });
    const cube = new THREE.BoxGeometry(B, B, B);

    // --- armor stand (modèle ArmorStandModel 64 × 64), pieds à y = 0 ---
    const mStand = lam(bois);
    const piece = (u, v, w, h, d, x, y, z) => { const o = new THREE.Mesh(pave(u, v, w, h, d, 64, 64), mStand); o.position.set(x, y, z); ile.add(o); };
    piece(0, 32, 12, 1, 12, 0, 0.5, 0); piece(8, 0, 2, 11, 2, -1.9, 6.5, 0); piece(40, 16, 2, 11, 2, 1.9, 6.5, 0);
    piece(0, 48, 8, 2, 2, 0, 13, 0); piece(16, 0, 2, 7, 2, -2, 17.5, 0); piece(48, 16, 2, 7, 2, 2, 17.5, 0);
    piece(0, 26, 12, 3, 3, 0, 22.5, 0); piece(24, 0, 2, 12, 2, -7, 18, 0); piece(32, 16, 2, 12, 2, 7, 18, 0);
    piece(0, 0, 2, 7, 2, 0, 27.5, 0);

    // --- îlot : couches de plus en plus étroites vers le bas ---
    const herbe = [herbeC, herbeC, herbeH, terre, herbeC, herbeC].map((t, i) => lam(t, i === 2 ? { color: 0x8fca6a } : {}));
    const pose = (mat, liste) => {
      const m = new THREE.InstancedMesh(cube, mat, liste.length), o = new THREE.Object3D();
      liste.forEach(([x, y, z], i) => { o.position.set(x * B, y * B - B / 2, z * B); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      ile.add(m); return m;
    };
    const disque = (r, y, garde = () => true) => { const l = []; for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if (x * x + z * z <= r * r && garde(x, z)) l.push([x, y, z]); return l; };
    const ponton = (x, z) => Math.abs(x) <= 1 && Math.abs(z) <= 1;
    pose(herbe, disque(4.6, 0, (x, z) => !ponton(x, z)));
    pose(lam(cerisier), disque(4.6, 0, ponton));
    pose(lam(terre), disque(3.7, -1));
    pose(lam(pierre), [...disque(2.7, -2), ...disque(1.6, -3), [0, -4, 0]]);

    // --- torii rouge derrière l'armor stand ---
    const mRouge = lam(rouge), mNoir = lam(chene, { color: 0x6b4a3a });
    const barre = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); ile.add(o); };
    const zt = -2.8 * B;
    barre(10, 4.4 * B, 10, -2.2 * B, 2.2 * B, zt, mRouge);
    barre(10, 4.4 * B, 10, 2.2 * B, 2.2 * B, zt, mRouge);
    barre(5.4 * B, 6, 8, 0, 3.55 * B, zt, mRouge);                // nuki
    barre(5.8 * B, 6, 12, 0, 4.2 * B, zt, mRouge);                // shimaki
    barre(6.6 * B, 9, 14, 0, 4.55 * B, zt, mNoir);                // kasagi
    barre(6, 0.9 * B, 6, 0, 3.95 * B, zt, mRouge);                // gakuzuka

    // --- deux lanternes de pierre allumées devant ---
    const mBrique = lam(briques), mLumi = new THREE.MeshBasicMaterial({ map: lumi, color: 0xffd9a0 });
    const halo = (() => {
      const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d");
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,210,140,1)"); g.addColorStop(0.35, "rgba(255,170,80,.45)"); g.addColorStop(1, "rgba(255,150,60,0)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    for (const sx of [-1, 1]) {
      const x = sx * 2.6 * B, z = 2.2 * B;
      barre(7, 14, 7, x, 7, z, mBrique);
      barre(12, 3, 12, x, 15.5, z, mBrique);
      const feu = new THREE.Mesh(new THREE.BoxGeometry(8, 7, 8), mLumi); feu.position.set(x, 20.5, z); ile.add(feu);
      barre(14, 3, 14, x, 25.5, z, mBrique);
      barre(6, 3, 6, x, 28.5, z, mBrique);
      const l = new THREE.PointLight(0xffb565, 2600, 120, 2); l.position.set(x, 21, z + 4); ile.add(l);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.set(34, 34, 1); s.position.set(x, 20.5, z); ile.add(s); halos.push(s);
    }

    // --- petit cerisier sur le côté ---
    const mTronc = [tronc, tronc, troncH, troncH, tronc, tronc].map(t => lam(t));
    for (let y = 0; y < 3; y++) { const o = new THREE.Mesh(cube, mTronc); o.position.set(-3.3 * B, y * B + B / 2, -1 * B); ile.add(o); }
    const mFeuilles = lam(feuilles, { alphaTest: 0.5, side: THREE.DoubleSide });
    const touffe = [[-3.3, 6, -1]];
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = 0; y < 2; y++) {
      if (Math.abs(x) + Math.abs(z) + y > 3 || (Math.abs(x) === 2 && Math.abs(z) === 2)) continue;
      touffe.push([-3.3 + x, 4 + y, -1 + z]);
    }
    pose(mFeuilles, touffe);

    // --- pétales de cerisier qui tombent ---
    if (!calme) {
      const n = 70, pos = new Float32Array(n * 3), v = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 220; pos[i * 3 + 1] = Math.random() * 170 - 60; pos[i * 3 + 2] = (Math.random() - 0.5) * 160; v[i] = 0.12 + Math.random() * 0.18; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      petales = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb7d5, size: 2.6, sizeAttenuation: true }));
      petales.userData.v = v; scene.add(petales);
    }

    pret = true; dessine(); relance();
  }).catch(() => boite.classList.add("couleurs-stand-hs"));

  // glisser pour faire tourner l'îlot
  let tire = null;
  rendu.domElement.addEventListener("pointerdown", e => { tire = e.clientX; rendu.domElement.setPointerCapture(e.pointerId); });
  rendu.domElement.addEventListener("pointermove", e => { if (tire === null) return; angle += (e.clientX - tire) * 0.012; tire = e.clientX; if (calme) dessine(); });
  const lache = () => { tire = null; };
  rendu.domElement.addEventListener("pointerup", lache);
  rendu.domElement.addEventListener("pointercancel", lache);
  new ResizeObserver(() => dessine()).observe(boite);
  new IntersectionObserver(([e]) => { vu = e.isIntersecting; if (vu) relance(); }).observe(boite);
}
