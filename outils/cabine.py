# -*- coding: utf-8 -*-
# =====================================================================
#  Cabine d'essayage : extrait les armures du pack de textures VikingCraft.
#  Usage :  python outils/cabine.py chemin/vers/vikingcraft-pack.zip
#  Résultat : img/cabine/<collection>/haut.png (casque, plastron, bottes),
#             bas.png (jambières), et les icônes casque/plastron/jambieres/bottes.png,
#             plus data/cabine.json (la liste lue par la page /cabine/).
#  À relancer quand le serveur sort une nouvelle collection.
# =====================================================================
import io, json, os, re, shutil, struct, sys, zipfile

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
SORTIE = os.path.join(RACINE, "img", "cabine")

# noms affichés (sinon on fabrique un nom à partir du dossier)
NOMS = {
    "collection_anniv_black_2025": "Anniversaire Black 2025",
    "collection_anniv_sandra_2025": "Anniversaire Sandra 2025",
    "collection_anniv_slassh_2025": "Anniversaire Slassh 2025",
    "collection_as2pik": "As de pique",
    "collection_ete_2026": "Été 2026",
    "collection_noel_2023": "Noël 2023", "collection_noel_2024": "Noël 2024", "collection_noel_2025": "Noël 2025",
    "collection_nouvel_an_2025": "Nouvel an 2025",
    "collection_paques_2024": "Pâques 2024", "collection_paques_2025": "Pâques 2025", "collection_paques_2026": "Pâques 2026",
    "collection_reveillon": "Réveillon",
    "collection_sucre_dorge": "Sucre d'orge",
    "collection_demoniaque": "Démoniaque",
    "collection_celeste": "Céleste",
    "collection_muertos": "Muertos",
    "paques_lapin": "Lapin de Pâques",
}
PIECES = {"casque": "helmet", "plastron": "chestplate", "jambieres": "leggings", "bottes": "boots"}


def nom_de(ns):
    if ns in NOMS:
        return NOMS[ns]
    n = re.sub(r"^collection_", "", ns).replace("_", " ")
    return n[:1].upper() + n[1:]


