"""Convertit le schematic Litematica du Warp Cash en maquette 3D pour le site.

Usage (depuis le dossier warp-cash) :
    python -I outils/maquette.py                      # schematic Litematica par défaut
    python -I outils/maquette.py "C:/…/Warp Cash.litematic"

Produit dans maquette/ :
    monde.bin    blocs de la maquette (gzip), lus par js/maquette-worker.js
    blocs.json   géométrie de chaque bloc (quads), calage monde, infos
    atlas.png    toutes les textures de blocs utilisées, en une image

Les modèles et textures de Minecraft sont téléchargés une fois depuis
cdn.jsdelivr.net (dépôt InventivetalentDev/minecraft-assets) et gardés en cache
hors du dépôt. Le calage (où la maquette se trouve dans le monde) est retrouvé
tout seul grâce aux boutiques de l'API VikingCraft.
"""
import collections
import gzip
import io
import json
import math
import os
import struct
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

try:
    import numpy as np
    from PIL import Image
except ImportError:
    sys.exit("Il manque des modules Python. Installe-les une fois avec :\n    python -m pip install numpy pillow")

sys.path.insert(0, str(Path(__file__).resolve().parent))
import litematic  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "maquette"
VERSION_MC = "26.3"
CDN = f"https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@{VERSION_MC}/assets/minecraft/"
CACHE = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "warp-cash" / "cache" / VERSION_MC
API = "https://api.vikingcraft.fr/api/v1"
SCHEMATIC_DEFAUT = Path(os.environ.get("APPDATA", "")) / "ModrinthApp" / "profiles" / "Client avec Litematica" / "schematics" / "Warp Cash.litematic"

AIR = {"minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:light",
       "minecraft:barrier", "minecraft:structure_void", "minecraft:moving_piston"}
EAU_NATIVE = {"minecraft:water", "minecraft:bubble_column", "minecraft:kelp", "minecraft:kelp_plant",
              "minecraft:seagrass", "minecraft:tall_seagrass"}

# teintes de biome (plaines) — Minecraft colore ces textures grises
TEINTES = {
    "herbe": 0x91BD59, "feuillage": 0x77AB2F, "eau": 0x3F76E4,
    "minecraft:spruce_leaves": 0x619961, "minecraft:birch_leaves": 0x80A755,
    "minecraft:lily_pad": 0x208030, "minecraft:attached_melon_stem": 0xE0C71C,
    "minecraft:attached_pumpkin_stem": 0xE0C71C,
}
HERBE = {"grass_block", "short_grass", "tall_grass", "fern", "large_fern", "potted_fern", "sugar_cane"}

# lumière émise par les blocs (niveaux de Minecraft), pour l'éclairage de nuit du site
LUMIERE = {
    "sea_lantern": 15, "glowstone": 15, "lantern": 15, "jack_o_lantern": 15, "shroomlight": 15, "beacon": 15,
    "ochre_froglight": 15, "pearlescent_froglight": 15, "verdant_froglight": 15, "conduit": 15, "end_portal": 15,
    "lava": 15, "torch": 14, "wall_torch": 14, "end_rod": 14, "soul_lantern": 10, "soul_torch": 10,
    "soul_wall_torch": 10, "crying_obsidian": 10, "nether_portal": 11, "redstone_torch": 7, "redstone_wall_torch": 7,
    "glow_lichen": 7, "ender_chest": 7, "magma_block": 3, "brewing_stand": 1, "amethyst_cluster": 5,
}
LUMIERE_ALLUME = {"redstone_lamp": 15, "campfire": 15, "soul_campfire": 10, "furnace": 13, "smoker": 13,
                  "blast_furnace": 13, "copper_bulb": 15, "exposed_copper_bulb": 12, "weathered_copper_bulb": 8,
                  "oxidized_copper_bulb": 4, "redstone_ore": 9}


def lumiere(nom, props):
    c = sans_ns(nom).replace("waxed_", "")
    if c in LUMIERE:
        return LUMIERE[c]
    if c in LUMIERE_ALLUME:
        return LUMIERE_ALLUME[c] if props.get("lit") == "true" else 0
    if c in ("cave_vines", "cave_vines_plant"):
        return 14 if props.get("berries") == "true" else 0
    if c == "sea_pickle":
        return 3 + 3 * int(props.get("pickles", 1)) if props.get("waterlogged") == "true" else 0
    if c.endswith("candle"):
        return 3 * int(props.get("candles", 1)) if props.get("lit") == "true" else 0
    return 0


