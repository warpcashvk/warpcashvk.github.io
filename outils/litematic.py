"""Lecteur minimal de fichiers .litematic (NBT gzip) -> tableaux numpy.

Usage : python -I litematic.py "chemin.litematic"   (affiche un résumé)
"""
import gzip
import struct
import sys
from math import ceil, log2

import numpy as np


class _Lecteur:
    def __init__(self, data):
        self.d = data
        self.i = 0

    def _lire(self, fmt):
        n = struct.calcsize(fmt)
        v = struct.unpack_from(fmt, self.d, self.i)[0]
        self.i += n
        return v

    def _texte(self):
        n = self._lire(">H")
        s = self.d[self.i:self.i + n].decode("utf-8", "replace")
        self.i += n
        return s

    def _charge(self, t):
        if t == 1: return self._lire(">b")
        if t == 2: return self._lire(">h")
        if t == 3: return self._lire(">i")
        if t == 4: return self._lire(">q")
        if t == 5: return self._lire(">f")
        if t == 6: return self._lire(">d")
        if t == 7:
            n = self._lire(">i"); a = np.frombuffer(self.d, ">i1", n, self.i); self.i += n; return a
        if t == 8: return self._texte()
        if t == 9:
            sous = self._lire(">b"); n = self._lire(">i")
            return [self._charge(sous) for _ in range(n)]
        if t == 10:
            r = {}
            while True:
                tt = self._lire(">b")
                if tt == 0: return r
                nom = self._texte()
                r[nom] = self._charge(tt)
        if t == 11:
            n = self._lire(">i"); a = np.frombuffer(self.d, ">i4", n, self.i); self.i += 4 * n; return a
        if t == 12:
            n = self._lire(">i"); a = np.frombuffer(self.d, ">i8", n, self.i); self.i += 8 * n; return a
        raise ValueError(f"type NBT inconnu {t}")

    def racine(self):
        t = self._lire(">b")
        self._texte()
        return self._charge(t)


def lire(chemin):
    with gzip.open(chemin, "rb") as f:
        return _Lecteur(f.read()).racine()


def decoder_region(reg):
    """Renvoie (position, taille, palette, blocs[y,z,x] d'indices de palette)."""
    pos = reg["Position"]; tail = reg["Size"]
    sx, sy, sz = (abs(int(tail[k])) for k in ("x", "y", "z"))
    palette = reg["BlockStatePalette"]
    bits = max(2, ceil(log2(len(palette)))) if len(palette) > 1 else 2
    longs = reg["BlockStates"].astype(np.uint64)
    total = sx * sy * sz
    # dépaquetage d'un flux continu de `bits` bits (litematic ne remplit pas les longs)
    idx = np.arange(total, dtype=np.uint64) * np.uint64(bits)
    mot = (idx >> np.uint64(6)).astype(np.int64)
    dec = idx & np.uint64(63)
    bas = longs[mot] >> dec
    # entrées à cheval sur deux longs
    haut = np.zeros(total, dtype=np.uint64)
    deborde = (dec + np.uint64(bits)) > np.uint64(64)
    sui = np.minimum(mot + 1, len(longs) - 1)
    haut[deborde] = longs[sui[deborde]] << (np.uint64(64) - dec[deborde])
    masque = np.uint64((1 << bits) - 1)
    vals = ((bas | haut) & masque).astype(np.int32)
    return (int(pos["x"]), int(pos["y"]), int(pos["z"])), (sx, sy, sz), palette, vals.reshape(sy, sz, sx)


if __name__ == "__main__":
    nbt = lire(sys.argv[1])
    meta = nbt["Metadata"]
    print("Nom:", meta.get("Name"), "| Auteur:", meta.get("Author"), "| Version litematic:", nbt.get("Version"), "| MC data:", nbt.get("MinecraftDataVersion"))
    print("Taille englobante:", dict(meta["EnclosingSize"]), "| Régions:", meta.get("RegionCount"), "| Blocs totaux:", meta.get("TotalBlocks"), "| Volume:", meta.get("TotalVolume"))
    for nom, reg in nbt["Regions"].items():
        pos, tail, pal, blocs = decoder_region(reg)
        noms = np.array([p["Name"] for p in pal])
        air = np.isin(noms, ["minecraft:air", "minecraft:cave_air", "minecraft:void_air"])
        plein = int((~air[blocs]).sum())
        print(f"\nRégion « {nom} » pos={pos} taille={tail} palette={len(pal)} blocs non vides={plein} tile_entities={len(reg.get('TileEntities', []))}")
        comptes = np.bincount(blocs.ravel(), minlength=len(pal))
        for k in np.argsort(-comptes)[:40]:
            if comptes[k] and not air[k]:
                print(f"  {comptes[k]:>8}  {pal[k]['Name']} {dict(pal[k].get('Properties', {})) or ''}")
