import { PERCEPTEURS, paieLImpot, type PersonneDevantLImpot, type PrixDuSoin } from "../worldgen/finances";
import type { FinancesDeVille } from "../worldgen/financesPresentes";
import type { Devoirs, GenreDeService, ServiceDArmes } from "./devoirsEtat";
import { gageDuJour } from "../economie/services";

/**
 * V4-342 (`specs/societes.md` §7.8) — ce que le pouvoir demande à une personne,
 * et ce qu'elle peut en faire : l'impôt de l'année, l'appel aux armes,
 * l'engagement, le prix du soin. Les mêmes règles pour le personnage et pour un
 * PNJ. Les nombres sont des choix maison (§7.10) ; tout prix part du train de
 * vie de la personne ou des gages du SRD, jamais d'un trésor ni d'un modèle.
 *
 * L'appelant pose l'état dans la scène : « Annuler ce tour » le défait. Module PUR.
 */

/** Un logis tenu plus d'une saison : on habite. */
export const JOURS_POUR_HABITER = 90;
/** L'impôt d'une année : autant de jours de son propre train de vie, avant ce que le percepteur ajoute. */
const JOURS_D_IMPOT = 10;
export const JOURS_DE_CORVEE = 10;
export const JOURS_POUR_PAYER = 30;
export const JOURS_DE_L_APPEL = 7;
export const JOURS_DU_SERVICE = 40;
const SAISON_A_LA_SOLDE = 90;
/** Autant de jours sans paraître, et l'on est tenu pour déserteur. */
export const MANQUES_AVANT_DESERTION = 10;
const GUERRES_RETENUES = 20;
/** Une compagnie paie le risque. */
const FACTEUR_DE_LA_COMPAGNIE = 1.5;
/** Un soldat sait un métier : le gage d'une personne qualifiée (SRD). */
export const SOLDE_DU_JOUR_CP = gageDuJour(null, true);
/** Pour les essais : une année ordinaire. */
export const ANS_D_ESSAI = 360;

export interface JourneeEnVille {
  cityId: string;
  finances: FinancesDeVille;
  /** La guerre que mène son État. */
  guerre: string | null;
  /** La maison à qui l'on a juré conteste le pouvoir au grand jour : elle ne vient pas à l'appel. */
  maisonRefuse: boolean;
  personne: PersonneDevantLImpot;
  /** Un jour de son train de vie. */
  jourCp: number;
}

export type SuiteDesDevoirs =
  | { quoi: "impot_du"; impot: NonNullable<Devoirs["impot"]> }
  | { quoi: "journees_faites" }
  | { quoi: "delit"; delit: "fraud" | "desertion" | "perjury" }
  | { quoi: "appele"; limite: number; jure: boolean }
  | { quoi: "appel_leve" }
  | { quoi: "maison_refuse" }
  | { quoi: "solde_en_retard"; duCp: number }
  | { quoi: "service_fini"; genre: GenreDeService }
  | { quoi: "licencie" };

export const nouveauxDevoirs = (jour: number): Devoirs => ({ jour, habite: null, guerres: [] });
const sans = <K extends keyof Devoirs>(d: Devoirs, ...cles: K[]): Omit<Devoirs, K> => Object.fromEntries(Object.entries(d).filter(([k]) => !(cles as string[]).includes(k))) as Omit<Devoirs, K>;
const sansImpot = (d: Devoirs): Devoirs => sans(d, "impot");
const sansAppel = (d: Devoirs): Devoirs => sans(d, "appel");
const sansService = (d: Devoirs): Devoirs => sans(d, "service");

/** Un logis tenu ici plus d'une saison. */
export const habiteIci = (d: Devoirs | undefined, cityId: string, jour: number): boolean => d?.habite?.cityId === cityId && jour - d.habite.depuis >= JOURS_POUR_HABITER;

/** Un péage et une taxe sur les ventes se paient à la porte et au comptoir : rien de plus à la fin de l'année. */
const SE_PAIE_AU_PASSAGE: ReadonlySet<string> = new Set(["gates", "sales"]);

