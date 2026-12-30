import type { NpcCheckAction } from "@/src/core/rules/npcRolls";
import type { CheckTier } from "@/src/core/rules/checkDifficulty";
import type { Motive } from "@/src/core/psyche/motives";
import type { FaconDePrononcer } from "@/src/core/plume/voix";
import type { PersonalityPoleKey, RelationshipAxisKey } from "@/src/core/psyche/keys";

/**
 * V4-21 — Les mots des présents : ce qu'ils font, l'air qu'ils ont, leur façon
 * de parler, ce qu'ils tentent. Des données, lues par `presentsDuTour.ts`.
 *
 * Trois règles d'écriture, vérifiées par `presentsDuTour.test.ts` :
 * - un geste se dit au présent, à la troisième personne, sans accord en genre ;
 * - un objet que seule la fiche donne (une arme, un livre) est nommé dans
 *   `porte` : sans lui sur la fiche, à découvert, le geste ne sort pas ;
 * - un objet ordinaire du métier (une chope) est nommé dans `tient` : le moteur
 *   l'ajoute à l'inventaire du PNJ. Jamais une arme.
 */
export interface Geste {
  /** Après le nom : « Mabelle essuie une chope ». */
  texte: string;
  /** Le libellé ou la clé de règle d'un objet visible de sa fiche, sans lequel le geste n'existe pas. */
  porte?: string;
  /** Un objet ordinaire du métier, qui entre dans son inventaire. */
  tient?: string;
  /** Les heures où il a un sens, de la première (comprise) à la seconde (exclue) ; passe minuit si elle est plus petite. */
  heures?: readonly [number, number];
}

/** Ce qu'on fait à son ouvrage : seulement au lieu et à l'heure du travail. */
export const GESTES_A_L_OUVRAGE: Readonly<Record<string, readonly Geste[]>> = {
  personnel_de_lieu: [
    { texte: "essuie une chope", tient: "Chope" },
    { texte: "passe un torchon sur le bois, sans y penser", porte: "Torchon" },
    { texte: "s'essuie les mains à son tablier", porte: "Tablier" },
    { texte: "remet de l'ordre, par petits gestes rapides" },
    { texte: "compte à voix basse ce qu'il reste à servir" },
    { texte: "porte un plateau d'une main", tient: "Plateau" },
    { texte: "ravive le feu et la lumière", heures: [18, 24] },
    { texte: "prépare la journée, les manches retroussées", heures: [5, 10] },
    { texte: "fredonne un air entre deux tâches" },
    { texte: "garde un œil sur la porte" },
  ],
  artisan: [
    { texte: "frappe à petits coups de marteau, l'oreille tendue vers le son", porte: "light-hammer" },
    { texte: "trie ses outils par taille", porte: "smiths-tools" },
    { texte: "passe le pouce sur une pièce presque finie, à la recherche d'un défaut" },
    { texte: "resserre son tablier de cuir", porte: "Tablier de cuir" },
    { texte: "trace un repère à la craie", tient: "Craie" },
    { texte: "souffle sur son ouvrage pour en chasser la poussière" },
    { texte: "s'étire le dos entre deux gestes" },
    { texte: "mesure deux fois avant de se décider", tient: "Cordelette à nœuds" },
  ],
  journalier: [
    { texte: "charge un fardeau sur son épaule" },
    { texte: "s'éponge le front d'un revers de manche" },
    { texte: "souffle un instant, les mains sur les reins" },
    { texte: "refait un nœud qui ne tenait pas" },
    { texte: "frotte ses paumes calleuses l'une contre l'autre" },
    { texte: "affûte sa faucille sur une pierre", porte: "sickle" },
  ],
  marchand_etabli: [
    { texte: "ajoute une ligne à son livre de comptes", porte: "Livre de comptes" },
    { texte: "range sa marchandise pour la montrer sous son meilleur jour" },
    { texte: "recompte une pile de pièces, puis recommence" },
    { texte: "pèse quelque chose à la main, en connaisseur" },
    { texte: "ajuste un prix de tête, les lèvres pincées" },
    { texte: "vérifie un sceau du bout de l'ongle" },
  ],
  garde: [
    { texte: "s'appuie sur sa lance et regarde qui passe", porte: "spear" },
    { texte: "fait quelques pas, s'arrête, revient" },
    { texte: "change son bouclier de bras", porte: "shield" },
    { texte: "rajuste son tabard", porte: "Tabard aux couleurs de la ville" },
    { texte: "observe les mains des gens plutôt que leur visage" },
    { texte: "se redresse au moindre bruit" },
    { texte: "réprime un bâillement", heures: [22, 7] },
  ],
  pretre: [
    { texte: "murmure une prière, les yeux mi-clos" },
    { texte: "touche son emblème du bout des doigts", porte: "emblem" },
    { texte: "tourne une page de son livre", porte: "book" },
    { texte: "remplace une bougie qui s'éteint", tient: "Bougie" },
    { texte: "se recueille un instant, la tête penchée" },
    { texte: "lisse un pli de sa robe", porte: "Robe de prêtre" },
  ],
};

