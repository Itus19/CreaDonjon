import { z } from "zod";
import type { Partage } from "@/src/core/rules/compagnie";
import type { Droit } from "@/src/core/rules/rangs";
import type { StatutDeGuilde } from "@/src/core/worldgen/societe";
import { PARTAGE_FR } from "@/src/i18n/compagniesFr";
import { elider } from "@/src/i18n/tableauFr";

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

/** La carte du tableau, dans le fil : une ligne par affiche. Écrite par le moteur dans le journal, relue par ce schéma. */
export const zVueDuTableau = z.object({
  /** « Au comptoir de la guilde, à Brumeval ». */
  lieu: z.string(),
  affiches: z.array(
    z.object({
      /** `null` : personne ne tient de registre ici. */
      rang: z.string().nullable(),
      titre: z.string(),
      prime: z.string(),
      reste: z.string(),
      /** Le fait dont elle sort. */
      fait: z.string(),
      /** Ce que le bouton écrit ; `null` : on ne la lui donnerait pas. */
      phrase: z.string().nullable(),
      /** Pourquoi, alors. */
      refus: z.string().nullable(),
    })
  ),
  /** « Sans plaque, le comptoir n'en confie aucune… » */
  note: z.string().nullable(),
});
export type VueDuTableau = z.infer<typeof zVueDuTableau>;

/** Les phrases de l'onglet. Celles des gestes sont relues par les règles : `veutSInscrire`, `litUnPanneau`, `gesteDeCompagnie`. */
export const ONGLET_FR = {
  maison: (ville: string) => `maison ${elider(ville)}`,
  ici: (ville: string, statut: string) => `À ${ville}, la guilde d'aventure est ${statut}.`,
  louage: "Ici, personne ne tient de registre : on se loue à qui paie, d'après ce qui est affiché.",
  sansDelai: "sans délai",
  aLEpreuve: "Mise à l'épreuve : une quête plus simple d'abord, avant d'en reprendre une de ce rang.",
  epreuve: {
    observed: (rang: string) => `Assez de points pour le rang ${rang} : reste une quête de ce rang, menée sous les yeux d'une personne de la guilde.`,
    away: (rang: string) => `Assez de points pour le rang ${rang} : reste une quête de ce rang, prise dans une autre maison que la sienne.`,
    named: (rang: string) => `Assez de points pour le rang ${rang} : c'est la guilde qui nomme.`,
  },
  meneur: (nom: string) => `${nom} mène la compagnie.`,
  partage: (partage: string) => `Partage : ${partage}.`,
  caisse: (somme: string) => `Caisse : ${somme}.`,
  cotisation: (jours: number) => (jours <= 1 ? "Cotisation : à payer demain." : `Cotisation : à payer dans ${jours} jours.`),
  sansCotisation: "Sans plaque, aucune cotisation.",
  /** La loyauté d'un membre, sans le chiffre. */
  humeur: { suit: "suit volontiers", discute: "suit, mais le dit quand quelque chose lui déplaît", part: "pense à partir" },
  place: { with: null, following: "marche à la suite", in_town: "reste à la ville" },
  phrases: {
    inscrire: "Je m'inscris à la guilde.",
    tableau: "Je lis le tableau de la guilde.",
    fonder: "Je fonde une compagnie.",
    annonce: "Je cloue une annonce pour recruter des compagnons.",
    voir: "Je demande quelles compagnies il y a ici.",
    quitter: "Je quitte la compagnie.",
    laisser: (nom: string) => `Je dis à ${nom} : reste ici.`,
    reprendre: (nom: string) => `Je dis à ${nom} : reprends la route avec moi.`,
  },
} as const;

export const partageEnMots = (p: Partage): string => PARTAGE_FR[p];

/** Ce qu'un rang ouvre et que le jeu applique aujourd'hui ; les autres droits attendent leur mécanique, et ne se promettent pas. */
export const DROIT_FR: Partial<Record<Droit, string>> = {
  notice_board: "prendre une affiche au comptoir",
  gate_toll_free: "passer la porte sans payer le péage",
  chest_credit: "emprunter au coffre un mois de vie modeste",
  hall_lodging: "dormir à la salle sans payer",
  no_dues: "ne plus devoir de cotisation",
};

export const STATUT_FR: Readonly<Record<StatutDeGuilde, string>> = {
  banned: "interdite ici",
  state_run: "tenue par l'État",
  chartered: "à charte",
  tolerated: "tolérée",
};
