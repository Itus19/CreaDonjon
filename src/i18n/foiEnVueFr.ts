import type { ActeDeFoi } from "@/src/core/rules/foi";
import { ACTE_DE_FOI_FR } from "./foiFr";
import type { TermeDeGeste } from "./gestesFr";

/** V5-80 — la foi du personnage aux yeux des autres, dite en mots. Le noyau décide, ce fichier ne fait que dire. */
export const ACCUEILS_DE_FOI = ["own", "welcomed", "indifferent", "distrusted", "despised", "hunted"] as const;
export type AccueilDeFoi = (typeof ACCUEILS_DE_FOI)[number];

const ACCUEIL_FR: Readonly<Record<AccueilDeFoi, string>> = {
  own: "c'est la foi la plus suivie ici",
  welcomed: "on l'accueille volontiers ici",
  indifferent: "cela ne change rien pour les gens d'ici",
  distrusted: "on s'en méfie ici",
  despised: "on la méprise ici",
  hunted: "la loi la pourchasse ici",
};

/** « on la méprise ici, car elle honore le meurtre, que la loi punit ». */
export function direLAccueil(a: { accueil: AccueilDeFoi; delits: readonly ActeDeFoi[] }): string {
  const froid = a.accueil === "distrusted" || a.accueil === "despised" || a.accueil === "hunted";
  const cause = froid && a.delits[0] ? `, car elle honore ${ACTE_DE_FOI_FR[a.delits[0]].dit}, que la loi punit` : a.accueil === "distrusted" || a.accueil === "despised" ? ", car ce qu'elle demande heurte ce qu'on tient pour bon" : a.accueil === "welcomed" ? ", car elle dit ce que l'on pense déjà" : "";
  return `${ACCUEIL_FR[a.accueil]}${cause}`;
}

export type GesteDeFoiEnVue = "tell_faith" | "wear_sign" | "hide_sign" | "pray_in_secret";

export const PHRASE_DE_FOI_EN_VUE: Readonly<Record<GesteDeFoiEnVue, string>> = {
  tell_faith: "Je dis quelle est ma foi.",
  wear_sign: "Je porte le signe de ma foi.",
  hide_sign: "Je cache le signe de ma foi.",
  pray_in_secret: "Je prie en cachette.",
};

export const FOI_EN_VUE_FR = {
  signe: (qui: string, foi: string) => `${qui} porte le signe de sa foi (${foi}) bien en vue.`,
  cache: (qui: string) => `${qui} cache le signe de sa foi.`,
  secret: (qui: string) => `${qui} prie en cachette, et personne ne s'en aperçoit.`,
  surpris: (qui: string) => `${qui} prie en cachette, mais on s'en aperçoit.`,
  su: (qui: string, foi: string, accueil: string) => `On sait maintenant, ici, que ${qui} suit cette foi : ${foi}. Et ${accueil}.`,
  rumeur: (pnj: string, qui: string) => `À son attitude, ${pnj} a entendu dire quelle foi suit ${qui}.`,
  garde: (qui: string) => `Ce rite est un sacrilège aux yeux de la loi d'ici : la garde en saura quelque chose, et ${qui} devra en répondre.`,
  sansFoi: "Sa page ne dit aucune foi : écris-la dans l'encadré de la fiche, à la ligne « Foi ».",
  carte: (foi: string, e: { signe: boolean; su: boolean }) => `Ta foi : ${foi}. ${e.signe ? "Tu en portes le signe. " : ""}${e.su ? "On la connaît ici." : "Personne ici ne la connaît encore."}`,
};

const t = (present: string, infinitif: string): TermeDeGeste => ({ present, infinitif });
/** Sans accents : la phrase se lit à plat. */
export const GESTES_DE_FOI_EN_VUE_FR: Readonly<Record<"tell_faith" | "wear_sign" | "hide_sign", { termes: readonly TermeDeGeste[]; pronom: "tous" }>> = {
  tell_faith: {
    pronom: "tous",
    termes: [t("dis quelle est ma foi", "dire quelle est ma foi"), t("dis ma foi", "dire ma foi"), t("parle de ma foi", "parler de ma foi"), t("proclame ma foi", "proclamer ma foi"), t("avoue ma foi", "avouer ma foi"), t("confesse ma foi", "confesser ma foi"), t("revele ma foi", "reveler ma foi"), t("preche ma foi", "precher ma foi"), t("explique ma foi", "expliquer ma foi")],
  },
  wear_sign: {
    pronom: "tous",
    termes: ["le signe de ma foi", "le symbole de ma foi", "mon symbole sacre"].flatMap((x) => [t(`porte ${x}`, `porter ${x}`), t(`montre ${x}`, `montrer ${x}`), t(`arbore ${x}`, `arborer ${x}`), t(`sors ${x}`, `sortir ${x}`)]),
  },
  hide_sign: {
    pronom: "tous",
    termes: [...["le signe de ma foi", "le symbole de ma foi", "mon symbole sacre", "ma foi"].flatMap((x) => [t(`cache ${x}`, `cacher ${x}`), t(`dissimule ${x}`, `dissimuler ${x}`)]), ...["le signe de ma foi", "le symbole de ma foi", "mon symbole sacre"].flatMap((x) => [t(`retire ${x}`, `retirer ${x}`), t(`range ${x}`, `ranger ${x}`)]), t("tais ma foi", "taire ma foi")],
  },
};
