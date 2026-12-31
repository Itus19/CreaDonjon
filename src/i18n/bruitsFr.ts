import { formatCpFr } from "./fr";
import type { Biais, Effet, Voix } from "../core/worldgen/voix";
import type { Bruit } from "../core/rules/bruitsEtat";
import { phraseDansLaBouche } from "./voixFr";

/**
 * V4-348 (`specs/societes.md` §9.7) — les mots des bruits : ce qui s'en dit en
 * ville, ce que répond le moteur à qui en lance un, et la carte « Tes bruits ».
 * Jamais s'il est vrai : cela, seul le moteur le sait (règle 5).
 */

const sansPoint = (s: string): string => s.replace(/[.\s]+$/, "");

/** Le bruit, dans la bouche de la voix qui le porte. */
export function phraseDuBruit(b: Pick<Bruit, "dit" | "ville" | "sujet" | "blesse">, d: { voix: Voix; biais: Biais; loin: boolean }): string {
  const effet: Effet = b.sujet.genre !== "power" && b.sujet.genre !== "faith" ? "none" : b.blesse ? "wounds" : "serves";
  return phraseDansLaBouche(d.loin ? `à ${b.ville}, on dit ceci : ${sansPoint(b.dit)}` : b.dit, { voix: d.voix, biais: d.biais, interet: { pouvoir: effet, foi: "none", sujet: null } });
}
export const PHRASE_DU_BRUIT_ETOUFFE = (phrase: string): string => `${phrase} On a voulu le faire taire, dit-on : c'est donc que c'est vrai.`;
export const phraseDuDementi = (b: Pick<Bruit, "dit" | "sujet">, d: { tenu: boolean; par: "pc" | "target" }): string =>
  `${d.par === "target" ? `On fait démentir (${b.sujet.nom})` : "On dément"} ce qui se disait, « ${sansPoint(b.dit)} » : ${d.tenu ? "les gens l'admettent, le bruit était faux" : "peu de gens y croient, et le bruit court toujours"}.`;

const PAR_LA_VOIX: Readonly<Record<Voix, string>> = { market: "au marché", crier: "par le crieur", pedlars: "par les bardes et les colporteurs", stage: "sur les tréteaux", sermon: "au prêche", letters: "par lettre", placards: "sur les murs" };
const PERSONNE: Readonly<Record<Voix, string>> = { market: "aucun marché", crier: "aucun crieur à payer", pedlars: "ni barde ni colporteur", stage: "aucune troupe", sermon: "aucun prêche", letters: "personne pour porter une lettre", placards: "presque personne qui sache lire un placard" };

/** Ce que le moteur répond au geste. */
export const BRUIT_FR = {
  queDire: "Le personnage n'a pas dit ce qu'il voulait faire dire : il faut le préciser (« que… »).",
  absent: (v: Voix) => `Il n'y a ici ${PERSONNE[v]} : le bruit ne part pas ainsi.`,
  refuse: (v: Voix) => `${v === "sermon" ? "On ne prêche pas contre sa propre foi" : v === "stage" ? "La troupe joue par la permission du pouvoir" : "Le crieur parle pour le pouvoir"} : on refuse de le dire, et l'argent avec.`,
  tropCher: (cp: number) => `On demande ${formatCpFr(cp)} : la bourse du personnage n'y suffit pas.`,
  dejaCeJour: "Le personnage a déjà essayé aujourd'hui, ici : on ne l'écouterait pas mieux.",
  dejaDit: "Le personnage a déjà fait dire cela ici : le redire n'y change rien.",
  lance: (v: Voix, dit: string, cp: number) => `Un bruit part ${PAR_LA_VOIX[v]} : « ${sansPoint(dit)} ». Il va courir la ville, puis les routes.${cp > 0 ? ` Il en a coûté ${formatCpFr(cp)}.` : ""}`,
  lettre: (ville: string, cp: number) => `La lettre part pour ${ville}. Elle dira exactement ce qu'elle dit, et à personne d'autre.${cp > 0 ? ` Le port coûte ${formatCpFr(cp)}.` : ""}`,
  villeInconnue: "Aucune route connue ne mène une lettre à cet endroit : elle ne part pas.",
  nePrendPas: (preche: boolean) => (preche ? "On refuse de le dire au prêche : les mots du personnage n'ont pas convaincu." : "Le bruit ne prend pas : on hausse les épaules, et l'on passe à autre chose."),
  rienADementir: "Aucun bruit ne court ici, que le personnage puisse démentir.",
  dementi: (dit: string, tenu: boolean, preuve: boolean) => (tenu ? `${preuve ? "Le personnage a de quoi le prouver, et on le croit" : "Le personnage est cru"} : on cesse de dire « ${sansPoint(dit)} ». Le démenti suivra la même route que le bruit.` : `Le personnage dément, mais on ne le croit pas : on dit toujours « ${sansPoint(dit)} ».`),
  tu: (dit: string, cp: number) => `Ceux qui disaient « ${sansPoint(dit)} » se taisent${cp > 0 ? `, pour ${formatCpFr(cp)}` : ", par peur"}. Si l'on apprend qu'on les a fait taire, le bruit repartira deux fois plus fort.`,
  neSeTaitPas: "La menace ne prend pas : on en parle encore, et de la menace avec.",
  rienAFaireTaire: "Aucun bruit ne court ici, que le personnage puisse faire taire.",
  pris: (puni: boolean) => (puni ? "On a vu le personnage coller le placard : la garde sait à qui s'en prendre. C'est de la sédition." : "On a vu le personnage coller le placard : la garde l'arrache et laisse courir."),
  ouvert: "Ici, on ouvre les lettres : celle du personnage a été lue. C'est de la sédition.",
  fuite: (dit: string) => `On a su que quelqu'un avait payé ou menacé pour faire taire un bruit : « ${sansPoint(dit)} » repart, deux fois plus fort.`,
  decouvert: (nom: string, dit: string) => `On a remonté le bruit « ${sansPoint(dit)} » jusqu'au personnage. L'affaire est connue de la personne ou du groupe visé (${nom}), et ne sera pas pardonnée.`,
  fraude: (ville: string) => `À ${ville}, un faux bruit est une fraude : la loi poursuit le personnage.`,
  riposte: (dit: string) => `En retour, un bruit court maintenant sur le personnage : « ${sansPoint(dit)} ».`,
} as const;

