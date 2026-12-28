import type { IndiceDeTest, LexiqueDesTests } from "@/src/core/rules/testsProbables";

/**
 * V4-25 — Ce qui fait penser à un test sans le désigner. Le moteur propose alors
 * deux ou trois tests, et la personne qui joue choisit. Un verbe qui désigne sa
 * compétence à lui seul va dans `INTENT_VERBS_FR` ; ici ne vont que les tournures
 * où l'on peut hésiter. Listes fermées, sans accents, étendues sur des phrases
 * rencontrées en jouant.
 */

/** Des gestes qui se tentent, quel que soit leur objet. */
const GESTES: IndiceDeTest[] = [
  { termes: ["me souvenir", "me rappeler", "rappelle-moi ce que", "ce que je sais sur", "ce que je sais de", "ce que je sais du"], tests: ["skill_check:history", "skill_check:religion", "skill_check:arcana"] },
  { termes: ["discretement", "sans bruit", "sans un bruit", "sans me faire voir", "sans etre vu", "sans etre vue", "sans etre remarque", "sans etre remarquee", "a pas de loup", "en cachette", "a la derobee", "ni vu ni connu"], tests: ["skill_check:stealth", "skill_check:sleight_of_hand"] },
  { termes: ["souleve", "soulever", "enfonce", "enfoncer", "arrache", "arracher", "tords", "tordre", "brise", "briser", "casse", "casser", "deplace le rocher", "retiens la porte", "force la serrure", "force le coffre", "force la grille", "force le cadenas"], tests: ["skill_check:athletics", "ability_check:str"] },
  { termes: ["retiens mon souffle", "retenir mon souffle", "retiens ma respiration", "endure", "endurer", "resiste a", "resister a", "tiens bon"], tests: ["ability_check:con", "skill_check:athletics"] },
  { termes: ["en equilibre", "me glisse", "me glisser", "me contorsionne", "me contorsionner", "bondis", "bondir", "rattrape", "rattraper"], tests: ["skill_check:acrobatics", "skill_check:athletics", "ability_check:dex"] },
  { termes: ["mes liens", "mes chaines", "mes menottes", "les cordes qui me"], tests: ["skill_check:acrobatics", "skill_check:sleight_of_hand", "ability_check:str"] },
  { termes: ["pretends", "pretendre", "fais semblant", "faire semblant", "me fais passer pour", "me faire passer pour", "invente une excuse", "mensonge", "me deguise", "me deguiser"], tests: ["skill_check:deception", "skill_check:performance"] },
  { termes: ["insiste", "insister", "supplie", "supplier", "plaide", "plaider", "rassure", "rassurer", "raisonne", "raisonner", "le faire changer d'avis", "la faire changer d'avis"], tests: ["skill_check:persuasion", "skill_check:insight"] },
  { termes: ["impressionne", "impressionner", "provoque", "provoquer", "leur fais peur", "lui fais peur", "faire peur", "le faire parler", "la faire parler", "les faire parler"], tests: ["skill_check:intimidation", "skill_check:persuasion", "skill_check:deception"] },
  { termes: ["apaise", "apaiser", "calme le", "calme la", "calme les", "calme l'", "calmer"], tests: ["skill_check:persuasion", "skill_check:medicine"] },
];