/** Ce qu'une personne qui habite doit pour l'année ; `null` : rien. */
export function impotDeLAnnee(v: JourneeEnVille): { montantCp: number; jours: number } | null {
  const { finances: f, personne: p } = v;
  const corvee = f.form === "labour";
  if (!corvee && SE_PAIE_AU_PASSAGE.has(f.base)) return null;
  // Des journées se doivent par tête, quoi que l'on prenne par ailleurs.
  if (!paieLImpot(corvee ? "heads" : f.base, f.tenancy ? "tenancy" : "own_account", p)) return null;
  const montantCp = Math.round((JOURS_D_IMPOT * v.jourCp * PERCEPTEURS[f.collector].tort) / 10) * 10;
  return montantCp > 0 || corvee ? { montantCp, jours: corvee ? JOURS_DE_CORVEE : 0 } : null;
}

const APPELLE: ReadonlySet<string> = new Set(["all_adults", "all_free"]);

/**
 * Tous les jours passés depuis la dernière fois, à minuit. `ici` : la ville où
 * il se trouve, `null` sur la route ou là où l'on ne compte pas ainsi.
 * `residence` : celle où il tient un logis.
 */
export function passerLesJours(avant: Devoirs, p: { jour: number; residence: string | null; ici: JourneeEnVille | null; joursParAn: number }): { devoirs: Devoirs; recuCp: number; suites: SuiteDesDevoirs[] } {
  const n = p.jour - avant.jour;
  if (n <= 0) return { devoirs: avant, recuCp: 0, suites: [] };
  const suites: SuiteDesDevoirs[] = [];
  let recuCp = 0;
  let d: Devoirs = { ...avant, jour: p.jour };
  if (p.residence === null) d.habite = null;
  else if (d.habite?.cityId !== p.residence) d.habite = { cityId: p.residence, depuis: p.jour, prochain: p.jour + JOURS_POUR_HABITER };
  const { ici } = p;
  const chezSoi = ici !== null && ici.cityId === d.habite?.cityId;

  // 1. Les armes : la journée faite ou manquée, la solde, la fin.
  if (d.service) {
    const r = journeesDeService(d.service, n, ici);
    d = r.service ? { ...d, service: r.service } : sansService(d);
    recuCp += r.recuCp;
    suites.push(...r.suites);
  }

  // 2. L'appel.
  if (d.appel && ici?.cityId === d.appel.cityId) {
    if (ici.guerre === null) {
      d = sansAppel(d);
      suites.push({ quoi: "appel_leve" });
    } else if (p.jour > d.appel.limite) {
      suites.push({ quoi: "delit", delit: d.appel.jure ? "perjury" : "desertion" });
      d = sansAppel(d.appel.jure ? sansService(d) : d);
    }
  }
  if (!d.appel && ici && ici.guerre !== null && !d.guerres.includes(ici.guerre)) {
    const jure = d.service?.genre === "sworn" && d.service.cityId === ici.cityId;
    const appelable = !d.service && chezSoi && APPELLE.has(ici.finances.levy) && ici.personne.desNotres && ici.personne.droits.bear_arms === "full";
    if (jure || appelable) {
      d = { ...d, guerres: [...d.guerres, ici.guerre].slice(-GUERRES_RETENUES) };
      if (jure && ici.maisonRefuse) suites.push({ quoi: "maison_refuse" });
      else {
        const limite = p.jour + JOURS_DE_L_APPEL;
        d.appel = { cityId: ici.cityId, limite, ...(jure ? { jure: true as const } : {}) };
        suites.push({ quoi: "appele", limite, jure });
      }
    }
  }

  // 3. L'impôt.
  if (d.impot && ici?.cityId === d.impot.cityId) {
    const faits = d.impot.enCours ? d.impot.faits + n : d.impot.faits;
    if (d.impot.enCours && faits >= d.impot.jours) {
      d = sansImpot(d);
      suites.push({ quoi: "journees_faites" });
    } else if (!d.impot.enCours && p.jour > d.impot.limite) {
      d = sansImpot(d);
      suites.push({ quoi: "delit", delit: "fraud" });
    } else d.impot = { ...d.impot, faits };
  } else if (!d.impot && chezSoi && d.habite && p.jour >= d.habite.prochain) {
    d.habite = { ...d.habite, prochain: p.jour + p.joursParAn };
    const du = impotDeLAnnee(ici);
    if (du) {
      d.impot = { cityId: ici.cityId, ...du, faits: 0, limite: p.jour + JOURS_POUR_PAYER };
      suites.push({ quoi: "impot_du", impot: d.impot });
    }
  }
  return { devoirs: d, recuCp, suites };
}

