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
    { titre: "Bienvenue au Warp Cash", texte: "Une île au milieu de l'océan : le palais au sud, les fermes et les shops au nord.", cible: [99, 148, 150], az: -0.65, el: 0.5, dist: 340 },
    { titre: "Le hall", texte: "L'arrivée sur l'île : l'allée, la fontaine et les jardins jusqu'au palais.", cible: [90, 154, 175], az: 0, el: 0.16, dist: 95 },
    { titre: "La galerie du palais", texte: "Une rangée de shops : bâton de Blaze, fusées, papier, sucre, ficelle, os…", cible: [70, 155, 165], az: 0.9, el: 1.05, dist: 70, coupe: 5 },
    { titre: "Le port du nord", texte: "Derrière le palais : les jardins, le quai et ses shops, face à la mer.", cible: [115, 150, 30], az: 2.7, el: 0.35, dist: 100 },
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

  // Petits personnages 3D de l'accueil : ce qu'ils disent quand on clique dessus (dans l'ordre).
  coucous: ["Coucou !", "Moi, c'est {pseudo} !", "Bienvenue au Warp Cash !", "Passe voir nos shops !"],

  // Pseudos EXACTS tels que l'API les connaît. Tous leurs shops sont affichés.
  // Le « grade » affiché est le niveau serveur renvoyé par l'API.
  // Le skin affiché est celui du compte Minecraft, relu en direct : il suit tout seul un changement de skin.
  // uuid : identifiant du compte Minecraft (ne change jamais, même si le pseudo change). Toutes les heures
  //        environ, .github/workflows/skins.yml copie le skin depuis Mojang dans la branche « skins ».
  // skin   : fichier PNG (64×64) dans img/skins/, affiché seulement si le skin en direct est indisponible.
  fondateurs: [
    { pseudo: "GambaleSempai", uuid: "a73e3efabca64ad289a7d79e5025a88d", role: "Fondateur", skin: "img/skins/GambaleSempai.png" },
    { pseudo: "shadowyahit", uuid: "75c0e792da82473facf6ac355fc5a2ac", role: "Fondateur", skin: "img/skins/shadowyahit.png?v=2" },   // skin C.C. (minecraftskins.com, mrjerkthatsnake4)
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
      image: "img/zones/palais.webp",
      titre: "Le palais",
      texte: "L'arrivée au Warp Cash : l'allée, les jardins et la grande façade CASH aux toits rouges.",
    },
    {
      image: "img/zones/cour.webp",
      titre: "La cour intérieure",
      texte: "Un grand arbre en fleurs au cœur du palais, entouré de lanternes et de jardins.",
    },
    {
      image: "img/zones/galerie.webp",
      titre: "La galerie des shops",
      texte: "Des rangées de tonneaux le long du mur : l'objet vendu est affiché, le prix est écrit dessus.",
    },
    {
      image: "img/zones/couleurs.webp",
      titre: "Les vitrines colorées",
      texte: "Sous les cerisiers, une vitrine par couleur tout autour du jardin.",
    },
    {
      image: "img/zones/fleurs.webp",
      titre: "L'allée des fleurs",
      texte: "Tournesols, pivoines et bambous exposés derrière les vitres.",
    },
    {
      image: "img/zones/vitrines.webp",
      titre: "Les boutiques de fleurs",
      texte: "Chaque fleur a sa vitrine, avec son shop juste en dessous.",
    },
    {
      image: "img/zones/canne-a-sucre.webp",
      titre: "La ferme à canne à sucre",
      texte: "De longs couloirs de cannes sur plusieurs étages, récoltées automatiquement.",
    },
    {
      image: "img/zones/champs.webp",
      titre: "Les champs en étages",
      texte: "Blé, betteraves et melons, empilés au-dessus de l'eau.",
    },
    {
      image: "img/zones/cerisiers.webp",
      titre: "Le jardin des cerisiers",
      texte: "Dehors, les cerisiers en fleurs, avec la tour XP juste derrière.",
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
