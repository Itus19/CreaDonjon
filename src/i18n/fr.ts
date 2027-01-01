// Libelles francais destines a l'interface. Les identifiants techniques
// (colonnes, cles, types) restent en anglais snake_case (CLAUDE.md, regle
// absolue 11).
//
// V1-A1b : les libelles bilingues (coquille, types d'entree de regles)
// vivent desormais dans messages/fr.json et messages/en.json (next-intl).
// Ce fichier ne porte plus que ce qui n'a pas encore ete migre —
// RELATION_LABELS_FR reste francais uniquement pour l'instant, suivi a
// part (pas dans le perimetre de ce ticket).
//
// --- Ecriture inclusive (V1-C4, specs/arbitrage-modifications.md §3.9) ---
//
// Regle de redaction pour tout texte d'interface ecrit ici ou dans
// messages/fr.json, par ordre de preference :
//
//   1. Forme epicene — reformuler pour ne pas genrer du tout.
//      "l'equipe de jeu" plutot que "les joueur·se·s"
//      "qui possede ce personnage" plutot que "le·la proprietaire"
//   2. Si l'epicene est impossible, doublet complet.
//      "celles et ceux" plutot qu'un raccourci abrege.
//   3. Le point median est exclu, meme en dernier recours : les lecteurs
//      d'ecran le lisent de facon erratique, et c'est une vraie difficulte
//      pour les personnes dyslexiques. Raison technique d'accessibilite,
//      pas de posture — l'epicene est inclusif ET accessible, le point
//      median ne l'est qu'en apparence.
//
// Ceci concerne le texte d'interface (boutons, titres, messages). Le genre
// et les pronoms d'un PERSONNAGE sont une donnee du bloc `character`
// (`gender`/`pronouns`, src/core/schemas/blocks/character.ts), pas un
// choix de redaction — un texte genere qui met "il" sur un personnage
// `elle` est un bug de prompt IA, pas une fatalite (meme doc §3.9).

import { ABILITY_LABELS, type ModifierOp, type Skill } from "@/src/core/rules/sheet";
import { modifierTargetOption, type ModifierTargetCategory } from "@/src/core/rules/modifierTargets";
import { langueDesRegles, SRD_LANGUAGES, type LanguageKey } from "@/src/core/rules/languesDesRegles";
import type { IntentVerb } from "@/src/core/rules/intent";
import { splitCp } from "@/src/core/rules/currency";
import type { TradeVerb } from "@/src/core/rules/tradeIntent";
import type { PersonalityPoleKey, RelationshipAxisKey, WorldviewPoleKey } from "@/src/core/psyche/keys";
import type { PoleEnds } from "@/src/core/psyche/poles";

/**
 * V3.2-84 — cacher sur soi : couvrir un signe (« je rabats ma capuche sur ma
 * cicatrice »), mettre quelque chose qui couvre (« je mets un bandage sur mon
 * tatouage »), glisser un objet (« je glisse la dague dans ma botte »). Le
 * moteur ne cache rien sans un mot qui dit qu'on cache (`gesteDeDissimulation`).
 * « mets » ou « glisse » seuls restent libres : « je glisse sur la glace ».
 */
const VERBES_COUVRIR_FR = ["couvre", "couvrir", "recouvre", "recouvrir", "camoufle", "camoufler", "planque", "planquer", "enfouis", "enfouir", "rabats", "rabattre"];
const CACHES_FR = ["bandage", "bandeau", "pansement", "foulard", "echarpe", "capuche", "voile", "masque", "gant", "gants"];
const METTRE_UN_CACHE_FR = ["mets", "met", "mettre", "noue", "nouer", "enroule", "enrouler", "enfile", "enfiler"].flatMap((verbe) =>
  ["un", "une", "mon", "ma", "mes", "le", "la", "les"].flatMap((article) => CACHES_FR.map((cache) => `${verbe} ${article} ${cache}`))
);
const GLISSER_UN_OBJET_FR = ["glisse", "glisser"].flatMap((verbe) => ["le", "la", "les", "l", "mon", "ma", "mes", "un", "une"].map((article) => `${verbe} ${article}`));

/** V4-23 — Prendre à quelqu'un sans qu'il le voie. */
const VERBES_DU_VOL_FR = [
  ...["derobe", "derober", "chaparde", "chaparder", "chipe", "chiper", "fais les poches", "faire les poches", "lui vole", "lui voler"],
  ...["vole", "voler"].flatMap((v) => ["la", "le", "les", "sa", "son", "ses", "une", "un", "des"].map((d) => `${v} ${d}`)),
];

/**
 * V3-B1 — Les verbes que la barre d'intention reconnait.
 *
 * C'est du francais, donc c'est ici : le noyau (`src/core/rules/intent.ts`)
 * ne connait que des termes qu'on lui passe. Aucune conjugaison n'est
 * devinee, aucune racine n'est coupee — chaque forme acceptee est ECRITE.
 * Un lexique ferme se relit, se corrige, et ne surprend jamais.
 *
 * **La liste est courte volontairement, et c'est une decision.** Une
 * intention non reconnue tombe en « action libre », ce que le ticket
 * prevoit comme une sortie explicite ; un verbe trop large, lui, ferait
 * lancer un de a contretemps — bien plus desagreable que de ne pas
 * comprendre. Trois familles de verbes sont donc ABSENTES, chacune pour une
 * raison precise :
 *
 * - « lancer » : un javelot ou un sort, on ne peut pas trancher. Or l'un
 *   est une attaque d'arme et l'autre n'est pas encore resolu du tout.
 * - « regarder », « voir », « chercher » : trop courants dans une phrase
 *   ordinaire. Leur donner Perception ferait d'« il regarde la porte » un
 *   jet.
 * - les competences de savoir (Arcanes, Histoire, Nature, Religion) : elles
 *   se disent « je me souviens », « je reconnais » — des tournures dont
 *   aucun mot ne designe la competence a lui seul.
 *
 * Elles s'ajouteront sur des cas reellement rencontres en jouant, jamais
 * par anticipation.
 */
const JOUER_D_UN_INSTRUMENT_FR = ["du luth", "de la flute", "du violon", "de la harpe", "de la lyre", "du tambour", "de la vielle", "de la musique", "un air", "un morceau"].flatMap((i) => [`joue ${i}`, `jouer ${i}`]);
/** V4-25 : enfoncer un obstacle, jamais « défonce » seul, qui peut viser quelqu'un. */
const ENFONCER_FR = ["la porte", "la grille", "le coffre", "la fenetre", "la barricade"].flatMap((quoi) => [`defonce ${quoi}`, `defoncer ${quoi}`, `enfonce ${quoi}`, `enfoncer ${quoi}`]);

export const INTENT_VERBS_FR: IntentVerb[] = [
  // Attaque d'arme : la famille seulement. Laquelle des armes equipees
  // reste au catalogue, donc a la fiche, donc au joueur.
  {
    kind: "weapon_attack",
    terms: [
      "attaque",
      "attaquer",
      "attaques",
      "frappe",
      "frapper",
      "frappes",
      "cogne",
      "cogner",
      "tape",
      "taper",
      "tranche",
      "trancher",
      "transperce",
      "transpercer",
      "poignarde",
      "poignarder",
      // V4-189 : l'arme improvisée et le coup qui assomme (« je lui fracasse une chaise », « je l'assomme »).
      "fracasse",
      "fracasser",
      "assene",
      "assener",
      "assomme",
      "assommer",
      "decoche",
      "decocher",
      "tire",
      "tirer",
    ],
  },
  // V4-359 : on tire aussi un levier, une chaîne ou une porte, et ce n'est pas un tir.
  { kind: "weapon_attack", neutral: true, terms: ["tire", "tirer"].flatMap((v) => ["le levier", "les leviers", "un levier", "chaque levier", "sur le levier", "sur les leviers", "la chaine", "sur la chaine", "la porte", "sur la porte", "le verrou", "la manette", "la corde", "sur la corde"].map((o) => `${v} ${o}`)) },
  { kind: "skill_check", actionId: "investigation", terms: ["fouille", "fouiller", "inspecte", "inspecter", "examine", "examiner"] },
  { kind: "skill_check", actionId: "perception", terms: ["guette", "guetter", "scrute", "scruter", "ecoute", "ecouter", "tends l'oreille", "tendre l'oreille"] },
  // V3.2-46 (retour de jeu, Mabelle) : « j'essaie de déterminer si elle semble
  // apte à se défendre » cherche des indices sur quelqu'un, c'est de la Perception.
  {
    kind: "skill_check",
    actionId: "perception",
    terms: ["determine", "determiner", "evalue", "evaluer", "observe", "observer", "toise", "toiser", "detaille", "detailler"],
  },
  { kind: "skill_check", actionId: "athletics", terms: ["escalade", "escalader", "grimpe", "grimper", "saute", "sauter", "nage", "nager", ...ENFONCER_FR] },
  { kind: "skill_check", actionId: "acrobatics", terms: ["esquive", "esquiver", "roule", "rouler", "marche en equilibre", "marcher en equilibre"] },
  { kind: "skill_check", actionId: "persuasion", terms: ["persuade", "persuader", "convaincs", "convaincre", "negocie", "negocier"] },
  { kind: "skill_check", actionId: "intimidation", terms: ["intimide", "intimider", "menace", "menacer"] },
  { kind: "skill_check", actionId: "deception", terms: ["mens", "mentir", "bluffe", "bluffer", "dupe", "duper", "escroque", "escroquer", "arnaque", "arnaquer", "fais croire", "faire croire"] },
  { kind: "skill_check", actionId: "stealth", terms: ["cache", "cacher", "faufile", "faufiler", ...VERBES_COUVRIR_FR, ...METTRE_UN_CACHE_FR] },
  // V4-23 : un vol se joue aussi au jet, sinon le moteur ne saurait pas s'il s'est vu. « vole » seul reste au vol des oiseaux.
  { kind: "skill_check", actionId: "sleight_of_hand", terms: [...VERBES_DU_VOL_FR, "crochete", "crocheter", "subtilise", "subtiliser", "escamote", "escamoter", "dissimule", "dissimuler", ...GLISSER_UN_OBJET_FR] },
  { kind: "skill_check", actionId: "medicine", terms: ["soigne", "soigner", "stabilise", "stabiliser"] },
  { kind: "skill_check", actionId: "survival", terms: ["piste", "pister", "traque", "traquer", "cherche des traces", "chercher des traces", "suis les traces", "suivre les traces"] },
  { kind: "skill_check", actionId: "insight", terms: ["jauge", "jauger", "sonde", "sonder", "devine s'il", "devine si", "deviner s'il", "deviner si", "s'il me ment", "si elle me ment", "s'il ment", "si elle ment"] },
  { kind: "skill_check", actionId: "animal_handling", terms: ["amadoue", "amadouer", "dresse", "dresser"] },
  { kind: "skill_check", actionId: "performance", terms: ["chante", "chanter", "danse", "danser", ...JOUER_D_UN_INSTRUMENT_FR] },
];

