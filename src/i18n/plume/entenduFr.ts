import type { Lot } from "@/src/core/plume/grammaire";

/**
 * V4-321 — Ce qu'on surprend : dans un lieu où il y a du monde, quelqu'un
 * parle à d'autres d'un sujet vrai du monde, et le personnage l'entend. Un
 * cadre (`ENTENDU`), et dedans une phrase rapportée, tirée des tables qui
 * suivent. Des données, jamais du code.
 *
 * Les règles d'écriture :
 * - sans « tu » ni « vous » ; `{nom}` (un nom ou un libellé) n'a ni genre ni
 *   nombre connus : ni accord, ni « il » ni « elle », ni préposition, article
 *   ou élision juste devant ;
 * - `{dit}` est une phrase entière, point final compris, toujours entre
 *   guillemets : « {dit} », sans point après le guillemet fermant ;
 * - `{delit}` vient avec son article défini (« le vol », « les unions hors de
 *   l'usage ») : jamais sujet, jamais après « de » ni « à » ;
 * - `{etat}` est une proposition conjuguée, sans majuscule ni point (« le sel
 *   manque ») ; `{edit}` un groupe nominal sans article (« taxe des étoffes ») ;
 * - une phrase rapportée ne dit que le fait : ni nom, ni heure, ni jour.
 */
