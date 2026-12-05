// =====================================================================
//  CONFIGURATION DU SITE WARP CASH
//  C'est le seul fichier à modifier au quotidien (textes, zones, items).
//  Les prix, stocks, profils et classements viennent tout seuls de l'API.
// =====================================================================

window.CONFIG = {
  nomSite: "Warp Cash",
  serveur: "VikingCraft FR",
  api: "https://api.vikingcraft.fr/api/v1",
  monnaie: "$",

  // Commandes affichées sur l'accueil (bouton = copie dans le presse-papiers)
  warps: [
    { commande: "/warp cash", texte: "Le warp principal" },
    { commande: "/warp cash_shops", texte: "Les shops" },
    { commande: "/warp cash_ferme", texte: "Les fermes" },
  ],

  // Visite guidée de la maquette 3D (accueil). Une étape = un plan de caméra :
  //   cible : point regardé [x, y, z] en blocs de la maquette (0,0,0 = coin du schematic)
  //   az : tour autour du point (radians, 0 = vue depuis le sud), el : hauteur (0 = à plat, 1.5 = vue du dessus)
  //   dist : distance en blocs. Textes provisoires, à corriger librement.
  visite: [
    { titre: "Bienvenue au Warp Cash", texte: "Une île au milieu de l'océan : le palais au sud, les fermes et les shops au nord.", cible: [116, 32, 250], az: -0.65, el: 0.5, dist: 340 },
    { titre: "Le hall", texte: "L'arrivée sur l'île : l'allée, la fontaine et les jardins jusqu'au palais.", cible: [118, 38, 325], az: 0, el: 0.16, dist: 95 },
    { titre: "La galerie du palais", texte: "Une rangée de shops : bâton de Blaze, fusées, papier, sucre, ficelle, os…", cible: [101, 38, 300], az: 0.35, el: 0.38, dist: 30, coupe: 6 },
    { titre: "La tour des cultures", texte: "Une tour ronde à étages, cultivée du toit jusqu'au rez-de-chaussée.", cible: [98, 58, 128], az: -0.5, el: 0.18, dist: 65 },
    { titre: "Les fermes en terrasses", texte: "Des étages de blé, carottes et pommes de terre récoltés automatiquement, face à la mer.", cible: [158, 40, 80], az: 0.45, el: 0.15, dist: 75 },
    { titre: "La ferme à canne", texte: "Un puits vitré de cannes à sucre sur toute la hauteur, récoltées par pistons.", cible: [131, 45, 100], az: 0, el: 0.9, dist: 50 },
  ],

  // Photos en jeu des boutiques (accueil) : au clic sur un repère, la caméra plonge vers la
  // boutique puis la photo apparaît en fondu. Sans photo, on garde la vue 3D d'en haut.
  //   coffre : coordonnées d'UN coffre du groupe (celles affichées dans la fiche « Coffre en … »)
  //   image  : fichier dans img/shops/ (webp conseillé, ~2000 px de large, prise de face)
  //   vue    : (facultatif) d'où la caméra arrive, pour que le fondu colle à la photo :
  //            az = côté d'où on regarde (0 = sud, 1.57 = est, 3.14 = nord, -1.57 = ouest), el = hauteur, dist = recul
  //   cadre  : (facultatif) partie de la photo à garder visible quand l'écran la coupe (CSS object-position)
  //   points : objets cliquables sur la photo → bulle avec les infos du shop.
  //            coffre = coordonnées du coffre du shop, x / y = position de l'objet sur la photo en % (0,0 = coin haut gauche)
  photosShops: [
    {
      coffre: [-923, 75, -7547], image: "/img/shops/galerie-palais.webp", vue: { az: 1.57, el: 0.14, dist: 19 }, cadre: "50% 50%",
      points: [
        { coffre: [-923, 75, -7547], x: 11.1, y: 41 },    // bâton de Blaze
        { coffre: [-923, 75, -7549], x: 17.85, y: 41 },   // fusée
        { coffre: [-923, 75, -7551], x: 24.5, y: 41 },    // papier
        { coffre: [-923, 75, -7553], x: 31.3, y: 41 },    // canne à sucre
        { coffre: [-923, 75, -7555], x: 38.15, y: 41 },   // sucre
        { coffre: [-923, 75, -7557], x: 45.15, y: 41 },   // ficelle
        { coffre: [-923, 75, -7559], x: 52.15, y: 41 },   // grelampe ocrée
        { coffre: [-923, 75, -7561], x: 59.25, y: 41 },   // crème de magma
        { coffre: [-923, 75, -7563], x: 66.4, y: 41 },    // teinture blanche
        { coffre: [-923, 75, -7565], x: 73.65, y: 41 },   // poudre d'os
        { coffre: [-923, 75, -7567], x: 80.95, y: 41 },   // os
        { coffre: [-923, 75, -7569], x: 88.4, y: 41 },    // rose de Wither
      ],
    },
  ],

  // Pseudos EXACTS tels que l'API les connaît. Tous leurs shops sont affichés.
  // Le « grade » affiché est le niveau serveur renvoyé par l'API.
  // skin : fichier PNG du skin (64×64) dans img/skins/. Le site dessine le perso et la tête
  //        à partir de ce fichier. Laisser vide ("") = skin Steve par défaut.
  fondateurs: [
    { pseudo: "GambaleSempai", role: "Fondateur", skin: "img/skins/GambaleSempai.png" },
    { pseudo: "shadowyahit", role: "Fondateur", skin: "img/skins/shadowyahit.png?v=2" },   // skin C.C. (minecraftskins.com, mrjerkthatsnake4)
  ],

  // Lien d'invitation Discord. Laisser vide ("") pour cacher le bouton.
  discord: "",

  // Pseudos Discord à contacter (affichés sans dire qui est qui). On ne contacte pas l'équipe en jeu.
  discordPseudos: ["qn8w", "moonmisty32"],

  // Adresse mail de contact (page Équipe et mentions légales). Elle est écrite par le
  // JavaScript, donc absente du HTML brut que lisent les robots à spam.
  email: "warpcashvk@gmail.com",

  // Secteurs : les shops sont rangés dans le secteur le plus proche (rayon en blocs).
  // Renommez-les librement ; un shop hors de tout secteur est affiché « Hors secteur ».
  secteurs: [
    { nom: "Secteur principal", x: -900, z: -7760, rayon: 250 },
    { nom: "Secteur est", x: 2612, z: -3420, rayon: 250 },
  ],

  // Visite des zones : image (dans img/zones/), titre et description.
  // Descriptions provisoires écrites d'après les screenshots — à corriger au fur et à mesure.
  zones: [
    {
      image: "img/zones/hall.webp",
      titre: "Le hall CASH!",
      texte: "L'entrée principale : tapis rouge, grandes verrières et le panneau CASH! en lampes. Toutes les zones partent d'ici.",
    },
    {
      image: "img/zones/canne.webp",
      titre: "Les fermes à canne",
      texte: "Des couloirs de cannes à sucre sur plusieurs étages, récoltées automatiquement par observateurs et pistons.",
    },
    {
      image: "img/zones/anneau.webp",
      titre: "La tour des cultures",
      texte: "Une tour ronde à colonnes : betteraves sur le toit, blé au milieu, légumes au rez-de-chaussée.",
    },
    {
      image: "img/zones/betteraves.webp",
      titre: "Les champs extérieurs",
      texte: "Des champs à perte de vue au pied du bâtiment principal.",
    },
    {
      image: "img/zones/mobfarm.webp",
      titre: "La mob farm",
      texte: "Des colonnes de spawners suspendues au-dessus d'une grille de collecte.",
    },
    {
      image: "img/zones/coffres.webp",
      titre: "La salle des coffres",
      texte: "Le tri automatique : des centaines de coffres et d'entonnoirs qui rangent chaque ressource produite.",
    },
  ],

  // Catégories, notes et promos des items : elles sont dans data/items.json
  // et se modifient depuis l'Espace équipe (bouton « Enregistrer sur le site »).
  // Dépôt GitHub du site, utilisé par ce bouton :
  github: {
    depot: "warpcashvk/warpcashvk.github.io", branche: "main", fichier: "data/items.json",
    email: "348219096+warpcashvk@users.noreply.github.com",   // adresse « noreply » du compte GitHub
  },
};