DIRS = {"down": (0, -1, 0), "up": (0, 1, 0), "north": (0, 0, -1), "south": (0, 0, 1), "west": (-1, 0, 0), "east": (1, 0, 0)}
DIR_ID = {d: i + 1 for i, d in enumerate(DIRS)}  # 0 = pas de cullface


# ─────────────────────────── téléchargement en cache ───────────────────────────
def asset(chemin, binaire=False):
    """Fichier de assets/minecraft/…, mis en cache. None s'il n'existe pas."""
    f = CACHE / chemin
    absent = f.with_suffix(f.suffix + ".absent")
    if absent.exists():
        return None
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        for essai in range(4):
            try:
                with urllib.request.urlopen(CDN + chemin, timeout=30) as r:
                    f.write_bytes(r.read())
                break
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    absent.touch()
                    return None
                time.sleep(1 + essai)
            except OSError:
                time.sleep(1 + essai)
        else:
            raise RuntimeError(f"téléchargement impossible : {chemin}")
    return f.read_bytes() if binaire else json.loads(f.read_text(encoding="utf-8"))


def sans_ns(nom):
    return nom.split(":", 1)[1] if ":" in nom else nom


# ─────────────────────────── blockstates ───────────────────────────
def cond_ok(cond, props):
    if "OR" in cond:
        return any(cond_ok(c, props) for c in cond["OR"])
    if "AND" in cond:
        return all(cond_ok(c, props) for c in cond["AND"])
    for k, v in cond.items():
        if str(props.get(k, "")) not in str(v).split("|"):
            return False
    return True


def variantes(nom, props):
    """Liste de (modèle, x, y, uvlock) pour un état de bloc."""
    bs = asset(f"blockstates/{sans_ns(nom)}.json")
    if not bs:
        return []
    res = []
    if "variants" in bs:
        for cle, v in bs["variants"].items():
            if cle == "" or all(props.get(k) == val for k, val in (p.split("=") for p in cle.split(","))):
                v = v[0] if isinstance(v, list) else v
                res.append(v)
                break
    for part in bs.get("multipart", []):
        if "when" not in part or cond_ok(part["when"], props):
            a = part["apply"]
            res.append(a[0] if isinstance(a, list) else a)
    return [(v["model"], int(v.get("x", 0)), int(v.get("y", 0)), bool(v.get("uvlock"))) for v in res]


# ─────────────────────────── modèles ───────────────────────────
_modeles = {}


def modele(nom):
    """Modèle résolu : {'textures': {...}, 'elements': [...] ou None, 'ao': bool, 'parents': set}."""
    nom = sans_ns(nom)
    if nom in _modeles:
        return _modeles[nom]
    m = asset(f"models/{nom}.json") or {}
    if "parent" in m and not m["parent"].startswith("builtin/"):
        p = modele(m["parent"])
        tex = dict(p["textures"]); tex.update(m.get("textures", {}))
        res = {"textures": tex, "elements": m.get("elements", p["elements"]),
               "ao": m.get("ambientocclusion", p["ao"]), "parents": p["parents"] | {sans_ns(m["parent"])}}
    else:
        res = {"textures": dict(m.get("textures", {})), "elements": m.get("elements"),
               "ao": m.get("ambientocclusion", True), "parents": {sans_ns(m["parent"])} if "parent" in m else set()}
    _modeles[nom] = res
    return res


def texture_de(ref, textures, prof=0):
    # depuis 1.21.x une texture peut être {"sprite": "...", "force_translucent": true}
    ref = ref.get("sprite", "") if isinstance(ref, dict) else ref
    while ref.startswith("#") and prof < 10:
        ref = textures.get(ref[1:], "")
        ref = ref.get("sprite", "") if isinstance(ref, dict) else ref
        prof += 1
    return sans_ns(ref) if ref and not ref.startswith("#") else None


# ─────────────────────────── atlas ───────────────────────────
class Atlas:
    BORD = 4  # pixels recopiés autour de chaque texture (évite les bavures au loin)

    def __init__(self):
        self.images = {}   # nom -> Image RGBA
        self.alpha = {}    # nom -> 0 opaque, 1 découpe, 2 translucide
        self.pos = {}

    def ajoute(self, nom):
        if nom in self.images:
            return True
        data = asset(f"textures/{nom}.png", binaire=True)
        if data is None:
            return False
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        if nom.startswith("block/") and im.height > im.width:  # texture animée : 1re image
            im = im.crop((0, 0, im.width, im.width))
        self.images[nom] = im
        a = np.asarray(im)[:, :, 3]
        self.alpha[nom] = 2 if ((a > 0) & (a < 255)).any() else (1 if (a == 0).any() else 0)
        return True

    def construit(self):
        b = self.BORD
        items = sorted(self.images.items(), key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))
        larg = 1024
        x = y = haut_ligne = 0
        for nom, im in items:
            w, h = im.width + 2 * b, im.height + 2 * b
            if x + w > larg:
                x, y, haut_ligne = 0, y + haut_ligne, 0
            self.pos[nom] = (x + b, y + b)
            x += w
            haut_ligne = max(haut_ligne, h)
        haut = 1 << max(4, math.ceil(math.log2(y + haut_ligne)))
        self.taille = (larg, haut)
        img = Image.new("RGBA", self.taille, (0, 0, 0, 0))
        for nom, im in items:
            px, py = self.pos[nom]
            a = np.asarray(im)
            ext = np.pad(a, ((b, b), (b, b), (0, 0)), mode="edge")  # bord recopié
            img.paste(Image.fromarray(ext), (px - b, py - b))
        return img