export const ENTENDU: readonly Lot[] = [
  {
    lot: "entendu",
    symbole: "entendu",
    si: [],
    textes: [
      "{nom} parle assez fort pour tout le voisinage : « {dit} »",
      "Une voix passe par-dessus les autres. C'est {nom} : « {dit} »",
      "« {dit} » {nom} ne s'adresse qu'à son petit cercle, mais la phrase va plus loin.",
      "{nom} tient son auditoire et ne le lâche pas : « {dit} »",
      "Quelques mots attrapés au passage. {nom} raconte : « {dit} »",
      "{nom} redit, pour qui n'aurait pas écouté : « {dit} »",
      "Un petit groupe écoute {nom} sans rien objecter : « {dit} »",
      "{nom} soupire, puis reprend pour les autres : « {dit} »",
      "La conversation d'à côté n'a rien de secret. {nom} affirme : « {dit} »",
      "« {dit} » {nom} guette l'effet de sa phrase sur son entourage.",
      "{nom} glisse à la ronde, pas si bas que cela : « {dit} »",
      "Sans chercher à écouter, on entend {nom} : « {dit} »",
      "{nom} hausse les épaules devant son monde : « {dit} »",
      "On cause, tout près. {nom} lance aux autres : « {dit} »",
    ],
  },
  {
    lot: "entendu-tavern",
    symbole: "entendu",
    si: ["lieu:tavern"],
    textes: [
      "{nom} repose sa chope et annonce à la tablée : « {dit} »",
      "Au comptoir, {nom} parle pour quiconque veut bien écouter : « {dit} »",
      "Entre deux gorgées, {nom} raconte à sa table : « {dit} »",
      "« {dit} » {nom} ponctue la phrase en cognant sa chope contre le bois.",
      "La table voisine fait silence un instant. {nom} en profite : « {dit} »",
      "{nom} essuie la mousse d'un revers de manche et reprend : « {dit} »",
      "Un coude sur le comptoir, {nom} prend la salle à témoin : « {dit} »",
      "Les chopes restent en l'air. {nom} assure : « {dit} »",
      "{nom} jure sur sa bière et sur tout le reste : « {dit} »",
      "Par-dessus le vacarme des tables, {nom} lance : « {dit} »",
    ],
  },
  {
    lot: "entendu-inn",
    symbole: "entendu",
    si: ["lieu:inn"],
    textes: [
      "À la grande table, {nom} tranche le pain et la conversation : « {dit} »",
      "{nom} pousse son écuelle et confie à la tablée : « {dit} »",
      "Près du comptoir, {nom} parle à qui attend sa chambre : « {dit} »",
      "« {dit} » {nom} vide sa chope là-dessus, comme on scelle une affaire.",
      "La salle commune écoute d'une oreille. {nom} raconte : « {dit} »",
      "{nom} se penche sur la table, sans baisser la voix pour autant : « {dit} »",
      "Entre la soupe et le vin, {nom} trouve le temps de dire : « {dit} »",
      "Au bout du banc, {nom} tient la tablée en haleine : « {dit} »",
      "{nom} tourne sa chope entre ses doigts et lâche : « {dit} »",
      "Les gens de passage tendent l'oreille. {nom} leur sert ceci : « {dit} »",
    ],
  },
  {
    lot: "entendu-market",
    symbole: "entendu",
    si: ["lieu:market"],
    textes: [
      "Entre deux étals, {nom} informe la file qui attend : « {dit} »",
      "{nom} soupèse la marchandise et commente pour la file : « {dit} »",
      "Devant un étal, {nom} parle plus fort que la criée : « {dit} »",
      "« {dit} » {nom} dit cela sans quitter l'étal des yeux.",
      "La foule ralentit autour d'un étal. {nom} y raconte : « {dit} »",
      "{nom} marchande, puis oublie de marchander : « {dit} »",
      "Les paniers attendent. {nom} a mieux à faire et annonce : « {dit} »",
      "Par-dessus les cageots, {nom} lance à la cantonade : « {dit} »",
      "{nom} compte sa monnaie, et les nouvelles avec : « {dit} »",
      "On se bouscule aux étals, on cause aussi. {nom} insiste : « {dit} »",
    ],
  },
  {
    lot: "entendu-temple",
    symbole: "entendu",
    si: ["lieu:temple"],
    textes: [
      "Sur le parvis, {nom} parle à mi-voix, mais la pierre résonne : « {dit} »",
      "{nom} baisse la voix par égard pour le lieu, pas assez pourtant : « {dit} »",
      "Entre deux piliers, {nom} chuchote à un petit groupe : « {dit} »",
      "« {dit} » {nom} le murmure, et le parvis le renvoie.",
      "À mi-voix, {nom} confie aux fidèles les plus proches : « {dit} »",
      "{nom} s'incline vers l'autel, puis glisse à ses proches : « {dit} »",
      "Sur les marches du parvis, on s'attarde. {nom} souffle : « {dit} »",
      "Le silence du lieu porte loin les murmures. {nom} dit tout bas : « {dit} »",
    ],
  },
  {
    lot: "entendu-workshop",
    symbole: "entendu",
    si: ["lieu:workshop"],
    textes: [
      "{nom} pose l'outil et dit à l'établi voisin : « {dit} »",
      "Entre deux coups de maillet, {nom} raconte : « {dit} »",
      "« {dit} » {nom} reprend l'ouvrage aussitôt, l'air de rien.",
      "Sans lever le nez de l'ouvrage, {nom} lance à tout l'atelier : « {dit} »",
      "Le bruit des outils retombe. On entend alors {nom} : « {dit} »",
      "{nom} s'essuie les mains à son tablier et commente : « {dit} »",
    ],
  },
  {
    lot: "entendu-gambling_house",
    symbole: "entendu",
    si: ["lieu:gambling_house"],
    textes: [
      "Les dés roulent. {nom} parle en attendant qu'ils s'immobilisent : « {dit} »",
      "{nom} ramasse sa mise et régale la table d'une nouvelle : « {dit} »",
      "Entre deux lancers, {nom} glisse aux autres : « {dit} »",
      "« {dit} » {nom} jette les dés là-dessus, sans regarder personne.",
      "{nom} bat les cartes et distribue aussi les nouvelles : « {dit} »",
      "Autour du tapis, on mise et on cause. {nom} annonce : « {dit} »",
    ],
  },
  {
    lot: "entendu-populaire",
    symbole: "entendu",
    si: ["niveau:populaire"],
    textes: [
      "{nom} lâche, entre ses dents : « {dit} »",
      "{nom} grogne pour la compagnie : « {dit} »",
      "{nom} crache par terre et braille : « {dit} »",
      "« {dit} » {nom} ricane après coup, pour faire bonne mesure.",
      "Ça gueule, tout près. Encore {nom} : « {dit} »",
      "{nom} tape du plat de la main et beugle : « {dit} »",
      "{nom} renifle, se gratte le cou et jette aux autres : « {dit} »",
      "Un juron, puis {nom} qui râle à la ronde : « {dit} »",
    ],
  },
  {
    lot: "entendu-soutenu",
    symbole: "entendu",
    si: ["niveau:soutenu"],
    textes: [
      "{nom} déclare, en pesant chaque mot : « {dit} »",
      "{nom} fait observer à son entourage : « {dit} »",
      "Sans hausser la voix, {nom} expose à l'assistance : « {dit} »",
      "« {dit} » {nom} laisse la phrase faire son chemin dans le cercle.",
      "{nom} s'éclaircit la gorge et énonce posément : « {dit} »",
      "D'une voix égale, {nom} instruit la compagnie : « {dit} »",
    ],
  },
];

