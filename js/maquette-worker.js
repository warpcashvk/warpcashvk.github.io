// Construit la géométrie de la maquette (hors du fil principal, pour ne pas figer la page).
// Entrée : { base, mobile }. Sortie : un message par tranche de 32×32 colonnes, puis { fini }.
"use strict";

const DIRS = [null, [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
const AO = [0.5, 0.66, 0.83, 1];
const lin = c => Math.pow(c, 2.2);   // les couleurs de sommet sont multipliées en espace linéaire
const TRANCHE = 32;

async function charge(base, v = "") {
  const [info, bin] = await Promise.all([
    fetch(base + "blocs.json" + v).then(r => { if (!r.ok) throw new Error("blocs.json " + r.status); return r.json(); }),
    fetch(base + "monde.bin" + v).then(r => { if (!r.ok) throw new Error("monde.bin " + r.status); return r.body.pipeThrough(new DecompressionStream("gzip")); })
      .then(s => new Response(s).arrayBuffer()),
  ]);
  const dv = new DataView(bin);
  if (String.fromCharCode(...new Uint8Array(bin, 0, 4)) !== "WCM1") throw new Error("monde.bin illisible");
  const sx = dv.getUint16(4, true), sy = dv.getUint16(6, true), sz = dv.getUint16(8, true);
  return { info, sx, sy, sz, vox: new Uint16Array(bin, 12, sx * sy * sz) };
}

function prepare(info) {
  const B = info.blocs;
  const n = B.length;
  const plein = new Uint8Array(n), cube = new Uint8Array(n), eau = new Uint8Array(n), ao = new Uint8Array(n), fluide = new Uint8Array(n), niveau = new Uint8Array(n), lum = new Uint8Array(n);
  const quads = [];
  for (let i = 0; i < n; i++) {
    const b = B[i];
    if (!b) { quads.push([]); continue; }
    plein[i] = b.o ? 1 : 0; cube[i] = b.k ? 1 : 0; eau[i] = b.e ? 1 : 0; ao[i] = b.a ? 1 : 0;
    fluide[i] = b.f === "eau" ? 1 : b.f === "lave" ? 2 : 0; niveau[i] = b.n || 0; lum[i] = b.l || 0;
    quads.push(b.q.map(([cull, ombre, teinte, p, uv, nrm, calque]) => {
      let r = 1, g = 1, bl = 1;
      if (teinte >= 0) { r = ((teinte >> 16) & 255) / 255; g = ((teinte >> 8) & 255) / 255; bl = (teinte & 255) / 255; }
      // axe de la normale si la face est alignée (pour l'occlusion ambiante)
      let axe = -1;
      for (let k = 0; k < 3; k++) if (Math.abs(nrm[k]) > 0.999) axe = k;
      return { cull, p, uv, nrm, calque, axe, col: [lin(r * ombre), lin(g * ombre), lin(bl * ombre)] };
    }));
  }
  return { plein, cube, eau, ao, fluide, niveau, lum, quads };
}

// Lumière des blocs façon Minecraft : chaque source éclaire à son niveau, -1 par bloc traversé.
function eclaire(d) {
  const { sx, sy, sz, vox, P } = d;
  const N = sx * sy * sz, L = new Uint8Array(N), seaux = Array.from({ length: 16 }, () => []);
  for (let i = 0; i < N; i++) { const l = P.lum[vox[i]]; if (l) { L[i] = l; seaux[l].push(i); } }
  const pas = [1, -1, sx, -sx, sx * sz, -sx * sz];
  for (let niv = 15; niv > 1; niv--) {
    const s = seaux[niv];
    for (let k = 0; k < s.length; k++) {
      const i = s[k];
      if (L[i] !== niv) continue;
      const x = i % sx, z = ((i / sx) | 0) % sz, y = (i / (sx * sz)) | 0;
      for (let j = 0; j < 6; j++) {
        if ((j === 0 && x === sx - 1) || (j === 1 && x === 0) || (j === 2 && z === sz - 1) || (j === 3 && z === 0) || (j === 4 && y === sy - 1) || (j === 5 && y === 0)) continue;
        const v = i + pas[j];
        if (L[v] < niv - 1 && !P.plein[vox[v]]) { L[v] = niv - 1; seaux[niv - 1].push(v); }
      }
    }
    seaux[niv] = null;
  }
  return L;
}

function tampon() {
  return { pos: [], uv: [], col: [], lum: [], idx: [], n: 0 };
}

function maille(d, x0, z0) {
  const { sx, sy, sz, vox, P, info, L } = d;
  const lumA = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) ? 0 : L[(y * sz + z) * sx + x];
  const lumV = new Float32Array(4);
  const plancher = info.plancher || 0;   // sous ce niveau : retiré et caché par le fond bleu, compté comme plein
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) ? 0 : vox[(y * sz + z) * sx + x];
  const opaque = (x, y, z) => y < plancher || P.plein[at(x, y, z)] === 1;
  const T = [tampon(), tampon(), tampon()];
  const eauUV = info.fluides.eau, laveUV = info.fluides.lave;
  const tE = info.teinteEau;
  const eauCol = [lin(((tE >> 16) & 255) / 255), lin(((tE >> 8) & 255) / 255), lin((tE & 255) / 255)];
  const x1 = Math.min(sx, x0 + TRANCHE), z1 = Math.min(sz, z0 + TRANCHE);
  const aoV = new Float32Array(4);

  const pousse = (t, pts, uvs, cols, inverse, lums) => {
    const b = t.n;
    for (let i = 0; i < 4; i++) {
      t.pos.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
      t.uv.push(uvs[i * 2], 1 - uvs[i * 2 + 1]);
      t.col.push(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]);
      t.lum.push(Math.round(lums[i] * 17));   // 0..15 → 0..255
    }
    // sommets de Minecraft : sens horaire vu de dehors → triangles inversés
    if (inverse) t.idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 2);
    else t.idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    t.n += 4;
  };

  for (let y = 0; y < sy; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const id = vox[(y * sz + z) * sx + x];
    if (!id) continue;
    const qs = P.quads[id];
    for (const q of qs) {
      if (q.cull) {
        const dd = DIRS[q.cull], nid = at(x + dd[0], y + dd[1], z + dd[2]);
        if (y + dd[1] < plancher || P.plein[nid] || (nid === id && P.cube[id])) continue;
      }
      const pts = new Array(12), cols = new Array(12);
      for (let i = 0; i < 4; i++) { pts[i * 3] = q.p[i * 3] + x; pts[i * 3 + 1] = q.p[i * 3 + 1] + y; pts[i * 3 + 2] = q.p[i * 3 + 2] + z; }
      let inverse = false;
      if (P.ao[id] && q.axe >= 0) {
        // occlusion ambiante façon Minecraft : 2 côtés + 1 coin dans la couche devant la face
        const a = q.axe, s = q.nrm[a] > 0 ? 1 : -1;
        const t1 = (a + 1) % 3, t2 = (a + 2) % 3;
        const c = [x, y, z];
        const loc = q.p[a] - (s > 0 ? 1 : 0);   // la face est-elle sur le bord du bloc ?
        if (Math.abs(loc) < 1e-3) c[a] += s;
        const l0 = lumA(c[0], c[1], c[2]);
        for (let i = 0; i < 4; i++) {
          const d1 = q.p[i * 3 + t1] < 0.5 ? -1 : 1, d2 = q.p[i * 3 + t2] < 0.5 ? -1 : 1;
          const p1 = c.slice(); p1[t1] += d1;
          const p2 = c.slice(); p2[t2] += d2;
          const p3 = c.slice(); p3[t1] += d1; p3[t2] += d2;
          const o1 = opaque(p1[0], p1[1], p1[2]) ? 1 : 0, o2 = opaque(p2[0], p2[1], p2[2]) ? 1 : 0, o3 = opaque(p3[0], p3[1], p3[2]) ? 1 : 0;
          aoV[i] = AO[o1 && o2 ? 0 : 3 - o1 - o2 - o3];
          // éclairage doux : moyenne des cases transparentes autour du coin
          let s = l0, n = 1;
          if (!o1) { s += lumA(p1[0], p1[1], p1[2]); n++; }
          if (!o2) { s += lumA(p2[0], p2[1], p2[2]); n++; }
          if (!o3 && !(o1 && o2)) { s += lumA(p3[0], p3[1], p3[2]); n++; }
          lumV[i] = Math.max(s / n, P.lum[id]);
        }
        inverse = aoV[0] + aoV[2] < aoV[1] + aoV[3];
      } else {
        aoV.fill(1);
        lumV.fill(Math.max(lumA(x, y, z), P.lum[id], q.cull ? lumA(x + DIRS[q.cull][0], y + DIRS[q.cull][1], z + DIRS[q.cull][2]) : 0));
      }
      for (let i = 0; i < 4; i++) { cols[i * 3] = q.col[0] * aoV[i]; cols[i * 3 + 1] = q.col[1] * aoV[i]; cols[i * 3 + 2] = q.col[2] * aoV[i]; }
      pousse(T[q.calque], pts, q.uv, cols, inverse, lumV);
    }
    // eau (et lave) : seulement les faces qui touchent l'air ou un bloc non plein
    const fl = P.fluide[id] || (P.eau[id] ? 1 : 0);
    if (fl) {
      const estFl = (xx, yy, zz) => { const k = at(xx, yy, zz); return fl === 1 ? (P.eau[k] || P.fluide[k] === 1) : P.fluide[k] === 2; };
      const dessus = estFl(x, y + 1, z);
      const niv = P.niveau[id];
      const h = dessus ? 1 : (niv === 0 || niv >= 8 ? 14 / 16 : Math.max(2, (8 - niv) * 14 / 8) / 16);
      const uvr = fl === 1 ? eauUV : laveUV;
      if (!uvr) continue;
      const u0 = uvr[0], v0 = uvr[1], u1 = uvr[2], v1 = uvr[3];
      const uvs = [u0, v0, u1, v0, u1, v1, u0, v1];
      const t = fl === 1 ? T[2] : T[0];
      const base = fl === 1 ? eauCol : [1, 1, 1];
      const faces = [
        [[0, 1, 0], !dessus, [0, h, 0, 1, h, 0, 1, h, 1, 0, h, 1], 1],
        [[0, -1, 0], true, [0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0], 0.5],
        [[0, 0, -1], true, [1, h, 0, 0, h, 0, 0, 0, 0, 1, 0, 0], 0.8],
        [[0, 0, 1], true, [0, h, 1, 1, h, 1, 1, 0, 1, 0, 0, 1], 0.8],
        [[-1, 0, 0], true, [0, h, 0, 0, h, 1, 0, 0, 1, 0, 0, 0], 0.6],
        [[1, 0, 0], true, [1, h, 1, 1, h, 0, 1, 0, 0, 1, 0, 1], 0.6],
      ];
      for (const [dir, ok, p, ombre] of faces) {
        if (!ok) continue;
        const xx = x + dir[0], yy = y + dir[1], zz = z + dir[2];
        if (dir[1] !== 1 && (estFl(xx, yy, zz) || opaque(xx, yy, zz))) continue;
        if (dir[1] === 1 && opaque(xx, yy, zz)) continue;
        const pts = p.map((v, i) => v + (i % 3 === 0 ? x : i % 3 === 1 ? y : z));
        const cc = [base[0] * lin(ombre), base[1] * lin(ombre), base[2] * lin(ombre)];
        const l = fl === 2 ? 15 : Math.max(lumA(x, y, z), lumA(xx, yy, zz));
        pousse(t, pts, uvs, [...cc, ...cc, ...cc, ...cc], false, [l, l, l, l]);
      }
    }
  }
  return T.map(t => t.n ? {
    pos: new Float32Array(t.pos), uv: new Float32Array(t.uv), col: new Float32Array(t.col), lum: new Uint8Array(t.lum),
    idx: t.n > 65535 ? new Uint32Array(t.idx) : new Uint16Array(t.idx),
  } : null);
}

self.onmessage = async e => {
  try {
    const d = await charge(e.data.base, e.data.v);
    d.P = prepare(d.info);
    d.L = eclaire(d);
    const { info, sx, sy, sz } = d;
    self.postMessage({ info: { ...info, blocs: undefined }, taille: [sx, sy, sz] });
    let total = 0;
    const tranches = [];
    for (let z0 = 0; z0 < sz; z0 += TRANCHE) for (let x0 = 0; x0 < sx; x0 += TRANCHE) tranches.push([x0, z0]);
    for (const [i, [x0, z0]] of tranches.entries()) {
      const calques = maille(d, x0, z0);
      const transf = [];
      for (const c of calques) if (c) { transf.push(c.pos.buffer, c.uv.buffer, c.col.buffer, c.lum.buffer, c.idx.buffer); total += c.pos.length / 12; }
      self.postMessage({ tranche: [x0, z0], calques, avance: (i + 1) / tranches.length }, transf);
    }
    self.postMessage({ fini: true, quads: total });
  } catch (err) {
    self.postMessage({ erreur: String(err && err.message || err) });
  }
};
