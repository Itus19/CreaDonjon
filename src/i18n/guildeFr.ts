import type { Partage } from "@/src/core/rules/compagnie";
import type { Droit } from "@/src/core/rules/rangs";
import type { StatutDeGuilde } from "@/src/core/worldgen/societe";
import { PARTAGE_FR } from "@/src/i18n/compagniesFr";

/** V4-355 — L'onglet « Guilde » et la carte du tableau, tels que l'écran les reçoit : tout est déjà en mots. Épicène. */

export type GesteDeGuilde = "inscrire" | "tableau" | "fonder" | "annonce" | "voir" | "laisser" | "reprendre" | "quitter";
/** Un bouton écrit sa phrase dans « Que fais-tu ? » : il ne refait aucune règle. */
export interface PhraseDeGuilde {
  cle: GesteDeGuilde;
  phrase: string;
}

export interface VueDeLaGuilde {
  /** `null` : pas inscrit. */
  plaque: {
    rang: string;
    /** « maison de Brumeval ». */
    maison: string;
    points: number;
    /** Les points du rang suivant ; `null` : on n'y monte plus par les points. */
    seuil: number | null;
    suivant: string | null;
    /** L'épreuve à passer, la mise à l'épreuve : une phrase, ou rien. */
    note: string | null;
    /** Ce que ce rang ouvre dans la ville où l'on est, ou partout ; en mots. */
    ouvre: string[];
  } | null;
  /** Où en est la guilde ici : une phrase ; `null` hors d'une ville qui a sa maison. */
  ici: string | null;
  quetes: { rang: string; titre: string; reste: string }[];
  compagnie: {
    nom: string;
    /** « mené par Mira » ; `null` : le personnage mène. */
    meneur: string | null;
    partage: string;
    caisse: string;
    cotisation: string;
    membres: { nom: string; rang: string; /** Sa loyauté, en une phrase : jamais un chiffre. */ humeur: string; /** « reste à la ville » ; `null` aux côtés du personnage. */ place: string | null; geste: PhraseDeGuilde | null }[];
  } | null;
  gestes: PhraseDeGuilde[];
}

/** La carte du tableau, dans le fil : une ligne par affiche. */
export interface VueDuTableau {
  /** « Au comptoir de la guilde, à Brumeval ». */
  lieu: string;
  affiches: { rang: string; titre: string; prime: string; reste: string; /** Le fait dont elle sort. */ fait: string; /** Ce que le bouton écrit ; `null` : le comptoir ne la donnerait pas. */ phrase: string | null; /** Pourquoi, alors. */ refus: string | null }[];
  /** « Sans plaque, le comptoir n'en confie aucune… » */
  note: string | null;
}

export const HUMEUR_FR = {
  follows: "suit volontiers",
  objects: "suit, mais le dit quand quelque chose lui déplaît",
  leaves: "pense à partir",
  betrays: "ne dit plus grand-chose",
} as const;

export const partageEnMots = (p: Partage): string => PARTAGE_FR[p];

/** Ce qu'un rang ouvre et que le jeu applique aujourd'hui ; les autres droits attendent leur mécanique, et ne se promettent pas. */
export const DROIT_FR: Partial<Record<Droit, string>> = {
  notice_board: "prendre une affiche au comptoir",
  gate_toll_free: "passer la porte sans payer le péage",
  hall_lodging: "dormir à la salle sans payer",
  no_dues: "ne plus devoir de cotisation",
};

export const STATUT_FR: Readonly<Record<StatutDeGuilde, string>> = {
  banned: "interdite ici",
  state_run: "tenue par l'État",
  chartered: "à charte",
  tolerated: "tolérée",
};