# ─────────────────────────── géométrie ───────────────────────────
def coins(f, t, d):
    """4 coins (x,y,z) d'une face et le rectangle UV par défaut, dans l'ordre (u0v0, u1v0, u1v1, u0v1)."""
    x0, y0, z0 = f; x1, y1, z1 = t
    if d == "up":
        return [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], [x0, z0, x1, z1]
    if d == "down":
        return [(x0, y0, z1), (x1, y0, z1), (x1, y0, z0), (x0, y0, z0)], [x0, 16 - z1, x1, 16 - z0]
    if d == "north":
        return [(x1, y1, z0), (x0, y1, z0), (x0, y0, z0), (x1, y0, z0)], [16 - x1, 16 - y1, 16 - x0, 16 - y0]
    if d == "south":
        return [(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)], [x0, 16 - y1, x1, 16 - y0]
    if d == "west":
        return [(x0, y1, z0), (x0, y1, z1), (x0, y0, z1), (x0, y0, z0)], [z0, 16 - y1, z1, 16 - y0]
    return [(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, z1)], [16 - z1, 16 - y1, 16 - z0, 16 - y0]


def rot_point(p, axe, angle, origine, echelle=(1, 1, 1)):
    if not angle:
        return p
    a = math.radians(angle)
    c, s = math.cos(a), math.sin(a)
    x, y, z = (p[i] - origine[i] for i in range(3))
    if axe == "x":
        y, z = y * c - z * s, y * s + z * c
    elif axe == "y":
        x, z = x * c + z * s, -x * s + z * c
    else:
        x, y = x * c - y * s, x * s + y * c
    return tuple(v * echelle[i] + origine[i] for i, v in enumerate((x, y, z)))


def rot_dir(d, rx, ry):
    v = DIRS[d]
    if rx:
        v = tuple(round(c) for c in rot_point(v, "x", -rx, (0, 0, 0)))
    if ry:
        v = tuple(round(c) for c in rot_point(v, "y", -ry, (0, 0, 0)))
    return next(k for k, w in DIRS.items() if w == v)


def normale(pts):
    """Normale extérieure. Les coins de Minecraft tournent dans le sens horaire vu de dehors,
    d'où le signe moins (le worker inverse aussi l'ordre des triangles)."""
    p = [np.array(v, float) for v in pts]
    n = -np.cross(p[1] - p[0], p[2] - p[0])
    l = np.linalg.norm(n)
    return None if l < 1e-9 else tuple(n / l)


def quad(pts, uvs, cull, ombre, teinte, atlas_xy):
    n = normale(pts)
    if n is None:
        return None
    return {"p": [tuple(round(c, 4) for c in v) for v in pts], "uv": uvs, "n": n, "cull": cull,
            "ombre": ombre, "teinte": teinte}


def ombrage(n):
    """Luminosité de face façon Minecraft (haut 1, côtés 0.8/0.6, bas 0.5)."""
    nx, ny, nz = n
    return round(nx * nx * 0.6 + nz * nz * 0.8 + (ny * ny) * (1.0 if ny > 0 else 0.5), 3)


