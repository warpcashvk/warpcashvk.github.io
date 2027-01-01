# =====================================================================
#  Assemble les pages du site : le haut (menu), le bas (pied de page, panier)
#  sont communs, le contenu de chaque page est dans outils/pages/<page>.html.
#
#  Après avoir modifié un fichier de outils/pages/ ou ce script :
#      python outils/construire.py
#  (VERSION est ajoutée aux liens CSS/JS pour que les navigateurs prennent
#  la nouvelle version : l'augmenter quand css/ ou js/ changent.)
# =====================================================================
import html
import io
import os

VERSION = "65"
SITE = "https://warpcashvk.github.io"
TEX = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.1/assets/minecraft/textures/"
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)

# menu en deux catégories : (clé, titre, [(page, lien, nom, icône Minecraft, phrase), …])
GROUPES = [
    ("warp", "Le warp", [
        ("accueil", "/", "Accueil", "block/gold_block", "Le warp en 3D, shop par shop"),
        ("zones", "/zones/", "Zones", "item/map", "La visite du warp en images"),
        ("prix", "/prix/", "Prix", "item/gold_ingot", "Nos prix en direct, comparés"),
        ("carte", "/carte/", "Coordonnées", "item/compass_00", "Les X Y Z de chaque shop"),
        ("equipe", "/equipe/", "Équipe", "item/name_tag", "Les fondateurs, qui est en ligne"),
        ("guide", "/guide/", "Guide", "item/book", "Venir, acheter et vendre"),
    ]),
    ("serveur", "Outils serveur", [
        ("ventes", "/ventes/", "Meilleures ventes", "item/diamond", "Le top des shops et de l'AH"),
        ("classements", "/classements/", "Classements", "item/totem_of_undying", "Les tops de VikingCraft"),
        ("cabine", "/cabine/", "Cabine d'essayage", "item/armor_stand", "Armures et armes du serveur en 3D"),
        ("couleurs", "/couleurs/", "Codes couleurs", "item/red_dye", "Colore tes armor stands et ta guilde"),
    ]),
]
MENU = [(k, u, n) for _, _, liens in GROUPES for k, u, n, _, _ in liens]

PAGES = [
    dict(page="accueil", dossier="", module="accueil", titre="Warp Cash VikingCraft – shops de GambaleSempai et shadowyahit",
         desc="Le warp Cash sur VikingCraft FR (/warp cash) : les shops et fermes de GambaleSempai et shadowyahit, avec prix et stocks en direct."),
    dict(page="zones", dossier="zones", titre="Visite du warp Cash – VikingCraft FR",
         desc="Le warp Cash de VikingCraft FR en images : le hall, les fermes à canne, la tour des cultures, la mob farm et la salle des coffres."),
    dict(page="prix", dossier="prix", titre="Prix du warp Cash – shops VikingCraft en direct",
         desc="Les prix en direct des shops de GambaleSempai et shadowyahit sur VikingCraft FR, comparés au reste du serveur et à l'hôtel des ventes."),
    dict(page="carte", dossier="carte", titre="Coordonnées des shops du warp Cash – VikingCraft FR",
         desc="Les coordonnées X Y Z de tous les shops de GambaleSempai et shadowyahit sur VikingCraft FR, rangées par secteur, avec prix et stock."),
    dict(page="equipe", dossier="equipe", titre="L'équipe du warp Cash – GambaleSempai et shadowyahit",
         desc="GambaleSempai et shadowyahit, les fondateurs du warp Cash sur VikingCraft FR : qui est en ligne et comment les contacter sur Discord."),
    dict(page="ventes", dossier="ventes", module="ventes", titre="Meilleures ventes VikingCraft – shops et hôtel des ventes",
         desc="Les objets les plus vendus en ce moment sur VikingCraft FR, dans les shops des joueurs et à l'hôtel des ventes (AH), sur 24 heures et 7 jours."),
    dict(page="classements", dossier="classements", titre="Classements VikingCraft FR – le top 100 de chaque classement",
         desc="Le top 100 de tous les classements publics de VikingCraft FR (fortune, niveau, mini-jeux, collections…), avec les places de GambaleSempai et shadowyahit."),
    dict(page="cabine", dossier="cabine", module="cabine", titre="Cabine d'essayage VikingCraft – essaie les armures du serveur en 3D",
         desc="Tape ton pseudo Minecraft et essaie en 3D, sur ton skin, toutes les armures moddées de VikingCraft FR, pièce par pièce."),
    dict(page="couleurs", dossier="couleurs", module="couleurs", titre="Codes couleurs VikingCraft – armor stands et préfixes de guilde",
         desc="Colore le nom de tes armor stands et le préfixe de ta guilde sur VikingCraft FR : couleurs, dégradés HEX, symboles, et la commande prête à copier."),
    dict(page="guide", dossier="guide", titre="Guide du joueur – Warp Cash VikingCraft", classe="guide",
         desc="Venir au warp Cash (/warp cash), acheter et vendre sur les shops de GambaleSempai et shadowyahit, les retrouver avec /market : le guide du joueur sur VikingCraft FR."),
    dict(page="mentions", dossier="mentions-legales", titre="Mentions légales et confidentialité – Warp Cash", classe="guide",
         desc="Mentions légales du site du warp Cash (site de joueurs non officiel, non professionnel) et ce qu'il fait de vos données : aucun cookie, aucun suivi."),
    dict(page="gestion", dossier="gestion", titre="Espace équipe – Warp Cash", prive=True,
         desc="Espace réservé à l'équipe du warp Cash."),
]