function journeesDeService(s: ServiceDArmes, n: number, ici: JourneeEnVille | null): { service: ServiceDArmes | null; recuCp: number; suites: SuiteDesDevoirs[] } {
  const present = ici?.cityId === s.cityId;
  // Un serment n'oblige pas à rester là : il oblige à venir quand on appelle.
  if (!present) return { service: s.genre === "sworn" && s.jours === null ? s : { ...s, absent: Math.min(1_000, s.absent + n) }, recuCp: 0, suites: [] };
  if (s.absent > MANQUES_AVANT_DESERTION) {
    if (s.genre === "mercenaries") return { service: null, recuCp: 0, suites: [{ quoi: "licencie" }] };
    return { service: null, recuCp: 0, suites: s.duCp > 0 ? [{ quoi: "service_fini", genre: s.genre }] : [{ quoi: "delit", delit: s.genre === "sworn" ? "perjury" : "desertion" }] };
  }
  const faits = s.faits + n;
  const jours = s.jours === null ? n : Math.min(n, Math.max(0, s.jours - s.faits));
  const impayee = ici!.finances.unpaid === true && s.genre === "paid";
  const duCp = impayee ? s.duCp + jours * s.soldeCp : 0;
  const recuCp = impayee ? 0 : s.duCp + jours * s.soldeCp;
  const suites: SuiteDesDevoirs[] = impayee && s.duCp === 0 && duCp > 0 ? [{ quoi: "solde_en_retard", duCp }] : [];
  const suivant = { ...s, faits, absent: 0, duCp };
  if (s.genre === "mercenaries" && ici!.guerre === null) return { service: null, recuCp, suites: [{ quoi: "licencie" }] };
  if (s.jours !== null && faits >= s.jours) {
    suites.push({ quoi: "service_fini", genre: s.genre });
    // La campagne finie, le serment tient toujours.
    return { service: s.genre === "sworn" ? { ...suivant, jours: null, faits: 0 } : null, recuCp, suites };
  }
  return { service: suivant, recuCp, suites };
}

// ——— Ce qu'on peut en faire ————————————————————————————————————————————————————

/** Tout, ou rien : on ne prend pas d'acompte. Qui paie des journées les rachète. */
export function payerLImpot(d: Devoirs, bourseCp: number): { devoirs: Devoirs; payeCp: number } | null {
  if (!d.impot) return null;
  return bourseCp < d.impot.montantCp ? { devoirs: d, payeCp: 0 } : { devoirs: sansImpot(d), payeCp: d.impot.montantCp };
}
export const faireSesJournees = (d: Devoirs): Devoirs | null => (d.impot && d.impot.jours > 0 ? { ...d, impot: { ...d.impot, enCours: true } } : null);

/** La moitié du zèle de la garde : qui cache ses biens n'est pas vu à chaque fois. */
export function frauder(d: Devoirs, p: { zele: number; tirage: number }): { devoirs: Devoirs; pris: boolean } | null {
  return d.impot ? { devoirs: sansImpot(d), pris: p.tirage < p.zele / 2 } : null;
}
/** Un fermier d'impôt s'achète toujours ; des agents, là où la garde s'achète ; ailleurs, on vient de se dénoncer. */
export function soudoyerLePercepteur(d: Devoirs, p: { collector: FinancesDeVille["collector"]; gardeAchetable: boolean; bourseCp: number }): { devoirs: Devoirs; payeCp: number; issue: "achete" | "pris" | "bourse" } | null {
  if (!d.impot) return null;
  const prix = Math.round(d.impot.montantCp / 2);
  if (p.collector !== "farmed" && !p.gardeAchetable) return { devoirs: sansImpot(d), payeCp: 0, issue: "pris" };
  return p.bourseCp < prix ? { devoirs: d, payeCp: 0, issue: "bourse" } : { devoirs: sansImpot(d), payeCp: prix, issue: "achete" };
}