def quads_modele(nom_modele, rx, ry, uvlock, atlas, nom_bloc, props):
    m = modele(nom_modele)
    els = m["elements"]
    if not els:
        return [], m["ao"]
    res = []
    for el in els:
        f, t = el["from"], el["to"]
        r = el.get("rotation")
        for d, face in el.get("faces", {}).items():
            tex = texture_de(face.get("texture", ""), m["textures"])
            if not tex or not atlas.ajoute(tex):
                continue
            pts, uv_def = coins(f, t, d)
            uv = face.get("uv", uv_def)
            u0, v0, u1, v1 = uv
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            k = (face.get("rotation", 0) // 90) % 4
            uvs = [uvs[(i - k) % 4] for i in range(4)]
            if r and r.get("angle"):
                ang = float(r["angle"])
                ech = [1, 1, 1]
                if r.get("rescale"):
                    s = 1 / math.cos(math.radians(abs(ang)))
                    for i, a in enumerate("xyz"):
                        if a != r["axis"]:
                            ech[i] = s
                pts = [rot_point(p, r["axis"], ang, r["origin"], ech) for p in pts]
            if rx:
                pts = [rot_point(p, "x", -rx, (8, 8, 8)) for p in pts]
            if ry:
                pts = [rot_point(p, "y", -ry, (8, 8, 8)) for p in pts]
            cull = face.get("cullface")
            cull = rot_dir(cull, rx, ry) if cull else None
            teinte = teinte_de(nom_bloc, props) if "tintindex" in face else None
            q = quad(pts, uvs, cull, el.get("shade", True), teinte, None)
            if q:
                q["tex"] = tex
                res.append(q)
    return res, m["ao"]


def teinte_de(nom, props):
    court = sans_ns(nom)
    if nom in TEINTES:
        return TEINTES[nom]
    if court in HERBE:
        return TEINTES["herbe"]
    if court.endswith("leaves") or court in ("vine",):
        return TEINTES["feuillage"]
    if court == "redstone_wire":
        p = int(props.get("power", 0))
        return int(0x4B + p * 0x0C) << 16 if p else 0x4B0000
    if court.endswith("stem"):
        a = int(props.get("age", 7))
        return (a * 32) << 16 | (255 - a * 8) << 8 | (a * 4)
    if court in ("water", "water_cauldron", "bubble_column"):
        return TEINTES["eau"]
    return TEINTES["feuillage"]


# ── entités dessinées à la main (coffres, panneaux, têtes, lit, shulkers, bannières)
def boite(f, t, tex, uo, vo, w, h, d, atlas, faces="all", tw=64, th=64, inverse_v=False):
    """Boîte au dépliage « entité » (uo, vo = coin de la texture ; w×h×d en pixels de texture).
    inverse_v : modèle stocké tête en bas (coffres) → dessus/dessous échangés, côtés retournés."""
    if not atlas.ajoute(tex):
        return []
    im = atlas.images[tex]
    kx, ky = im.width / tw, im.height / th
    rect = {
        "up": (uo + d, vo, uo + d + w, vo + d),
        "down": (uo + d + w, vo, uo + d + 2 * w, vo + d),
        "west": (uo, vo + d, uo + d, vo + d + h),
        "north": (uo + d, vo + d, uo + d + w, vo + d + h),
        "east": (uo + d + w, vo + d, uo + 2 * d + w, vo + d + h),
        "south": (uo + 2 * d + w, vo + d, uo + 2 * d + 2 * w, vo + d + h),
    }
    if inverse_v:
        rect["up"], rect["down"] = rect["down"], rect["up"]
    res = []
    for dd, (a, b, c, e) in rect.items():
        if faces != "all" and dd not in faces:
            continue
        pts, _ = coins(f, t, dd)
        uvs = [(a, b), (c, b), (c, e), (a, e)]
        cote = dd not in ("up", "down")
        if dd == "down" or (inverse_v and cote):
            uvs = [(a, e), (c, e), (c, b), (a, b)]
        uvs = [(u * kx * 16 / im.width, v * ky * 16 / im.height) for u, v in uvs]  # en 1/16 de texture
        q = quad(pts, uvs, None, True, None, None)
        if q:
            q["tex"] = tex; q["uvplein"] = True
            res.append(q)
    return res


FACING_Y = {"north": 0, "east": 90, "south": 180, "west": 270}


def tourne(qs, ry):
    if not ry:
        return qs
    for q in qs:
        q["p"] = [tuple(round(c, 4) for c in rot_point(p, "y", -ry, (8, 8, 8))) for p in q["p"]]
        q["n"] = normale(q["p"]) or q["n"]
    return qs


def entite(nom, props, atlas):
    c = sans_ns(nom)
    fac = FACING_Y.get(props.get("facing", "north"), 0)
    if c in ("chest", "trapped_chest", "ender_chest") or c.endswith("copper_chest"):
        if c == "ender_chest":
            tex = "entity/chest/ender"
        elif c.endswith("copper_chest"):
            etat = c.replace("_copper_chest", "").replace("waxed_", "")
            tex = "entity/chest/copper" + ("" if etat == "copper" else "_" + etat)
            if not atlas.ajoute(tex):
                tex = "entity/chest/normal"
        else:
            tex = "entity/chest/" + ("trapped" if c == "trapped_chest" else "normal")
        type_ = props.get("type", "single")
        x0, x1 = 1, 15
        if type_ == "left":
            x1 = 16
        elif type_ == "right":
            x0 = 0
        q = boite((x0, 0, 1), (x1, 10, 15), tex, 0, 19, 14, 10, 14, atlas, inverse_v=True)
        q += boite((x0, 9, 1), (x1, 14, 15), tex, 0, 0, 14, 5, 14, atlas, inverse_v=True)
        if type_ == "single":
            q += boite((7, 7, 0), (9, 11, 1), tex, 0, 0, 2, 4, 1, atlas, inverse_v=True)
        return tourne(q, (fac + 180) % 360)
    if c.endswith("_wall_sign") or c.endswith("_sign"):
        bois = c.replace("_wall_sign", "").replace("_sign", "")
        mur = c.endswith("_wall_sign")
        if c.endswith("hanging_sign"):
            return []
        tex = f"entity/signs/{bois}"
        if mur:
            q = boite((-4, 4.5, 14), (20, 16.5, 16), tex, 0, 0, 24, 12, 2, atlas, tw=64, th=32)
            return tourne(q, (fac + 180) % 360)
        q = boite((-4, 9.33, 7), (20, 21.33, 9), tex, 0, 0, 24, 12, 2, atlas, tw=64, th=32)
        q += boite((7, 0, 7), (9, 9.33, 9), tex, 0, 14, 2, 14, 2, atlas, tw=64, th=32)
        rot = int(props.get("rotation", 0)) * 22.5
        return tourne(q, rot)
    if c.endswith("hanging_sign"):
        bois = c.replace("_wall_hanging_sign", "").replace("_hanging_sign", "")
        tex = f"entity/signs/hanging/{bois}"
        q = boite((1, 0, 7), (15, 10, 9), tex, 0, 12, 14, 10, 2, atlas, tw=64, th=32)
        if c.endswith("_wall_hanging_sign"):
            q += boite((0, 14, 4), (16, 16, 12), tex, 0, 0, 16, 2, 8, atlas, tw=64, th=32)
            return tourne(q, (fac + 90) % 360)
        rot = int(props.get("rotation", 0)) * 22.5
        return tourne(q, rot)
    if c.endswith("_head") or c.endswith("_skull") or c.endswith("wall_head") or c.endswith("wall_skull"):
        sorte = c.replace("_wall_head", "").replace("_wall_skull", "").replace("_head", "").replace("_skull", "")
        tex = {"player": "entity/player/wide/steve", "zombie": "entity/zombie/zombie", "creeper": "entity/creeper/creeper",
               "skeleton": "entity/skeleton/skeleton", "wither_skeleton": "entity/skeleton/wither_skeleton",
               "piglin": "entity/piglin/piglin", "dragon": "entity/enderdragon/dragon"}.get(sorte, "entity/player/wide/steve")
        if sorte == "dragon":
            q = boite((2, 0, 2), (14, 10, 14), tex, 112, 30, 16, 16, 16, atlas, tw=256, th=256)
        else:
            th_ = 64 if sorte in ("player", "zombie", "piglin") else 32
            q = boite((4, 0, 4), (12, 8, 12), tex, 0, 0, 8, 8, 8, atlas, tw=64, th=th_)
        if "wall" in c:
            for qq in q:
                qq["p"] = [(x, y + 4, z + 4) for x, y, z in qq["p"]]
            return tourne(q, (fac + 180) % 360)
        return tourne(q, int(props.get("rotation", 0)) * 22.5)
    if c.endswith("shulker_box"):
        coul = c.replace("_shulker_box", "")
        tex = "entity/shulker/shulker" + ("" if coul == "shulker_box" else "_" + coul)
        q = boite((0, 0, 0), (16, 8, 16), tex, 0, 28, 16, 8, 16, atlas)
        q += boite((0, 4, 0), (16, 16, 16), tex, 0, 0, 16, 12, 16, atlas)
        return q
    if c.endswith("_bed"):
        coul = c.replace("_bed", "")
        tex = f"entity/bed/{coul}"
        tete = props.get("part") == "head"
        q = boite((0, 3, 0), (16, 9, 16), tex, 0, 0 if tete else 22, 16, 16, 6, atlas, faces=("up", "north", "south", "east", "west"))
        # le dessus du lit est dessiné sur la face « avant » de la texture
        return tourne(q, (fac + (0 if tete else 0)) % 360)
    if c.endswith("_banner"):
        coul = c.replace("_wall_banner", "").replace("_banner", "")
        tex = f"block/{coul}_wool"
        if not atlas.ajoute(tex):
            return []
        if c.endswith("_wall_banner"):
            q = boite_simple((-2, -24 + 16, 14), (18, 16, 15), tex, atlas)
            return tourne(q, (fac + 180) % 360)
        q = boite_simple((-2, 2, 7.5), (18, 42, 8.5), tex, atlas) + boite_simple((7, 0, 7), (9, 42, 9), "block/oak_planks", atlas)
        return tourne(q, int(props.get("rotation", 0)) * 22.5)
    return None


def boite_simple(f, t, tex, atlas):
    if not atlas.ajoute(tex):
        return []
    res = []
    for d in DIRS:
        pts, uv = coins(f, t, d)
        u0, v0, u1, v1 = [max(0, min(16, v)) for v in uv]
        q = quad(pts, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], None, True, None, None)
        if q:
            q["tex"] = tex
            res.append(q)
    return res