/**
 * Les événements à l'heure, tels qu'on les raconte dans la journée qui suit.
 * Sans entrée : ce qui est caché par nature ou ne se raconte pas (rumeur
 * politique, marché noir, réunion secrète, pot-de-vin, coups dans un foyer) et
 * tout événement qui vise le personnage.
 */
export const EVENEMENTS_RAPPORTES: Readonly<Record<string, readonly string[]>> = {
  rixe: [
    "On s'est encore battu à la taverne, les bancs ont volé.",
    "Deux clients se sont empoignés à la taverne.",
    "Il y a eu une rixe à la taverne, des bancs ont fini par terre.",
  ],
  vol_a_la_tire: [
    "On a crié au voleur au marché ; le tire-laine a filé entre les étals.",
    "Il y a eu un vol à la tire au marché, il y a peu.",
    "Un tire-laine a encore travaillé entre les étals.",
  ],
  cambriolage: [
    "Un volet a été forcé dans une ruelle ; le voleur a filé.",
    "Il y a eu un cambriolage, il y a peu : un volet forcé, une ombre, plus rien.",
    "On a forcé un volet dans une ruelle, et l'ombre qui a fait ça a décampé.",
  ],
  dispute_de_couple: [
    "Un couple s'est disputé en pleine rue, sans se soucier des passants.",
    "Il y a eu des éclats de voix dans la rue : un couple, rien de plus.",
    "Un couple a réglé ses comptes dans la rue, devant tout le monde.",
  ],
  ivrogne_expulse: [
    "On a jeté un ivrogne hors de la taverne, faute de le voir partir.",
    "La taverne a mis dehors un ivrogne qui s'incrustait.",
    "Un ivrogne a refusé de quitter la taverne ; on l'a aidé à sortir.",
  ],
  bagarre_de_joueurs: [
    "Une partie de dés a mal tourné à la taverne : on a crié à la triche.",
    "Un joueur de dés en a accusé un autre de tricher, à la taverne.",
    "On a parlé de triche sur une partie de dés, à la taverne, et ça a mal fini.",
  ],
  client_qui_ne_paie_pas: [
    "Un client a voulu quitter l'auberge sans payer ; on l'a rattrapé par la manche.",
    "À l'auberge, quelqu'un a tenté de filer sans régler son dû.",
    "Un mauvais payeur a essayé de fausser compagnie à l'aubergiste, sans succès.",
  ],
  menaces_d_usurier: [
    "Des hommes de main ont coincé quelqu'un contre un mur, pour une dette.",
    "Un usurier a envoyé ses gens menacer quelqu'un en pleine rue.",
    "On a menacé quelqu'un dans la rue, dos au mur, à cause d'une dette.",
  ],
  accident_d_atelier: [
    "Un apprenti s'est blessé à l'outil, à l'atelier.",
    "Il y a eu un accident à l'atelier : un apprenti, un outil, un cri.",
    "On a entendu crier à l'atelier : un apprenti s'est blessé.",
  ],
  feu_de_cheminee: [
    "La cheminée de l'auberge a craché des étincelles ; on a couru au seau.",
    "Il y a eu une frayeur à l'auberge : la cheminée a jeté une gerbe d'étincelles.",
    "À l'auberge, la cheminée a fait des siennes ; on a couru chercher de l'eau.",
  ],
  marchand_arrive: [
    "Un marchand étranger a déballé une pleine charrette au marché.",
    "Il est arrivé un marchand d'ailleurs, avec une charrette chargée.",
    "Un marchand venu d'ailleurs s'est installé au marché, la charrette pleine.",
  ],
  chanteur_de_rue: [
    "Quelqu'un a chanté une complainte au marché, et le chapeau a tinté.",
    "Un chanteur de rue a poussé sa complainte au marché, pour quelques pièces.",
    "On a eu droit à une complainte au marché ; quelques pièces sont tombées.",
  ],
  preche_de_rue: [
    "Un prêcheur a harangué le marché et promis des jours meilleurs.",
    "On a encore promis des jours meilleurs au marché ; c'était un prêcheur.",
    "Un prêcheur a pris la foule du marché à partie, des jours meilleurs plein la bouche.",
  ],
  offrande_au_temple: [
    "Une famille a déposé une offrande au temple, devant l'autel.",
    "Une famille a porté une offrande à l'autel et murmuré sa prière.",
    "Il y a eu une offrande au temple : une famille, en prière devant l'autel.",
  ],
  voyageur_perdu: [
    "Un voyageur tout crotté a demandé une chambre à l'auberge.",
    "Quelqu'un est arrivé à l'auberge couvert de boue, à la recherche d'une chambre.",
    "L'auberge a vu entrer un voyageur crotté, qui a demandé s'il restait une chambre.",
  ],
  patrouille: [
    "Une patrouille est passée dans la rue, hallebardes à l'épaule.",
    "La garde a fait sa ronde, au pas, la hallebarde à l'épaule.",
    "On a vu passer une patrouille au pas, il y a peu.",
  ],
  controle_de_garde: [
    "Des gardes ont contrôlé les passants au marché et fouillé un panier.",
    "La garde a fouillé jusque dans un panier, au marché.",
    "Il y a eu un contrôle au marché : la garde a retenu les passants.",
  ],
  mendiant_chasse: [
    "Un garde a chassé un mendiant du marché, à coups de gourdin.",
    "La garde a encore frappé un mendiant pour le chasser du marché.",
    "Un mendiant s'est fait chasser du marché sous les coups d'un garde.",
  ],
  duel: [
    "Deux personnes se sont battues en duel, à l'écart, devant témoins.",
    "Il y a eu un duel, loin des regards, mais avec témoins.",
    "On s'est battu en duel, dans les formes : à l'écart et devant témoins.",
  ],
  chatiment_public: [
    "On a mis quelqu'un au pilori, au marché ; la foule n'a pas su s'accorder.",
    "Il y a eu un châtiment au pilori ; la foule est restée partagée.",
    "Quelqu'un a été châtié au pilori devant tout le marché.",
  ],
  travail_force: [
    "On a vu passer une file de gens au travail forcé, sous le regard d'un contremaître.",
    "Des gens au travail forcé ont traversé la rue en file, un contremaître sur les talons.",
    "Le travail forcé a défilé dans la rue, bien surveillé.",
  ],
  noces: [
    "Un cortège de noces est entré au temple, sous les fleurs et les quolibets.",
    "On a célébré des noces au temple, avec des fleurs et des quolibets.",
    "Il y a eu des noces au temple ; le cortège a reçu autant de quolibets que de fleurs.",
  ],
  couple_au_grand_jour: [
    "Un couple s'est embrassé en plein marché, et personne ne s'est retourné.",
    "On s'est embrassé entre deux étals sans que personne y trouve à redire.",
    "Un couple a échangé un baiser devant les étals ; le marché a continué comme si de rien n'était.",
  ],
  liaison_decouverte: [
    "Une liaison s'est sue, et toute une rue a pris parti devant une porte.",
    "On s'est pressé devant une porte : une liaison a été découverte.",
    "Une liaison a éclaté au grand jour ; la rue a choisi son camp.",
  ],
  union_punie: [
    "La garde a emmené deux adultes accusés de s'aimer contre l'usage.",
    "Deux adultes ont été pris par la garde pour s'être aimés hors de l'usage.",
    "On a emmené deux adultes à qui l'on reproche de s'aimer contre l'usage.",
  ],
};