/** Des choses que l'on étudie, cherche ou approche (`etudier`), ou auxquelles on s'essaie. */
const CHOSES: IndiceDeTest[] = [
  { termes: ["rune", "runes", "glyphe", "glyphes", "enchantement", "aura", "sortilege", "grimoire", "cercle magique", "potion"], tests: ["skill_check:arcana", "skill_check:history"] },
  { termes: ["symbole", "symboles", "dieu", "dieux", "deesse", "autel", "relique", "priere", "rituel", "ordre sacre"], tests: ["skill_check:religion", "skill_check:history"] },
  { termes: ["plante", "plantes", "herbe", "herbes", "champignon", "champignons", "baies", "fleur", "fleurs", "arbre"], tests: ["skill_check:nature", "skill_check:survival"] },
  { termes: ["blason", "blasons", "armoiries", "ruine", "ruines", "statue", "gravure", "inscription", "inscriptions", "tombeau", "epoque", "banniere"], tests: ["skill_check:history", "skill_check:investigation"] },
  { termes: ["blessure", "blessures", "maladie", "poison", "cadavre", "corps", "plaie", "symptomes", "fievre"], tests: ["skill_check:medicine", "skill_check:investigation"] },
  { termes: ["trace", "traces", "empreinte", "empreintes", "piste", "gibier"], tests: ["skill_check:survival", "skill_check:perception"] },
  { termes: ["passage", "passage secret", "trappe", "cachette", "mecanisme", "double fond", "indice", "indices", "preuve", "preuves", "piege", "pieges", "tiroir secret"], tests: ["skill_check:investigation", "skill_check:perception"] },
  { termes: ["cheval", "chevaux", "chien", "chiens", "chat", "loup", "loups", "mule", "ane", "boeuf", "faucon", "ours", "monture", "bete", "animal"], tests: ["skill_check:animal_handling", "skill_check:nature"] },
];

/** Ce qui résiste : proposé seulement quand la phrase s'y essaie, jamais parce qu'elle le nomme. */
const OBSTACLES: IndiceDeTest[] = [
  { termes: ["serrure", "cadenas", "coffre", "verrou"], tests: ["skill_check:sleight_of_hand", "skill_check:investigation", "ability_check:str"] },
  { termes: ["porte", "grille", "rocher", "poutre", "planche", "tonneau", "charrette"], tests: ["skill_check:athletics", "ability_check:str"] },
  { termes: ["mur", "falaise", "toit", "ravin", "riviere", "muraille", "corniche", "fosse"], tests: ["skill_check:athletics", "skill_check:acrobatics"] },
];

export const TESTS_PROBABLES_FR: LexiqueDesTests = {
  gestes: GESTES,
  choses: CHOSES,
  obstacles: OBSTACLES,
  /** Étudier ou chercher : la chose nommée dit le savoir en jeu. */
  etudier: [
    "identifie", "identifier", "reconnais", "reconnaitre", "dechiffre", "dechiffrer", "etudie", "etudier", "comprends", "comprendre", "interprete", "interpreter", "analyse", "analyser",
    "cherche", "chercher", "recherche", "rechercher", "suis", "suivre", "signifie", "devine", "deviner", "calme", "calmer", "apaise", "apaiser", "approche", "approcher",
  ],
  /** S'essayer à quelque chose : le dé est dans la tournure même. */
  essayer: ["essaie", "essaye", "essayer", "tente", "tenter", "m'efforce", "m'efforcer", "force", "forcer", "je parviens a", "j'arrive a"],
  /** Devant quelqu'un que la phrase nomme, s'essayer à quelque chose se joue d'abord avec lui ou elle. */
  devantQuelquUn: ["skill_check:persuasion", "skill_check:deception", "skill_check:insight"],
  /** Une parole ordinaire ne se teste pas : le moteur en décide autrement (V4-22). */
  paroles: ["je dis", "je demande", "je lui demande", "je leur demande", "j'interroge", "je questionne", "je reponds", "je crie", "je murmure", "je chuchote", "j'appelle", "j'interpelle", "je lui dis", "je leur dis", "je raconte", "je parle", "je salue", "je remercie"],
  /** Ce qui demande au monde si une chose existe, que rien n'a encore dit : l'oracle (ADR 0125). */
  questionsAuMonde: ["y a-t-il", "y a t-il", "y a t il", "est-ce qu'il y a", "est ce qu'il y a", "existe-t-il", "je regarde s'il y a", "je cherche s'il y a", "est-ce que le marche", "est-ce que la boutique", "est-ce que l'auberge", "est-ce que la porte"],
};