# ─────────────────────────── état de bloc → description ───────────────────────────
def decrit(etat, atlas):
    nom = etat["Name"]
    props = {k: str(v) for k, v in etat.get("Properties", {}).items()}
    eau = nom in EAU_NATIVE or props.get("waterlogged") == "true"
    if nom in AIR:
        return {"air": True}
    if nom in ("minecraft:water", "minecraft:bubble_column"):
        atlas.ajoute("block/water_still"); atlas.ajoute("block/water_flow")
        return {"eau": True, "fluide": "eau", "niveau": int(props.get("level", 0)), "q": [], "plein": False, "calque": 2}
    if nom == "minecraft:lava":
        atlas.ajoute("block/lava_still")
        return {"eau": False, "fluide": "lave", "niveau": int(props.get("level", 0)), "q": [], "plein": False, "calque": 0, "lum": 15}
    # d'abord le modèle de bloc (panneaux et lits en ont un depuis 26.x), sinon l'entité dessinée à la main
    qs, ao = [], True
    for mod, rx, ry, uvlock in variantes(nom, props):
        q, ao_m = quads_modele(mod, rx, ry, uvlock, atlas, nom, props)
        qs += q
        ao = ao and ao_m
    if not qs:
        qs = entite(nom, props, atlas) or []
        ao = False
    # calque de chaque quad : 0 opaque, 1 découpe (alpha tout ou rien), 2 translucide
    for q in qs:
        q["calque"] = atlas.alpha.get(q["tex"], 0)
        if q["calque"] == 2 and "leaves" in nom:
            q["calque"] = 1
    # bloc plein et opaque : un cube 0→16 dont les 6 faces ont une texture sans transparence
    faces_pleines = {q["cull"] for q in qs if q["cull"] and est_face_pleine(q)}
    faces_opaques = {q["cull"] for q in qs if q["cull"] and q["calque"] == 0 and est_face_pleine(q)}
    return {"q": qs, "plein": len(faces_opaques) == 6, "eau": eau, "ao": ao,
            "cube": len(faces_pleines) == 6, "lum": lumiere(nom, props), "nom": nom}


