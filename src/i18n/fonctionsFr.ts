import type { CompteDeSaison, Incident } from "@/src/core/fonctions/comptes";
import type { Fonction, FonctionTenue, Objet } from "@/src/core/fonctions/fonction";
import type { RefusDePrendre } from "@/src/core/fonctions/registre";
import { formatCpFr } from "./fr";

/** V4-293 (`specs/societes.md` §12.2) — ce que l'on tient, dit au récit et sur l'écran du MJ. Les montants viennent du compte. */

export const OBJET_FR: Readonly<Record<Objet, string>> = {
  home: "une maison à mener", house: "une maison", land: "une terre", shop: "une échoppe", ship: "un navire", herd: "un troupeau", shares: "des parts",
  inn: "une auberge", store: "un commerce", workshop: "un atelier", people: "des personnes employées", band: "une compagnie",
  guild: "un corps de métier", temple: "un temple", school: "une école", counter: "un comptoir", refuge: "un refuge",
  judge: "une charge de juge", guard: "le commandement de la garde", collector: "la perception de l'impôt", council: "un siège au conseil",
  fief: "un fief", state: "un État", regency: "une régence",
};

const INCIDENT_FR: Readonly<Record<Incident, string>> = {
  unpaid_rent: "un loyer n'est pas rentré", repairs: "il a fallu réparer", fire: "le feu a pris", slow_season: "la saison a été creuse", theft: "on a volé", departure: "quelqu'un est parti",
  work_stopped: "le travail s'est arrêté", wounds: "il y a eu des blessures à soigner", quarrel: "on s'est querellé", complaint: "on s'est plaint", withheld_dues: "une part de ce qui est dû a été retenue",
};
const enListe = (mots: readonly string[]) => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`);

/** Les saisons qui viennent d'être comptées, pour une fonction : en une phrase. */
export function phraseDesSaisons(tenue: FonctionTenue, comptes: readonly CompteDeSaison[], bourseCp: number): string {
  const saisons = comptes.length === 1 ? "la saison" : `${comptes.length} saisons`;
  const vus = [...new Set(comptes.flatMap((c) => c.incidents))].map((i) => INCIDENT_FR[i]);
  const caisse = comptes[0]?.caisse;
  const solde = comptes.reduce((n, c) => n + c.soldeCp, 0);
  const argent =
    caisse === "treasury"
      ? "les comptes vont au trésor"
      : caisse === "coffer"
        ? `le coffre contient ${formatCpFr(tenue.coffreCp)}`
        : bourseCp > 0
          ? `le personnage reçoit ${formatCpFr(bourseCp)}`
          : bourseCp < 0
            ? `le personnage paie ${formatCpFr(-bourseCp)}`
            : solde === 0
              ? "rien à recevoir ni à payer"
              : "rien n'entre dans la bourse";
  const du = tenue.duCp > 0 ? ` ; restent dus ${formatCpFr(tenue.duCp)}` : "";
  return `${tenue.fonction.nom}, ${saisons} : ${argent}${du}${vus.length > 0 ? ` (${enListe(vus)})` : ""}.`;
}

/** Ce que la frise en dira. */
export const titreDeFonction = (quoi: "fonction_prise" | "fonction_perdue", qui: string, f: Pick<Fonction, "nom">): string =>
  (quoi === "fonction_prise" ? `${qui} tient désormais : ${f.nom}` : `${qui} ne tient plus : ${f.nom}`).slice(0, 300);

export const REFUS_DE_DONNER_FR: Readonly<Record<RefusDePrendre | "sans_scene" | "sans_ville" | "sans_personnage" | "inconnue" | "sans_calendrier", string>> = {
  deja: "Ce personnage tient déjà cette fonction.",
  trop: "Ce personnage tient déjà tout ce qu'une personne peut tenir.",
  invalide: "Ce genre de fonction ne tient pas cela.",
  sans_scene: "La campagne n'a pas encore de scène.",
  sans_ville: "La scène n'est pas dans une ville.",
  sans_personnage: "Ce personnage n'est pas de la campagne.",
  inconnue: "Ce personnage ne tient pas cette fonction.",
  sans_calendrier: "Le calendrier du monde ne dit pas l'année.",
};