/** Ce qu'on fait partout parce qu'on est ainsi, sans ouvrage à tenir. */
export const GESTES_PROPRES: Readonly<Record<string, readonly Geste[]>> = {
  pilier_de_bar: [
    { texte: "raconte une histoire que tout le monde connaît déjà" },
    { texte: "fixe le fond de son gobelet", tient: "Gobelet" },
    { texte: "rit un peu trop fort" },
    { texte: "cherche du regard qui lui paiera à boire" },
    { texte: "somnole, le menton sur la poitrine", heures: [21, 11] },
  ],
  joueur: [
    { texte: "fait rouler deux dés dans sa paume", tient: "Dés à jouer" },
    { texte: "fait passer une pièce d'un doigt à l'autre" },
    { texte: "propose une partie à la cantonade" },
    { texte: "observe les visages, l'un après l'autre" },
    { texte: "sourit pour des raisons qui lui appartiennent" },
  ],
  enfant: [
    { texte: "dessine du doigt dans la poussière" },
    { texte: "se faufile entre les grandes personnes" },
    { texte: "fait des grimaces en cachette" },
    { texte: "traîne les pieds en chantonnant" },
    { texte: "regarde le personnage sans se cacher" },
    { texte: "joue avec sa fronde", porte: "Fronde" },
  ],
  vieillard: [
    { texte: "s'appuie des deux mains sur son bâton", porte: "quarterstaff" },
    { texte: "marmonne le nom de quelqu'un" },
    { texte: "secoue la tête devant ce que le monde devient" },
    { texte: "resserre ses vêtements chauds", porte: "Vêtements chauds" },
    { texte: "suit la scène d'un œil plus vif qu'on ne croirait" },
    { texte: "se frotte un genou" },
  ],
  voyageur: [
    { texte: "vérifie les sangles de son sac", porte: "backpack" },
    { texte: "boit une gorgée à sa gourde", porte: "waterskin" },
    { texte: "secoue la poussière de ses bottes" },
    { texte: "regarde les lieux comme on regarde une étape" },
    { texte: "étire ses jambes fatiguées" },
    { texte: "cherche des yeux d'où il faudra repartir" },
  ],
  marchand_ambulant: [
    { texte: "déballe à moitié son sac pour y remettre de l'ordre", porte: "backpack" },
    { texte: "vante un article à qui veut l'entendre" },
    { texte: "fait tinter une bourse sans la montrer" },
    { texte: "note un prix sur un bout de papier", tient: "Bout de papier" },
    { texte: "jauge l'étoffe d'un vêtement qui passe" },
  ],
  messager: [
    { texte: "garde une main sur sa sacoche scellée", porte: "Sacoche scellée" },
    { texte: "mange debout, pour repartir plus vite", tient: "Quignon de pain" },
    { texte: "demande l'heure à la ronde" },
    { texte: "refait ses lacets avant de reprendre la route" },
    { texte: "compte ses étapes sur ses doigts" },
  ],
  saltimbanque: [
    { texte: "jongle machinalement avec ce qui lui tombe sous la main" },
    { texte: "esquisse une révérence à qui le regarde" },
    { texte: "assouplit ses poignets et ses épaules" },
    { texte: "mesure du regard la place qu'il faudrait pour un tour" },
  ],
  mercenaire: [
    { texte: "passe une pierre à aiguiser le long de sa lame", porte: "longsword" },
    { texte: "jauge les gens à la bourse qu'ils portent" },
    { texte: "refait les comptes d'une solde qui n'est jamais venue" },
  ],
  refugie: [
    { texte: "garde son baluchon contre soi", porte: "Baluchon noué" },
    { texte: "relève la tête à chaque porte qui s'ouvre" },
    { texte: "mange lentement, pour que cela dure", tient: "Quignon de pain" },
    { texte: "compte à mi-voix sur ses doigts, et recommence" },
  ],
  pelerin: [
    { texte: "égrène une litanie du bout des lèvres" },
    { texte: "serre l'amulette à son cou", porte: "amulet" },
    { texte: "s'appuie sur son bâton de marche", porte: "quarterstaff" },
    { texte: "salue les lieux d'une inclinaison profonde" },
    { texte: "soulage ses pieds fatigués" },
  ],
  malfrat: [
    { texte: "se tient dos au mur, face à la porte" },
    { texte: "compte les issues du regard" },
    { texte: "change d'ombre sans un bruit" },
    { texte: "fait craquer ses doigts" },
    { texte: "suit des yeux une bourse qui passe" },
  ],
  noble: [
    { texte: "fait tourner sa chevalière", porte: "Chevalière" },
    { texte: "lisse un pli de ses beaux vêtements", porte: "clothes-fine" },
    { texte: "attend qu'on s'occupe de sa personne" },
    { texte: "parcourt les lieux d'un regard qui évalue" },
    { texte: "porte un linge parfumé à son nez", porte: "perfume" },
  ],
};

