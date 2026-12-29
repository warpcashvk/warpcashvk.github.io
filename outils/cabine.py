# -*- coding: utf-8 -*-
# =====================================================================
#  Cabine d'essayage : extrait les armures du pack de textures VikingCraft.
#  Usage :  python outils/cabine.py chemin/vers/vikingcraft-pack.zip
#  Résultat : img/cabine/<collection>/haut.png (casque, plastron, bottes),
#             bas.png (jambières), et les icônes casque/plastron/jambieres/bottes.png,
#             les outils, masses, cosmétiques (chapeaux, ailes, sacs, capes) et cartes légendaires
#             en modèles 3D (outils/*.json et tex/), plus data/cabine.json (la liste lue par la page /cabine/).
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
    "collection_noel": "Noël",
    "noel_cosmetiques": "Cosmétiques de Noël",
    "slimelab": "SlimeLab",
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
    "hammer": "Marteau", "mace": "Masse", "scythe": "Faux", "spear": "Lance", "trident": "Trident", "staff": "Bâton",
    "bow": "Arc", "crossbow": "Arbalète", "fishing_rod": "Canne à pêche", "shield": "Bouclier",
}


# cosmétiques à ne pas reprendre (doublons ou objets pas faits pour être portés)
COSM_IGNORES = {
    "collection_halloween_2025:cosmetics_chaudronhat",   # même chapeau que cosmetics_helmet
    "collection_renard:cosmetics_wings_anime",   # animées par le serveur, mal placées sans lui (les ailes simples y sont)
    "slimelab:glasses_hat",   # modèle caché dans la tête
}
# cosmétiques sans « cosmetics_ » dans leur nom, à prendre quand même
COSM_EN_PLUS = {
    "collection_noel_2023:newyear_hat", "collection_renard:backpack_fox", "collection_noel:hat", "paques_lapin:helmet_2",
    "collection_halloween_2023:head",
}
NOMS_COSM = [   # (motif dans le nom de l'objet, emplacement, nom affiché)
    (r"newyear", "tete", "Chapeau du Nouvel an"), (r"fox_tails_v2", "dos", "Neuf queues"), (r"fox_tails", "dos", "Queues"),
    (r"little_fox", "tete", "Petit renard"), (r"backpack_fox", "dos", "Sac renard"), (r"bamboo_backpack", "dos", "Sac bambou"),
    (r"miner_backpack", "dos", "Sac de mineur"), (r"gift_sack", "dos", "Hotte de cadeaux"), (r"elf_gift", "dos", "Cadeau de lutin"),
    (r"wings?$", "dos", "Ailes"), (r"backpack", "dos", "Sac à dos"), (r"cape", "dos", "Cape"),
    (r"flag", "dos", "Drapeau"), (r"bouquet", "dos", "Bouquet"), (r"axolotl_tail", "dos", "Queue"),
    (r"crocodile_hat", "tete", "Chapeau crocodile"), (r"hood", "tete", "Capuche"),
    (r"santa_hat", "tete", "Bonnet de Noël"), (r"elf_hat", "tete", "Bonnet de lutin"), (r"nutcracker", "tete", "Casse-noisette"),
    (r"astronaut", "tete", "Astronaute"), (r"business", "tete", "Homme d'affaires"), (r"can_hat", "tete", "Casque à canettes"),
    (r"captain", "tete", "Capitaine"), (r"chef_hat", "tete", "Toque de chef"), (r"chicken", "tete", "Poulet"),
    (r"chief", "tete", "Toque beige"), (r"clown", "tete", "Clown"), (r"fantasy", "tete", "Steampunk"), (r"funnel", "tete", "Chapeau rayé"),
    (r"gentle", "tete", "Chapeau à plume"), (r"horn", "tete", "Casque à cornes"), (r"judge_hat", "tete", "Juge"),
    (r"leprechaun", "tete", "Leprechaun"), (r"long_hat", "tete", "Haut-de-forme"), (r"magician", "tete", "Magicien"),
    (r"miner_hat", "tete", "Mineur"), (r"pilot", "tete", "Pilote"), (r"rugby", "tete", "Rugby"), (r"sheriff", "tete", "Shérif"),
    (r"straw", "tete", "Chapeau de paille"), (r"traffic", "tete", "Cône de chantier"), (r"tv_hat", "tete", "Télé"),
    (r"(hat|head|helmet|helmet_2)$", "tete", "Chapeau"),
]
# un cosmétique de dos est affiché en jeu sur un support posé au-dessus du joueur : son modèle est
# descendu d'autant. On enlève ce décalage (mesuré entre « wings » et « cosmetics_wings »).
DECALAGE_DOS = 35.5