CSP = ("default-src 'self'; script-src 'self'; "
       "style-src 'self' 'unsafe-inline'; "
       "font-src 'self'; "
       "img-src 'self' data: https://cdn.jsdelivr.net https://mc-heads.net https://raw.githubusercontent.com; "
       "connect-src 'self' https://api.vikingcraft.fr https://api.github.com https://raw.githubusercontent.com; "
       "object-src 'none'; base-uri 'self'; form-action 'self'")


JSON_LD = """<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://warpcashvk.github.io/#site",
      "url": "https://warpcashvk.github.io/",
      "name": "Warp Cash VikingCraft",
      "alternateName": "Warp Cash",
      "inLanguage": "fr-FR",
      "description": "Le warp Cash sur le serveur Minecraft VikingCraft FR : shops et fermes de GambaleSempai et shadowyahit."
    },
    {
      "@type": "Organization",
      "@id": "https://warpcashvk.github.io/#org",
      "name": "Warp Cash",
      "url": "https://warpcashvk.github.io/",
      "logo": "https://warpcashvk.github.io/img/icones/piece-512.png",
      "founder": [
        { "@type": "Person", "name": "GambaleSempai" },
        { "@type": "Person", "name": "shadowyahit" }
      ]
    }
  ]
}
</script>
"""


def head(p):
    url = SITE + "/" + (p["dossier"] + "/" if p["dossier"] else "")
    t, d = html.escape(p["titre"]), html.escape(p["desc"])
    lignes = [
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        f'<meta http-equiv="Content-Security-Policy" content="{CSP}">',
        '<meta name="referrer" content="strict-origin-when-cross-origin">',
        f"<title>{t}</title>",
        f'<meta name="description" content="{d}">',
    ]
    if p.get("prive"):
        lignes.append('<meta name="robots" content="noindex, nofollow">')
    else:
        lignes += [
            f'<link rel="canonical" href="{url}">',
            '<meta property="og:type" content="website">',
            '<meta property="og:site_name" content="Warp Cash – VikingCraft FR">',
            '<meta property="og:locale" content="fr_FR">',
            f'<meta property="og:title" content="{t}">',
            f'<meta property="og:description" content="{d}">',
            f'<meta property="og:url" content="{url}">',
            f'<meta property="og:image" content="{SITE}/img/og.jpg?v=3">',
            '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">',
            '<meta property="og:image:alt" content="Warp Cash sur VikingCraft FR : /warp cash">',
            '<meta name="twitter:card" content="summary_large_image">',
            f'<meta name="twitter:title" content="{t}">',
            f'<meta name="twitter:description" content="{d}">',
            f'<meta name="twitter:image" content="{SITE}/img/og.jpg?v=3">',
        ]
    lignes += ['<meta name="color-scheme" content="light dark">',
               '<meta name="theme-color" content="#f4f6f9">']
    out = "\n".join(lignes) + "\n"
    if p["page"] == "accueil":
        out += JSON_LD
    # Icône hébergée sur le site, carrée et multiple de 48 px : sinon Google affiche un globe gris
    out += ('<link rel="icon" href="/favicon.ico" sizes="48x48">\n'
            '<link rel="icon" type="image/png" sizes="192x192" href="/img/icones/piece-192.png">\n'
            '<link rel="apple-touch-icon" href="/img/icones/apple-touch-icon.png">\n')
    # Polices hébergées sur le site : aucun appel à Google Fonts (RGPD)
    out += '<link rel="preload" href="/polices/inter-latin.woff2" as="font" type="font/woff2" crossorigin>\n'
    out += '<link rel="preload" href="/polices/unbounded.woff2" as="font" type="font/woff2" crossorigin>\n'
    if p.get("module") == "accueil":
        out += f'<link rel="modulepreload" href="/js/maquette.js?v={VERSION}">\n'
    out += f'<link rel="stylesheet" href="/css/polices.css?v={VERSION}">\n'
    out += f'<link rel="stylesheet" href="/css/style.css?v={VERSION}">\n'
    out += f'<script src="/js/theme.js?v={VERSION}"></script>\n'
    # premier affichage après js/app.js : le fondu entre les pages montre la page déjà remplie
    out += '<link rel="expect" href="#fin" blocking="render">\n'
    return out


