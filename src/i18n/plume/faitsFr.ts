import type { FaitNarrable, Issue, SorteDeFait } from "@/src/core/plume/fait";

/**
 * V4-303 — La phrase par défaut de chaque sorte de fait : celle que les
 * services écrivaient en dur. Elle porte TOUS les chiffres, sans rien
 * romancer, et l'écran sait en retirer le seuil et l'issue (`factSansIssue`).
 */
type F = Omit<FaitNarrable, "id">;

const qui = (f: F) => f.acteur?.nom ?? "Le personnage";
const quoi = (f: F) => f.moyen?.nom ?? "";
const reussi = (i: Issue | undefined) => i === "reussite" || i === "critique";
const contre = (f: F) => `${f.mesures?.total} contre DD ${f.mesures?.dd}`;
const parmi = (...morceaux: (string | undefined)[]) => {
  const dits = morceaux.filter((m) => m);
  return dits.length > 0 ? ` (${dits.join(", ")})` : "";
};
const auSoleil = (f: F) => (f.circonstances?.includes("plein_soleil") ? ", en plein soleil, avec désavantage" : "");

export const PHRASES_DES_FAITS: Readonly<Record<SorteDeFait, (f: F) => string>> = {
  action_libre: (f) => `${qui(f)} : ${f.texte ?? ""}`,
  jet: (f) =>
    `${qui(f)} — ${quoi(f)}${f.cible ? ` sur ${f.cible.nom}` : ""} : ${f.mesures?.total}${parmi(f.mesures?.de === undefined ? undefined : `dé : ${f.mesures.de}`, f.chiffres)}` +
    `${f.mesures?.dd === undefined ? "" : ` contre DD ${f.mesures.dd}${parmi(f.seuil)}`}${f.issue ? ` — ${reussi(f.issue) ? "réussite" : "échec"}` : ""}.`,
  reussite_evidente: (f) => `Réussite sans jet : action évidente pour ${qui(f)}.`,
  reussite_automatique: (f) => `${quoi(f)} : réussite automatique contre DD ${f.mesures?.dd}.`,
  echec_automatique: (f) => `${quoi(f)} : échec automatique, ${f.texte ?? ""}.`,
  sans_jet: () => "Joué sans jet, au choix de la personne qui joue.",
  tentative: (f) => `Issue décidée par le moteur : ${qui(f)} tente de ${quoi(f)} (DD ${f.mesures?.dd}${auSoleil(f)}) — ${reussi(f.issue) ? "réussite" : "échec"}.`,
  // Ni l'issue ni le DD : le fait ne les porte pas non plus (V3.2-80).
  tentative_secrete: (f) => `Issue décidée par le moteur : ${qui(f)} tente de ${quoi(f)} ${f.cible?.nom ?? ""}${auSoleil(f)} ; ce que cela lui apprend reste secret.`,
  piste_effacee: (f) => `Issue décidée par le moteur : ${qui(f)} tente de pister, mais ${quoi(f)} ne laisse aucune trace à suivre — échec.`,
  desamorcage: (f) => {
    if (f.mesures?.total === undefined) return `${qui(f)} neutralise ${f.cible?.nom ?? ""} : ${quoi(f)}.`;
    return `${qui(f)} ${reussi(f.issue) ? "réussit" : "échoue"} à ${quoi(f)} (${contre(f)})${f.circonstances?.includes("piege_declenche") ? " et déclenche le piège" : ""}.`;
  },
  desamorcage_vain: (f) => `${f.texte ?? ""}.`,
  rien_a_desamorcer: (f) => `${qui(f)} ne trouve rien à neutraliser ici : ne dis pas s'il y avait un piège.`,
  degagement: (f) => `${qui(f)} ${reussi(f.issue) ? `se dégage du ${f.cible?.nom ?? ""}` : `se débat dans le ${f.cible?.nom ?? ""} sans s'en dégager`} (${quoi(f)} ${contre(f)}).`,
};