def est_face_pleine(q):
    xs = sorted({p[0] for p in q["p"]}); ys = sorted({p[1] for p in q["p"]}); zs = sorted({p[2] for p in q["p"]})
    ext = [(a[0], a[-1]) for a in (xs, ys, zs)]
    plats = [e for e in ext if e[0] == e[1]]
    larges = [e for e in ext if e[0] != e[1]]
    return len(plats) == 1 and plats[0][0] in (0, 16) and all(e == (0, 16) for e in larges)


# ─────────────────────────── océan ───────────────────────────
# blocs naturels du fond marin : retirés sous le niveau de la mer (choix du 5/12 : « fond caché »)
FOND = {"kelp", "kelp_plant", "seagrass", "tall_seagrass", "sea_pickle", "sand", "red_sand", "gravel", "stone",
        "dirt", "coarse_dirt", "clay", "granite", "diorite", "andesite", "tuff", "deepslate", "sandstone",
        "bedrock", "obsidian", "lava", "magma_block"}


def ocean(blocs, palette, desc):
    """Renvoie (niveau de la mer, masque des blocs à retirer)."""
    noms = [sans_ns(p["Name"]) for p in palette]
    est_eau = np.array([bool(d.get("eau") or d.get("fluide") == "eau") for d in desc])
    est_fond = np.array([n in FOND or n.endswith("_ore") or ("coral" in n) for n in noms])
    E = est_eau[blocs]
    sy, sz, sx = blocs.shape
    # niveau de la mer : hauteur d'eau la plus fréquente sur le pourtour du schematic
    haut = np.where(E.any(0), sy - 1 - np.argmax(E[::-1], 0), -1)
    bord = np.concatenate([haut[0], haut[-1], haut[:, 0], haut[:, -1]])
    bord = bord[bord >= 0]
    if not len(bord):
        return -1, np.zeros_like(E)
    mer = int(np.bincount(bord).argmax())
    # eau de mer : l'eau sous la surface reliée au pourtour (les bassins et ascenseurs fermés restent)
    masque = E.copy(); masque[mer + 1:] = False
    mer_eau = np.zeros_like(masque)
    mer_eau[:, 0, :] = masque[:, 0, :]; mer_eau[:, -1, :] = masque[:, -1, :]
    mer_eau[:, :, 0] = masque[:, :, 0]; mer_eau[:, :, -1] = masque[:, :, -1]
    while True:
        p = np.pad(mer_eau, 1)
        voisins = p[2:, 1:-1, 1:-1] | p[:-2, 1:-1, 1:-1] | p[1:-1, 2:, 1:-1] | p[1:-1, :-2, 1:-1] | p[1:-1, 1:-1, 2:] | p[1:-1, 1:-1, :-2]
        nouveau = (voisins & masque) | mer_eau
        if (nouveau == mer_eau).all():
            break
        mer_eau = nouveau
    # on ne nettoie que les colonnes de pleine mer (eau de mer à la surface) : le dessous de l'île,
    # ses salles et ses boutiques souterraines restent intacts
    pleine_mer = mer_eau[mer][None]
    fond = est_fond[blocs]; fond[mer + 1:] = False
    # plus de PLANCHER blocs sous la surface : caché par le fond bleu du site, donc retiré
    profond = np.zeros_like(fond); profond[:max(0, mer - PLANCHER)] = True
    return mer, (mer_eau | fond | profond) & pleine_mer