def entete(p):
    chevron = '<svg class="nav-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg>'
    blocs = []
    for cle, titre, items in GROUPES:
        ici = any(k == p["page"] for k, *_ in items)
        liens = "\n".join(
            f'        <a class="nav-lien{" on" if k == p["page"] else ""}" href="{u}"{" aria-current=\"page\"" if k == p["page"] else ""}>'
            f'<span class="nav-ico"><img src="{TEX}{ico}.png" alt="" width="22" height="22"></span>'
            f'<span class="nav-txt"><b>{html.escape(n)}</b><small>{html.escape(d)}</small></span></a>'
            for k, u, n, ico, d in items)
        # « Le warp » : liens posés directement dans la barre (PC) ; les autres catégories en menu
        plat = cle == "warp"
        blocs.append(f"""    <div class="nav-grp{" ici" if ici else ""}{" nav-plat" if plat else ""}"{"" if plat else " data-grp"}>
      <button class="nav-btn" type="button" aria-expanded="false" aria-controls="menu-{cle}">{titre}{chevron}</button>
      <div class="nav-panneau{" large" if len(items) > 3 else ""}" id="menu-{cle}">
        <p class="nav-titre">{titre}</p>
{liens}
      </div>
    </div>""")
    liens = "\n".join(blocs)
    return f"""<a class="skip" href="#main">Aller au contenu</a>
<header class="topbar" id="topbar">
  <a class="brand" href="/" aria-label="Warp Cash, accueil">
    <span class="medal"><img src="/img/icones/piece-96.png" alt="" width="36" height="36"></span>
    <span class="brand-name">Warp Cash</span>
  </a>
  <nav class="nav" id="nav" aria-label="Menu">
{liens}
  </nav>
  <div class="bar-actions" id="barActions">
    <button class="icon-btn mode-btn" id="modeBtn" type="button" aria-label="Passer en mode sombre" title="Mode sombre">
      <svg class="i-lune" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>
      <svg class="i-soleil" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>
    </button>
    <button class="cart-toggle" id="cartBtn" type="button" aria-controls="cart" aria-label="Panier" title="Panier">
      <img src="{TEX}item/bundle.png" alt="" width="18" height="18">
      <span class="cart-label">Panier</span> <b id="cartCount">0</b>
    </button>
    <button class="menu-btn" id="menuBtn" type="button" aria-controls="nav" aria-expanded="false" aria-label="Ouvrir le menu">
      <span></span><span></span><span></span>
    </button>
  </div>
</header>
"""


def pied():
    liens = "\n".join(
        f'  <p class="footer-nav"><span>{titre}</span> ' + " · ".join(f'<a href="{u}">{html.escape(n)}</a>' for k, u, n, _, _ in items) + "</p>"
        for _, titre, items in GROUPES)
    return f"""<footer class="footer">
  <p class="footer-brand"><span class="medal"><img src="/img/icones/piece-96.png" alt="" width="36" height="36"></span> Warp Cash</p>
{liens}
  <p>Site de joueurs fait par et pour le warp Cash · non affilié à VikingCraft · données <a href="https://api.vikingcraft.fr" target="_blank" rel="noopener">api.vikingcraft.fr</a></p>
  <p class="muted">Site non officiel Minecraft, ni approuvé par Mojang ou Microsoft, ni associé à eux. Minecraft et ses textures © Mojang AB.</p>
  <p><a href="/mentions-legales/">Mentions légales &amp; confidentialité</a> · <a href="/gestion/" class="staff-link">Espace équipe</a></p>
</footer>

<!-- Panier -->
<aside class="cart panel" id="cart" hidden aria-label="Panier">
  <div class="cart-head">
    <h3>Panier</h3>
    <button class="btn btn-sm" id="cartClose" type="button" aria-label="Fermer">✕</button>
  </div>
  <div class="cart-items" id="cartItems"></div>
  <div class="cart-foot">
    <div class="cart-total">Total : <b id="cartTotal">0</b></div>
    <div class="cart-actions">
      <button class="btn btn-sm" id="cartCopy" type="button">Copier la liste</button>
      <button class="btn btn-sm" id="cartClear" type="button">Vider</button>
    </div>
    <p class="hint">Le paiement se fait en jeu, directement sur chaque shop.</p>
  </div>
</aside>

<!-- Agrandissement des photos -->
<dialog class="lightbox" id="lightbox">
  <img id="lbImg" alt="">
  <p id="lbCap"></p>
  <button class="btn btn-sm" id="lbClose" type="button">Fermer</button>
</dialog>

<div class="toast" id="toast" role="status" aria-live="polite"></div>
"""