/**
 * V3.2-96 — les verbes d'incantation. Seuls, ils ne lancent rien : il faut
 * aussi le nom d'un sort que le personnage peut lancer (`readSpell`,
 * intent.ts). Normalisés comme `INTENT_VERBS_FR` (sans accents).
 */
export const SPELL_CAST_VERBS_FR: string[] = [
  "lance",
  "lancer",
  "lances",
  "jette",
  "jeter",
  "jettes",
  "incante",
  "incanter",
  "invoque",
  "invoquer",
  "canalise",
  "canaliser",
];

/**
 * V3.2-96 — les formes qui désignent un sort en toutes lettres, où qu'elles
 * soient dans la phrase : « avec Soins », « le sort Soins », « grâce à
 * Lumière ». L'élision suit la première lettre, l'apostrophe courbe d'un
 * téléphone vaut l'apostrophe droite (même règle que les jets explicites).
 */
export function spellExplicitTermsFr(name: string): string[] {
  const elision = /^[aeiouyhâàéèêëîïôöûüœ]/i.test(name);
  const de = elision ? [`sort d'${name}`, `sort d’${name}`] : [`sort de ${name}`];
  return [`avec ${name}`, `grâce à ${name}`, `sort ${name}`, ...de];
}

/**
 * V3.2-46 — ce qui ouvre une hypothèse : un verbe qui suit, dans la même
 * proposition, n'est pas un geste (« si je venais à l'attaquer »). « si j »
 * couvre « si j'attaque » : l'apostrophe sépare les mots.
 */
export const INTENT_HYPOTHETICAL_MARKERS_FR: string[] = ["si je", "si j", "si on", "si nous", "au cas ou", "et si", "imaginons", "suppose", "supposons"];

/**
 * V3.2-10 (ADR 0110) — les verbes d'un échange, même lexique fermé que
 * `INTENT_VERBS_FR`. Un verbe ne suffit jamais : il faut aussi une offre de
 * la carte (achat) ou un objet du sac (vente, don), ce qui permet d'y mettre
 * « prendre » sans que « je prends la porte » devienne un achat.
 *
 * « échanger » et « troquer » sont absents : un troc objet contre objet
 * demande les objets du PNJ, qu'aucun catalogue ne porte encore.
 */
/**
 * V3.2-125 — ce qui dit un déplacement dans la pièce (« je m'approche du
 * comptoir », « je rejoins Garin ») : `readApproach` cherche ensuite un repère
 * du plan ou un présent après le verbe.
 */
/**
 * V3.2-126 — Les mots qui font fouiller toute la pièce plutôt qu'« ici »
 * (environ 3 m autour du personnage). Le nom de la pièce courante s'y ajoute.
 */
/** V3.2-127 — Les abris du mobilier, comme le récit les dit. */
export const COVER_LABEL_FR = { none: "sans abri", half: "abri demi", three_quarters: "abri aux trois quarts", total: "abri total" } as const;

export const SEARCH_ROOM_WORDS_FR: string[] = [
  "toute la piece",
  "la piece",
  "la salle",
  "partout",
  "les lieux",
  "tout le lieu",
  "de fond en comble",
  "la rue",
  "la ruelle",
  "la place",
  "la cour",
  "le quai",
  "la chambre",
  "la cave",
  "la cuisine",
  "la boutique",
  "l'atelier",
  "la forge",
  "l'entrepot",
  "l'ecurie",
  "la nef",
  "la maison",
];

export const APPROACH_VERBS_FR: string[] = [
  "je m'approche",
  "je m approche",
  "je vais",
  "je me dirige",
  "je rejoins",
  "je m'avance",
  "je m'installe",
  "je m'assois",
  "je m'assieds",
  "je me poste",
  "je traverse la salle",
  "je me rends",
];

/**
 * V4-91 — les allures que la phrase dit en combat (« je grimpe vers la
 * galerie », « je saute par-dessus la table ») : lexique fermé, lu sans modèle
 * (`allureDuTexte`). Elles déplacent comme « je m'approche », à leur coût.
 */
export const MOVEMENT_MODE_VERBS_FR: Readonly<Record<"escalade" | "nage" | "vol" | "saut", readonly string[]>> = {
  escalade: ["je grimpe", "j'escalade", "j escalade", "je me hisse", "je monte sur", "je grimpe sur"],
  nage: ["je nage", "je plonge et nage", "je traverse a la nage"],
  vol: ["je vole", "je m'envole", "je m envole", "je survole"],
  saut: ["je saute", "je bondis", "je m'elance", "je m elance", "je prends mon elan"],
};

/** V4-182 — « je me pose » : une créature en vol revient au sol (`etatDeVolApres`). */
export const LANDING_WORDS_FR: readonly string[] = ["j'atterris", "j atterris", "je me pose", "je redescends", "je descends au sol", "je reprends pied"];

/** V4-91 — « par-dessus la table » : le saut franchit le meuble nommé au lieu de le contourner. */
export const JUMP_OVER_WORDS_FR: readonly string[] = ["par-dessus", "par dessus", "au-dessus", "au dessus"];

/** V4-91 — « je prends mon élan » : le saut se fait avec élan (3 m courus d'abord). */
export const RUN_UP_WORDS_FR: readonly string[] = ["elan", "course d'elan"];

/** V4-132 (règles 2014) — « j'avance prudemment » : le pas à la moitié de sa Vitesse (coût double, pas de jet dans les chausse-trappes ni les billes). Lu sur le texte normalisé. */
export const CAUTIOUS_MOVE_WORDS_FR: readonly string[] = ["prudemment", "avec precaution", "avec prudence", "lentement", "a pas comptes", "a pas lents", "a mi-vitesse", "a la moitie de ma vitesse"];

/**
 * V4-91 — les mots d'un lieu (son nom, celui de la pièce) dont le sol est un
 * terrain difficile (SRD : « gravats, taillis, escaliers raides, neige, boue »).
 */
export const DIFFICULT_GROUND_WORDS_FR: readonly string[] = [
  "marais", "marecage", "marecages", "tourbiere", "fondriere", "bourbier", "boue", "vase",
  "eboulis", "gravats", "ruines", "decombres", "caillasse", "pierrier",
  "broussailles", "taillis", "fourre", "fourres", "ronces", "roncier", "hallier", "maquis",
  "neige", "congeres", "glacier", "dunes", "sables mouvants", "escalier raide",
];

/**
 * V4-65 — les mots du recul en combat (`estRetraite`) : le personnage quitte le
 * contact. Sans plan, les présents au contact passent à « proche » ; ceux dont
 * il quitte l'allonge sans s'être désengagé lui portent une attaque d'opportunité.
 */
export const RETREAT_VERBS_FR: string[] = [
  "je recule",
  "je m'eloigne",
  "je m eloigne",
  "je m'ecarte",
  "je bats en retraite",
  "je romps le contact",
  "je prends mes distances",
  "je prends de la distance",
  "je me replie",
  "je decroche",
];

/**
 * V4-66 — les tournures des quatre actions communes, reconnues sans modèle en
 * combat (`lireActionCommune`, ADR 0145). Hors combat, « j'esquive » reste un
 * test d'Acrobaties (`INTENT_VERBS_FR`). Normalisées sans accents.
 */
export const ACTIONS_COMMUNES_FR = {
  dodge: ["j'esquive", "j esquive", "je prends l'action esquiver", "je me mets sur la defensive", "je reste sur la defensive", "je me tiens sur la defensive"],
  disengage: ["je me desengage", "je prends l'action se desengager", "je me degage prudemment"],
  dash: ["je fonce", "je prends l'action foncer", "je cours", "je me precipite", "je sprinte"],
  help: ["j'aide", "j aide", "je prends l'action aider", "je viens en aide a", "je prete main forte a"],
} as const;

/**
 * V4-188 — le combat monté du solo, lu sans modèle (`lireGesteDeSelle`) :
 * monter, descendre, et les ordres à une monture contrôlée (Foncer, Se
 * désengager, Esquiver) ; `autre` : un ordre qu'une monture contrôlée ne
 * peut pas suivre (attaquer, ruer, mordre).
 */
export const GESTES_DE_SELLE_FR = {
  monter: [
    "je monte en selle", "je me mets en selle", "je saute en selle", "je remonte en selle", "j'enfourche", "j enfourche",
    "je monte sur mon cheval", "je monte sur le cheval", "je monte sur ma monture", "je monte sur la monture", "je monte a cheval",
    "je saute sur mon cheval", "je saute sur le cheval", "je saute sur ma monture", "je grimpe sur mon cheval", "je grimpe sur ma monture",
    "je monte sur mon poney", "je monte sur ma mule", "je monte sur mon destrier", "je monte sur le", "je monte sur la",
  ],
  descendre: [
    "je descends de cheval", "je descends de selle", "je descends de ma monture", "je descends de mon cheval", "je descends de la monture",
    "je mets pied a terre", "je saute a terre", "je saute de ma selle", "je saute de mon cheval", "je quitte la selle", "je quitte ma selle",
  ],
  dash: [
    "mon cheval fonce", "ma monture fonce", "mon destrier fonce", "mon poney fonce", "ma mule fonce", "je lance mon cheval", "je lance ma monture",
    "je fais galoper", "je pique des deux", "j'eperonne", "j eperonne", "mon cheval galope", "ma monture galope", "au galop",
  ],
  disengage: ["mon cheval se desengage", "ma monture se desengage", "mon destrier se desengage", "je degage mon cheval", "je degage ma monture"],
  dodge: ["mon cheval esquive", "ma monture esquive", "mon destrier esquive", "je fais esquiver mon cheval", "je fais esquiver ma monture"],
  autre: [
    "mon cheval attaque", "ma monture attaque", "mon destrier attaque", "mon cheval rue", "ma monture rue", "mon destrier rue",
    "mon cheval mord", "ma monture mord", "mon cheval piétine", "mon cheval pietine", "ma monture pietine",
  ],
} as const;