/** Ce qu'on répand sur qui a répandu le premier bruit : un mensonge, tant que le moteur ne tient rien de tel. */
export const ditDeLaRiposte = (nomDuPersonnage: string): string => `${nomDuPersonnage} vend des mensonges à qui les paie`.slice(0, 200);

/** Le souvenir que garde une personne, écrit au wiki de ses sentiments. */
export const SOUVENIR_DU_BRUIT = {
  sujet: (dit: string) => `A su que le personnage faisait dire de lui : « ${sansPoint(dit)} ».`.slice(0, 300),
  entendu: (dit: string) => `A entendu dire : « ${sansPoint(dit)} ».`.slice(0, 300),
} as const;

// ——— La carte « Tes bruits » ———————————————————————————————————————————————————

export type GesteDeBruit = "courir" | "crieur" | "barde" | "troupe" | "placard" | "precher" | "dementir" | "taire";
export interface LigneDeBruit {
  ville?: string;
  texte: string;
  gestes: { cle: GesteDeBruit; phrase: string }[];
}
const PHRASE_DE_LA_VOIX: Readonly<Record<Exclude<Voix, "letters">, { cle: GesteDeBruit; phrase: string }>> = {
  market: { cle: "courir", phrase: "Je fais courir le bruit que " },
  crier: { cle: "crieur", phrase: "Je paie un crieur pour annoncer que " },
  pedlars: { cle: "barde", phrase: "Je paie un barde pour raconter que " },
  stage: { cle: "troupe", phrase: "Je paie une troupe pour jouer que " },
  placards: { cle: "placard", phrase: "Je placarde que " },
  sermon: { cle: "precher", phrase: "Je demande de prêcher que " },
};

export function lignesDesBruits(p: { ici: { nom: string; voix: readonly { voix: Voix; prixCp: number }[] } | null; bruits: readonly { dit: string; ville: string; voix: Voix; duPersonnage: boolean; ici: boolean; etat: "runs" | "denied" | "doubted" | "hushed" | "travels" }[] }): LigneDeBruit[] {
  const lignes = p.bruits.map((b): LigneDeBruit => {
    const etat = { runs: "On le dit ici.", denied: "On l'a démenti, et l'on n'y croit plus.", doubted: "On l'a démenti, mais il court toujours.", hushed: "Personne n'ose plus le dire.", travels: `Il est parti de ${b.ville}.` }[b.etat];
    const vif = b.ici && (b.etat === "runs" || b.etat === "doubted");
    const mots = `« ${sansPoint(b.dit)} »`;
    return { texte: `${b.duPersonnage ? "Tu fais dire" : "On dit"}, ${PAR_LA_VOIX[b.voix]} : ${mots}. ${etat}`, gestes: vif ? [...(b.etat === "runs" ? [{ cle: "dementir" as const, phrase: `Je démens le bruit : ${mots}.` }] : []), { cle: "taire" as const, phrase: `Je paie pour faire taire le bruit : ${mots}.` }] : [] };
  });
  if (!p.ici) return lignes;
  const voix = p.ici.voix.flatMap((v) => (v.voix === "letters" ? [] : [{ ...PHRASE_DE_LA_VOIX[v.voix], voix: v.voix, prixCp: v.prixCp }]));
  if (voix.length === 0) return lignes;
  const prix = voix.filter((v) => v.prixCp > 0).map((v) => `${PAR_LA_VOIX[v.voix]}, ${formatCpFr(v.prixCp)}`);
  return [{ ville: p.ici.nom, texte: `Tu peux faire dire une chose ici${prix.length > 0 ? ` (${prix.join(" ; ")})` : ""}.`, gestes: voix.map(({ cle, phrase }) => ({ cle, phrase })) }, ...lignes];
}
