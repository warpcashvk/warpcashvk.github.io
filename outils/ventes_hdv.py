# Garde un historique des ventes de l'hôtel des ventes (AH).
# L'API ne donne que les 30 dernières minutes : ce script, lancé toutes les 10 minutes par
# .github/workflows/ventes-hdv.yml, les ajoute à un fichier et oublie ce qui a plus de 7 jours.
# Aucun pseudo n'est gardé.
#     python outils/ventes_hdv.py ventes-hdv.json
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

API = "https://api.vikingcraft.fr/api/v1/module/hdv/sales"
JOURS = 7


def date(t):
    # l'API écrit les nanosecondes, que Python ne lit pas
    return datetime.fromisoformat(re.sub(r"(\.\d{1,6})\d*", r"\1", str(t)).replace("Z", "+00:00"))


def iso(d):
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def lire_api():
    ventes, offset = [], 0
    while offset < 5000:
        req = urllib.request.Request(f"{API}?limit=250&offset={offset}", headers={"User-Agent": "warp-cash-ventes"})
        with urllib.request.urlopen(req, timeout=30) as r:
            page = json.load(r)["data"]["sales"]
        ventes += page
        if len(page) < 250:
            break
        offset += 250
    return ventes


def fusionner(ancien, ventes, maintenant):
    limite = maintenant - timedelta(days=JOURS)
    garde = {v["id"]: v for v in ancien.get("ventes", []) if date(v["t"]) >= limite}
    neuves = 0
    for s in ventes:
        try:
            i, t = str(s.get("saleId") or s["id"]), date(s["soldAt"])
            prix, pu = float(s["price"]), float(s.get("unitPrice") or 0)
            q = int(s.get("amount") or (round(prix / pu) if pu else 1))
        except (KeyError, TypeError, ValueError):
            continue
        if i in garde or t < limite:
            continue
        garde[i] = {"id": i, "t": iso(t), "n": str(s.get("name") or "")[:80], "m": str(s.get("material") or ""), "q": max(1, q), "p": prix}
        neuves += 1
    return {"depuis": ancien.get("depuis") or iso(maintenant - timedelta(minutes=30)), "maj": iso(maintenant),
            "ventes": sorted(garde.values(), key=lambda v: v["t"], reverse=True)}, neuves


def main(fichier):
    ancien = {}
    if os.path.exists(fichier):
        with open(fichier, encoding="utf-8") as f:
            ancien = json.load(f)
    maintenant = datetime.now(timezone.utc)
    nouveau, neuves = fusionner(ancien, lire_api(), maintenant)
    # rien de neuf : on réécrit quand même une fois par heure, pour montrer que le relevé tourne
    if neuves or not ancien or maintenant - date(ancien["maj"]) > timedelta(hours=1):
        with open(fichier, "w", encoding="utf-8") as f:
            json.dump(nouveau, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{neuves} nouvelle(s) vente(s), {len(nouveau['ventes'])} sur {JOURS} jours")


if __name__ == "__main__":
    main(sys.argv[1])