PLANCHER = 4  # le site dessine le fond bleu à mer - 5 ; tout ce qui est plus bas est invisible


# ─────────────────────────── calage avec l'API ───────────────────────────
def boutiques():
    tout, o = [], 0
    while True:
        with urllib.request.urlopen(f"{API}/module/shop/shops?limit=500&offset={o}", timeout=30) as r:
            d = json.load(r)["data"]
        tout += d["shops"]
        if len(d["shops"]) < 500:
            return tout
        o += 500
        time.sleep(0.6)


def calage(conteneurs, taille, shops):
    """Trouve le coin du schematic dans le monde : le décalage qui fait tomber le plus de boutiques sur un coffre."""
    C = np.array(sorted(conteneurs))
    votes = collections.Counter()
    S = np.array([(s["x"], s["y"], s["z"]) for s in shops if s.get("world") == "world"])
    for c in C:
        d = S - c
        ok = (np.abs(d[:, 0]) < 30000) & (np.abs(d[:, 2]) < 30000)
        votes.update(map(tuple, d[ok]))
    (dec, n), = votes.most_common(1) if votes else [((0, 0, 0), 0)]
    dedans = [s for s in shops if s.get("world") == "world" and all(0 <= s[k] - dec[i] < taille[i] for i, k in enumerate("xyz"))]
    return tuple(int(v) for v in dec), n, len(dedans)