/** Ce que la ville fait d'un délit, dit par quelqu'un qui y vit. `{delit}` : le délit avec son article défini. */
export const LOI_RAPPORTEE: Readonly<Record<"tolerated" | "fine" | "jail" | "banishment" | "death", readonly string[]>> = {
  tolerated: [
    "Ici, pour {delit}, personne ne dérange la garde.",
    "La garde laisse passer {delit}, c'est connu.",
    "Pour {delit}, dans cette ville, on ferme les yeux.",
    "Ici, on tolère {delit} ; la loi a d'autres soucis.",
    "Contre {delit}, la loi d'ici n'a rien prévu, ou si peu.",
    "Personne n'a jamais payé pour {delit}, ici. Chacun le sait.",
  ],
  fine: [
    "Ici, pour {delit}, c'est l'amende, payable comptant.",
    "Pour {delit}, la ville prend son dû en pièces sonnantes.",
    "Avec {delit}, ici, c'est la bourse qui trinque.",
    "La loi d'ici punit {delit} d'une amende, rien de plus, rien de moins.",
    "Une amende : voilà ce que la ville réclame pour {delit}.",
    "Pour {delit}, on paie l'amende et on rentre chez soi.",
  ],
  jail: [
    "Ici, pour {delit}, c'est le cachot.",
    "Pour {delit}, la ville offre le logis, la paille et les barreaux.",
    "On enferme pour {delit}, dans cette ville, et sans traîner.",
    "La geôle : c'est ce que la loi d'ici réserve pour {delit}.",
    "Avec {delit}, ici, on finit derrière une porte bien ferrée.",
    "La garde ne plaisante pas sur {delit} : c'est la prison.",
  ],
  banishment: [
    "Ici, pour {delit}, c'est le bannissement.",
    "Pour {delit}, la ville montre la porte, et la referme derrière.",
    "On bannit pour {delit}, ici ; les remparts ne se rouvrent pas ensuite.",
    "La loi d'ici chasse hors les murs quiconque se fait prendre pour {delit}.",
    "Avec {delit}, c'est l'exil, et personne ne revient plaider.",
    "Contre {delit}, la ville n'a qu'un remède : dehors, et pour de bon.",
  ],
  death: [
    "Ici, pour {delit}, c'est la mort.",
    "Pour {delit}, la loi d'ici prend la vie, sans marchander.",
    "On meurt pour {delit}, dans cette ville. La loi le dit en toutes lettres.",
    "La ville punit {delit} de mort, et ne s'en cache pas.",
    "Avec {delit}, ici, on joue sa vie, et la loi gagne toujours.",
    "Contre {delit}, la loi d'ici ne connaît qu'une peine, la dernière.",
  ],
};