/** V4-187 — allumer, éteindre une lumière du sac, baisser le capuchon d'une lanterne, lus sans modèle en solo (`lireGesteDeLumiere`). */
export const GESTES_DE_LUMIERE_FR = {
  allumer: ["j'allume", "j allume", "je rallume", "je mets le feu a ma", "je fais bruler"],
  eteindre: ["j'eteins", "j eteins", "je souffle", "je mouche", "j'etouffe", "j etouffe"],
  capuchon: ["je baisse le capuchon", "je releve le capuchon", "je rabats le capuchon", "je remonte le capuchon"],
} as const;

/** V4-187 — les mots qui nomment chaque lumière du sac, par clé de règle (la plus précise d'abord). */
export const MOTS_DES_LUMIERES_FR: Readonly<Record<string, readonly string[]>> = {
  "lantern-bullseye": ["lanterne sourde"],
  "lantern-hooded": ["lanterne a capuchon", "lanterne", "capuchon"],
  torch: ["torche", "flambeau"],
  candle: ["bougie", "chandelle"],
  lamp: ["lampe"],
};

/** V4-187 (esquisse A) — « je tourne ma lanterne vers… » (lanterne sourde), lu sans modèle en solo. Normalisées sans accents. */
export const TOURNER_LA_LANTERNE_FR = {
  tourner: [
    "je tourne ma lanterne", "je tourne la lanterne", "je braque ma lanterne", "je braque la lanterne", "je pointe ma lanterne", "je pointe la lanterne",
    "j'oriente ma lanterne", "j oriente ma lanterne", "j'oriente la lanterne", "j oriente la lanterne", "je dirige ma lanterne", "je dirige la lanterne",
    "j'eclaire vers", "j eclaire vers", "je braque le faisceau", "je tourne le faisceau",
  ],
} as const;

/** V4-187 — les directions du plan en mots (0 = l'est, +y vers le sud), la plus précise d'abord. */
export const DIRECTIONS_DU_PLAN_FR: readonly (readonly [string, number])[] = [
  ["nord-est", -45], ["nord est", -45], ["nord-ouest", -135], ["nord ouest", -135], ["sud-est", 45], ["sud est", 45], ["sud-ouest", 135], ["sud ouest", 135],
  ["nord", -90], ["sud", 90], ["est", 0], ["ouest", 180], ["derriere moi", NaN], ["derriere", NaN],
];

/** V4-187 — « je tourne le vent » (Bourrasque), lu sans modèle en solo (`lireTournerLeVent`). Normalisées sans accents. */
export const TOURNER_LE_VENT_FR = {
  tourner: [
    "je tourne le vent", "je tourne la bourrasque", "je dirige le vent", "je dirige la bourrasque", "je redirige le vent", "je redirige la bourrasque",
    "j'oriente le vent", "j oriente le vent", "j'oriente la bourrasque", "j oriente la bourrasque", "je fais tourner le vent", "je fais tourner la bourrasque",
    "je fais souffler le vent", "je fais souffler la bourrasque",
  ],
} as const;

/**
 * V4-90 — L'interaction gratuite avec un objet, reconnue sans modèle en
 * combat (`interactionSolo.ts`) : une par tour sans rien payer, la suivante
 * prend l'action. Normalisées sans accents.
 */
export const INTERACTIONS_FR = [
  "je degaine", "je rengaine", "je sors mon", "je sors ma", "je sors mes", "je range mon", "je range ma", "je tire mon epee", "je tire ma dague",
  "j'ouvre la porte", "j ouvre la porte", "je ferme la porte", "j'ouvre le coffre", "je ferme le coffre", "j'ouvre la fenetre",
  "je ramasse", "je lache", "je laisse tomber", "je change d'arme", "j'enfile mon bouclier", "j'allume ma torche", "j'eteins ma torche",
] as const;

/** V4-184 — secouer un allié endormi (Souffle de sommeil), par la phrase, en combat solo. */
export const REVEILLER_FR = [
  "je secoue", "je reveille", "je gifle", "je tente de reveiller", "j'essaie de reveiller", "j essaie de reveiller", "je tache de reveiller",
] as const;

/**
 * V4-90 — Ce qu'une phrase d'Influence demande à la créature, en liste fermée
 * (`lireDemande`, `influence.ts`) : le moteur la croise avec l'attitude, le
 * but de combat et le moral. Normalisées sans accents ; la plus tôt dans la
 * phrase l'emporte. Rien de reconnu : la créature hésite.
 */
export const DEMANDES_FR = {
  renseigner: ["me dire", "nous dire", "de dire", "me renseigner", "nous renseigner", "me reveler", "nous reveler", "m'indiquer", "nous indiquer", "m'expliquer", "me raconter", "ce qu'il sait", "ce qu'elle sait", "ou se trouve", "ou est"],
  laisser_passer: ["laisser passer", "me laisser entrer", "nous laisser entrer", "me laisser sortir", "nous laisser sortir", "ouvrir la porte", "ouvrir le passage", "fermer les yeux"],
  service: ["m'aider", "nous aider", "m'accompagner", "nous accompagner", "me guider", "nous guider", "me suivre", "nous suivre", "me rendre un service", "travailler pour moi", "se battre pour moi", "nous proteger", "me proteger"],
  don: ["me donner", "nous donner", "me preter", "nous preter", "me ceder", "me vendre moins cher", "baisser le prix", "baisser son prix", "un rabais", "une remise", "me faire credit"],
  cesser: ["cesser le combat", "arreter le combat", "arreter de se battre", "arrete de te battre", "baisser les armes", "baisse ton arme", "baissez vos armes", "pose ton arme", "posez vos armes", "faire la paix", "une treve"],
  fuir: ["fuir", "fuyez", "fuis", "partir", "pars", "partez", "decamper", "decampe", "va-t'en", "allez-vous-en", "s'en aller"],
  se_rendre: ["se rendre", "rends-toi", "rendez-vous", "te rendre", "vous rendre", "capituler", "capitule", "rendre les armes"],
  trahir: ["trahir", "trahis", "livrer son maitre", "livrer ses complices", "denoncer", "se retourner contre", "changer de camp"],
} as const;

/**
 * V4-67 — Se tenir prêt, reconnu sans modèle en combat (`lireSeTenirPret`) :
 * la tournure d'entrée, puis l'action préparée et son déclencheur, en liste
 * fermée (règle 8). Normalisées sans accents.
 */
export const SE_TENIR_PRET_FR = {
  entree: [
    "je me tiens pret", "je me tiens prete", "je reste pret", "je reste prete", "je suis pret a", "je suis prete a",
    "je me prepare a", "je prends l'action se tenir pret", "je me tiens a l'affut", "je guette", "j'attends que", "j'attends qu'",
  ],
  declencheurs: {
    approche: ["entre", "entrent", "approche", "s'approche", "s approche", "arrive", "avance", "s'avance", "vient a moi", "a portee", "au contact", "a mon contact", "passe a ma portee"],
    attaque: ["attaque", "attaquent", "m'attaque", "frappe", "tire", "lance une attaque", "leve son arme"],
    sort: ["lance un sort", "jette un sort", "lance un sortilege", "incante", "commence a incanter", "lance une incantation", "fait de la magie"],
    sortie: ["sort", "s'enfuit", "fuit", "prend la fuite", "s'echappe", "quitte la piece", "franchit la porte", "franchit une porte", "passe la porte", "s'en va", "part", "recule", "tente de fuir"],
  },
  actions: {
    attaque: ["frapper", "attaquer", "tirer", "decocher", "cogner", "taper", "trancher", "riposter", "abattre mon arme"],
    recul: ["reculer", "fuir", "m'eloigner", "m eloigner", "me replier", "battre en retraite", "m'ecarter", "decrocher", "prendre la fuite", "rompre le contact"],
    sort: ["lancer", "jeter", "incanter"],
  },
} as const;

/**
 * V4-68 — les tournures de la lutte en combat (`lireGesteDeLutte`, ADR 0145) :
 * empoigner, pousser, jeter à terre, s'échapper, se relever, lâcher prise.
 * Normalisées sans accents ; à la même place, la plus longue l'emporte
 * (« je le pousse a terre » plutôt que « je le pousse »).
 */
export const LUTTE_FR = {
  grapple: [
    "je l'empoigne", "j'empoigne", "je l'agrippe", "j'agrippe", "je le saisis", "je la saisis", "je saisis", "je le ceinture", "je la ceinture",
    "je l'attrape", "j'attrape", "je l'immobilise", "j'immobilise", "je prends l'action empoigner", "je tente de l'empoigner", "j'essaie de l'empoigner",
  ],
  shove_prone: [
    "je le pousse a terre", "je la pousse a terre", "je le fais tomber", "je la fais tomber", "je le jette a terre", "je la jette a terre",
    "je le renverse", "je la renverse", "je le plaque au sol", "je la plaque au sol", "je le mets a terre", "je la mets a terre",
    "je lui fais un croc-en-jambe", "je lui fais un croche-pied", "je le fauche", "je la fauche", "je pousse a terre",
  ],
  shove_away: ["je le pousse", "je la pousse", "je le repousse", "je la repousse", "je le bouscule", "je la bouscule", "je pousse", "je repousse", "je bouscule"],
  escape: ["je me degage de", "je me degage", "je m'echappe", "je me libere", "je me debats", "je me degage de son etreinte", "je brise son etreinte", "je me tortille pour me liberer"],
  stand: ["je me releve", "je me remets debout", "je me redresse", "je me remets sur pied", "je me remets sur mes pieds"],
  release: ["je le lache", "je la lache", "je relache", "je lache prise", "je le relache", "je la relache"],
} as const;

/** V3.2-171 — les mots de la flânerie dans les rues (`lireFlanerie`) : un verbe de marche, puis un but. */
export const FLANERIE_FR = {
  verbes: [
    "je descends", "je descend", "je remonte", "je longe", "je prends la rue", "je prends", "je marche", "je flane",
    "je me promene", "je vais", "je me dirige", "je rejoins", "je traverse", "je file", "je pars", "je m'eloigne",
    "descendre", "remonter", "longer", "marcher", "flaner", "aller",
  ],
  continuer: ["je continue", "je poursuis", "tout droit", "continuer"],
  place: ["la place"],
  porte: ["la porte de la ville", "les portes de la ville", "la sortie de la ville", "hors de la ville"],
  prepositions: ["vers le", "vers l'", "au", "a l'", "en direction du", "en direction de l'", "cote", "plein"],
} as const;

