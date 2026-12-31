import { z } from "zod";
import type { FaitADire } from "../plume/fait";
import { formatCpFr } from "../../i18n/fr";
import { PALIERS_DE_VIE, SERVICES_SRD, type PalierDeVie, type TablesDeServices } from "./servicesSrd";

/**
 * V4-97 — Le train de vie (SRD 5.2.1, « Équipement ») : chaque jour coûte le
 * prix du palier choisi, et se règle toutes les sept nuits. Le SRD ne lui
 * donne aucune conséquence chiffrée : le moteur tient les comptes, et le
 * palier vécu se raconte et colore l'accueil des PNJ (ADR 0148 : l'IA conte
 * ce que le moteur a décidé).
 *
 * Comme la faim et la soif (`survival.ts`), aucune jauge stockée : l'état
 * garde des faits (le jour compté, les jours et le dû depuis le dernier
 * règlement, la nuit payée aujourd'hui à l'auberge, le palier vraiment vécu).
 *
 * Lecture retenue du ticket : le dû s'accumule jour par jour, au palier du
 * moment, et se règle à la septième nuit. Dix jours coûtent donc dix fois le
 * prix du jour : sept réglés, trois dus. Une nuit déjà payée à l'auberge est
 * retirée de sa journée (le train de vie couvre le logement, on ne paie pas
 * deux fois). Une bourse trop courte ne fait pas de dette : la semaine se vit
 * au plus haut palier qu'elle peut payer, et le fait le dit.
 *
 * Module PUR.
 */

export const JOURS_PAR_REGLEMENT = 7;
/** Au-delà, un saut de temps ne compte plus jour par jour (même borne que la survie). */
const JOURS_MAX_PAR_BILAN = 400;

export interface TrainDeVieEtat {
  /** Le jour du monde jusqu'auquel tout est compté (exclu : la journée en cours). */
  jour: number;
  /** Jours finis depuis le dernier règlement. */
  jours: number;
  /** Ce qu'ils coûtent, en cuivre. */
  dusCp: number;
  /** Ce qu'une nuit à l'auberge a déjà coûté aujourd'hui. */
  logementCp: number;
  /** Le palier choisi au dernier compte (le réglage de la partie). */
  palier: PalierDeVie;
  /** Le palier vécu à la dernière semaine réglée ; absent avant le premier règlement. */
  vecu?: PalierDeVie;
}

export const zTrainDeVieEtat = z.object({
  jour: z.number().int().min(0),
  jours: z.number().int().min(0).max(JOURS_PAR_REGLEMENT),
  dusCp: z.number().int().min(0),
  logementCp: z.number().int().min(0),
  palier: z.enum(PALIERS_DE_VIE),
  vecu: z.enum(PALIERS_DE_VIE).optional(),
});

export const PALIER_LIBELLE_FR: Record<PalierDeVie, string> = {
  mendiant: "mendiant",
  miserable: "misérable",
  pauvre: "pauvre",
  modeste: "modeste",
  confortable: "confortable",
  riche: "riche",
  aristocratique: "aristocratique",
};

export function trainDeVieDuJour(jour: number, palier: PalierDeVie): TrainDeVieEtat {
  return { jour, jours: 0, dusCp: 0, logementCp: 0, palier };
}

/** Une nuit achetée à l'auberge aujourd'hui : retirée du train de vie de la journée. */
export function logementPaye(etat: TrainDeVieEtat, cp: number): TrainDeVieEtat {
  return { ...etat, logementCp: etat.logementCp + Math.max(0, Math.round(cp)) };
}

export interface ReglementDeVie {
  payeCp: number;
  vecu: PalierDeVie;
  /** Vrai quand la bourse n'a pas suffi au palier choisi. */
  descendu: boolean;
}

/**
 * Le règlement d'une semaine. La part de la nuit d'auberge retirée se garde
 * à l'identique si l'on descend de palier (elle a été payée de toute façon).
 */
