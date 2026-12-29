// Maquette 3D du Warp Cash (three.js).
// lanceMaquette(conteneur, { mode: "cinema" | "apercu", ambiance, decalage, surveille, surImage, surAvance, surErreur })
//   cinema : la caméra glisse seule autour de l'île (pas de contrôle libre) ; vole() l'emmène sur un rail
//   apercu : glisser pour tourner, molette pour zoomer (outil de travail)
//   surveille : élément dont la visibilité met le rendu en pause (par défaut le conteneur)
//   surImage(camera, t) : appelé à chaque image, après le placement de la caméra
import * as THREE from "./vendor/three.module.min.js";

const BASE = new URL("../maquette/", import.meta.url).href;
const VMAQ = "?v=59"; // mis à jour par outils/construire.py : force le rechargement des fichiers de la maquette
const mobile = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 600;
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ambiances : ciel (haut, horizon), nuit (0 jour → 1 nuit), lumière ambiante et chaude, teinte générale
export const AMBIANCES = {
  jour:    { haut: 0x6fa8f0, horizon: 0xd6e9ff, nuit: 0, amb: [1, 1, 1], chaud: [1, 1, 1], teinte: [1, 1, 1], etoiles: 0, brume: [220, 720] },
  dore:    { haut: 0x7fa0d8, horizon: 0xffd9a8, nuit: 0.28, amb: [0.98, 0.84, 0.68], chaud: [1, 0.8, 0.5], teinte: [1.04, 0.97, 0.88], etoiles: 0, brume: [200, 680] },
  nuit:    { haut: 0x03040b, horizon: 0x1b1533, nuit: 1, amb: [0.1, 0.11, 0.2], chaud: [1.15, 0.86, 0.55], teinte: [1, 1, 1], etoiles: 1, brume: [160, 620] },
  moderne: { haut: 0x9db8d8, horizon: 0xeef3f8, nuit: 0, amb: [1, 1, 1], chaud: [1, 1, 1], teinte: [1, 1, 1], etoiles: 0, brume: [180, 640] },
};