/** À la taverne ou à l'auberge, pour qui n'y travaille pas. */
export const GESTES_ATTABLES: readonly Geste[] = [
  { texte: "boit à petites gorgées", tient: "Gobelet" },
  { texte: "tend les mains vers la chaleur" },
  { texte: "trace des ronds humides sur le bois" },
  { texte: "écoute la conversation d'à côté" },
  { texte: "mange sans lever les yeux", tient: "Écuelle", heures: [11, 22] },
  { texte: "tape du pied sur un air que personne ne joue" },
];

/** Pour tout le monde, quand rien d'autre ne s'impose. */
export const GESTES_COMMUNS: readonly Geste[] = [
  { texte: "croise les bras" },
  { texte: "change de place sans bruit" },
  { texte: "jette un coup d'œil vers le personnage" },
  { texte: "se frotte la nuque" },
  { texte: "suit la scène de loin" },
  { texte: "remet un vêtement d'aplomb" },
  { texte: "s'étire" },
  { texte: "soupire" },
];

/** L'air qu'on a, au masculin parce qu'il s'accorde avec « l'air ». Du ressenti, ou de la façade quand il y en a une. */
export const AIRS_PAR_AXE: Readonly<Record<RelationshipAxisKey, { plus: readonly string[]; moins: readonly string[] }>> = {
  trust_distrust: { plus: ["confiant", "détendu"], moins: ["méfiant", "soupçonneux"] },
  friendship_hostility: { plus: ["amical", "chaleureux"], moins: ["hostile", "renfrogné"] },
  respect_contempt: { plus: ["respectueux", "attentif"], moins: ["dédaigneux", "hautain"] },
  attraction_repulsion: { plus: ["troublé", "charmé"], moins: ["dégoûté", "distant"] },
  debt_independence: { plus: ["reconnaissant", "redevable"], moins: ["rancunier", "contrarié"] },
  fear_assurance: { plus: ["craintif", "nerveux"], moins: ["assuré", "sûr de soi"] },
  interest_indifference: { plus: ["curieux", "intéressé"], moins: ["distrait", "indifférent"] },
};

export const AIRS_PAR_POLE: Readonly<Record<PersonalityPoleKey, { plus: readonly string[]; moins: readonly string[] }>> = {
  curiosity_caution: { plus: ["curieux", "éveillé"], moins: ["prudent", "sur la réserve"] },
  altruism_selfishness: { plus: ["prévenant", "bienveillant"], moins: ["calculateur", "impatient"] },
  empathy_hardness: { plus: ["doux", "attentif"], moins: ["dur", "froid"] },
  impulse_prudence: { plus: ["agité", "impatient"], moins: ["posé", "réfléchi"] },
  extraversion_reserve: { plus: ["enjoué", "jovial"], moins: ["effacé", "absorbé"] },
  authority_independence: { plus: ["autoritaire", "sévère"], moins: ["frondeur", "insouciant"] },
  frankness_concealment: { plus: ["franc", "ouvert"], moins: ["impénétrable", "lointain"] },
};

