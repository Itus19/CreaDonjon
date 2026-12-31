import type { FinancesDeVille } from "@/src/core/worldgen/financesPresentes";
import type { PorteDuSoin, SoinOffert } from "@/src/core/worldgen/finances";
import { engagementsOuverts, type JourneeEnVille, type SuiteDesDevoirs } from "@/src/core/rules/devoirs";
import type { Devoirs, GenreDeService } from "@/src/core/rules/devoirsEtat";
import { formatCpFr } from "./fr";
import { PORTE_DU_SOIN_FR } from "./financesFr";

/**
 * V4-342 (`specs/societes.md` §7.8) — ce que le pouvoir demande au personnage et
 * ce qu'il en fait, dit en mots : des faits pour la plume, et les lignes de
 * « Tes devoirs ». Tous les montants viennent des règles.
 */

const QUI_PERCOIT: Readonly<Record<FinancesDeVille["collector"], string>> = {
  agents: "Un agent du pouvoir",
  farmed: "Un fermier d'impôt, qui a payé d'avance et se rembourse sur les gens,",
  houses: "L'intendance d'une grande maison",
  communes: "Quelqu'un de la commune",
};
const POUR_QUOI: Readonly<Record<FinancesDeVille["base"], string>> = {
  heads: "pour sa tête",
  land: "pour la terre",
  harvest: "pour la récolte",
  gates: "pour l'année",
  sales: "pour l'année",
  trades: "pour son métier",
};
const EN_QUOI: Readonly<Record<FinancesDeVille["form"], string>> = { coin: "", kind: ", à payer en nature ou pour sa valeur", labour: "" };
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

export function phraseDuPercepteur(f: FinancesDeVille, impot: NonNullable<Devoirs["impot"]>, jour: number): string {
  const delai = `Il a ${pluriel(Math.max(0, impot.limite - jour), "jour")} pour s'en acquitter.`;
  if (impot.jours > 0) return `${QUI_PERCOIT[f.collector]} se présente au personnage : on lui réclame ${pluriel(impot.jours, "journée")} de travail pour l'année, ou ${formatCpFr(impot.montantCp)} pour les racheter. ${delai}`;
  return `${QUI_PERCOIT[f.collector]} se présente au personnage : on lui réclame ${formatCpFr(impot.montantCp)} ${POUR_QUOI[f.base]}${EN_QUOI[f.form]}. ${delai}`;
}

const DELIT_DIT = { fraud: "n'a pas payé son impôt dans le délai", desertion: "ne s'est pas présenté sous les armes", perjury: "a rompu son serment à la maison qu'il servait" } as const;
export const phraseDuDelit = (delit: keyof typeof DELIT_DIT, poursuivi: boolean): string => `Le personnage ${DELIT_DIT[delit]}. ${poursuivi ? "La garde le cherche pour cela." : "Personne ici n'en fait une affaire de justice, mais on s'en souviendra."}`;

const SERVICE_FINI: Readonly<Record<GenreDeService, string>> = {
  called: "Le personnage a servi son temps sous les armes : on le rend à ses affaires.",
  paid: "La saison de solde du personnage est finie : il peut se rengager, ou s'en aller.",
  mercenaries: "Le contrat du personnage avec la compagnie est fini.",
  sworn: "La campagne est finie : la maison rend le personnage à ses affaires, et le serment tient toujours.",
};

/** Une suite du temps, sauf le délit et l'impôt, qui ont leur propre phrase. */
export function phraseDeLaSuite(s: Exclude<SuiteDesDevoirs, { quoi: "delit" } | { quoi: "impot_du" }>, jour: number): string {
  switch (s.quoi) {
    case "journees_faites":
      return "Le personnage a fait ses journées de travail : il ne doit plus rien cette année.";
    case "appele":
      return s.jure
        ? `La guerre est là, et la maison à qui le personnage a juré l'appelle à la suivre. Il a ${pluriel(Math.max(0, s.limite - jour), "jour")} pour se présenter.`
        : `La guerre est là, et l'on appelle aux armes les gens d'ici : le personnage a ${pluriel(Math.max(0, s.limite - jour), "jour")} pour se présenter.`;
    case "appel_leve":
      return "La paix est faite : on n'appelle plus personne aux armes.";
    case "maison_refuse":
      return "Le trône appelle aux armes, et la maison à qui le personnage a juré refuse de venir : elle garde ses gens, et lui avec.";
    case "solde_en_retard":
      return `L'armée n'a pas payé le personnage : on lui doit ${formatCpFr(s.duCp)}. Dans les rangs, on gronde.`;
    case "service_fini":
      return SERVICE_FINI[s.genre];
    case "licencie":
      return "La guerre finie, on licencie la compagnie : le personnage est libre.";
  }
}
export const phraseDeLaSolde = (cp: number): string => `Le personnage touche sa solde : ${formatCpFr(cp)}.`;

