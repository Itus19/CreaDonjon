import { contre, nom, parmi, quoi, qui, reussi, type F, type Phrases } from "./morceaux";

/** Les jets et les gestes hors combat. */
const auSoleil = (f: F) => (f.circonstances?.includes("plein_soleil") ? ", en plein soleil, avec désavantage" : "");

export const JETS = {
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
  tentative_secrete: (f) => `Issue décidée par le moteur : ${qui(f)} tente de ${quoi(f)} ${nom(f.cible)}${auSoleil(f)} ; ce que cela lui apprend reste secret.`,
  piste_effacee: (f) => `Issue décidée par le moteur : ${qui(f)} tente de pister, mais ${quoi(f)} ne laisse aucune trace à suivre — échec.`,
  desamorcage: (f) => {
    if (f.mesures?.total === undefined) return `${qui(f)} neutralise ${nom(f.cible)} : ${quoi(f)}.`;
    return `${qui(f)} ${reussi(f.issue) ? "réussit" : "échoue"} à ${quoi(f)} (${contre(f)})${f.circonstances?.includes("piege_declenche") ? " et déclenche le piège" : ""}.`;
  },
  desamorcage_vain: (f) => `${f.texte ?? ""}.`,
  rien_a_desamorcer: (f) => `${qui(f)} ne trouve rien à neutraliser ici : ne dis pas s'il y avait un piège.`,
  degagement: (f) => `${qui(f)} ${reussi(f.issue) ? `se dégage du ${nom(f.cible)}` : `se débat dans le ${nom(f.cible)} sans s'en dégager`} (${quoi(f)} ${contre(f)}).`,
} satisfies Phrases;
