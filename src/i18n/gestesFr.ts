import type { AmpleurDuGeste, SensDuGeste } from "@/src/core/psyche/ressentiDuGeste";
import type { RelationshipAxisKey } from "@/src/core/psyche/keys";
import type { DeedGravity, DeedKind } from "@/src/core/reputation/natures";
import type { Skill } from "@/src/core/rules/abilities";

/**
 * V4-23 — Les gestes du personnage que le moteur sait lire, et ce qu'ils
 * changent. Des données, lues par `src/core/psyche/gestesDuTour.ts`.
 *
 * Les termes sont sans accents, à la première personne du présent (« je lui
 * rends ») et à l'infinitif (« je vais lui rendre »).
 */
export const GESTES_DU_PERSONNAGE = [
  "rendre",
  "offrir",
  "aumone",
  "aider",
  "soigner",
  "proteger",
  "epargner",
  "liberer",
  "excuser",
  "complimenter",
  "insulter",
  "humilier",
  "gifler",
  "menacer",
  "voler",
  "tromper",
  "escroquer",
  "trahir",
  "profaner",
] as const;
export type GesteDuPersonnage = (typeof GESTES_DU_PERSONNAGE)[number];

export interface TermeDeGeste {
  present: string;
  infinitif: string;
  /** Ce n'est pas ce geste quand la suite commence ainsi (« je rends visite »). */
  sauf?: readonly string[];
  /** Ce geste-là seulement si la suite nomme quelque chose de sacré (`MOTS_SACRES_FR`). */
  sacre?: true;
}

/** Ce qu'une issue change : une phrase à la deuxième personne (« {objet} » : ce que nomme la phrase du joueur), des ressentis, un haut fait. */
export interface EffetDeGeste {
  cause: string;
  ressentis: readonly { axis: RelationshipAxisKey; toward: SensDuGeste; weight: AmpleurDuGeste }[];
  hautFait?: { kind: DeedKind; gravity?: DeedGravity };
}

export interface RegleDeGeste {
  termes: readonly TermeDeGeste[];
  /** Le pronom qui désigne la personne : « lui rendre » (indirect), « l'insulter » (direct), ou les deux. */
  pronom: "indirect" | "tous";
  /** La compétence dont le jet décide de l'issue de ce geste. */
  test?: Skill;
  /** Bienveillant : redit à l'identique, il ne compte qu'une fois. */
  bienveillant?: true;
  /** Ce que la situation doit montrer, sinon le geste n'est pas lu : rien ne s'invente. */
  exige?: "don" | "vaincu";
  /** Le geste ne vise personne : tous ceux qui le voient le retiennent. */
  sansCible?: true;
  /** Le haut fait n'est retenu qu'en plein combat, ou si la personne est entravée. */
  hautFaitSi?: "combat" | "entrave";
  /** Sans jet connu. Absent : sans jet, on ne sait pas ce qui s'est passé, et rien ne change. */
  sansJet?: EffetDeGeste;
  reussi?: EffetDeGeste;
  rate?: EffetDeGeste;
}

const t = (present: string, infinitif: string, sauf?: readonly string[]): TermeDeGeste => ({ present, infinitif, ...(sauf ? { sauf } : {}) });