export const DEVOIRS_FR = {
  impotPaye: (cp: number) => `Le personnage paie son impôt, ${formatCpFr(cp)} : on lui en donne quittance pour l'année.`,
  impotTropCher: (cp: number) => `Le personnage n'a pas les ${formatCpFr(cp)} qu'on lui réclame. On ne prend pas d'acompte.`,
  auTravail: (jours: number) => `Le personnage se met aux travaux de la ville : ${pluriel(jours, "journée")} à faire, une par jour passé ici.`,
  fraudeVaine: "Le personnage cache ce qu'il possède ; quelqu'un l'a vu, et l'a dit.",
  fraudeReussie: "Le personnage cache ce qu'il possède, et l'on repart sans rien lui prendre. On reviendra l'an prochain.",
  percepteurAchete: (cp: number) => `Contre ${formatCpFr(cp)}, le nom du personnage disparaît du registre pour cette année.`,
  percepteurHonnete: "Qui perçoit l'impôt ici ne se laisse pas acheter, et vient de comprendre que le personnage avait de quoi payer.",
  sert: "Le personnage se présente : on lui donne une place dans les rangs, et quarante jours à y tenir.",
  remplace: (cp: number) => `Contre ${formatCpFr(cp)}, quelqu'un part sous les armes à la place du personnage.`,
  pasDeRemplacant: "Ici, on ne paie pas quelqu'un pour se battre à sa place : c'est au personnage qu'on a demandé.",
  pasDeQuoiPayer: (cp: number) => `Le personnage n'a pas les ${formatCpFr(cp)} que demande qui partirait à sa place.`,
  engage: { paid: (cp: number) => `Le personnage s'engage pour une saison, à ${formatCpFr(cp)} par jour passé sous les armes.`, mercenaries: (cp: number) => `Le personnage signe avec une compagnie, à ${formatCpFr(cp)} par jour, le temps de la guerre.`, sworn: () => "Le personnage jure fidélité à une grande maison d'ici : quand elle ira à la guerre, il ira. Un serment n'a pas de terme." },
  dejaEngage: "Le personnage est déjà engagé : on ne sert pas deux fois.",
  personneNEngage: "Personne n'engage ici, de cette façon-là, aujourd'hui.",
  quitte: { paid: "Le personnage quitte les rangs.", called: "Le personnage quitte les rangs avant son temps.", mercenaries: "Le personnage rend son contrat à la compagnie : on ne lui doit rien, il ne doit rien.", sworn: "Le personnage reprend sa parole." } satisfies Record<GenreDeService, string>,
  quitteSansSolde: "Le personnage quitte une armée qui ne le paie plus. Personne ne lui court après : ceux qui le devraient ne sont pas payés non plus.",
  rienASoigner: "Le personnage n'a rien qui demande des soins.",
  dejaSoigne: "On a déjà fait aujourd'hui ce qu'on pouvait pour le personnage : le reste demande du repos.",
  tropCher: (cp: number) => `Le personnage n'a pas les ${formatCpFr(cp)} que coûte ce soin.`,
  templeFerme: "Le temple d'ici ne soigne que ses fidèles, et le personnage n'en est pas.",
  porteAbsente: "Cette porte-là n'existe pas ici, ou ne s'ouvre pas au personnage.",
  sort: "Un sort se demande à qui sait le lancer, au prix de sa table.",
  personneNeSoigne: "Personne ici ne soigne quelqu'un comme le personnage.",
  soigne: (porte: PorteDuSoin, cp: number, pv: number) => `Le personnage se fait soigner : ${PORTE_DU_SOIN_FR[porte]}, ${cp > 0 ? `contre ${formatCpFr(cp)}` : "sans rien payer"}.${pv > 0 ? ` Il regagne ${pv} PV.` : ""}`,
} as const;