export function reglerLaSemaine(p: { etat: TrainDeVieEtat; palier: PalierDeVie; bourseCp: number; tables?: TablesDeServices }): ReglementDeVie {
  const tables = p.tables ?? SERVICES_SRD;
  if (p.bourseCp >= p.etat.dusCp) return { payeCp: p.etat.dusCp, vecu: p.palier, descendu: false };
  const deduit = p.etat.jours * tables.trainDeVieCp[p.palier] - p.etat.dusCp;
  for (let i = PALIERS_DE_VIE.indexOf(p.palier) - 1; i >= 0; i--) {
    const palier = PALIERS_DE_VIE[i]!;
    const cout = Math.max(0, p.etat.jours * tables.trainDeVieCp[palier] - deduit);
    if (cout <= p.bourseCp) return { payeCp: cout, vecu: palier, descendu: true };
  }
  return { payeCp: 0, vecu: "mendiant", descendu: true };
}

export function phraseDuReglement(r: ReglementDeVie, palier: PalierDeVie): string {
  const prix = r.payeCp > 0 ? `, ${formatCpFr(r.payeCp)}` : ", sans rien payer";
  if (!r.descendu) return `Sept nuits passent : le train de vie ${PALIER_LIBELLE_FR[palier]} est réglé${prix}.`;
  return `Sept nuits passent : pas de quoi vivre en ${PALIER_LIBELLE_FR[palier]} ; la semaine se vit ${PALIER_LIBELLE_FR[r.vecu]}${prix}.`;
}

/**
 * Chaque minuit passé depuis `etat.jour` : la journée coûte le prix du
 * palier, moins la nuit d'auberge payée ce jour-là. À la septième, la
 * semaine se règle sur la bourse (qui baisse d'une semaine à l'autre).
 */
export function finirLesJoursDeVie(p: { etat: TrainDeVieEtat; jour: number; palier: PalierDeVie; bourseCp: number; /** V4-331 : ce que la maison où il vit lui donne chaque jour. */ nourriCp?: number; /** V4-350 : ce que vaut par jour le toit qu'il a en ville. Le gîte ne se retire qu'une fois, même s'il a aussi payé une nuit d'auberge. */ giteCp?: number; tables?: TablesDeServices }): {
  etat: TrainDeVieEtat;
  payeCp: number;
  faits: FaitADire[];
} {
  const tables = p.tables ?? SERVICES_SRD;
  let etat: TrainDeVieEtat = { ...p.etat, palier: p.palier };
  let bourse = p.bourseCp;
  let payeCp = 0;
  const faits: FaitADire[] = [];
  const fin = Math.min(p.jour, etat.jour + JOURS_MAX_PAR_BILAN);
  while (etat.jour < fin) {
    const duJour = Math.max(0, tables.trainDeVieCp[p.palier] - Math.max(etat.logementCp, p.giteCp ?? 0) - (p.nourriCp ?? 0));
    etat = { ...etat, jour: etat.jour + 1, jours: etat.jours + 1, dusCp: etat.dusCp + duJour, logementCp: 0 };
    if (etat.jours >= JOURS_PAR_REGLEMENT) {
      const r = reglerLaSemaine({ etat, palier: p.palier, bourseCp: bourse, tables });
      bourse -= r.payeCp;
      payeCp += r.payeCp;
      faits.push({ sorte: "train_de_vie", moyen: { cle: r.vecu, nom: "" }, issue: r.descendu ? "echec" : "reussite", mesures: { pc: r.payeCp }, texte: phraseDuReglement(r, p.palier) });
      etat = { jour: etat.jour, jours: 0, dusCp: 0, logementCp: 0, palier: p.palier, vecu: r.vecu };
    }
  }
  if (etat.jour < p.jour) etat = { ...etat, jour: p.jour };
  return { etat, payeCp, faits };
}

/** Ce que la narration reçoit, dans l'état du personnage : le palier vécu, qui se voit à la mise et à l'accueil. */
export function phraseTrainDeVie(etat: TrainDeVieEtat): string {
  return `train de vie ${PALIER_LIBELLE_FR[etat.vecu ?? etat.palier]}, qui se voit à sa mise et à l'accueil qu'on lui fait`;
}