def taille_png(octets):
    if octets[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("pas un PNG")
    return struct.unpack(">II", octets[16:24])


def texture(z, ref, couche):
    # « ns:armor » → assets/ns/textures/entity/equipment/<couche>/armor.png
    ns, _, chemin = ref.partition(":")
    p = f"assets/{ns}/textures/entity/equipment/{couche}/{chemin}.png"
    return z.read(p) if p in z.namelist() else None


# outils et armes (nom de l'objet dans le pack → nom affiché), dans l'ordre d'affichage
OUTILS = {
    "sword": "Épée", "greatsword": "Grande épée", "axe": "Hache", "pickaxe": "Pioche", "shovel": "Pelle", "hoe": "Houe",
    "hammer": "Marteau", "scythe": "Faux", "spear": "Lance", "trident": "Trident", "staff": "Bâton",
    "bow": "Arc", "crossbow": "Arbalète", "fishing_rod": "Canne à pêche", "shield": "Bouclier",
}


def resout(m):
    """Modèle « au repos » d'un objet (pas en train de tirer, de bloquer…)."""
    t = m.get("type", "")
    if t.endswith("model"):
        return m.get("model")
    if t.endswith("condition"):
        return resout(m.get("on_false") or m.get("on_true") or {})
    if t.endswith("select"):
        return resout(m.get("fallback") or (m.get("cases") or [{}])[0].get("model") or {})
    if t.endswith("range_dispatch"):
        return resout(m.get("fallback") or (m.get("entries") or [{}])[0].get("model") or {})
    return None


def modele(z, noms, ref, profondeur=0):
    """Lit un modèle (et ses parents) : textures, éléments, affichage."""
    if not ref or profondeur > 5:
        return None
    ns, _, chemin = ref.partition(":")
    if not chemin:
        ns, chemin = "minecraft", ns
    p = f"assets/{ns}/models/{chemin}.json"
    if p not in noms:
        return None
    m = json.loads(z.read(p).decode("utf-8"))
    parent = modele(z, noms, m.get("parent"), profondeur + 1) if m.get("parent") else None
    if parent:
        m = {**parent, **m, "textures": {**parent.get("textures", {}), **m.get("textures", {})},
             "display": {**parent.get("display", {}), **m.get("display", {})}}
        if "elements" not in m and "elements" in parent:
            m["elements"] = parent["elements"]
    return m


def extrait_outil(z, noms, ns, objet, dossier, deja):
    d = json.loads(z.read(f"assets/{ns}/items/{objet}.json").decode("utf-8"))
    m = modele(z, noms, resout(d.get("model", {})))
    if not m or not m.get("elements"):
        return False   # objet « plat » (sans modèle 3D) : ignoré
    tex = {}
    for cle, val in m.get("textures", {}).items():
        while isinstance(val, str) and val.startswith("#"):
            val = m["textures"].get(val[1:])
        if not isinstance(val, str):
            continue
        tns, _, tch = val.partition(":")
        if not tch:
            tns, tch = "minecraft", tns
        src = f"assets/{tns}/textures/{tch}.png"
        if src not in noms:
            continue
        nom = re.sub(r"[^a-z0-9_]", "_", f"{tns}_{tch}".lower()) + ".png"
        if nom not in deja:
            octets = z.read(src)
            l, h = taille_png(octets)
            os.makedirs(os.path.join(dossier, "tex"), exist_ok=True)
            io.open(os.path.join(dossier, "tex", nom), "wb").write(octets)
            deja[nom] = max(1, h // l) if src + ".mcmeta" in noms else 1   # texture animée : on garde la 1re image
        tex[cle] = {"url": f"tex/{nom}", "images": deja[nom]}
    elements = []
    for e in m["elements"]:
        faces = {}
        for k, f in e.get("faces", {}).items():
            t = f.get("texture", "").lstrip("#")
            if t not in tex:
                continue
            face = {"uv": f.get("uv", [0, 0, 16, 16]), "t": t}
            if f.get("rotation"):
                face["r"] = f["rotation"]
            faces[k] = face
        if faces:
            el = {"from": e["from"], "to": e["to"], "faces": faces}
            rot = e.get("rotation")
            if rot and rot.get("angle"):
                el["rotation"] = {"angle": rot["angle"], "axis": rot["axis"], "origin": rot.get("origin", [8, 8, 8])}
            elements.append(el)
    def arrondi(v):
        if isinstance(v, float):
            r = round(v, 3)
            return int(r) if r == int(r) else r
        if isinstance(v, list):
            return [arrondi(x) for x in v]
        if isinstance(v, dict):
            return {k: arrondi(x) for k, x in v.items()}
        return v
    elements = arrondi(elements)
    disp = m.get("display", {})
    sortie = {"textures": tex, "elements": elements,
              "droite": disp.get("thirdperson_righthand"), "gauche": disp.get("thirdperson_lefthand"), "gui": disp.get("gui")}
    os.makedirs(os.path.join(dossier, "outils"), exist_ok=True)
    with io.open(os.path.join(dossier, "outils", objet + ".json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(sortie, f, ensure_ascii=False, separators=(",", ":"))
    return True


def main(zip_path):
    z = zipfile.ZipFile(zip_path)
    noms = set(z.namelist())
    if os.path.isdir(SORTIE):
        shutil.rmtree(SORTIE)
    os.makedirs(SORTIE)
    liste = []
    # collections qui ont des outils mais pas d'armure
    avec_outils = sorted({n.split("/")[1] for n in noms
                          if re.match(r"^assets/[^/]+/items/(" + "|".join(OUTILS) + r")\.json$", n)})
    par_ns = {}
    for n in sorted(noms):
        m = re.match(r"^assets/([a-z0-9_.-]+)/equipment/([a-z0-9_.-]+)\.json$", n)
        if not m:
            continue
        ns, eq = m.groups()
        couches = json.loads(z.read(n).decode("utf-8")).get("layers", {})
        haut = couches.get("humanoid", [{}])[0].get("texture")
        bas = couches.get("humanoid_leggings", [{}])[0].get("texture")
        img_haut = texture(z, haut, "humanoid") if haut else None
        img_bas = texture(z, bas, "humanoid_leggings") if bas else None
        if not img_haut and not img_bas:
            print("  ignoré (pas de texture)", ns)
            continue
        slug = re.sub(r"^collection_", "", ns) + ("" if eq == "armor" else "-" + eq)
        dossier = os.path.join(SORTIE, slug)
        os.makedirs(dossier)
        entree = {"id": slug, "nom": nom_de(ns), "pieces": {}}
        for fichier, octets in (("haut", img_haut), ("bas", img_bas)):
            if octets:
                taille_png(octets)   # vérifie que c'est bien une image
                io.open(os.path.join(dossier, fichier + ".png"), "wb").write(octets)
                entree[fichier] = True
        for piece, anglais in PIECES.items():
            besoin = "bas" if piece == "jambieres" else "haut"
            if not entree.get(besoin):
                continue
            ico = f"assets/{ns}/textures/armor/{anglais}_icon.png"
            if ico in noms:
                octets = z.read(ico)
                taille_png(octets)
                io.open(os.path.join(dossier, piece + ".png"), "wb").write(octets)
            entree["pieces"][piece] = ico in noms
        liste.append(entree)
        par_ns[ns] = (entree, dossier)
    # outils et armes de chaque collection (et des collections sans armure)
    for ns in avec_outils:
        if ns not in par_ns:
            slug = re.sub(r"^collection_", "", ns)
            if any(e["id"] == slug for e in liste):
                slug += "-outils"
            dossier = os.path.join(SORTIE, slug)
            os.makedirs(dossier, exist_ok=True)
            par_ns[ns] = ({"id": slug, "nom": nom_de(ns), "pieces": {}}, dossier)
        entree, dossier = par_ns[ns]
        deja = {}
        entree["outils"] = [o for o in OUTILS if f"assets/{ns}/items/{o}.json" in noms and extrait_outil(z, noms, ns, o, dossier, deja)]
        if entree["outils"] and entree not in liste:
            liste.append(entree)
    for e in liste:
        print("ok", e["id"], "-", e["nom"], "|", len(e["pieces"]), "pièces,", len(e.get("outils", [])), "outils")
    liste.sort(key=lambda e: e["nom"].lower())
    os.makedirs(os.path.join(RACINE, "data"), exist_ok=True)
    with io.open(os.path.join(RACINE, "data", "cabine.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"tenues": liste, "outils": OUTILS}, f, ensure_ascii=False, indent=1)
    print(len(liste), "tenues -> data/cabine.json")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage : python outils/cabine.py pack.zip")
    main(sys.argv[1])