/** « Qui soigne ici, et à quel prix : qui fait métier de guérir, 2 po ; le temple, sans rien payer. » */
export function phraseDesPortes(portes: readonly { soin: SoinOffert; prixCp: number | null }[], templeFerme: boolean): string {
  const dites = portes.map(({ soin, prixCp }) => `${PORTE_DU_SOIN_FR[soin.porte]}, ${prixCp === null ? "au prix du sort" : prixCp === 0 ? "sans rien payer" : formatCpFr(prixCp)}`);
  return `Qui peut soigner le personnage ici, et à quel prix : ${dites.join(" ; ")}.${templeFerme ? ` ${DEVOIRS_FR.templeFerme}` : ""}`;
}

// ——— « Tes devoirs », pour l'écran ————————————————————————————————————————————————

export type CleDeGesteDuDevoir = "payer" | "travailler" | "servir" | "remplacant" | "quitter" | "engager";
export interface LigneDeDevoir {
  ville: string;
  texte: string;
  gestes: { cle: CleDeGesteDuDevoir; phrase: string }[];
}

const SERVICE_EN_COURS: Readonly<Record<GenreDeService, string>> = { called: "Tu sers sous les armes", paid: "Tu es à la solde de l'armée d'ici", mercenaries: "Tu as signé avec une compagnie, le temps de la guerre", sworn: "Tu as juré fidélité à une grande maison" };
const S_ENGAGER = { paid: "Je m'engage à la solde de l'armée d'ici.", mercenaries: "Je m'engage dans une compagnie pour cette guerre.", sworn: "Je jure fidélité à une grande maison d'ici." } as const;

/** Ce qu'on lui demande et ce qu'il a promis, la ville où il se trouve d'abord. Les gestes ne valent que sur place. */
export function lignesDesDevoirs(d: Devoirs, p: { jour: number; ici: Pick<JourneeEnVille, "cityId" | "finances" | "guerre"> | null; villeDe: (id: string) => string }): LigneDeDevoir[] {
  const lignes: LigneDeDevoir[] = [];
  const ligne = (cityId: string, texte: string, gestes: LigneDeDevoir["gestes"]) => lignes.push({ ville: p.villeDe(cityId), texte, gestes: p.ici?.cityId === cityId ? gestes : [] });
  const reste = (limite: number) => (limite >= p.jour ? `encore ${pluriel(limite - p.jour, "jour")}` : "le délai est passé");
  if (d.appel) {
    ligne(d.appel.cityId, `${d.appel.jure ? "La maison à qui tu as juré t'appelle à la guerre" : "On t'appelle aux armes"} : ${reste(d.appel.limite)} pour te présenter.`, [
      { cle: "servir", phrase: "Je réponds à l'appel aux armes." },
      ...(d.appel.jure ? [] : [{ cle: "remplacant" as const, phrase: "Je paie quelqu'un pour servir à ma place." }]),
    ]);
  }
  if (d.impot) {
    const { jours, faits, montantCp, enCours, limite } = d.impot;
    const texte = enCours ? `Tu fais tes journées pour la ville : ${faits} sur ${jours}.` : jours > 0 ? `On te réclame ${pluriel(jours, "journée")} de travail, ou ${formatCpFr(montantCp)} : ${reste(limite)}.` : `On te réclame l'impôt de l'année, ${formatCpFr(montantCp)} : ${reste(limite)}.`;
    ligne(d.impot.cityId, texte, [...(jours > 0 && !enCours ? [{ cle: "travailler" as const, phrase: "Je fais mes journées de corvée." }] : []), { cle: "payer", phrase: jours > 0 ? "Je rachète mes journées de corvée." : "Je paie mon impôt." }]);
  }
  if (d.service) {
    const { genre, jours, faits, duCp } = d.service;
    ligne(d.service.cityId, `${SERVICE_EN_COURS[genre]}${jours === null ? "" : `, ${pluriel(Math.max(0, jours - faits), "jour")} encore`}.${duCp > 0 ? ` On te doit ${formatCpFr(duCp)} de solde.` : ""}`, [{ cle: "quitter", phrase: genre === "sworn" ? "Je romps mon serment." : genre === "mercenaries" ? "Je quitte la compagnie." : "Je quitte l'armée." }]);
  } else if (p.ici && !d.appel) {
    for (const genre of engagementsOuverts(p.ici)) if (genre !== "sworn" || d.habite?.cityId === p.ici.cityId) ligne(p.ici.cityId, OU_L_ON_ENGAGE[genre], [{ cle: "engager", phrase: S_ENGAGER[genre] }]);
  }
  return lignes;
}
const OU_L_ON_ENGAGE = { paid: "L'armée d'ici engage, à la solde.", mercenaries: "Une compagnie engage, le temps de la guerre.", sworn: "Les grandes maisons d'ici cherchent des gens qui leur jurent." } as const;