/** V4-20 — les mots du déplacement que le moteur lit seul (`lireDeplacement`), sans accents ni majuscules. */
export const DEPLACEMENT_FR = {
  verbes: [
    "je vais", "j'y vais", "je m'en vais", "on va", "on y va", "nous allons", "allons",
    "je monte", "je remonte", "on monte", "nous montons", "je descends", "je descend", "je redescends", "on descend", "nous descendons",
    "je sors", "je ressors", "on sort", "nous sortons", "j'entre", "je rentre", "on entre", "on rentre", "nous entrons", "nous rentrons",
    "je retourne", "on retourne", "nous retournons", "je rejoins", "on rejoint", "nous rejoignons", "je regagne", "je gagne",
    "je me rends", "on se rend", "nous nous rendons", "je me dirige", "on se dirige", "nous nous dirigeons",
    "je passe", "on passe", "je file", "on file", "je cours", "je penetre", "je quitte", "on quitte", "nous quittons",
    "aller", "monter", "descendre", "sortir", "entrer", "rentrer", "retourner", "rejoindre", "regagner", "quitter",
  ],
  allers: ["je vais", "on va", "nous allons", "allons", "je m'en vais"],
  infinitifsDeTrajet: ["voir", "rejoindre", "entrer", "rentrer", "monter", "descendre", "sortir", "retourner", "regagner", "passer"],
  sortir: ["je sors", "je ressors", "on sort", "nous sortons", "je quitte", "on quitte", "nous quittons", "sortir", "quitter", "je m'en vais"],
  dehors: ["dehors", "la rue", "a l'exterieur", "l'exterieur", "au grand air"],
  avec: ["avec", "j'emmene", "emmene", "emmener", "on emmene"],
  invitations: ["suis-moi", "suivez-moi", "suis moi", "suivez moi", "accompagne-moi", "accompagnez-moi", "m'accompagner", "me suivre", "nous accompagner", "nous suivre", "viens avec moi", "venez avec moi"],
} as const;

/** V4-359 — les mots de la marche dans un niveau de lieu d'aventure, en plus de ceux du déplacement ; sans accents. */
export const MARCHE_FR = {
  ...DEPLACEMENT_FR,
  descendre: ["je descends", "je descend", "je redescends", "on descend", "on redescend", "nous descendons", "descendre", "redescendre", "plus bas"],
  remonter: ["je monte", "je remonte", "on monte", "on remonte", "nous montons", "nous remontons", "monter", "remonter"],
  avancer: ["j'avance", "on avance", "nous avancons", "avancer", "je continue", "on continue", "continuer", "j'explore", "on explore", "explorer", "plus loin", "la suite du niveau"],
} as const;

export const TRADE_VERBS_FR: TradeVerb[] = [
  {
    direction: "buy",
    terms: ["achete", "acheter", "achetes", "prends", "prendre", "prend", "paie", "paye", "payer", "commande", "commander", "commandes", "loue", "louer"],
  },
  { direction: "sell", terms: ["vends", "vendre", "vend", "revends", "revendre"] },
  { direction: "give", terms: ["donne", "donner", "donnes", "offre", "offrir", "offres"] },
  // V3.2-11 : régler l'ardoise. Ces verbes ne visent QUE l'ardoise ; « payer » (achat) la vise aussi.
  { direction: "settle", terms: ["regle", "regler", "regles", "solde", "solder", "rembourse", "rembourser"] },
  // V4-97 : les personnes à gages et les sorts payants.
  { direction: "hire", terms: ["engage", "engager", "engages", "embauche", "embaucher", "embauches", "recrute", "recruter", "loue les services", "louer les services", "a mon service", "a gages"] },
  { direction: "dismiss", terms: ["congedie", "congedier", "congedies", "renvoie", "renvoyer", "licencie", "licencier"] },
  { direction: "spell_service", terms: ["contre paiement", "moyennant", "faire lancer", "fais lancer"] },
];

/** V3.2-11 — ce qu'on écrit pour désigner l'ardoise d'un lieu. */
export const TRADE_TAB_TERMS_FR: string[] = ["l'ardoise", "ardoise", "ma note", "la note", "l'addition", "addition", "ce que je dois", "ma dette", "mes dettes"];

/** V3.2-10 — ce qu'on écrit pour désigner la nuit à l'auberge (offre du groupe `lodging`), en plus de son libellé. */
export const TRADE_LODGING_TERMS_FR: string[] = ["une chambre", "la chambre", "chambre", "une nuit", "la nuit", "nuit", "un lit", "lit"];

/** V3.2-10 — un montant en cuivre, en pièces courantes : 50 → « 5 pa », 105 → « 1 po 5 pc », 0 → « rien ». */
export function formatCpFr(cp: number): string {
  const parts = splitCp(cp);
  if (parts.length === 0) return "rien";
  return parts.map((p) => `${p.amount} ${CURRENCY_LABELS_FR[p.coin] ?? p.coin}`).join(" ");
}

/**
 * V3.2-267 — Verbes de parole à la première personne, en TÊTE de phrase :
 * ce qui suit est dit DANS la fiction, à quelqu'un du monde. Liste fermée,
 * comme les marqueurs ci-dessous ; « au MJ » reste hors fiction (voir
 * `looksLikeQuestion`).
 */
export const SPEECH_STARTERS_FR: string[] = [
  "je dis",
  "je demande",
  "je lui demande",
  "je leur demande",
  "j'interroge",
  "je questionne",
  "je réponds",
  "je crie",
  "je lance",
  "je murmure",
  "je chuchote",
  "j'appelle",
  "j'interpelle",
  "je lui dis",
  "je leur dis",
  "je lui pose la question",
];

/**
 * V3-D4 — Liste FERMEE de tournures interrogatives, meme discipline que
 * `INTENT_VERBS_FR` : « le moteur devine une question, jamais un
 * reroutage silencieux » — le bouton `MJ` passe seulement devant, `Jouer`
 * reste cliquable. Verifiees en DEBUT de phrase (apres minuscule), un
 * point d'interrogation en fin de phrase etant deja verifie ailleurs.
 */
export const GM_QUESTION_MARKERS_FR: string[] = [
  "est-ce que",
  "est-ce qu'",
  "qui est",
  "qui a",
  "qui sont",
  "que sais",
  "que fait",
  "que font",
  "qu'est-ce",
  "où est",
  "où se",
  "où suis",
  "où sont",
  "quand est",
  "pourquoi",
  "comment",
  "combien",
  "quel est",
  "quelle est",
  "quels sont",
  "quelles sont",
  "puis-je",
  "peux-je",
  "ai-je",
  "y a-t-il",
  "est-il",
  "est-elle",
];

/** Libelles officiels des competences (traduction SRD, cf. data/srd/fr-source). */
export const SKILL_LABELS_FR: Record<Skill, string> = {
  acrobatics: "Acrobaties",
  animal_handling: "Dressage",
  arcana: "Arcanes",
  athletics: "Athlétisme",
  deception: "Tromperie",
  history: "Histoire",
  insight: "Intuition",
  intimidation: "Intimidation",
  investigation: "Investigation",
  medicine: "Médecine",
  nature: "Nature",
  perception: "Perception",
  performance: "Représentation",
  persuasion: "Persuasion",
  religion: "Religion",
  sleight_of_hand: "Escamotage",
  stealth: "Discrétion",
  survival: "Survie",
};

/** Etiquette de categorie de cible pour un modificateur declare (bloc `modifiers`, retour utilisateur "generalise les modificateurs") — la cible complete se compose avec `ABILITY_LABELS`/`SKILL_LABELS_FR` a l'affichage (ex. "Sauvegarde — Sagesse"), jamais dupliquee ici. */
export const MODIFIER_TARGET_CATEGORY_LABELS_FR: Record<ModifierTargetCategory, string> = {
  ac: "Classe d'armure",
  speed: "Vitesse",
  damage_reduction: "Dégâts réduits d'un dé",
  hp_max: "Points de vie maximum",
  ability: "Caractéristique",
  save: "Jet de sauvegarde",
  skill: "Compétence",
  attack: "Jet d'attaque",
  damage: "Dégâts",
  crit: "Critique à partir de",
  speed_special: "Vitesse",
  sense: "Sens",
  prof: "Maîtrise",
  ac_unarmored: "CA sans armure",
  passive: "Valeur passive",
  attacks: "Attaques par action",
  bonus_action: "Action bonus",
  defense: "Défense aux dégâts",
  light: "Lumière émise",
  untargetable: "Hors d'atteinte",
  initiative: "Initiative",
  die_min: "Plancher des dés de dégâts",
  light_extra: "Attaque en plus d'une arme Légère",
  death_save: "Jet contre la mort",
  defense_trait: "Défense",
  cover: "Abri",
  jump: "Saut",
  jump_bonus: "Saut, distance en plus",
  attunement: "Harmonisation",
  skill_str: "Compétence tentée avec la Force",
  condition_immunity: "Immunité à un état",
  spell_dc: "DD des sorts",
  spell_range: "Portée des sorts mineurs (m)",
  world: "Capacité de monde",
  heal: "Soins",
  martial_arts: "Dé d'Arts martiaux",
  spell_weapon: "Arme imprégnée par un sort (Crosse des druides)",
};