def page(p):
    contenu = io.open(os.path.join(ICI, "pages", p["page"] + ".html"), encoding="utf-8").read().rstrip() + "\n"
    classe = f' class="{p["classe"]}"' if p.get("classe") else ""
    scripts = f'<script src="/js/config.js?v={VERSION}"></script>\n<script src="/js/app.js?v={VERSION}"></script>\n<span id="fin" hidden></span>\n'
    if p.get("module"):
        scripts += f'<script type="module" src="/js/{p["module"]}.js?v={VERSION}"></script>\n'
    return ("<!doctype html>\n<html lang=\"fr\">\n<head>\n<!-- Page générée par outils/construire.py : modifier outils/pages/"
            + p["page"] + ".html puis relancer le script. -->\n"
            + head(p) + "</head>\n"
            + f'<body data-page="{p["page"]}">\n\n'
            + entete(p) + f"\n<main id=\"main\"{classe}>\n\n" + contenu + "\n</main>\n\n"
            + pied() + "\n" + scripts + "</body>\n</html>\n")


def sitemap():
    urls = [p for p in PAGES if not p.get("prive")]
    lignes = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p in urls:
        u = SITE + "/" + (p["dossier"] + "/" if p["dossier"] else "")
        prio = ("1.0" if p["page"] == "accueil" else "0.8" if p["page"] in ("prix", "zones", "guide")
                else "0.2" if p["page"] == "mentions" else "0.6")
        freq = ("daily" if p["page"] in ("accueil", "prix", "carte")
                else "yearly" if p["page"] == "mentions" else "weekly")
        lignes.append(f"  <url><loc>{u}</loc><changefreq>{freq}</changefreq><priority>{prio}</priority></url>")
    lignes.append("</urlset>")
    return "\n".join(lignes) + "\n"


def versionne_modules():
    """Les modules JS s'importent entre eux : on ajoute ?v=VERSION à ces imports
    pour que les navigateurs ne gardent pas une ancienne maquette 3D en cache."""
    import re
    regles = [
        ("js/accueil.js", r'from "\./maquette\.js(\?v=\w+)?"', f'from "./maquette.js?v={VERSION}"'),
        ("js/accueil.js", r'"\./bonshommes\.js(\?v=\w+)?"', f'"./bonshommes.js?v={VERSION}"'),
        ("js/maquette.js", r'"\./maquette-worker\.js(\?v=\w+)?"', f'"./maquette-worker.js?v={VERSION}"'),
        ("js/maquette.js", r'const VMAQ = "\?v=\w+"', f'const VMAQ = "?v={VERSION}"'),
    ]
    for fichier, motif, remplace in regles:
        chemin = os.path.join(RACINE, fichier)
        texte = io.open(chemin, encoding="utf-8").read()
        neuf = re.sub(motif, remplace, texte)
        if neuf != texte:
            with io.open(chemin, "w", encoding="utf-8", newline="\n") as f:
                f.write(neuf)


versionne_modules()
for p in PAGES:
    dossier = os.path.join(RACINE, p["dossier"])
    os.makedirs(dossier, exist_ok=True)
    with io.open(os.path.join(dossier, "index.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(page(p))
    print("ok", "/" + (p["dossier"] + "/" if p["dossier"] else ""))
with io.open(os.path.join(RACINE, "sitemap.xml"), "w", encoding="utf-8", newline="\n") as f:
    f.write(sitemap())
print("ok sitemap.xml")
