#!/usr/bin/env python3
"""Copie les skins des fondateurs depuis les serveurs officiels de Mojang.

Usage : python3 outils/skins.py DOSSIER   (lancé par .github/workflows/skins.yml)
Lit pseudo + uuid dans js/config.js et écrit DOSSIER/<pseudo en minuscules>.png.
Une panne ou une réponse douteuse n'écrase jamais le skin déjà présent.
"""
import base64, json, os, re, struct, sys, urllib.request

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROFIL = "https://sessionserver.mojang.com/session/minecraft/profile/"
TEXTURE = re.compile(r"^https?://textures\.minecraft\.net/texture/([0-9a-f]{20,70})$")


def lit(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (copie de skin)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read(200_000)


def fondateurs():
    with open(os.path.join(RACINE, "js", "config.js"), encoding="utf-8") as f:
        return re.findall(r'\{ pseudo: "(\w+)", uuid: "([0-9a-f]{32})"', f.read())


def skin(uuid, lit=lit):
    profil = json.loads(lit(PROFIL + uuid))
    valeur = next(p["value"] for p in profil["properties"] if p["name"] == "textures")
    url = json.loads(base64.b64decode(valeur))["textures"]["SKIN"]["url"]
    m = TEXTURE.match(url)
    if not m:
        raise ValueError("adresse de texture inattendue")
    png = lit("https://textures.minecraft.net/texture/" + m[1])
    if png[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", png[16:24]) not in ((64, 64), (64, 32)):
        raise ValueError("ce n'est pas un skin")
    return png


def main(dossier, lit=lit):
    liste, rates = fondateurs(), 0
    if not liste:
        sys.exit("aucun fondateur trouvé dans js/config.js")
    for pseudo, uuid in liste:
        try:
            png = skin(uuid, lit)
        except Exception as e:
            print(f"{pseudo} : échec ({type(e).__name__}: {e})")
            rates += 1
            continue
        with open(os.path.join(dossier, pseudo.lower() + ".png"), "wb") as f:
            f.write(png)
        print(f"{pseudo} : ok")
    return rates


if __name__ == "__main__":
    sys.exit(1 if main(sys.argv[1]) else 0)