/** V3.1-155 : libellés des cibles nouvelles, quand la catégorie ne suffit pas. */
const MODIFIER_TARGET_DETAIL_FR: Record<string, string> = {
  save: "Jets de sauvegarde — tous",
  attack: "Jets d'attaque — tous",
  "attack.weapon": "Jets d'attaque — arme",
  "attack.spell": "Jets d'attaque — sort",
  damage: "Dégâts — tous",
  "damage.weapon": "Dégâts — arme",
  "damage.spell": "Dégâts — sort",
  "damage.spell.cantrip.cleric": "Dégâts — sort mineur de clerc",
  "damage.spell.cantrip.druid": "Dégâts — sort mineur de druide",
  crit_range: "Critique à partir de — toute attaque",
  "crit_range.weapon": "Critique à partir de — arme",
  "die_min.weapon": "Chaque dé de dégâts compte au moins — arme",
  "light_extra.ability_damage": "Modificateur aux dégâts de l'attaque en plus (arme Légère)",
  death_save: "Jets contre la mort",
  "death_save.crit_range": "Jet contre la mort : vaut un 20 à partir de",
  attacks_per_action: "Attaques par action Attaque",
  "attacks_per_action.pact": "Attaques par action Attaque avec l'arme de pacte",
  "attacks_per_action.one": "Une seule attaque par action Attaque",
  "spell_failure.somatic": "Chance d'échec (%) d'un sort à composante somatique",
  "extra_action.limited": "Une action en plus par tour (une attaque, Foncer, Se désengager, Se cacher, Utiliser)",
  "action_as_bonus.dash": "Foncer en action bonus",
  "action_as_bonus.disengage": "Se désengager en action bonus",
  "action_as_bonus.hide": "Se cacher en action bonus",
  "action_as_bonus.search": "Chercher en action bonus",
  "action_as_bonus.use_object": "Utiliser un objet en action bonus",
  "action_as_bonus.dodge": "Esquiver en action bonus",
  "action_as_bonus.sleight_of_hand": "Escamotage en action bonus",
  "action_as_bonus.magic_item": "Action Magie d'un objet magique en action bonus",
  evasion: "Esquive totale : aucun dégât sur une sauvegarde de Dextérité réussie, la moitié sur un échec",
  "attacks_against.no_advantage": "Aucune attaque contre soi n'a l'avantage",
  "initiative.swap": "Échanger son Initiative avec un allié volontaire, aussitôt jouée",
  "spell_miss.half_damage": "Un sort raté ou réussi par la cible inflige la moitié de ses dégâts",
  "cover.ignore": "Ses attaques ignorent l'abri partiel et l'abri important",
  "cover.ignore.ranged_weapon": "Ses attaques d'arme à distance ignorent l'abri partiel et l'abri important",
  "cover.ignore.spell_attack": "Ses attaques de sort ignorent l'abri partiel et l'abri important",
  "spell_miss.half_damage.cantrip": "Un sort mineur raté ou réussi par la cible inflige la moitié de ses dégâts",
  "initiative.second_turn": "Second tour au premier round, à l'Initiative moins la valeur",
  "jump.dex": "Saut calculé avec la Dextérité",
  attunement_slots: "Objets harmonisés à la fois",
  danger_sense: "Sens du danger : avantage aux sauvegardes de Dextérité, sauf Neutralisé",
  "martial_arts.die": "Dé d'Arts martiaux (faces), sans armure ni bouclier",
  "critical_against.never": "Aucun coup critique contre le porteur",
  empowered_strikes: "Frappes renforcées : dégâts de force à mains nues",
  "jump.double": "Distance de saut doublée",
  "jump.bonus": "Pieds de plus aux sauts",
  speed_halved: "Vitesse réduite de moitié",
  speed_doubled: "Vitesse doublée",
  indomitable_might: "Puissance indomptable : un total de Force jamais sous la valeur de Force",
  "opportunity_attacks_against.disadvantage": "Désavantage aux attaques d'opportunité contre soi",
  "short_rest.exhaustion": "Un niveau d'Épuisement en moins à chaque repos court",
  "concentration_kept.hunters-mark": "Subir des dégâts ne rompt pas la Concentration sur la Marque du chasseur",
  "heal.slot_bonus": "Soins par emplacement : la valeur plus le niveau de l'emplacement de plus (Disciple de la Vie)",
  "heal.self_on_others": "Soigner autrui par un emplacement soigne aussi soi-même : la valeur plus le niveau (Guérisseur béni)",
  "heal.max_dice": "Les dés de soin valent leur maximum (Guérison suprême)",
  "heal.received_max": "Les soins reçus valent leur maximum (Lueur d'espoir)",
  "speed.fly": "Vitesse de vol",
  "speed.swim": "Vitesse de nage",
  "speed.climb": "Vitesse d'escalade",
  "speed.burrow": "Vitesse de fouissement",
  "sense.darkvision": "Vision dans le noir (m)",
  "sense.blindsight": "Perception aveugle (m)",
  "sense.tremorsense": "Perception des vibrations (m)",
  "sense.truesight": "Vision véritable (m)",
  "prof.weapon.simple": "Maîtrise — armes courantes",
  "prof.weapon.martial": "Maîtrise — armes de guerre",
  "prof.armor.light": "Maîtrise — armures légères",
  "prof.armor.medium": "Maîtrise — armures intermédiaires",
  "prof.armor.heavy": "Maîtrise — armures lourdes",
  "prof.armor.shield": "Maîtrise — boucliers",
  "ac.unarmored": "CA sans armure (bouclier permis)",
  "ac.unarmored_no_shield": "CA sans armure ni bouclier",
  "ac.unarmored_defense": "Niveau de défense sans armure",
  "light.bright": "Lumière vive émise (m)",
  "light.dim": "Lumière faible au-delà (m)",
  "untargetable.divination": "Hors d'atteinte de la divination",
  "breathe.water": "Respire sous l'eau",
  "fall.slow": "Tombe lentement : aucune chute ne blesse",
  "walk.water": "Marche sur l'eau et les liquides",
  "rest.trance": "Transe : repos long en 4 heures",
  "hide.behind_larger": "Se cache derrière une créature plus grande",
  "hearing.none": "N'entend rien",
  "sight.darkness": "Voit dans les ténèbres, même magiques (m)",
  "sight.invisible": "Voit l'invisible (m)",
};


/** Etiquette d'effet pour un modificateur declare — les cinq derniers sont des drapeaux (`modifierOpNeedsValue`), jamais suivis d'un montant. */
export const MODIFIER_OP_LABELS_FR: Record<ModifierOp, string> = {
  add: "Bonus (+)",
  set: "Valeur fixe (=)",
  min: "Minimum",
  max: "Maximum",
  advantage: "Avantage",
  disadvantage: "Désavantage",
  proficiency: "Maîtrise",
  expertise: "Expertise",
  half_proficiency: "Moitié de la maîtrise",
};

/** Cible composee "Categorie — Caracteristique/Competence" (ex. "Sauvegarde — Sagesse") ; sans partie variable pour ac/speed/hp_max. Partagee par le rendu de fiche (`blockContentRenderer.tsx`) et le formulaire de creation de don (`CreateHomebrewFeatureForm.tsx`) — une seule composition, jamais deux libelles qui divergent pour la meme cle technique. */
export function modifierTargetLabel(target: string): string {
  const option = modifierTargetOption(target);
  if (!option) return target;
  const detail = MODIFIER_TARGET_DETAIL_FR[target];
  if (detail) return detail;
  const category = MODIFIER_TARGET_CATEGORY_LABELS_FR[option.category];
  // V3.1-155 : dégâts d'une attaque faite avec une caractéristique (la Rage), ou d'un sort d'un type.
  if (option.category === "damage" && option.ability) return `Dégâts — arme de ${ABILITY_LABELS[option.ability]}`;
  if (option.category === "attack" && option.ability) return `Jets d'attaque — arme de ${ABILITY_LABELS[option.ability]}`;
  // V4-118 (H1) : l'Esquive totale sur une caractéristique nommée.
  if (option.category === "defense_trait" && option.ability && target.startsWith("evasion.")) return `Esquive totale — ${ABILITY_LABELS[option.ability]} : aucun dégât sur une sauvegarde réussie, la moitié sur un échec`;
  if (option.category === "condition_immunity") {
    const etat = target.slice("immune_condition.".length);
    return `${MODIFIER_TARGET_CATEGORY_LABELS_FR.condition_immunity} — ${(CONDITION_LABELS_FR[etat.charAt(0).toUpperCase() + etat.slice(1)] ?? etat).toLowerCase()}`;
  }
  if (option.category === "damage_reduction" && option.damageType) return `Dégâts réduits — ${(DAMAGE_TYPE_LABELS_FR[option.damageType] ?? option.damageType).toLowerCase()}`;
  if (option.category === "defense" && option.damageType) {
    const genre = target.startsWith("resist.") ? "Résistance" : target.startsWith("vulnerable.") ? "Vulnérabilité" : "Immunité";
    return `${genre} — ${(DAMAGE_TYPE_LABELS_FR[option.damageType] ?? option.damageType).toLowerCase()}`;
  }
  if (option.category === "damage" && option.school) return `Dégâts — sort (école : ${(MAGIC_SCHOOL_LABELS_FR[option.school] ?? option.school).toLowerCase()})`;
  if (option.category === "damage" && option.damageType) return `Dégâts — sort (${(DAMAGE_TYPE_LABELS_FR[option.damageType] ?? option.damageType).toLowerCase()})`;
  if (option.ability) return `${category} — ${ABILITY_LABELS[option.ability]}`;
  if (option.skill) return `${category} — ${SKILL_LABELS_FR[option.skill]}`;
  return category;
}

/** Libelles officiels des langues du SRD (V1-C7, cf. SRD_LANGUAGES). */
export const LANGUAGE_LABELS_FR = Object.fromEntries(SRD_LANGUAGES.map((cle) => [cle, langueDesRegles(cle).fr])) as Record<LanguageKey, string>;

/**
 * Ecoles de magie (`spell_casting.school`, cle brute anglaise du SRD, ex.
 * "Evocation") -> libelle officiel francais (V2-G1, retour utilisateur —
 * badge colore par ecole dans l'etape Sorts de l'assistant). "Conjuration"
 * -> "Invocation" verifie mot pour mot dans data/srd/fr-source/srd-5.2.1-fr.txt
 * (le faux ami le plus probable des huit).
 */
export const MAGIC_SCHOOL_LABELS_FR: Record<string, string> = {
  Abjuration: "Abjuration",
  Conjuration: "Invocation",
  Divination: "Divination",
  Enchantment: "Enchantement",
  Evocation: "Évocation",
  Illusion: "Illusion",
  Necromancy: "Nécromancie",
  Transmutation: "Transmutation",
};

/**
 * Jeton de couleur (`src/styles/tokens.css`, ADR 0002) par ecole de magie —
 * retour utilisateur, V2-G1 : differencier les badges d'ecole de l'onglet
 * Sorts. Jamais une couleur en dur ici : une variable CSS par ecole,
 * exactement comme les trois couleurs de lien deja sanctionnees.
 *
 * Deux jeux de cles (bug reel trouve en verifiant ce meme retour
 * utilisateur, "les couleurs n'ont pas change") : le champ `school`
 * (`SpellCastingBlockData`) arrive DEJA traduit en francais pour les
 * quatre ecoles dont le nom differe de l'anglais — verifie directement
 * contre la reponse serveur ("Invocation"/"Enchantement"/"Evocation"/
 * "Necromancie", jamais "Conjuration"/"Enchantment"/"Evocation"/
 * "Necromancy"). Les quatre autres sont des cognats identiques dans les
 * deux langues, d'ou l'absence de bug visible sur elles. L'anglais reste
 * ici pour la locale "en", jamais remplace — juste complete.
 */