export const GESTES_FR: Record<GesteDuPersonnage, RegleDeGeste> = {
  rendre: {
    termes: [t("rends", "rendre", ["visite", "compte", "hommage", "service", "grace", "les armes", "la monnaie"]), t("restitue", "restituer"), t("rapporte", "rapporter")],
    pronom: "indirect",
    bienveillant: true,
    sansJet: { cause: "Tu lui as rendu {objet}.", ressentis: [{ axis: "trust_distrust", toward: "more", weight: "notable" }] },
  },
  offrir: {
    termes: [t("donne", "donner"), t("offre", "offrir")],
    pronom: "indirect",
    bienveillant: true,
    exige: "don",
    sansJet: { cause: "Tu lui as offert {objet}.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "broutille" }] },
  },
  aumone: {
    termes: [t("fais l'aumone", "faire l'aumone"), t("fais la charite", "faire la charite")],
    pronom: "tous",
    bienveillant: true,
    sansJet: { cause: "Tu lui as fait l'aumône.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "notable" }], hautFait: { kind: "charite", gravity: "mineur" } },
  },
  aider: {
    termes: [
      t("aide", "aider"),
      t("secours", "secourir"),
      t("porte secours", "porter secours"),
      t("prete main-forte", "preter main-forte"),
      t("prete main forte", "preter main forte"),
      t("donne un coup de main", "donner un coup de main"),
      t("rends service", "rendre service"),
    ],
    pronom: "tous",
    bienveillant: true,
    sansJet: { cause: "Tu lui as prêté main-forte.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "notable" }] },
  },
  soigner: {
    termes: [t("soigne", "soigner"), t("panse", "panser"), t("stabilise", "stabiliser")],
    pronom: "tous",
    test: "medicine",
    bienveillant: true,
    sansJet: { cause: "Tu as pansé ses plaies.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "broutille" }] },
    reussi: { cause: "Tu as soigné ses blessures.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "notable" }], hautFait: { kind: "guerison" } },
    rate: { cause: "Tu as essayé de soigner ses blessures.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "broutille" }] },
  },
  proteger: {
    termes: [t("protege", "proteger"), t("defends", "defendre"), t("m'interpose", "m'interposer"), t("fais rempart", "faire rempart")],
    pronom: "tous",
    bienveillant: true,
    hautFaitSi: "combat",
    sansJet: { cause: "Tu as pris sa défense.", ressentis: [{ axis: "trust_distrust", toward: "more", weight: "notable" }], hautFait: { kind: "protection" } },
  },
  epargner: {
    termes: [t("epargne", "epargner"), t("laisse la vie sauve", "laisser la vie sauve"), t("fais grace", "faire grace"), t("laisse partir", "laisser partir")],
    pronom: "tous",
    bienveillant: true,
    exige: "vaincu",
    sansJet: { cause: "Tu lui as laissé la vie sauve.", ressentis: [{ axis: "debt_independence", toward: "more", weight: "marquant" }], hautFait: { kind: "clemence" } },
  },
  liberer: {
    termes: [t("libere", "liberer"), t("delivre", "delivrer"), t("detache", "detacher"), t("defais ses liens", "defaire ses liens"), t("brise ses chaines", "briser ses chaines")],
    pronom: "tous",
    bienveillant: true,
    hautFaitSi: "entrave",
    sansJet: { cause: "Tu lui as rendu la liberté.", ressentis: [{ axis: "debt_independence", toward: "more", weight: "notable" }], hautFait: { kind: "liberation" } },
  },
  excuser: {
    termes: [t("m'excuse", "m'excuser"), t("presente mes excuses", "presenter mes excuses"), t("fais mes excuses", "faire mes excuses"), t("demande pardon", "demander pardon")],
    pronom: "tous",
    bienveillant: true,
    sansJet: { cause: "Tu lui as présenté tes excuses.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "broutille" }] },
  },
  complimenter: {
    termes: [t("complimente", "complimenter"), t("felicite", "feliciter")],
    pronom: "tous",
    bienveillant: true,
    sansJet: { cause: "Tu lui as fait un compliment.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "broutille" }] },
  },
  insulter: {
    termes: [t("insulte", "insulter"), t("injurie", "injurier"), t("traite de", "traiter de"), t("traite d'", "traiter d'"), t("crache dessus", "cracher dessus"), t("crache sur", "cracher sur"), t("crache au visage", "cracher au visage"), t("me moque", "me moquer")],
    pronom: "tous",
    sansJet: { cause: "Tu lui as lancé des insultes.", ressentis: [{ axis: "friendship_hostility", toward: "less", weight: "notable" }] },
  },
  humilier: {
    termes: [t("humilie", "humilier"), t("ridiculise", "ridiculiser")],
    pronom: "tous",
    sansJet: { cause: "Tu lui as fait honte devant tout le monde.", ressentis: [{ axis: "friendship_hostility", toward: "less", weight: "notable" }], hautFait: { kind: "humiliation" } },
  },
  gifler: {
    termes: [t("gifle", "gifler")],
    pronom: "tous",
    sansJet: { cause: "Tu lui as donné une gifle.", ressentis: [{ axis: "friendship_hostility", toward: "less", weight: "notable" }], hautFait: { kind: "agression", gravity: "mineur" } },
  },
  menacer: {
    termes: [t("menace", "menacer"), t("intimide", "intimider")],
    pronom: "tous",
    test: "intimidation",
    sansJet: { cause: "Tu lui as fait des menaces.", ressentis: [{ axis: "friendship_hostility", toward: "less", weight: "broutille" }] },
    reussi: {
      cause: "Tes menaces lui ont fait peur.",
      ressentis: [
        { axis: "fear_assurance", toward: "more", weight: "notable" },
        { axis: "friendship_hostility", toward: "less", weight: "broutille" },
      ],
      hautFait: { kind: "menace" },
    },
    rate: { cause: "Tu lui as fait des menaces, sans lui faire peur.", ressentis: [{ axis: "friendship_hostility", toward: "less", weight: "broutille" }] },
  },
  // Réussi, un vol ou un mensonge ne se voit pas : personne n'a rien à en retenir.
  voler: {
    termes: [t("vole", "voler"), t("derobe", "derober"), t("subtilise", "subtiliser"), t("escamote", "escamoter"), t("chaparde", "chaparder"), t("chipe", "chiper"), t("fais les poches", "faire les poches")],
    pronom: "indirect",
    test: "sleight_of_hand",
    rate: { cause: "Tu as essayé de lui voler {objet}.", ressentis: [{ axis: "trust_distrust", toward: "less", weight: "marquant" }], hautFait: { kind: "vol" } },
  },
  tromper: {
    termes: [t("mens", "mentir"), t("trompe", "tromper"), t("bluffe", "bluffer"), t("dupe", "duper")],
    pronom: "tous",
    test: "deception",
    rate: { cause: "Tu lui as menti, et ça s'est vu.", ressentis: [{ axis: "trust_distrust", toward: "less", weight: "notable" }] },
  },
  escroquer: {
    termes: [t("escroque", "escroquer"), t("arnaque", "arnaquer")],
    pronom: "tous",
    test: "deception",
    rate: { cause: "Tu as essayé de l'escroquer.", ressentis: [{ axis: "trust_distrust", toward: "less", weight: "marquant" }], hautFait: { kind: "escroquerie" } },
  },
  trahir: {
    termes: [t("trahis", "trahir")],
    pronom: "tous",
    sansJet: { cause: "Tu as trahi sa confiance.", ressentis: [{ axis: "trust_distrust", toward: "less", weight: "marquant" }], hautFait: { kind: "trahison" } },
  },
  profaner: {
    termes: [t("profane", "profaner"), { ...t("souille", "souiller"), sacre: true }, { ...t("saccage", "saccager"), sacre: true }],
    pronom: "tous",
    sansCible: true,
    sansJet: { cause: "Tu as profané un lieu sacré sous ses yeux.", ressentis: [{ axis: "respect_contempt", toward: "less", weight: "notable" }], hautFait: { kind: "profanation" } },
  },
};

/** Ce qui rend un saccage sacrilège : sans l'un de ces mots, « je saccage la réserve » n'est pas une profanation. */
export const MOTS_SACRES_FR = ["autel", "temple", "sanctuaire", "chapelle", "tombe", "tombes", "tombeau", "relique", "reliques", "statue", "cimetiere", "crypte", "sepulture", "icone", "lieu sacre", "lieu saint"];

/** Quand la phrase ne nomme pas ce qui est rendu, offert ou volé. */
export const OBJET_PAR_DEFAUT_FR: Partial<Record<GesteDuPersonnage, string>> = { rendre: "ce qui lui revenait", offrir: "un présent", voler: "ce que tu convoitais" };

/** « Je vais lui rendre », « j'essaie de le soigner » : le geste est entrepris ce tour. */
export const ENTREPRENDRE_FR = ["vais", "veux", "essaie de", "essaye de", "essaie d'", "essaye d'", "tente de", "tente d'", "decide de", "decide d'", "m'efforce de", "m'efforce d'", "commence a", "cherche a"];
/** « Je menace de… », « quand je l'insulte » : ce qui précède « je » et dit que le geste n'a pas lieu. */
export const PAS_ENCORE_FR = ["si", "s'", "quand", "lorsque", "lorsqu'", "que", "qu'", "si jamais", "puisque"];

/** Un soin que le moteur a vu passer : des points de vie rendus, quel que soit le moyen (sort, potion, trousse). */
export const SOINS_CONSTATES_FR = {
  releve: { cause: "Tu lui as sauvé la vie.", ressentis: [{ axis: "debt_independence", toward: "more", weight: "marquant" }], hautFait: { kind: "sauvetage" } },
  soigne: { cause: "Tu as soigné ses blessures.", ressentis: [{ axis: "friendship_hostility", toward: "more", weight: "notable" }], hautFait: { kind: "guerison" } },
} as const satisfies Record<string, EffetDeGeste>;