export async function lanceMaquette(conteneur, opts = {}) {
  const { mode = "cinema", surAvance, surErreur } = opts;
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  conteneur.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2000);

  // valeurs partagées par tous les matériaux (changées en douceur par setAmbiance)
  const U = {
    nuit: { value: 0 }, amb: { value: new THREE.Color(1, 1, 1) }, chaud: { value: new THREE.Color(1, 1, 1) },
    teinte: { value: new THREE.Color(1, 1, 1) }, haut: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    etoiles: { value: 0 },
    coupe: { value: new THREE.Vector4(0, 0, 0, 0) },   // vue en coupe : x, y (hauteur de coupe), z, rayon (0 = aucune)
    coupeEau: { value: 0 },
    // ombres du soleil (carte d'ombre calculée une fois : la maquette ne bouge pas)
    tOmbre: { value: null }, soleilMat: { value: new THREE.Matrix4() }, soleilDir: { value: new THREE.Vector3(0.55, 0.78, 0.3).normalize() },
    ombreTexel: { value: 1 / 2048 }, ombreForce: { value: 0 },
    soleilCoul: { value: new THREE.Color(1.1, 1.04, 0.94) }, ombreCoul: { value: new THREE.Color(0.5, 0.56, 0.72) },
  };
  const brume = new THREE.Fog(0xffffff, 220, 720);
  scene.fog = brume;

  // ciel : dégradé + étoiles la nuit
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { haut: U.haut, horizon: U.horizon, etoiles: U.etoiles },
    vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform vec3 haut; uniform vec3 horizon; uniform float etoiles; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){
        float t = clamp(vD.y * 1.6, 0.0, 1.0);
        vec3 c = mix(horizon, haut, pow(t, 0.7));
        if (etoiles > 0.0 && vD.y > 0.05) {
          vec3 g = floor(vD * 260.0);
          float s = step(0.9965, h(g)) * smoothstep(0.05, 0.4, vD.y);
          c += vec3(s) * etoiles * (0.5 + 0.5 * h(g + 1.0));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  ciel.renderOrder = -1;
  scene.add(ciel);

  const atlas = await new THREE.TextureLoader().loadAsync(BASE + "atlas.png" + VMAQ);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.NearestMipmapLinearFilter;
  atlas.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // lumière des blocs : attribut « lum » (0..255) → courbe de Minecraft, mélangée selon la nuit
  const eclairage = mat => {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uNuit: U.nuit, uAmb: U.amb, uChaud: U.chaud, uTeinte: U.teinte, uCoupe: U.coupe,
        tOmbre: U.tOmbre, uSoleilMat: U.soleilMat, uSoleilDir: U.soleilDir, uOmbreTexel: U.ombreTexel, uOmbreForce: U.ombreForce,
        uSoleilCoul: U.soleilCoul, uOmbreCoul: U.ombreCoul });
      s.vertexShader = "attribute float lum;\nvarying float vLum;\nvarying vec3 vPos;\nvarying vec3 vW;\n" + s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nvLum = lum / 255.0;\nvPos = position;\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = `uniform float uNuit; uniform vec3 uAmb; uniform vec3 uChaud; uniform vec3 uTeinte; uniform vec4 uCoupe;
        uniform sampler2D tOmbre; uniform mat4 uSoleilMat; uniform vec3 uSoleilDir; uniform float uOmbreTexel; uniform float uOmbreForce;
        uniform vec3 uSoleilCoul; uniform vec3 uOmbreCoul;
        varying float vLum; varying vec3 vPos; varying vec3 vW;
        // part de soleil reçue (0 = à l'ombre, 1 = en plein soleil), filtrée sur 3×3 points pour des bords doux
        float auSoleil(vec3 w) {
          vec4 p = uSoleilMat * vec4(w, 1.0);
          vec3 q = p.xyz / p.w * 0.5 + 0.5;
          if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
          float s = 0.0;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++)
            s += step(q.z - 0.0004, textureLod(tOmbre, q.xy + vec2(float(x), float(y)) * uOmbreTexel, 0.0).r);
          return s / 9.0;
        }
` +
        s.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          if (uCoupe.w > 0.0 && vPos.y > uCoupe.y && length(vPos.xz - uCoupe.xz) < uCoupe.w) discard;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float f = vLum / (4.0 - 3.0 * vLum);
          vec3 jour = vec3(1.0);
          if (uOmbreForce > 0.0) {
            // normale de la face (les blocs sont plats) : une face tournée dos au soleil est à l'ombre
            vec3 nrm = normalize(cross(dFdx(vW), dFdy(vW)));
            float sol = dot(nrm, uSoleilDir) <= 0.02 ? 0.0 : auSoleil(vW + nrm * 0.12);
            jour = mix(uOmbreCoul, uSoleilCoul, sol);
            jour = mix(vec3(1.0), jour, uOmbreForce);
            jour = mix(jour, max(jour, vec3(1.0)), f * 0.75);   // une lanterne éclaire aussi à l'ombre
          }
          diffuseColor.rgb *= mix(jour, uAmb + uChaud * f * f * 1.1, uNuit) * uTeinte;`);
    };
    return mat;
  };
  const mats = [
    eclairage(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true })),
    eclairage(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide })),
    eclairage(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.85 })),
  ];
  const monde = new THREE.Group();
  scene.add(monde);

  let info = null, taille = [1, 1, 1];
  await new Promise((ok, ko) => {
    const w = new Worker(new URL("./maquette-worker.js?v=59", import.meta.url));
    w.onmessage = ({ data: d }) => {
      if (d.erreur) { ko(new Error(d.erreur)); w.terminate(); return; }
      if (d.info) { info = d.info; taille = d.taille; return; }
      if (d.tranche) {
        d.calques.forEach((c, i) => {
          if (!c) return;
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.BufferAttribute(c.pos, 3));
          g.setAttribute("uv", new THREE.BufferAttribute(c.uv, 2));
          g.setAttribute("color", new THREE.BufferAttribute(c.col, 3));
          g.setAttribute("lum", new THREE.BufferAttribute(c.lum, 1));
          g.setIndex(new THREE.BufferAttribute(c.idx, 1));
          g.computeBoundingSphere();
          const m = new THREE.Mesh(g, mats[i]);
          m.renderOrder = i;
          monde.add(m);
        });
        surAvance?.(d.avance);
        return;
      }
      if (d.fini) { w.terminate(); ok(d.quads); }
    };
    w.onerror = e => ko(new Error(e.message || "worker"));
    w.postMessage({ base: BASE, v: VMAQ, mobile });
  }).catch(e => { surErreur?.(e); throw e; });

  // mer infinie : surface animée + fond bleu profond (le fond marin est retiré à la conversion)
  let animeEau = () => {};
  const horsOmbre = [ciel];   // ce qui ne projette pas d'ombre
  // la mer et le fond suivent aussi la vue en coupe, mais seulement si on le demande
  const coupable = mat => {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uCoupe: U.coupe, uCoupeEau: U.coupeEau });
      s.vertexShader = "varying vec3 vW;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = "uniform vec4 uCoupe; uniform float uCoupeEau;\nvarying vec3 vW;\n" + s.fragmentShader.replace("#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif (uCoupeEau > 0.5 && uCoupe.w > 0.0 && length(vW.xz - uCoupe.xz) < uCoupe.w) discard;");
    };
    return mat;
  };
  const eauMat = coupable(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82, depthWrite: false }));
  const fondMat = coupable(new THREE.MeshBasicMaterial({ color: 0x14325e }));
  const teinteEau = new THREE.Color().setHex(info.teinteEau, THREE.SRGBColorSpace), fondBase = new THREE.Color(0x14325e);
  if (info.mer >= 0) {
    const bande = await new THREE.ImageLoader().loadAsync(BASE + "eau.png" + VMAQ);
    const n = Math.max(1, Math.round(bande.height / bande.width)), w = bande.width;
    const toile = document.createElement("canvas"); toile.width = toile.height = w;
    const ctx = toile.getContext("2d");
    const tex = new THREE.CanvasTexture(toile);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    const R = 3000;
    tex.repeat.set(R, R);
    eauMat.map = tex;
    let image = -1;
    animeEau = t => {
      const i = reduit ? 0 : Math.floor(t * 10) % n;   // 10 images par seconde, comme en jeu
      if (i === image) return;
      image = i; ctx.clearRect(0, 0, w, w); ctx.drawImage(bande, 0, i * w, w, w, 0, 0, w, w); tex.needsUpdate = true;
    };
    animeEau(0);
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(R, R), eauMat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(taille[0] / 2, info.mer + 14 / 16, taille[2] / 2);
    surface.renderOrder = 3;
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(R, R), fondMat);
    fond.rotation.x = -Math.PI / 2;
    fond.position.set(taille[0] / 2, info.mer - 5, taille[2] / 2);
    scene.add(surface, fond);
    horsOmbre.push(surface, fond);
  }

  // ── effets : ombres du soleil, occlusion ambiante, halo des lumières, étalonnage chaud, brume
  let fx = null;
  try { fx = creeEffets(); } catch (e) { console.warn("effets 3D indisponibles", e); }

  // ── ambiance (transition douce)
  let cible = null, depart = null, tAmb = 1, dureeAmb = 1;
  const etat = () => ({ haut: U.haut.value.clone(), horizon: U.horizon.value.clone(), nuit: U.nuit.value, amb: U.amb.value.clone(),
    chaud: U.chaud.value.clone(), teinte: U.teinte.value.clone(), etoiles: U.etoiles.value, brume: [brume.near, brume.far] });
  const vers = a => ({ haut: new THREE.Color(a.haut), horizon: new THREE.Color(a.horizon), nuit: a.nuit, amb: new THREE.Color(...a.amb),
    chaud: new THREE.Color(...a.chaud), teinte: new THREE.Color(...a.teinte), etoiles: a.etoiles, brume: a.brume });
  const applique = (a, b, t) => {
    U.haut.value.lerpColors(a.haut, b.haut, t); U.horizon.value.lerpColors(a.horizon, b.horizon, t);
    U.nuit.value = a.nuit + (b.nuit - a.nuit) * t; U.etoiles.value = a.etoiles + (b.etoiles - a.etoiles) * t;
    U.amb.value.lerpColors(a.amb, b.amb, t); U.chaud.value.lerpColors(a.chaud, b.chaud, t); U.teinte.value.lerpColors(a.teinte, b.teinte, t);
    brume.color.copy(U.horizon.value);
    brume.near = a.brume[0] + (b.brume[0] - a.brume[0]) * t; brume.far = a.brume[1] + (b.brume[1] - a.brume[1]) * t;
    const lum = new THREE.Color(1, 1, 1).lerp(U.amb.value, U.nuit.value).multiply(U.teinte.value);
    eauMat.color.copy(teinteEau).multiply(lum);
    fondMat.color.copy(fondBase).multiply(lum);
  };
  const setAmbiance = (nom, duree = 1.2) => {
    const a = typeof nom === "string" ? AMBIANCES[nom] : nom;
    depart = etat(); cible = vers(a); tAmb = 0; dureeAmb = reduit ? 0.01 : Math.max(0.01, duree);
  };
  { const a = vers(AMBIANCES[opts.ambiance] || AMBIANCES.jour); applique(a, a, 1); }

  // ── caméra
  const ile = new THREE.Vector3(99, 148, 172);   // centre de l'île (repères de la maquette)
  const cam = { az: -0.6, el: 0.42, dist: 175, cible: ile.clone(), vitesse: reduit ? 0 : 0.035 };
  const enXY = d => (Array.isArray(d) ? d : [d || 0, 0]);
  let decalage = enXY(opts.decalage), decalageVu = [...decalage];

  // vol sur rail : la caméra rejoint un plan { cible: [x,y,z], az, el, dist } en douceur
  let vol = null;
  const vole = (plan, duree = 2) => new Promise(fini => {
    const de = { cible: cam.cible.clone(), az: cam.az, el: cam.el, dist: cam.dist };
    const a = { cible: plan.cible ? new THREE.Vector3(...plan.cible) : de.cible.clone(), az: plan.az ?? de.az, el: plan.el ?? de.el, dist: plan.dist ?? de.dist };
    // tourne par le plus court chemin
    a.az = de.az + Math.atan2(Math.sin(a.az - de.az), Math.cos(a.az - de.az));
    // un long trajet prend un peu de hauteur pour survoler l'île
    const loin = de.cible.distanceTo(a.cible);
    vol?.fini();
    vol = { de, a, t: 0, duree: reduit ? 0.01 : duree, bosse: Math.min(0.5, loin / 600), fini };
  });
  const avanceVol = dt => {
    if (!vol) return;
    vol.t = Math.min(1, vol.t + dt / vol.duree);
    const k = vol.t < 0.5 ? 4 * vol.t ** 3 : 1 - (-2 * vol.t + 2) ** 3 / 2;
    const { de, a } = vol;
    cam.cible.lerpVectors(de.cible, a.cible, k);
    cam.az = de.az + (a.az - de.az) * k;
    cam.el = de.el + (a.el - de.el) * k + Math.sin(Math.PI * k) * vol.bosse * 0.5;
    // la distance varie en échelle logarithmique (plus naturel entre 40 et 340 blocs)
    cam.dist = Math.exp(Math.log(de.dist) + (Math.log(a.dist) - Math.log(de.dist)) * k) * (1 + Math.sin(Math.PI * k) * vol.bosse);
    if (vol.t >= 1) { const f = vol.fini; vol = null; f(); }
  };

  // vue en coupe : retire tout ce qui dépasse « hauteur » dans un cercle (le rayon s'ouvre en douceur)
  let coupeVoulue = 0;
  // eau : true pour couper aussi la mer (boutique sous le niveau de la mer)
  const setCoupe = (centre, hauteur = 4, rayon = 14, eau = false) => {
    if (!centre) { coupeVoulue = 0; return; }
    U.coupeEau.value = eau ? 1 : 0;
    U.coupe.value.x = centre[0]; U.coupe.value.z = centre[2]; U.coupe.value.y = centre[1] + hauteur;
    if (U.coupe.value.w <= 0.01) U.coupe.value.w = 0.01;
    coupeVoulue = rayon;
    fx?.sale();
  };
  const avanceCoupe = dt => {
    const w = U.coupe.value.w;
    if (w === coupeVoulue) return;
    const n = reduit ? coupeVoulue : w + (coupeVoulue - w) * Math.min(1, dt * 3);
    U.coupe.value.w = Math.abs(n - coupeVoulue) < 0.05 ? coupeVoulue : n;
    fx?.sale();   // la coupe retire des toits : les ombres changent
  };

  let gelee = false, elan = 1, tBalance = 0, enVeille = false;
  const place = t => {
    const el = cam.el + (mode === "cinema" ? Math.sin(t * 0.13) * 0.04 : 0);
    camera.position.set(
      cam.cible.x + cam.dist * Math.cos(el) * Math.sin(cam.az),
      cam.cible.y + cam.dist * Math.sin(el),
      cam.cible.z + cam.dist * Math.cos(el) * Math.cos(cam.az));
    camera.lookAt(cam.cible);
  };
  if (mode === "apercu") {
    let glisse = null;
    renderer.domElement.addEventListener("pointerdown", e => { glisse = [e.clientX, e.clientY]; cam.vitesse = 0; });
    addEventListener("pointerup", () => { glisse = null; });
    addEventListener("pointermove", e => {
      if (!glisse) return;
      cam.az -= (e.clientX - glisse[0]) * 0.005;
      cam.el = Math.min(1.5, Math.max(0.05, cam.el + (e.clientY - glisse[1]) * 0.005));
      glisse = [e.clientX, e.clientY];
    });
    renderer.domElement.addEventListener("wheel", e => { e.preventDefault(); cam.dist = Math.min(900, Math.max(15, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
  }

  // décale l'île (fractions de l'écran) pour laisser la place au texte ; [x, y] ou x seul.
  // Le décalage horizontal ne sert que sur grand écran (au téléphone le texte est en bas).
  let W = 1, H = 1;
  const cadre = () => {
    const fx = W > 900 ? decalageVu[0] : 0, fy = decalageVu[1];
    if (fx || fy) camera.setViewOffset(W, H, -W * fx, -H * fy, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const resize = () => {
    W = Math.max(1, conteneur.clientWidth); H = Math.max(1, conteneur.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    cadre();
    fx?.taille(W, H);
  };
  new ResizeObserver(resize).observe(conteneur);
  resize();
  const avanceCadre = dt => {
    if (decalageVu[0] === decalage[0] && decalageVu[1] === decalage[1]) return;
    const k = reduit ? 1 : Math.min(1, dt * 2.5);
    decalageVu = decalageVu.map((v, i) => (Math.abs(decalage[i] - v) < 0.001 ? decalage[i] : v + (decalage[i] - v) * k));
    cadre();
  };

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(opts.surveille || conteneur);
  const horloge = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.1, horloge.getDelta()), t = horloge.elapsedTime;
    if (cible) { tAmb = Math.min(1, tAmb + dt / dureeAmb); const k = tAmb * tAmb * (3 - 2 * tAmb); applique(depart, cible, k); if (tAmb >= 1) cible = null; }
    if (!visible || document.hidden) return;
    // gel() : la caméra ralentit puis s'arrête (pour viser un repère), et repart en douceur
    elan += ((gelee ? 0 : 1) - elan) * Math.min(1, dt * (gelee ? 12 : 2));
    if (elan < 0.002) elan = gelee ? 0 : elan;
    tBalance += dt * elan;
    if (vol) avanceVol(dt); else cam.az += dt * cam.vitesse * elan;
    avanceCoupe(dt);
    avanceCadre(dt);
    animeEau(t);
    place(tBalance);
    opts.surImage?.(camera, t);
    if (enVeille) return;
    if (fx) fx.rend(); else renderer.render(scene, camera);
  });

  function creeEffets() {
    // un triangle plein écran pour chaque passe
    const ecran = new THREE.Scene(), camEcran = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    ecran.add(quad);
    const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
    const passe = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    const dessine = (mat, cible) => { quad.material = mat; renderer.setRenderTarget(cible); renderer.render(ecran, camEcran); };

    // ── ombres : vue de la maquette depuis le soleil (une seule fois, puis quand la coupe change)
    const S = mobile ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
    const rtOmbre = new THREE.WebGLRenderTarget(S, S, { depthTexture: new THREE.DepthTexture(S, S) });
    U.tOmbre.value = rtOmbre.depthTexture;
    U.ombreTexel.value = 1 / S;
    const camSoleil = new THREE.OrthographicCamera();
    {
      const c = new THREE.Vector3(taille[0] / 2, taille[1] / 2, taille[2] / 2);
      camSoleil.position.copy(c).addScaledVector(U.soleilDir.value, 1000);
      camSoleil.lookAt(c);
      camSoleil.updateMatrixWorld();
      const b = new THREE.Box3();
      for (let i = 0; i < 8; i++) b.expandByPoint(new THREE.Vector3(i & 1 ? taille[0] : 0, i & 2 ? taille[1] : 0, i & 4 ? taille[2] : 0).applyMatrix4(camSoleil.matrixWorldInverse));
      Object.assign(camSoleil, { left: b.min.x - 1, right: b.max.x + 1, bottom: b.min.y - 1, top: b.max.y + 1, near: -b.max.z - 2, far: -b.min.z + 2 });
      camSoleil.updateProjectionMatrix();
      U.soleilMat.value.multiplyMatrices(camSoleil.projectionMatrix, camSoleil.matrixWorldInverse);
    }
    const matOmbre = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false });
    matOmbre.onBeforeCompile = s => {
      s.uniforms.uCoupe = U.coupe;
      s.vertexShader = "varying vec3 vPos;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPos = position;");
      s.fragmentShader = "uniform vec4 uCoupe;\nvarying vec3 vPos;\n" + s.fragmentShader.replace("#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif (uCoupe.w > 0.0 && vPos.y > uCoupe.y && length(vPos.xz - uCoupe.xz) < uCoupe.w) discard;");
    };
    let ombreSale = true;
    const ombres = () => {
      // le verre et l'eau (calque 2), le ciel et la mer ne font pas d'ombre
      const caches = [...horsOmbre, ...monde.children.filter(m => m.renderOrder === 2)];
      caches.forEach(o => { o.visible = false; });
      scene.overrideMaterial = matOmbre;
      renderer.setRenderTarget(rtOmbre);
      renderer.render(scene, camSoleil);
      scene.overrideMaterial = null;
      caches.forEach(o => { o.visible = true; });
      ombreSale = false;
    };

    // ── image de la scène (avec sa profondeur, pour l'occlusion et la brume)
    const demi = { type: THREE.HalfFloatType, depthBuffer: false };
    const rtScene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4, depthTexture: new THREE.DepthTexture(1, 1) });
    const rtAO = [new THREE.WebGLRenderTarget(1, 1, { ...demi, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), new THREE.WebGLRenderTarget(1, 1, demi)];
    const NIV = 5;
    const bas = [...Array(NIV)].map(() => new THREE.WebGLRenderTarget(1, 1, demi));
    const haut = [...Array(NIV - 1)].map(() => new THREE.WebGLRenderTarget(1, 1, demi));

    // ── occlusion ambiante (SSAO) : les recoins, le pied des murs et le dessous des toits s'assombrissent
    const noyau = [];
    for (let i = 0; i < 12; i++) {
      const a = i * 2.39996, z = 0.2 + 0.8 * ((i * 0.618034) % 1), r = Math.sqrt(1 - z * z), k = 0.15 + 0.85 * ((i + 1) / 12) ** 2;
      noyau.push(new THREE.Vector3(Math.cos(a) * r * k, Math.sin(a) * r * k, z * k));
    }
    const matAO = passe(`uniform sampler2D tProf; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec2 uTexel; uniform vec3 uNoyau[12]; uniform float uRayon;
      varying vec2 vUv;
      vec3 posVue(vec2 uv) { float d = textureLod(tProf, uv, 0.0).r; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        float d = texture2D(tProf, vUv).r;
        if (d >= 0.99999) { gl_FragColor = vec4(1.0, 1e4, 0.0, 1.0); return; }
        vec3 P = posVue(vUv);
        // normale reconstruite avec le voisin le plus proche (pas de faux bords aux arêtes)
        vec3 pr = posVue(vUv + vec2(uTexel.x, 0.0)), pl = posVue(vUv - vec2(uTexel.x, 0.0));
        vec3 pu = posVue(vUv + vec2(0.0, uTexel.y)), pd = posVue(vUv - vec2(0.0, uTexel.y));
        vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
        vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
        vec3 N = normalize(cross(dx, dy));
        if (dot(N, P) > 0.0) N = -N;
        vec2 g = mod(floor(gl_FragCoord.xy), 4.0);
        float a = (g.x * 4.0 + g.y) * 0.3926991 + 0.2;
        vec3 rv = vec3(cos(a), sin(a), 0.37);
        vec3 T = normalize(rv - N * dot(rv, N)), B = cross(N, T);
        mat3 tbn = mat3(T, B, N);
        float occ = 0.0;
        for (int i = 0; i < 12; i++) {
          vec3 S = P + tbn * uNoyau[i] * uRayon;
          vec4 o = uProj * vec4(S, 1.0);
          float sz = posVue(o.xy / o.w * 0.5 + 0.5).z;
          occ += step(S.z + 0.05, sz) * smoothstep(0.0, 1.0, uRayon / max(abs(P.z - sz), 1e-3));
        }
        float ao = 1.0 - occ / 12.0;
        ao = mix(ao, 1.0, smoothstep(320.0, 560.0, -P.z));   // s'efface au loin
        gl_FragColor = vec4(ao, -P.z, 0.0, 1.0);
      }`, { tProf: { value: rtScene.depthTexture }, uProj: { value: camera.projectionMatrix }, uProjInv: { value: camera.projectionMatrixInverse },
      uTexel: { value: new THREE.Vector2() }, uNoyau: { value: noyau }, uRayon: { value: 1.6 } });
    // flou 4×4 qui respecte les bords (on ne mélange pas deux profondeurs différentes)
    const matFlou = passe(`uniform sampler2D tAO; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        float z = texture2D(tAO, vUv).g, s = 0.0, w = 0.0;
        for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
          vec2 v = textureLod(tAO, vUv + vec2(float(x), float(y)) * uTexel, 0.0).rg;
          float k = max(0.0, 1.0 - abs(v.y - z) / max(z * 0.03, 0.05));
          s += v.x * k; w += k;
        }
        gl_FragColor = vec4(w > 0.0 ? s / w : 1.0, z, 0.0, 1.0);
      }`, { tAO: { value: rtAO[0].texture }, uTexel: { value: new THREE.Vector2() } });

    // ── halo des lumières (bloom) : on garde ce qui brille, on le floute en cascade, on le rajoute
    // anti-flash : 4 points moyennés en donnant moins de poids aux pixels très brillants
    // (un pixel isolé qui scintille quand la caméra bouge ne fait plus « flasher » le halo)
    const matClair = passe(`uniform sampler2D tSrc; uniform float uSeuil; uniform vec2 uTexel; varying vec2 vUv;
      vec3 clair(vec2 uv, out float w) {
        vec3 c = min(texture2D(tSrc, uv).rgb, vec3(1.5));
        float l = max(c.r, max(c.g, c.b));
        c *= smoothstep(uSeuil, uSeuil + 0.3, l);
        w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 4.0);
        return c * w;
      }
      void main() {
        float w0, w1, w2, w3;
        vec3 c = clair(vUv + vec2(-uTexel.x, -uTexel.y), w0) + clair(vUv + vec2(uTexel.x, -uTexel.y), w1)
               + clair(vUv + vec2(-uTexel.x, uTexel.y), w2) + clair(vUv + vec2(uTexel.x, uTexel.y), w3);
        gl_FragColor = vec4(c / max(w0 + w1 + w2 + w3, 1e-4) * 1.6, 1.0);
      }`,
    { tSrc: { value: rtScene.texture }, uSeuil: { value: 0.9 }, uTexel: { value: new THREE.Vector2() } });
    const matBas = passe(`uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
        c += texture2D(tSrc, vUv + uTexel).rgb + texture2D(tSrc, vUv - uTexel).rgb;
        c += texture2D(tSrc, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tSrc, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
        gl_FragColor = vec4(c / 8.0, 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    const matHaut = passe(`uniform sampler2D tBas; uniform sampler2D tHaut; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 u = texture2D(tHaut, vUv).rgb * 4.0;
        u += (texture2D(tHaut, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tHaut, vUv - vec2(uTexel.x, 0.0)).rgb
            + texture2D(tHaut, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tHaut, vUv - vec2(0.0, uTexel.y)).rgb) * 2.0;
        u += texture2D(tHaut, vUv + uTexel).rgb + texture2D(tHaut, vUv - uTexel).rgb
           + texture2D(tHaut, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tHaut, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
        gl_FragColor = vec4(texture2D(tBas, vUv).rgb + u / 16.0, 1.0);
      }`, { tBas: { value: null }, tHaut: { value: null }, uTexel: { value: new THREE.Vector2() } });

    // ── image finale : occlusion, brume, halo, étalonnage chaud, vignette
    const matFinal = passe(`uniform sampler2D tScene; uniform sampler2D tProf; uniform sampler2D tAO; uniform sampler2D tHalo;
      uniform float uAO; uniform float uHalo; uniform float uSat; uniform float uVignette; uniform float uBrume; uniform float uNear; uniform float uFar;
      uniform vec3 uGain; uniform vec3 uBrumeCoul;
      varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 c = texture2D(tScene, vUv).rgb;
        float d = texture2D(tProf, vUv).r;
        if (d < 0.99999) {
          c *= mix(1.0, texture2D(tAO, vUv).r, uAO);
          float z = 2.0 * d - 1.0, dist = 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
          c = mix(c, uBrumeCoul, uBrume * (1.0 - exp(-dist / 420.0)));
        }
        c += texture2D(tHalo, vUv).rgb * uHalo;
        c *= uGain;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(l), c, uSat), 0.0);
        vec3 e = max(c - 0.8, 0.0);
        c = min(c, 0.8) + 0.2 * (1.0 - exp(-e / 0.2));   // les blancs ne « brûlent » pas
        vec2 q = vUv - 0.5;
        c *= 1.0 - uVignette * dot(q, q) * 1.8;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(gl_FragCoord.xy) - 0.5) / 255.0;
      }`, {
      tScene: { value: rtScene.texture }, tProf: { value: rtScene.depthTexture }, tAO: { value: rtAO[1].texture }, tHalo: { value: haut[0].texture },
      uAO: { value: 0.8 }, uHalo: { value: 0.2 }, uSat: { value: 1.1 }, uVignette: { value: 0.2 }, uBrume: { value: 0.2 },
      uNear: { value: camera.near }, uFar: { value: camera.far }, uGain: { value: new THREE.Color() }, uBrumeCoul: { value: new THREE.Color() },
    });

    // réglages jour → nuit (suivent l'ambiance)
    const mixe = (a, b, k) => a + (b - a) * k;
    const gainJour = new THREE.Color(1.06, 1.0, 0.9), gainNuit = new THREE.Color(1.02, 0.98, 0.98), chaud = new THREE.Color(1, 0.88, 0.74);
    const regle = () => {
      const n = U.nuit.value, f = matFinal.uniforms;
      U.ombreForce.value = 1 - n;
      f.uAO.value = mixe(0.8, 0.55, n);
      f.uHalo.value = mixe(0.18, 0.75, n);
      matClair.uniforms.uSeuil.value = mixe(0.92, 0.62, n);   // la nuit, seules les vraies lampes brillent (pas le sol clair)
      f.uSat.value = mixe(1.1, 1.05, n);
      f.uVignette.value = mixe(0.2, 0.38, n);
      f.uBrume.value = mixe(0.22, 0.1, n);
      f.uGain.value.lerpColors(gainJour, gainNuit, n);
      f.uBrumeCoul.value.copy(U.horizon.value).lerp(chaud, 0.3 * (1 - n));
    };

    return {
      sale() { ombreSale = true; },
      taille(w, h) {
        const p = renderer.getPixelRatio(), L = Math.max(1, Math.round(w * p)), H = Math.max(1, Math.round(h * p));
        rtScene.setSize(L, H);
        const l2 = Math.max(1, L >> 1), h2 = Math.max(1, H >> 1);
        rtAO.forEach(r => r.setSize(l2, h2));
        bas.forEach((r, i) => r.setSize(Math.max(1, L >> (i + 1)), Math.max(1, H >> (i + 1))));
        haut.forEach((r, i) => r.setSize(Math.max(1, L >> (i + 1)), Math.max(1, H >> (i + 1))));
        matAO.uniforms.uTexel.value.set(1 / L, 1 / H);
        matClair.uniforms.uTexel.value.set(1 / L, 1 / H);
        matFlou.uniforms.uTexel.value.set(1 / l2, 1 / h2);
      },
      rend() {
        regle();
        if (ombreSale) ombres();
        renderer.setRenderTarget(rtScene);
        renderer.render(scene, camera);
        dessine(matAO, rtAO[0]);
        dessine(matFlou, rtAO[1]);
        dessine(matClair, bas[0]);
        for (let i = 1; i < NIV; i++) {
          matBas.uniforms.tSrc.value = bas[i - 1].texture;
          matBas.uniforms.uTexel.value.set(1 / bas[i - 1].width, 1 / bas[i - 1].height);
          dessine(matBas, bas[i]);
        }
        let src = bas[NIV - 1];
        for (let i = NIV - 2; i >= 0; i--) {
          matHaut.uniforms.tBas.value = bas[i].texture;
          matHaut.uniforms.tHaut.value = src.texture;
          matHaut.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
          dessine(matHaut, haut[i]);
          src = haut[i];
        }
        dessine(matFinal, null);
      },
    };
  }
  return {
    scene, camera, renderer, cam, info, taille, monde, THREE, setAmbiance, vole, setCoupe, uniformes: U, effets: fx,
    gel(oui) { gelee = !!oui; },
    veille(oui) { enVeille = !!oui; },   // rien à dessiner (une photo recouvre la 3D)
    setDecalage(d, doux = true) { decalage = enXY(d); if (!doux) { decalageVu = [...decalage]; cadre(); } },
    taillePx: () => [W, H],
  };
}