# cartes à collectionner légendaires : nom anglais du mob → nom affiché
MOBS = {
    "allay": "Allay", "axolotl": "Axolotl", "bat": "Chauve-souris", "bee": "Abeille", "blaze": "Blaze", "bogged": "Embourbé",
    "breeze": "Breeze", "cave_spider": "Araignée venimeuse", "chicken": "Poulet", "cow": "Vache", "creeper": "Creeper",
    "dolphin": "Dauphin", "drowned": "Noyé", "enderman": "Enderman", "endermite": "Endermite", "evoker": "Évocateur", "fox": "Renard",
    "ghast": "Ghast", "goat": "Chèvre", "guardian": "Gardien", "hoglin": "Hoglin", "horse": "Cheval", "husk": "Zombie momifié",
    "magma_cube": "Cube de magma", "mooshroom": "Champimeuh", "ocelot": "Ocelot", "parrot": "Perroquet", "phantom": "Phantom",
    "pig": "Cochon", "piglin": "Piglin", "piglin_brute": "Piglin barbare", "pillager": "Pillard", "pufferfish": "Poisson-globe",
    "ravager": "Ravageur", "sheep": "Mouton", "shulker": "Shulker", "silverfish": "Poisson d'argent", "skeleton": "Squelette",
    "skeleton_horse": "Cheval-squelette", "slime": "Slime", "spider": "Araignée", "stray": "Vagabond", "strider": "Arpenteur",
    "turtle": "Tortue", "vex": "Vex", "villager": "Villageois", "vindicator": "Vindicateur", "warden": "Warden", "witch": "Sorcière",
    "wither": "Wither", "wither_skeleton": "Wither squelette", "wolf": "Loup", "zoglin": "Zoglin", "zombie": "Zombie",
    "zombie_villager": "Zombie-villageois", "zombified_piglin": "Piglin zombifié",
}


def cosmetiques(noms):
    """{collection: [(objet, emplacement, nom)]} : les cosmétiques à porter trouvés dans le pack."""
    res = {}
    for n in sorted(noms):
        m = re.match(r"^assets/([^/]+)/items/([a-z0-9_]+)\.json$", n)
        if not m:
            continue
        ns, o = m.groups()
        ref = f"{ns}:{o}"
        if o.endswith(("_self", "_normal_2", "_self_2", "_hand")) or ref in COSM_IGNORES:
            continue
        if not ("cosmetics_" in o or ref in COSM_EN_PLUS or ns in ("slimelab", "noel_cosmetiques")):
            continue
        for motif, ou, nom in NOMS_COSM:
            if re.search(motif, o):
                res.setdefault(ns, []).append((o, ou, nom))
                break
    return res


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


def extrait_outil(z, noms, ns, objet, dossier, deja, porte=None, sortie_nom=None):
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
    if porte:   # cosmétique : réglage « sur la tête » du modèle
        t = disp.get("head") or {}
        if porte == "dos" and t.get("translation", [0, 0, 0])[1] < -30:
            x, y, p = t["translation"]
            t = {**t, "translation": [x, round(y + DECALAGE_DOS, 3), p]}
        sortie["porte"] = t
        del sortie["droite"], sortie["gauche"]
    if ns == "cartes_figurines":
        sortie["recto"] = True   # recto et verso dans le même plan : ne dessiner que la face visible
        d = sortie["droite"]   # en jeu l'image est tournée vers le joueur ; ici on la tourne vers le visiteur
        sortie["droite"] = {**d, "rotation": [-d["rotation"][0], d["rotation"][1] - 180, d["rotation"][2]]}
    os.makedirs(os.path.join(dossier, "outils"), exist_ok=True)
    with io.open(os.path.join(dossier, "outils", (sortie_nom or objet) + ".json"), "w", encoding="utf-8", newline="\n") as f:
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
    cosm = cosmetiques(noms)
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
    for ns in sorted(set(avec_outils) | set(cosm)):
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
        for o, ou, nom in cosm.get(ns, []):
            if extrait_outil(z, noms, ns, o, dossier, deja, porte=ou):
                entree.setdefault("cosmetiques", []).append({"o": o, "ou": ou, "nom": nom})
        if (entree["outils"] or entree.get("cosmetiques")) and entree not in liste:
            liste.append(entree)
    for e in liste:
        print("ok", e["id"], "-", e["nom"], "|", len(e["pieces"]), "pièces,", len(e.get("outils", [])), "outils,", len(e.get("cosmetiques", [])), "cosmétiques")
    # cartes légendaires
    cartes, deja = {}, {}
    dossier = os.path.join(SORTIE, "cartes")
    for n in sorted(noms):
        m = re.match(r"^assets/cartes_figurines/items/card_legendary_([a-z0-9_]+)\.json$", n)
        if m and extrait_outil(z, noms, "cartes_figurines", "card_legendary_" + m[1], dossier, deja, sortie_nom=m[1]):
            cartes[m[1]] = MOBS.get(m[1], m[1].replace("_", " ").capitalize())
    cartes = dict(sorted(cartes.items(), key=lambda c: c[1].replace("É", "E")))
    print(len(cartes), "cartes légendaires")
    liste.sort(key=lambda e: e["nom"].lower())
    os.makedirs(os.path.join(RACINE, "data"), exist_ok=True)
    with io.open(os.path.join(RACINE, "data", "cabine.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"tenues": liste, "outils": OUTILS, "cartes": cartes}, f, ensure_ascii=False, indent=1)
    print(len(liste), "tenues -> data/cabine.json")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage : python outils/cabine.py pack.zip")
    main(sys.argv[1])