# ─────────────────────────── programme ───────────────────────────
def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else SCHEMATIC_DEFAUT
    if not src.exists():
        sys.exit(f"Schematic introuvable : {src}\nExporte-le avec Litematica puis relance, ou donne son chemin.")
    t0 = time.time()
    print(f"Lecture de {src.name}…")
    nbt = litematic.lire(src)
    regions = list(nbt["Regions"].items())
    if len(regions) != 1:
        sys.exit(f"Le schematic doit avoir une seule région (il en a {len(regions)}).")
    nom_reg, reg = regions[0]
    _, (sx, sy, sz), palette, blocs = litematic.decoder_region(reg)
    print(f"  {sx}×{sy}×{sz} blocs, {len(palette)} états de bloc")

    atlas = Atlas()
    print("Modèles et textures Minecraft (cache :", CACHE, ")…")
    desc = [decrit(e, atlas) for e in palette]

    # palette compacte : on fusionne les états qui donnent exactement la même chose
    cles, remap, sorties = {}, np.zeros(len(palette), np.uint16), []
    for i, d in enumerate(desc):
        k = json.dumps({k: v for k, v in d.items() if k != "nom"}, sort_keys=True, default=str)
        if k not in cles:
            cles[k] = len(sorties); sorties.append(d)
        remap[i] = cles[k]
    vox = remap[blocs]  # [y, z, x]
    print(f"  {len(sorties)} blocs distincts, {len(atlas.images)} textures")

    # océan : l'eau de mer et le fond naturel sont retirés, le site dessine une mer infinie à la place
    mer, retires = ocean(blocs, palette, desc)
    air_id = next((int(remap[i]) for i, d in enumerate(desc) if d.get("air")), 0)
    vox[retires] = air_id
    print(f"  océan : surface au niveau {mer} du schematic, {int(retires.sum())} blocs d'eau et de fond retirés")
    vides = sorted({d["nom"] for d in desc if not d.get("air") and not d.get("q") and not d.get("fluide")})
    if vides:
        print("  sans géométrie :", ", ".join(sans_ns(v) for v in vides))

    # atlas + UV en pixels d'atlas
    img = atlas.construit()
    W, H = atlas.taille
    blocs_json = []
    for d in sorties:
        if d.get("air"):
            blocs_json.append(0); continue
        qs = []
        for q in d.get("q", []):
            ax, ay = atlas.pos[q["tex"]]
            im = atlas.images[q["tex"]]
            kx, ky = im.width / 16, im.height / 16
            uv = [round((ax + u * kx) / W, 6) for u, v in q["uv"] for _ in (0,)]
            uvv = [round((ay + v * ky) / H, 6) for u, v in q["uv"]]
            uvs = [c for pair in zip(uv, uvv) for c in pair]
            ombre = ombrage(q["n"]) if q["ombre"] else 1
            pts = [c / 16 for p in q["p"] for c in p]
            qs.append([DIR_ID.get(q["cull"], 0), ombre, q["teinte"] if q["teinte"] is not None else -1,
                       [round(c, 4) for c in pts], uvs, [round(c, 3) for c in q["n"]], q["calque"]])
        e = {"q": qs}
        if d.get("plein"): e["o"] = 1
        if d.get("cube"): e["k"] = 1
        if d.get("eau"): e["e"] = 1
        if d.get("fluide"): e["f"] = d["fluide"]; e["n"] = d["niveau"]
        if d.get("ao"): e["a"] = 1
        if d.get("lum"): e["l"] = d["lum"]
        blocs_json.append(e)

    def uv_de(nom):
        ax, ay = atlas.pos[nom]; im = atlas.images[nom]
        return [ax / W, ay / H, (ax + im.width) / W, (ay + im.width) / H]

    fluides = {"eau": uv_de("block/water_still")}
    if "block/lava_still" in atlas.pos:
        fluides["lave"] = uv_de("block/lava_still")

    # calage + coffres
    conteneurs = {(int(t["x"]), int(t["y"]), int(t["z"])) for t in reg.get("TileEntities", [])
                  if str(t.get("id")) in ("minecraft:chest", "minecraft:barrel", "minecraft:trapped_chest")}
    print("Calage avec les boutiques de l'API…")
    try:
        shops = boutiques()
        dec, n, dedans = calage(conteneurs, (sx, sy, sz), shops)
        print(f"  coin du schematic dans le monde : x={dec[0]} y={dec[1]} z={dec[2]} ({n}/{dedans} boutiques sur un coffre)")
        if dedans == 0 or n < dedans * 0.8:
            print("  ⚠ calage peu sûr : vérifie que le schematic contient bien les coffres des boutiques.")
    except Exception as e:  # pas d'accès à l'API : on garde l'ancien calage
        ancien = json.loads((SORTIE / "blocs.json").read_text(encoding="utf-8"))["monde"] if (SORTIE / "blocs.json").exists() else None
        print(f"  API injoignable ({e}) ; calage précédent conservé : {ancien}")
        dec = tuple(ancien) if ancien else (0, 0, 0)

    SORTIE.mkdir(exist_ok=True)
    img.save(SORTIE / "atlas.png", optimize=True)
    # texture animée de l'eau (toutes les images, en colonne) pour la mer infinie
    Image.open(io.BytesIO(asset("textures/block/water_still.png", binaire=True))).convert("RGBA").save(SORTIE / "eau.png", optimize=True)
    entete = struct.pack("<4sHHHH", b"WCM1", sx, sy, sz, len(sorties))
    brut = entete + vox.astype("<u2").tobytes()
    (SORTIE / "monde.bin").write_bytes(gzip.compress(brut, 9, mtime=0))
    info = {
        "version": 1, "minecraft": VERSION_MC, "taille": [sx, sy, sz], "monde": list(dec),
        "atlas": [W, H], "fluides": fluides, "teinteEau": TEINTES["eau"], "mer": mer,
        "maj": datetime.now(timezone.utc).strftime("%Y-%m-%d"), "blocs": blocs_json,
    }
    (SORTIE / "blocs.json").write_text(json.dumps(info, separators=(",", ":")), encoding="utf-8")
    poids = {f.name: f"{f.stat().st_size / 1024:.0f} Ko" for f in SORTIE.iterdir()}
    print(f"Maquette écrite dans {SORTIE.relative_to(RACINE)} : {poids} en {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