export function servir(d: Devoirs, jour: number): Devoirs | null {
  if (!d.appel) return null;
  const neuf: ServiceDArmes = { genre: "called", cityId: d.appel.cityId, depuis: jour, jours: JOURS_DU_SERVICE, faits: 0, absent: 0, soldeCp: 0, duCp: 0 };
  return { ...sansAppel(d), service: d.appel.jure && d.service ? { ...d.service, jours: JOURS_DU_SERVICE, faits: 0, absent: 0 } : neuf };
}
/** Quelqu'un sert à sa place, au gage d'une personne sans formation ; un serment, lui, ne se vend pas. */
export function payerUnRemplacant(d: Devoirs, p: { commerce: boolean; bourseCp: number; gageCp: number }): { devoirs: Devoirs; payeCp: number } | "usage" | "bourse" | null {
  if (!d.appel) return null;
  if (!p.commerce || d.appel.jure) return "usage";
  const payeCp = p.gageCp * JOURS_DU_SERVICE;
  return p.bourseCp < payeCp ? "bourse" : { devoirs: sansAppel(d), payeCp };
}
export const refuserLAppel = (d: Devoirs): { devoirs: Devoirs; delit: "desertion" | "perjury" } | null => (d.appel ? { devoirs: sansAppel(d.appel.jure ? sansService(d) : d), delit: d.appel.jure ? "perjury" : "desertion" } : null);

/** Comment on s'engage ici, aujourd'hui : là où l'on naît soldat, où l'on est appelé, où des morts se battent, personne n'embauche. */
export function engagementsOuverts(v: Pick<JourneeEnVille, "finances" | "guerre">): Exclude<GenreDeService, "called">[] {
  const { levy } = v.finances;
  if (levy === "paid" || levy === "sworn") return [levy];
  return levy === "mercenaries" && v.guerre !== null ? ["mercenaries"] : [];
}
export const soldeDe = (genre: GenreDeService, soldatCp: number): number => (genre === "paid" ? soldatCp : genre === "mercenaries" ? Math.round(soldatCp * FACTEUR_DE_LA_COMPAGNIE) : 0);
export const sEngager = (d: Devoirs, genre: Exclude<GenreDeService, "called">, p: { cityId: string; jour: number; soldeCp: number }): Devoirs => ({
  ...d,
  service: { genre, cityId: p.cityId, depuis: p.jour, jours: genre === "paid" ? SAISON_A_LA_SOLDE : null, faits: 0, absent: 0, soldeCp: p.soldeCp, duCp: 0 },
});
/** Une compagnie n'a qu'un contrat ; une armée qui ne paie plus ne peut rien reprocher à qui s'en va. */
export function quitterLeService(d: Devoirs): { devoirs: Devoirs; service: ServiceDArmes; delit: "desertion" | "perjury" | null } | null {
  const s = d.service;
  if (!s) return null;
  return { devoirs: sansService(d), service: s, delit: s.genre === "sworn" ? "perjury" : s.genre === "mercenaries" || s.duCp > 0 ? null : "desertion" };
}