/** Les airs de tous les jours, et ceux de la nuit. */
export const AIRS_DU_JOUR: readonly string[] = ["calme", "songeur", "soucieux", "affairé", "tranquille", "ennuyé", "satisfait", "pensif"];
export const AIRS_DE_LA_NUIT: readonly string[] = ["fatigué", "ensommeillé", "songeur", "maussade", "tranquille"];
/** Une façade sans relief : rien ne se lit. */
export const AIR_NEUTRE = "calme";

export interface FaconDeParler {
  register: string;
  tics: readonly string[];
  /** V4-309 : sa façon de prononcer. Se tire à part, jamais écrite dans les listes ci-dessous. */
  voice?: FaconDePrononcer | null;
}

/** Une façon de parler se tire une fois, puis reste sur la fiche. D'après le métier, sinon parmi les communes. */
export const PARLERS_PAR_ARCHETYPE: Readonly<Record<string, readonly FaconDeParler[]>> = {
  personnel_de_lieu: [
    { register: "familier et rapide, un œil ailleurs", tics: ["voilà, voilà"] },
    { register: "chaleureux, en appelant tout le monde « mon chou »", tics: [] },
    { register: "sec, en comptant ses mots", tics: ["et avec ça ?"] },
  ],
  artisan: [
    { register: "posé, avec des images de son métier", tics: [] },
    { register: "bourru, par phrases courtes", tics: ["c'est du solide"] },
  ],
  journalier: [
    { register: "simple et direct, en avalant la fin des mots", tics: ["ma foi"] },
    { register: "lent, en cherchant ses mots", tics: [] },
  ],
  marchand_etabli: [
    { register: "poli jusqu'à l'excès, en revenant toujours au prix", tics: ["entre nous"] },
    { register: "précis, avec des chiffres partout", tics: [] },
  ],
  garde: [
    { register: "bref, sur le ton d'un ordre", tics: ["circulez"] },
    { register: "las, par formules toutes faites", tics: ["c'est le règlement"] },
  ],
  pretre: [
    { register: "doux et lent, avec des citations pieuses", tics: ["les dieux le savent"] },
    { register: "solennel, sans jamais hausser la voix", tics: [] },
  ],
  pilier_de_bar: [{ register: "pâteux et familier, par digressions", tics: ["je te jure"] }],
  joueur: [{ register: "enjôleur et vif, en jouant sur les mots", tics: ["on parie ?"] }],
  enfant: [{ register: "tout à trac, une question après l'autre", tics: ["et pourquoi ?"] }],
  vieillard: [{ register: "chevrotant, avec des détours par le passé", tics: ["de mon temps"] }],
  voyageur: [{ register: "simple, avec des mots pris en route", tics: [] }],
  marchand_ambulant: [{ register: "volubile, comme à la foire", tics: ["une affaire !"] }],
  messager: [{ register: "essoufflé, en allant droit au fait", tics: [] }],
  pelerin: [{ register: "humble et chantant", tics: ["si le chemin le veut"] }],
  saltimbanque: [{ register: "sonore et imagé, en prenant la salle à témoin", tics: ["approchez !"] }],
  mercenaire: [{ register: "franc et marchandeur, comme on discute un prix", tics: ["ça a un prix"] }],
  refugie: [{ register: "las, à phrases courtes", tics: ["chez nous"] }],
  malfrat: [{ register: "à voix basse, du bout des lèvres", tics: ["on se comprend"] }],
  noble: [{ register: "recherché et distant, sans une hésitation", tics: ["naturellement"] }],
};
export const PARLERS_COMMUNS: readonly FaconDeParler[] = [
  { register: "posé, à voix égale", tics: [] },
  { register: "vif, en coupant la parole", tics: [] },
  { register: "hésitant, avec des silences", tics: ["enfin…"] },
  { register: "direct, sans détour", tics: [] },
  { register: "à voix basse, avec un sourire en coin", tics: [] },
  { register: "un peu trop fort", tics: ["hein ?"] },
];

/** Une tentative à l'issue incertaine : le dé dit si elle réussit. `surLePersonnage` : ce qu'il en apprend reste secret. */
export interface Tentative {
  action: NpcCheckAction;
  tier: CheckTier;
  /** Après « tente de ». Inutile quand la tentative vise le personnage. */
  tente?: string;
  surLePersonnage?: true;
}