/**
 * Ce qu'on dit d'une denrée dans la ville où l'on est. `{etat}` : une
 * proposition conjuguée (« le sel manque »). Vrai pour toute denrée : on ne
 * parle ni de manger ni de porter.
 */
export const PRIX_RAPPORTE: Readonly<Record<"penurie" | "rare" | "abondant" | "surabondant", readonly string[]>> = {
  penurie: [
    "Par ici, {etat}, et tout le monde le sent passer.",
    "C'est simple : {etat}, et les étals sont vides.",
    "On a beau chercher, {etat}. Rien à faire, même en y mettant le prix.",
    "Ces temps-ci, {etat}, et ça ne s'arrange pas.",
    "Les étals le disent assez : {etat}, et pour de bon.",
    "Que dire de plus ? Ici, {etat}, et les bourses pleines n'y changent rien.",
  ],
  rare: [
    "Ici, {etat}, et les prix montent en conséquence.",
    "En ce moment, {etat} ; on doit y mettre le prix.",
    "À ce qu'on voit aux étals, {etat}, et ça se paie.",
    "Rien de grave encore, mais {etat}, et les prix le savent.",
    "Par les temps qui courent, {etat}. Qui en veut ouvre grand sa bourse.",
    "Ce n'est pas la disette, mais {etat}, et personne n'en fait cadeau.",
  ],
  abondant: [
    "En ce moment, {etat}, et les prix se tiennent sages.",
    "Ici, {etat} ; c'est le moment d'acheter.",
    "Bonne nouvelle pour les bourses : {etat}.",
    "Par ici, {etat}, et pour une fois personne ne se plaint.",
    "Les étals sont pleins : {etat}, et ça se voit aux prix.",
    "Qu'on se le dise, {etat}. Ça ne durera pas, ça ne dure jamais.",
  ],
  surabondant: [
    "Ici, {etat}, au point que les étals bradent.",
    "C'est à n'y pas croire : {etat}, et les prix s'effondrent.",
    "Par ici, {etat}. On en donnerait presque, pour vider les étals.",
    "Trop, c'est trop : {etat}, et plus personne n'en tire un sou.",
    "Ces jours-ci, {etat} ; qui vend en pleure, qui paie en rit.",
    "Il y en a partout : {etat}, et ça ne vaut plus grand-chose.",
  ],
};

/** Un édit sur le commerce, dit par quelqu'un qui le subit. `{edit}` : un groupe nominal sans article (« monopole du sel »). */
export const EDIT_RAPPORTE: readonly string[] = [
  "Encore une affaire de l'État : {edit}.",
  "Trouvaille du pouvoir : {edit}.",
  "La ville a son édit, {edit}, et personne n'y coupe.",
  "On ne parle que de ça : {edit}.",
  "Un édit de plus, {edit}, comme s'il en manquait.",
  "C'est écrit, c'est scellé : {edit}. Reste à obéir.",
  "La règle tient en peu de mots : {edit}.",
  "Là-haut, on a tranché : {edit}. En bas, on s'arrangera.",
];