export const MAGIC_SCHOOL_COLOR_VAR: Record<string, string> = {
  Abjuration: "--school-abjuration",
  Conjuration: "--school-conjuration",
  Divination: "--school-divination",
  Enchantment: "--school-enchantment",
  Evocation: "--school-evocation",
  Illusion: "--school-illusion",
  Necromancy: "--school-necromancy",
  Transmutation: "--school-transmutation",
  Invocation: "--school-conjuration",
  Enchantement: "--school-enchantment",
  Évocation: "--school-evocation",
  Nécromancie: "--school-necromancy",
};

/**
 * Libelles des maitrises d'armes et d'armures accordees par une classe/
 * espece/historique (`mapProficiencies`, `p.key` = index SRD, ex.
 * "daggers"/"light-armor") — V2-G1 retour utilisateur : ces categories
 * n'ont pas de fiche de regle propre (`Proficiencies` est explicitement
 * exclue de l'import, scripts/ingest-srd.ts `SKIPPED_CATEGORIES`), donc la
 * resolution par fiche (`assembleResolvedRuleset`) ne les traduit jamais —
 * contrairement a une maitrise d'outil comme "Calligrapher's Supplies" qui,
 * elle, correspond a un objet reellement importe. Traduit depuis
 * data/srd/fr-source/srd-5.1-fr.txt (tables Armes/Armures, memes termes
 * officiels que le reste de ce fichier).
 */
export const WEAPON_ARMOR_PROFICIENCY_LABELS_FR: Record<string, string> = {
  "simple-weapons": "Armes courantes",
  "martial-weapons": "Armes de guerre",
  clubs: "Gourdins",
  daggers: "Dagues",
  greatclubs: "Massues",
  handaxes: "Hachettes",
  javelins: "Javelines",
  "light-hammers": "Marteaux légers",
  maces: "Masses d'armes",
  quarterstaffs: "Bâtons de combat",
  sickles: "Serpes",
  spears: "Lances",
  "crossbows-light": "Arbalètes légères",
  darts: "Fléchettes",
  shortbows: "Arcs courts",
  slings: "Frondes",
  battleaxes: "Haches d'armes",
  flails: "Fléaux d'armes",
  glaives: "Coutilles",
  greataxes: "Haches à deux mains",
  greatswords: "Épées à deux mains",
  halberds: "Hallebardes",
  lances: "Lances d'arçon",
  longswords: "Épées longues",
  mauls: "Maillets d'armes",
  morningstars: "Morgensterns",
  pikes: "Piques",
  rapiers: "Rapières",
  scimitars: "Cimeterres",
  shortswords: "Épées courtes",
  tridents: "Tridents",
  "war-picks": "Pics de guerre",
  warhammers: "Marteaux de guerre",
  whips: "Fouets",
  blowguns: "Sarbacanes",
  "hand-crossbows": "Arbalètes de poing",
  "crossbows-heavy": "Arbalètes lourdes",
  longbows: "Arcs longs",
  nets: "Filets",
  "light-armor": "Armures légères",
  "medium-armor": "Armures intermédiaires",
  "heavy-armor": "Armures lourdes",
  "all-armor": "Toutes les armures",
  "padded-armor": "Armure matelassée",
  "leather-armor": "Armure de cuir",
  "studded-leather-armor": "Armure de cuir clouté",
  "hide-armor": "Armure de peaux",
  "chain-shirt": "Chemise de mailles",
  "scale-mail": "Armure d'écailles",
  breastplate: "Cuirasse",
  "half-plate-armor": "Demi-plate",
  "ring-mail": "Broigne",
  "chain-mail": "Cotte de mailles",
  "splint-armor": "Clibanion",
  "plate-armor": "Harnois",
  shields: "Bouclier",
};

/** Libelles des modes de deplacement d'un monstre (`stat_block.speed`, cles SRD, V1-E4 retour utilisateur point 3). */
export const SPEED_LABELS_FR: Record<string, string> = {
  walk: "Marche",
  swim: "Nage",
  fly: "Vol",
  climb: "Escalade",
  burrow: "Fouissement",
};

/**
 * Traduction mot a mot de `stat_block.alignment` (V1-E4 retour utilisateur,
 * "Taille/Type/Alignement en encadres"). Le champ SRD n'est pas une valeur
 * fermee ("lawful evil", "unaligned", mais aussi "any non-good alignment"
 * ou "neutral good (50%) or neutral evil (50%)") — impossible a couvrir par
 * une table de correspondance exacte. Une substitution mot a mot (voir
 * `alignmentLabel`, blockContentRenderer.tsx) donne un resultat correct sur
 * les neuf alignements simples et lisible sur les formulations composees,
 * sans jamais inventer de texte absent de la source.
 */
export const ALIGNMENT_WORD_LABELS_FR: Record<string, string> = {
  lawful: "loyal",
  chaotic: "chaotique",
  neutral: "neutre",
  good: "bon",
  evil: "mauvais",
  unaligned: "-",
  any: "n'importe quel",
  alignment: "alignement",
  or: "ou",
};

/** Libelles des sens d'un monstre (`stat_block.senses`, cles SRD, V1-E4 retour utilisateur point 3). */
export const SENSE_LABELS_FR: Record<string, string> = {
  darkvision: "Vision dans le noir",
  blindsight: "Vue aveugle",
  tremorsense: "Perception des vibrations",
  truesight: "Vue véritable",
  passive_perception: "Perception passive",
};

/**
 * Libelles des proprietes d'arme (onglet Inventaire, V1-C11) — liste
 * complete verifiee contre `data/srd/srd-2014.json`/`srd-2024.json`
 * (`Weapon-Properties`, non importe comme categorie a part, cf.
 * `scripts/ingest-srd.ts` `SKIPPED_CATEGORIES` — ces cles n'ont donc pas de
 * fiche de regle propre, juste ce libelle statique, meme motif que
 * `SKILL_LABELS_FR`/`LANGUAGE_LABELS_FR`).
 */
export const WEAPON_PROPERTY_LABELS_FR: Record<string, string> = {
  ammunition: "Munitions",
  finesse: "Finesse",
  heavy: "Lourde",
  light: "Légère",
  loading: "Chargement",
  monk: "Moine",
  range: "Portée",
  reach: "Allonge",
  special: "Spéciale",
  "sure-lock": "Mécanique sûre",
  thrown: "Lancer",
  "two-handed": "À deux mains",
  versatile: "Polyvalente",
};

/**
 * Botte d'arme (SRD 2024 uniquement, "Propriétés botte" — retour utilisateur,
 * V2-G1) : meme motif que `WEAPON_PROPERTY_LABELS_FR`, termes releves mot
 * pour mot dans data/srd/fr-source/srd-5.2.1-fr.txt (section juste apres
 * "Propriétés botte", ligne ~8871) plutot qu'une traduction inventee.
 */
export const WEAPON_MASTERY_LABELS_FR: Record<string, string> = {
  cleave: "Enchaînement",
  graze: "Écorchure",
  nick: "Coup double",
  push: "Poussée",
  sap: "Sape",
  slow: "Ralentissement",
  topple: "Renversement",
  vex: "Ouverture",
};

/** Libelles des categories d'armure (`ArmorData.category`, onglet Inventaire, V1-C11) — valeurs verifiees identiques sur les deux editions. */
export const ARMOR_CATEGORY_LABELS_FR: Record<string, string> = {
  Light: "Légère",
  Medium: "Intermédiaire",
  Heavy: "Lourde",
  Shield: "Bouclier",
};

/**
 * Libelles des types de degats (`weapon.damage.type`, `effects[].damage_type`,
 * `actions[].damage[].type` — meme cle brute anglaise partout, 13 valeurs
 * fermees). V1-D7, decouvert en passant sur Arme : ces trois blocs
 * affichaient encore la cle SRD brute ("piercing") entre parentheses a
 * cote de la formule de degats. Forme officielle reprise telle quelle de
 * la table « Types de degats » du glossaire francais (adjectif au pluriel
 * meme en position d'etiquette isolee, ex. "Perforants" pas "Perforant").
 */
export const DAMAGE_TYPE_LABELS_FR: Record<string, string> = {
  acid: "Acide",
  bludgeoning: "Contondants",
  cold: "Froid",
  fire: "Feu",
  force: "Force",
  lightning: "Foudre",
  necrotic: "Nécrotiques",
  piercing: "Perforants",
  poison: "Poison",
  psychic: "Psychiques",
  radiant: "Radiants",
  slashing: "Tranchants",
  thunder: "Tonnerre",
};

/**
 * Qualificatifs composes de `stat_block.damage_resistances`/
 * `damage_vulnerabilities`/`damage_immunities` (V1-E4 retour utilisateur)
 * quand la valeur SRD n'est pas un simple type de degats mais une phrase
 * ("bludgeoning, piercing, and slashing from nonmagical weapons") — les 6
 * variantes qui existent dans le SRD 5.1 (`grep` sur les 334 monstres),
 * traduites mot pour mot une fois pour toutes plutot qu'une substitution
 * generique. Cle en minuscules, identique a la valeur brute du SRD.
 */
export const DAMAGE_QUALIFIER_LABELS_FR: Record<string, string> = {
  "bludgeoning, piercing, and slashing from nonmagical weapons": "Contondants, perforants et tranchants d'armes non magiques",
  "damage from spells": "Dégâts causés par les sorts",
  "bludgeoning, piercing, and slashing from nonmagical attacks (from stoneskin)":
    "Contondants, perforants et tranchants d'attaques non magiques (via Peau de pierre)",
  "bludgeoning, piercing, and slashing from nonmagical weapons that aren't silvered":
    "Contondants, perforants et tranchants d'armes non magiques qui ne sont pas en argent",
  "bludgeoning, piercing, and slashing from nonmagical weapons that aren't adamantine":
    "Contondants, perforants et tranchants d'armes non magiques qui ne sont pas en adamantite",
  "piercing and slashing from nonmagical weapons that aren't adamantine":
    "Perforants et tranchants d'armes non magiques qui ne sont pas en adamantite",
  "piercing from magic weapons wielded by good creatures": "Perforants d'armes magiques maniées par des créatures bonnes",
};

/** Libelles officiels des 15 conditions du SRD (`stat_block.condition_immunities`, memes 15 fiches que la barre laterale "CONDITION"). */
export const CONDITION_LABELS_FR: Record<string, string> = {
  Blinded: "Aveuglé",
  Charmed: "Charmé",
  Deafened: "Assourdi",
  Exhaustion: "Épuisement",
  Frightened: "Effrayé",
  Grappled: "Agrippé",
  Incapacitated: "Neutralisé",
  Invisible: "Invisible",
  Paralyzed: "Paralysé",
  Petrified: "Pétrifié",
  Poisoned: "Empoisonné",
  Prone: "À terre",
  Restrained: "Entravé",
  Stunned: "Étourdi",
  Unconscious: "Inconscient",
};