/** Le prix d'un soin, en cuivre ; `null` : celui d'un sort, qui a sa propre table. */
export function prixDuSoinCp(prix: PrixDuSoin, jourCp: number): number | null {
  if (prix.sorte === "spell") return null;
  return prix.sorte === "free" ? 0 : prix.sorte === "days" ? prix.jours * jourCp : Math.round(jourCp / 2);
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————

const normaliser = (t: string): string => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/’/g, "'").toLowerCase();
const PAIE = /\b(?:pai(?:e|es|er|ement)|pay(?:e|es|er|ons)|regle[rs]?|verse[rs]?|acquitt\w*|rachet\w*)\b/;
const IMPOT = /\b(?:impots?|taxes?|capitation|tribut|redevance|percepteur|fermier d'impot|collecteur)\b/;
const JOURNEES = /\b(?:corvees?|mes journees|journees (?:dues|de travail)|travail du)\b/;
const CACHE = /\b(?:fraud\w*|cach\w*|dissimul\w*|mens|mentir|declare moins|triche\w*)\b/;
const SOUDOIE = /\b(?:soudoi\w*|soudoy\w*|achet\w*|graiss\w*|gliss\w*|pot-de-vin|corromp\w*)\b/;
const APPEL = /\b(?:l'appel|appel aux armes|servir|la levee|sous les armes)\b/;
const REPOND = /\b(?:repond\w*|presente|rejoins|rejoindre|viens servir|vais servir|j'accepte de servir|pret\w* a servir)\b/;
const REMPLACE = /\b(?:remplacant\w*|a ma place|un autre pour moi)\b/;
const REFUSE = /\b(?:refuse|refuser|n'irai pas|ne servirai pas|me derobe|fuis)\b/;
const ENGAGE = /\b(?:m'engage\w*|m'enrole\w*|m'engager|m'enroler)\b.{0,60}\b(?:solde|armee|compagnie|soldat\w*|troupe|garnison|mercenaire\w*|prince|rang\w*|guerre)\b/;
const JURE = /\b(?:jure|jurer|prete|preter)\b.{0,40}\b(?:serment|fidelite|foi)\b.{0,60}\b(?:maison|seigneur\w*|famille|dame)\b/;
const QUITTE = /\b(?:quitte|quitter|deserte|deserter|abandonne|abandonner|romps|rompre)\b.{0,40}\b(?:armee|service|compagnie|serment|poste|soldats|troupe|rangs)\b/;
const SOIN = /\b(?:me (?:fais|faire|fasse) soigner|soigner? mes (?:blessures|plaies)|me soigner|guerisseu\w*|rebouteu\w*|besoin de soins|(?:cherche|demande|voir) (?:un|une|des|du) (?:soins?|medecin|guerisseu\w*|rebouteu\w*)|qui (?:peut me|me) soigne\w*)\b/;

/** « Quel impôt paie-t-on ici ? », « Qui porte les armes dans ce pays ? » */
const DEMANDE = /\b(?:quels? (?:impots?|taxes?)|combien d'impots?|qui (?:leve|percoit) (?:l'impot|les impots)|(?:paie|paye)-t-on des (?:impots|taxes)|qui porte les armes|qui (?:defend|garde) (?:la ville|le pays))\b/;

export type ParoleDeDevoir = "demande" | "payer" | "travailler" | "frauder" | "soudoyer" | "servir" | "remplacant" | "refuser" | "s_engager" | "quitter" | "soin";

/** Ce que cette phrase veut dire du pouvoir d'ici ; l'appelant ne la suit que si quelque chose l'attend. */
export function paroleDeDevoir(texte: string): ParoleDeDevoir | null {
  const t = normaliser(texte);
  if (DEMANDE.test(t)) return "demande";
  if (REMPLACE.test(t) && (PAIE.test(t) || APPEL.test(t))) return "remplacant";
  if (IMPOT.test(t)) {
    if (SOUDOIE.test(t)) return "soudoyer";
    if (CACHE.test(t) || REFUSE.test(t)) return "frauder";
    if (PAIE.test(t)) return "payer";
  }
  if (JOURNEES.test(t)) return PAIE.test(t) ? "payer" : "travailler";
  if (ENGAGE.test(t) || JURE.test(t)) return "s_engager";
  if (QUITTE.test(t)) return "quitter";
  if (APPEL.test(t)) {
    if (REFUSE.test(t)) return "refuser";
    if (REPOND.test(t)) return "servir";
  }
  return SOIN.test(t) ? "soin" : null;
}