const JAUGER: Tentative = { action: "jauger", tier: "moyen", surLePersonnage: true };
const REPERER: Tentative = { action: "reperer", tier: "moyen", surLePersonnage: true };

/** Ce que tente qui se défie du personnage, ou lui en veut. */
export const TENTATIVE_MEFIANTE = JAUGER;

export const TENTATIVES_PAR_ARCHETYPE: Readonly<Record<string, readonly Tentative[]>> = {
  personnel_de_lieu: [
    { action: "soulever", tier: "facile", tente: "soulever sans aide une charge trop lourde" },
    { action: "garder_equilibre", tier: "facile", tente: "tout porter en un seul voyage" },
  ],
  artisan: [{ action: "soulever", tier: "moyen", tente: "déplacer une pièce lourde sans aide" }],
  journalier: [{ action: "soulever", tier: "moyen", tente: "soulever un fardeau trop lourd" }],
  marchand_etabli: [JAUGER],
  garde: [REPERER, JAUGER],
  pretre: [{ action: "calmer_animal", tier: "facile", tente: "calmer une bête qui s'agite au-dehors" }, { action: "se_souvenir", tier: "moyen", tente: "se rappeler les mots exacts d'un vieux texte" }],
  pilier_de_bar: [{ action: "garder_equilibre", tier: "facile", tente: "se lever sans tituber" }],
  joueur: [{ action: "escamoter", tier: "moyen", tente: "réussir un tour de passe-passe" }, JAUGER],
  enfant: [{ action: "se_cacher", tier: "facile", tente: "se cacher pour écouter" }, { action: "sauter", tier: "facile", tente: "sauter d'un appui à l'autre" }],
  vieillard: [{ action: "se_souvenir", tier: "facile", tente: "retrouver à qui ce visage lui fait penser" }],
  voyageur: [{ action: "se_souvenir", tier: "facile", tente: "se rappeler le chemin de sa prochaine étape" }],
  marchand_ambulant: [JAUGER],
  messager: [{ action: "se_souvenir", tier: "facile", tente: "retrouver le nom de son destinataire" }],
  pelerin: [{ action: "se_souvenir", tier: "facile", tente: "retrouver les mots d'une vieille prière" }],
  saltimbanque: [{ action: "garder_equilibre", tier: "moyen", tente: "réussir une figure devant tout le monde" }],
  mercenaire: [JAUGER],
  refugie: [{ action: "se_souvenir", tier: "facile", tente: "se rappeler ce qui est resté là-bas" }],
  malfrat: [JAUGER, REPERER],
  noble: [{ action: "intimider", tier: "facile", tente: "imposer le silence d'un regard" }],
};

/** Ce que son but lui fait tenter, quand il touche au personnage. */
export const TENTATIVES_PAR_MOTIF: Readonly<Partial<Record<Motive, Tentative>>> = {
  revenge: JAUGER,
  conquest: JAUGER,
  wealth: REPERER,
  protection: REPERER,
  knowledge: REPERER,
};

/** « J'appelle un garde » : les verbes qui font venir quelqu'un, et qui peut venir. */
export const APPEL_FR = {
  verbes: ["j'appelle", "j'interpelle", "je hèle", "je fais venir", "je fais appeler", "je fais chercher", "j'envoie chercher", "je cherche", "on appelle", "nous appelons", "je crie pour qu'on m'envoie", "je demande après"],
  /** Seuls, ils appellent. */
  cris: ["à l'aide", "au secours", "y a quelqu'un", "y a-t-il quelqu'un", "il y a quelqu'un", "quelqu'un m'entend", "quelqu'un peut m'aider"],
  personnes: [
    "quelqu'un", "garde", "gardes", "soldat", "soldate", "serveur", "serveuse", "passant", "passante", "habitant", "habitante", "voisin", "voisine", "client", "cliente",
    "médecin", "guérisseur", "guérisseuse", "prêtre", "prêtresse", "marchand", "marchande", "messager", "messagère", "coursier", "coursière", "aubergiste", "tavernier", "tavernière",
    "enfant", "gamin", "gamine", "domestique", "valet", "servante", "guide", "porteur", "porteuse", "artisan", "artisane", "forgeron", "forgeronne", "palefrenier", "palefrenière",
  ],
} as const;