/**
 * Libelles des maitrises de `class_basics.armor_proficiencies`/
 * `weapon_proficiencies`/`tool_proficiencies` (V1-D3b point 3) —
 * vocabulaire ferme (23 valeurs distinctes sur les 12 classes de la SRD
 * 5.1), chaque terme verifie mot pour mot contre la section « Maîtrises »
 * de la classe qui l'emploie dans `data/srd/fr-source/srd-5.1-fr.txt`
 * (jamais une pluralisation deduite du nom d'arme singulier deja connu de
 * `ruleset_entries` type=weapon, qui aurait pu diverger de la formulation
 * reelle des classes). Cles conservees telles quelles depuis `source_raw`
 * (casse d'origine, y compris l'incoherence "All armor" avec un a
 * minuscule contrairement aux autres).
 */
export const CLASS_PROFICIENCY_LABELS_FR: Record<string, string> = {
  "All armor": "Toutes les armures",
  "Light Armor": "Armures légères",
  "Medium Armor": "Armures intermédiaires",
  "Heavy Armor": "Armures lourdes",
  Shields: "Boucliers",
  "Simple Weapons": "Armes courantes",
  "Martial Weapons": "Armes de guerre",
  Clubs: "Gourdin",
  "Crossbows, light": "Arbalète légère",
  Daggers: "Dague",
  Darts: "Fléchettes",
  "Hand crossbows": "Arbalète de poing",
  Javelins: "Javeline",
  Longswords: "Épée longue",
  Maces: "Masse d'armes",
  Quarterstaffs: "Bâton de combat",
  Rapiers: "Rapière",
  Scimitars: "Cimeterre",
  Shortswords: "Épée courte",
  Sickles: "Faucille",
  Slings: "Fronde",
  Spears: "Lance",
  "Herbalism Kit": "Matériel d'herboriste",
  "Thieves' Tools": "Outils de voleur",
  // V1-D7 (bloc `background`) : maitrise d'outil fixe des historiques Acolyte/Sage.
  "Calligrapher's Supplies": "Matériel de calligraphe",
};

/**
 * V3.1-50 — Maîtrises d'outil telles que le serveur les accorde : le nom
 * anglais du SRD, ou la consigne brute d'un choix (le jeu du Soldat). Aucune
 * fiche de règle ne les traduit (la clé d'une maîtrise de bloc `background`
 * est son propre libellé), d'où cette table. Complète `CLASS_PROFICIENCY_LABELS_FR`.
 */
export const TOOL_PROFICIENCY_LABELS_FR: Record<string, string> = {
  "Calligrapher's Supplies": "Matériel de calligraphe",
  "Thieves' Tools": "Outils de voleur",
  "Herbalism Kit": "Matériel d'herboriste",
  "Alchemist's Supplies": "Matériel d'alchimiste",
  "Brewer's Supplies": "Matériel de brasseur",
  "Carpenter's Tools": "Outils de charpentier",
  "Cartographer's Tools": "Outils de cartographe",
  "Cobbler's Tools": "Outils de cordonnier",
  "Cook's Utensils": "Ustensiles de cuisinier",
  "Disguise Kit": "Matériel de déguisement",
  "Forgery Kit": "Matériel de contrefaçon",
  "Glassblower's Tools": "Outils de souffleur de verre",
  "Jeweler's Tools": "Outils de joaillier",
  "Leatherworker's Tools": "Outils de maroquinier",
  "Mason's Tools": "Outils de maçon",
  "Navigator's Tools": "Outils de navigateur",
  "Painter's Supplies": "Matériel de peintre",
  "Poisoner's Kit": "Matériel d'empoisonneur",
  "Potter's Tools": "Outils de potier",
  "Smith's Tools": "Outils de forgeron",
  "Tinker's Tools": "Outils de bricoleur",
  "Weaver's Tools": "Outils de tisserand",
  "Woodcarver's Tools": "Outils de sculpteur sur bois",
  "Gaming Set": "Jeu",
  'Choose one kind of Gaming Set (see "Equipment")': "Un jeu au choix",
  // V3.1-50 : les jeux du Soldat, choisis (clés d'index SRD) ; noms du SRD 5.2.1 français.
  "tool-dice": "Dés",
  "tool-dragonchess": "Échecs draconiques",
  "tool-playing-cards": "Cartes à jouer",
  "tool-three-dragon-ante": "Jeu des dragons",
};

/** Abreviations francaises des pieces de monnaie (onglet Inventaire, V1-C11) — la grille de monnaie du bloc Inventaire garde les codes SRD bruts (pp/gp/ep/sp/cp), non repris ici (hors perimetre de ce ticket). */
export const CURRENCY_LABELS_FR: Record<string, string> = {
  pp: "pp",
  gp: "po",
  ep: "pe",
  sp: "pa",
  cp: "pc",
};

/** Affichage d'un `TableEntryPrice` (retour utilisateur, prix de table structure plutot qu'encode dans le texte) — "Gratuit" pour un montant nul plutot que "0 pc", sinon "{montant} {abreviation}". */
export function formatTableEntryPrice(price: { amount: number; coin: string } | undefined): string | null {
  if (!price) return null;
  if (price.amount === 0) return "Gratuit";
  return `${price.amount} ${CURRENCY_LABELS_FR[price.coin] ?? price.coin}`;
}

/**
 * Types de creature du bloc `stat_block` (V1-D3) — les 14 types fermes du
 * SRD, chacun verifie contre `data/srd/fr-source/srd-5.1-fr.txt` (ligne
 * d'en-tete d'un vrai statblock, ex. "Humanoïde (gobelin) de taille P,
 * neutre mauvais" pour le Gobelin). `swarm of Tiny beasts` (2024 seulement,
 * quelques monstres) volontairement absent : le texte officiel l'exprime
 * par une construction complete ("Nuée de taille M de Bêtes de taille TP"),
 * pas un mot de vocabulaire substituable — reste en anglais plutot qu'une
 * reconstruction non verifiee.
 */
export const CREATURE_TYPE_LABELS_FR: Record<string, string> = {
  aberration: "Aberration",
  beast: "Bête",
  celestial: "Céleste",
  construct: "Artificiel",
  dragon: "Dragon",
  elemental: "Élémentaire",
  fey: "Fée",
  fiend: "Fiélon",
  giant: "Géant",
  humanoid: "Humanoïde",
  monstrosity: "Monstruosité",
  ooze: "Vase",
  plant: "Plante",
  undead: "Mort-vivant",
};

/** Tailles du bloc `stat_block` (V1-D3) — verifiees contre les abreviations officielles (TP/P/M/G/TG/Gig) du meme texte que CREATURE_TYPE_LABELS_FR. */
export const SIZE_LABELS_FR: Record<string, string> = {
  Tiny: "Très petit",
  Small: "Petit",
  Medium: "Moyen",
  Large: "Grand",
  Huge: "Très grand",
  Gargantuan: "Gigantesque",
};

/**
 * Raretes du bloc `item_properties` (V1-D3) — verifiees contre le chapitre
 * Objets magiques du texte officiel (ex. "Objet merveilleux, peu courant").
 * `Artifact` absent : aucune occurrence trouvee dans le texte SRD 5.1
 * extrait (rarete hors SRD, reservee au DMG) — reste en anglais plutot
 * qu'une traduction non verifiee. Seules les valeurs simples sont
 * remplacees ; une rarete composee ("Rare (+1), Very Rare (+2)...", objets
 * a bonus variable) reste telle quelle plutot qu'une substitution partielle
 * hasardeuse.
 */
export const ITEM_RARITY_LABELS_FR: Record<string, string> = {
  Common: "Courant",
  Uncommon: "Peu courant",
  Rare: "Rare",
  "Very Rare": "Très rare",
  Legendary: "Légendaire",
  Varies: "Variable",
};

export const RELATION_LABELS_FR: Record<string, string> = {
  parent_of: "parent de",
  child_of: "enfant de",
  sibling_of: "frere/sœur de",
  married_to: "marié(e) à",
  adopted_by: "adopté(e) par",
  adopted: "a adopté",
  ancestor_of: "ancêtre de",
  descendant_of: "descendant(e) de",
  partner_of: "partenaire de",
  ex_partner_of: "ancien(ne) partenaire de",
  half_sibling_of: "demi-frere/demi-sœur de",
  step_parent_of: "beau-parent de",
  step_child_of: "beau-fils/belle-fille de",
  friend_of: "ami(e) de",
  rival_of: "rival(e) de",
  mentor_of: "mentor de",
  apprentice_of: "apprenti(e) de",
  serves: "sert",
  served_by: "servi(e) par",
  member_of: "membre de",
  has_member: "a pour membre",
  leads: "dirige",
  led_by: "dirigé(e) par",
  works_at: "travaille à",
  employs: "emploie",
  part_of: "fait partie de",
  located_in: "situé(e) dans",
  contains: "contient",
  origin_of: "origine de",
  originates_from: "originaire de",
  owns: "possède",
  owned_by: "possédé(e) par",
  created: "a créé",
  created_by: "créé(e) par",
  carries: "porte",
  carried_by: "porté(e) par",
  knows: "connaît",
  loves: "aime",
  loved_by: "aimé(e) par",
  hates: "déteste",
  hated_by: "détesté(e) par",
  participated_in: "a participé à",
  had_participant: "avec la participation de",
  witnessed: "a assisté à",
  witnessed_by: "vu par",
};

/**
 * Infobulles au survol des poles de personnalite (V2, retour utilisateur
 * point 6) — une phrase qui explique ce que veut dire chaque extremite,
 * reprise a l'identique dans le curseur MJ et le radar public (meme
 * composant `PersonalityRadar` sur les deux surfaces).
 */
