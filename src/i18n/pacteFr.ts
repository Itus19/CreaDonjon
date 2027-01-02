import type { RefusDePacte, RefusDePuiser } from "@/src/core/rules/pacte";
import type { LexiqueDeGestes } from "@/src/core/psyche/gestesDuTour";
import type { TermeDeGeste } from "./gestesFr";

/** V5-35 — le pacte avec une puissance, dit en mots. Le noyau décide, ce fichier ne fait que dire. */
const points = (n: number): string => `${n} point${n > 1 ? "s" : ""}`;

/** Le poids d'une dette, en mots. */
const POIDS = ["", "une petite dette", "une dette", "une lourde dette", "une très lourde dette", "une dette écrasante"] as const;
export const direLaDette = (poids: number): string => POIDS[poids] ?? POIDS[5];

export const PACTE_FR = {
  scelle: (qui: string, puissance: string, max: number) => `${qui} signe un pacte avec ${puissance} : ${points(max)} de crédit tout de suite, et un service à rendre dans l'année.`,
  sort: (qui: string, sort: string, puissance: string, n: number, reste: number) => (n > 0 ? `${puissance} prête ${sort} à ${qui} : ${points(n)} de crédit, il en reste ${reste}.` : `${puissance} prête ${sort} à ${qui} sans rien compter.`),
  davantage: (qui: string, puissance: string, max: number, poids: number) => `${puissance} prête davantage à ${qui} : ${points(max)} de crédit, et ${direLaDette(poids)}.`,
  reclame: (puissance: string, qui: string) => `${puissance} réclame à ${qui} le service promis : quelqu'un, en ville, parle en son nom.`,
  service: (titre: string, etapes: readonly string[]) => `Le service réclamé est proposé au personnage (« ${titre} ») : ${etapes.join(" ; ")}. Le refuser rompt le pacte.`,
  servi: (qui: string, puissance: string) => `${qui} a rendu le service : ${puissance} tient la dette pour payée, et son crédit est plein.`,
  rompu: (qui: string, puissance: string) => `${qui} rompt son pacte avec ${puissance} : plus aucun sort prêté, et une ennemie de plus.`,
  disparue: (qui: string, puissance: string) => `${puissance} n'est plus : le pacte de ${qui} se ferme, et personne ne réclame plus rien.`,
  personne: "Aucune puissance ne tient ces terres : il n'y a personne avec qui signer ici.",
  plusLa: "Cette puissance n'est plus.",
  autre: (puissance: string) => `Ici, c'est ${puissance} qui tient les terres : c'est avec elle qu'on signe.`,
  sans_regles: "Dans cette partie, aucun pacte ne donne de magie.",
};

export const REFUS_DE_PACTE_FR: Readonly<Record<RefusDePacte | RefusDePuiser, string>> = {
  deja_lie: "Un pacte est déjà signé : on n'en tient qu'un à la fois.",
  trahie: "Cette puissance n'oublie pas qu'on l'a trahie : elle ne signera plus.",
  dette_en_cours: "L'ancienne puissance n'a pas encore réclamé son dû : on ne signe pas ailleurs pour y échapper.",
  sans_pacte: "Aucun pacte n'est signé.",
  reclamee: "La puissance réclame déjà son dû : elle ne prêtera plus rien avant.",
  trop_lourde: "La dette est déjà trop lourde : la puissance ne prêtera plus rien avant d'être servie.",
  pleine: "Le crédit est plein : il n'y a rien de plus à demander.",
};

export type GesteDePacte = "sceller" | "puiser" | "rompre";
const t = (present: string, infinitif: string): TermeDeGeste => ({ present, infinitif });

/** Ce qu'on écrit pour signer, demander ou rompre, sans accents : la phrase se lit à plat. */
export const GESTES_DE_PACTE_FR: LexiqueDeGestes<GesteDePacte> = {
  sceller: {
    pronom: "tous",
    termes: [
      t("signe un pacte", "signer un pacte"), t("signe le pacte", "signer le pacte"), t("scelle un pacte", "sceller un pacte"), t("scelle le pacte", "sceller le pacte"),
      t("passe un pacte", "passer un pacte"), t("conclus un pacte", "conclure un pacte"), t("fais un pacte", "faire un pacte"), t("accepte le pacte", "accepter le pacte"),
    ],
  },
  puiser: { pronom: "tous", termes: [t("demande davantage a ma puissance", "demander davantage a ma puissance"), t("demande plus de pouvoir a ma puissance", "demander plus de pouvoir a ma puissance"), t("demande davantage de magie a", "demander davantage de magie a")] },
  rompre: { pronom: "tous", termes: [t("romps mon pacte", "rompre mon pacte"), t("romps le pacte", "rompre le pacte"), t("renie mon pacte", "renier mon pacte"), t("brise mon pacte", "briser mon pacte"), t("brise le pacte", "briser le pacte")] },
};

/** Ce que le solo propose d'écrire. */
export const PHRASE_DE_PACTE_FR = {
  sceller: (puissance: string) => `Je signe un pacte avec ${puissance}.`,
  puiser: (puissance: string) => `Je demande davantage de magie à ${puissance}.`,
  rompre: "Je romps mon pacte.",
};