export const PERSONALITY_POLE_DESCRIPTIONS_FR: Record<string, string> = {
  curiosity_caution:
    "Curiosité : cherche à explorer, questionner, ouvrir ce qui est fermé. Circonspection : préfère le connu, évalue le risque avant d'agir.",
  altruism_selfishness:
    "Altruisme : place le bien d'autrui avant le sien. Egoisme : priorise son propre interet, quitte a sacrifier celui des autres.",
  empathy_hardness:
    "Empathie : ressent et prend en compte les emotions d'autrui. Durete : reste insensible ou indifferent·e a la souffrance d'autrui.",
  impulse_prudence:
    "Impulsivite : agit sur l'instant, sans peser les consequences. Prudence : reflechit et temporise avant d'agir.",
  extraversion_reserve:
    "Extraversion : puise son energie dans le contact social, s'exprime ouvertement. Reserve : se livre peu, prefere l'observation ou la solitude.",
  authority_independence:
    "Autorite : cherche a diriger, decider pour le groupe. Independance : refuse d'obeir comme de commander, agit seul·e.",
  frankness_concealment:
    "Franchise : montre ce qu'elle vit et l'assume, quitte a en payer le prix. Dissimulation : compose une facade, meme sans grand risque.",
};

/**
 * Meme principe que `PERSONALITY_POLE_DESCRIPTIONS_FR` pour les axes du
 * bloc `relationship` — une relation precise (A envers B), jamais un trait
 * general de personnalite.
 */
export const RELATIONSHIP_AXIS_DESCRIPTIONS_FR: Record<string, string> = {
  trust_distrust:
    "Confiance : croit en la parole et aux intentions de l'autre. Mefiance : doute, s'attend a etre trompe·e ou trahi·e.",
  friendship_hostility:
    "Amitie : apprecie la compagnie de l'autre, souhaite son bien. Hostilite : eprouve de l'antipathie, cherche a nuire.",
  respect_contempt:
    "Respect : reconnait la valeur ou les competences de l'autre. Mepris : le·la considere comme inferieur·e ou negligeable.",
  attraction_repulsion:
    "Attirance : ressent un desir ou un magnetisme envers l'autre. Repulsion : eprouve un rejet ou un degout.",
  debt_independence:
    "Dette : se sent redevable, oblige·e envers l'autre. Independance : ne se sent lie·e par aucune obligation envers lui.",
  fear_assurance:
    "Peur : redoute l'autre, anticipe une menace. Assurance : se sent en securite, superieur·e ou indifferent·e au danger qu'il represente.",
  interest_indifference:
    "Interet : accorde de l'attention, veut en savoir plus sur l'autre. Indifference : n'accorde aucune importance a sa presence ou son sort.",
};

/**
 * Meme principe pour les convictions morales/politiques du bloc
 * `worldview` — un positionnement de valeurs, pas une relation ni un trait.
 */
export const WORLDVIEW_POLE_DESCRIPTIONS_FR: Record<string, string> = {
  order_freedom:
    "Ordre : privilegie la regle, la hierarchie et la structure. Liberte : privilegie l'autonomie individuelle, quitte a defier la regle.",
  mercy_justice:
    "Misericorde : privilegie le pardon et la clemence. Justice : privilegie que chacun·e reponde de ses actes, y compris par la punition.",
  sacred_profane:
    "Sacre : accorde une valeur spirituelle ou rituelle aux choses. Profane : les considere de facon purement pratique, sans dimension sacree.",
  tradition_progress:
    "Tradition : valorise les coutumes et l'heritage du passe. Progres : valorise le changement et la remise en question de l'ordre etabli.",
  individual_collective:
    "Individu : fait primer la liberte et les besoins de la personne. Collectif : fait primer l'interet et la cohesion du groupe.",
  wealth_honor:
    "Profit : mesure la réussite à l'accumulation de biens ou de pouvoir. Honneur : la mesure au respect de sa parole et de sa réputation.",
  peace_force:
    "Paix : privilegie le dialogue et la resolution non violente. Force : considere la violence comme un moyen legitime ou necessaire.",
};

/**
 * V3.1-69 — LA source des libellés de pôles (personnalité, convictions). Les
 * composants de `components/` la lisent et n'ont plus de table à eux.
 *
 * - `positive` / `negative` : les deux bouts (côté +100 / côté −100), chacun
 *   avec son GENRE grammatical, qui accorde « léger / fort / extrême »
 *   (`poleBandLabel`, `src/core/psyche/poles.ts`) — une donnée, jamais
 *   devinée ;
 * - `label` : le titre complet « A ↔ B » des curseurs et des tableaux ;
 * - `radar` : le mot court posé au bout de l'axe du radar et dans les deltas
 *   des souvenirs.
 *
 * Les clés (`curiosity_caution`, `wealth_honor`…) ne changent jamais : seuls
 * les libellés ont été renommés (« Circonspection ↔ Curiosité » pour
 * `curiosity_caution`, fin du doublon « Prudence » avec `impulse_prudence` ;
 * « Profit ↔ Honneur » pour `wealth_honor`).
 */
export interface PoleDisplayFr extends PoleEnds {
  label: string;
  radar: string;
}

export const PERSONALITY_POLES_FR: Record<PersonalityPoleKey, PoleDisplayFr> = {
  curiosity_caution: {
    label: "Circonspection ↔ Curiosité",
    radar: "Curiosité",
    positive: { label: "Curiosité", gender: "f" },
    negative: { label: "Circonspection", gender: "f" },
  },
  altruism_selfishness: {
    label: "Altruisme ↔ Égoïsme",
    radar: "Altruisme",
    positive: { label: "Altruisme", gender: "m" },
    negative: { label: "Égoïsme", gender: "m" },
  },
  empathy_hardness: {
    label: "Empathie ↔ Dureté",
    radar: "Empathie",
    positive: { label: "Empathie", gender: "f" },
    negative: { label: "Dureté", gender: "f" },
  },
  impulse_prudence: {
    label: "Impulsivité ↔ Prudence",
    radar: "Impulsivité",
    positive: { label: "Impulsivité", gender: "f" },
    negative: { label: "Prudence", gender: "f" },
  },
  extraversion_reserve: {
    label: "Extraversion ↔ Réserve",
    radar: "Extraversion",
    positive: { label: "Extraversion", gender: "f" },
    negative: { label: "Réserve", gender: "f" },
  },
  authority_independence: {
    label: "Autorité ↔ Indépendance",
    radar: "Autorité",
    positive: { label: "Autorité", gender: "f" },
    negative: { label: "Indépendance", gender: "f" },
  },
  frankness_concealment: {
    label: "Dissimulation ↔ Franchise",
    radar: "Franchise",
    positive: { label: "Franchise", gender: "f" },
    negative: { label: "Dissimulation", gender: "f" },
  },
};

export const WORLDVIEW_POLES_FR: Record<WorldviewPoleKey, PoleDisplayFr> = {
  order_freedom: {
    label: "Ordre ↔ Liberté",
    radar: "Ordre",
    positive: { label: "Liberté", gender: "f" },
    negative: { label: "Ordre", gender: "m" },
  },
  mercy_justice: {
    label: "Miséricorde ↔ Justice",
    radar: "Miséricorde",
    positive: { label: "Justice", gender: "f" },
    negative: { label: "Miséricorde", gender: "f" },
  },
  sacred_profane: {
    label: "Sacré ↔ Profane",
    radar: "Sacré",
    positive: { label: "Profane", gender: "m" },
    negative: { label: "Sacré", gender: "m" },
  },
  tradition_progress: {
    label: "Tradition ↔ Progrès",
    radar: "Tradition",
    positive: { label: "Progrès", gender: "m" },
    negative: { label: "Tradition", gender: "f" },
  },
  individual_collective: {
    label: "Individu ↔ Collectif",
    radar: "Individu",
    positive: { label: "Collectif", gender: "m" },
    negative: { label: "Individu", gender: "m" },
  },
  wealth_honor: {
    label: "Profit ↔ Honneur",
    radar: "Profit",
    positive: { label: "Honneur", gender: "m" },
    negative: { label: "Profit", gender: "m" },
  },
  peace_force: {
    label: "Paix ↔ Force",
    radar: "Paix",
    positive: { label: "Force", gender: "f" },
    negative: { label: "Paix", gender: "f" },
  },
};

/**
 * V3.1-71 — LA source des libellés d'axes de relation (même rôle que
 * `PERSONALITY_POLES_FR` pour les pôles) : `label` pour les titres,
 * `short` pour les puces et les résumés, `positive` / `negative` pour les
 * deux bouts du fil. Les clés ne changent jamais.
 */
export interface RelationshipAxisDisplayFr {
  label: string;
  short: string;
  positive: string;
  negative: string;
}

export const RELATIONSHIP_AXES_FR: Record<RelationshipAxisKey, RelationshipAxisDisplayFr> = {
  trust_distrust: { label: "Confiance ↔ Méfiance", short: "Confiance", positive: "Confiance", negative: "Méfiance" },
  friendship_hostility: { label: "Amitié ↔ Hostilité", short: "Amitié", positive: "Amitié", negative: "Hostilité" },
  respect_contempt: { label: "Respect ↔ Mépris", short: "Respect", positive: "Respect", negative: "Mépris" },
  attraction_repulsion: { label: "Attirance ↔ Répulsion", short: "Attirance", positive: "Attirance", negative: "Répulsion" },
  debt_independence: { label: "Dette ↔ Indépendance", short: "Dette", positive: "Dette", negative: "Indépendance" },
  fear_assurance: { label: "Peur ↔ Assurance", short: "Peur", positive: "Peur", negative: "Assurance" },
  interest_indifference: { label: "Intérêt ↔ Indifférence", short: "Intérêt", positive: "Intérêt", negative: "Indifférence" },
};

export const fr = { RELATION_LABELS_FR } as const;

/**
 * V4-94 — les gestes du solo sur les poisons, en liste fermée
 * (`premiereTournure`) : enduire son arme, boire ou s'appliquer une dose,
 * recueillir le venin d'une créature. Normalisées sans accents.
 */
export const AFFLICTIONS_FR = {
  enduire: ["j'enduis", "j enduis", "j'empoisonne ma lame", "j'empoisonne mon arme", "j'empoisonne mes fleches", "j'empoisonne mes carreaux", "j'applique le poison sur", "j'applique du poison sur", "je badigeonne"],
  boire: ["je bois le poison", "je bois la dose", "j'avale le poison", "j'avale la dose", "je respire la poudre", "je me frotte avec"],
  /** V4-94 : des jours de repos (« je me repose trois jours ») ; la durée, elle, vient de la phrase du temps. */
  convalescence: ["je me repose", "je garde le lit", "je reste alite", "je reste alitee", "je me soigne", "convalescence", "je reprends des forces"],
  recolter: ["je recueille le venin", "je recueille le poison", "je preleve le venin", "je preleve le poison", "j'extrais le venin", "j'extrais le poison", "je recolte le venin", "je recolte le poison", "je trais le venin"],
} as const;
