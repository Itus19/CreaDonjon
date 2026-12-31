import { z } from "zod";
import { formatCpFr } from "../../i18n/fr";
import type { FaitADire } from "../plume/fait";
import { COIN_VALUE_CP } from "../rules/currency";
import { SERVICES_SRD, type PalierDeVie, type TablesDeServices } from "../rules/servicesSrd";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { formeDeSociete, villeDuPresent, type FormeDeSociete } from "../worldgen/groupes";
import { parenteDeLaPage, villeDeParenteDeLaPage } from "../worldgen/parenteEnVille";
import { partDesPossedants, type Parente } from "../worldgen/parente";
import { deriveSeed } from "../worldgen/seed";
import type { WardKind } from "../worldgen/ville/quartiers";
import { facteurDesServices, type VilleDesServices } from "./services";

/**
 * V4-350 (`specs/societes.md` §10.4, ADR 0208) — le logement : à qui sont les
 * murs d'une ville, sept façons d'avoir un toit, ce que vaut un loyer, et ce
 * qui arrive à qui ne le paie plus. Tout se déduit (règle 16) ; seul le toit du
 * personnage se garde, avec sa partie. Rien ici tant que le réglage de monde
 * `services` est resté simple. Module PUR.
 */

// ——— À qui sont les murs ——————————————————————————————————————————————————————

export const LANDLORDS = ["kin", "commons", "crown", "temple", "houses", "self"] as const;
export type Landlord = (typeof LANDLORDS)[number];

export interface VilleDuLogement {
  forme: FormeDeSociete;
  /** `null` : un monde qui ne lit pas la parenté. */
  residence: Parente["residence"] | null;
  /** La terre est à la commune (§5.3). */
  terreCommune: boolean;
  /** L'emprise du pouvoir est à son plus haut, ou la ville est une place forte. */
  tenue: boolean;
  /** La part de qui possède, de 0 à 1. */
  possedants: number;
  population: number;
}

const DES_MAISONS_QUI_LOUENT = 1 / 3;
const VILLE_QUI_LOUE = 5_000;
/** Une citadelle dans un bourg de moins de mille âmes : c'est une place forte, et l'on y vit autour des soldats (choix maison). */
const PLACE_FORTE = 1_000;

/** La première ligne vraie l'emporte. */
export function landlordDe(v: VilleDuLogement): Landlord {
  if (v.residence === "longhouse" || v.forme === "bands" || v.forme === "lineages") return "kin";
  if (v.terreCommune) return "commons";
  if (v.tenue) return "crown";
  if (v.forme === "temple") return "temple";
  return v.possedants > DES_MAISONS_QUI_LOUENT || v.population > VILLE_QUI_LOUE ? "houses" : "self";
}

const LUS = new WeakMap<object, Landlord>();
/** À qui sont les murs de cette ville ; `null` au réglage simple. Une rue entière le demande : relu une fois par page. */
export function landlordDeLaPage(s: SettlementBlockData): Landlord | null {
  const services = s.history_present?.services;
  if (!services) return null;
  let l = LUS.get(s);
  if (l === undefined) {
    const v = villeDuPresent(s);
    const parente = villeDeParenteDeLaPage(s);
    l = landlordDe({
      forme: formeDeSociete(v),
      residence: parenteDeLaPage(s)?.residence ?? null,
      terreCommune: (s.labour?.land?.owner ?? (services.walls === "commons" ? "commons" : null)) === "commons",
      tenue: services.walls === "crown" || (s.townFeatures?.citadel === true && s.population < PLACE_FORTE),
      possedants: parente?.possedants ?? partDesPossedants(v.classes),
      population: s.population,
    });
    LUS.set(s, l);
  }
  return l;
}

// ——— Sept toits, et leur prix ———————————————————————————————————————————————————

/** De la plus sûre à la moins sûre. */
export const TOITS = ["own", "kin", "hall", "rent", "lodger", "inn", "street"] as const;
export type GenreDeToit = (typeof TOITS)[number];

/** Le palier de vie qu'on mène dans un quartier (§10.2) : le loyer s'y mesure. */
export const PALIER_DU_QUARTIER: Readonly<Record<WardKind, PalierDeVie>> = {
  slum: "pauvre", gate: "pauvre", farm: "pauvre", countryside: "pauvre", village: "modeste", craftsmen: "modeste", military: "modeste", market: "modeste", temple: "modeste", park: "modeste",
  merchant: "confortable", administration: "confortable", patriciate: "riche", castle: "riche",
};
export const JOURS_DU_LOYER = 30;
/** Ce qu'un toit prend du train de vie de son quartier. Celui des siens n'y est pas : on y vit, on n'y paie pas. */
const PART_DU_TOIT: Partial<Record<GenreDeToit, number>> = { rent: 1 / 3, lodger: 1 / 4 };
const ANS_D_UNE_MAISON = 15;

/** Un mois de ce toit, dans ce quartier, en cuivre ; 0 pour un toit qui ne se loue pas. */
export function loyerDe(p: { ville: VilleDesServices | null; quartier: WardKind; toit?: GenreDeToit; tables?: TablesDeServices }): number {
  const part = PART_DU_TOIT[p.toit ?? "rent"] ?? 0;
  const exact = Math.round((p.tables ?? SERVICES_SRD).trainDeVieCp[PALIER_DU_QUARTIER[p.quartier]] * JOURS_DU_LOYER * part * facteurDesServices(p.ville, "rent", p.quartier));
  // Un loyer se dit en compte rond : à la pièce d'or dès dix, à la pièce d'argent en dessous.
  const pas = exact >= 10 * COIN_VALUE_CP.gp ? COIN_VALUE_CP.gp : COIN_VALUE_CP.sp;
  return Math.round(exact / pas) * pas;
}

/** Là où les murs sont aux siens, à la commune, au trône ou au temple, personne n'a rien à vendre. */
export const seVend = (l: Landlord): boolean => l === "houses" || l === "self";
/** Quinze ans de loyer ; `null` : rien ne se vend ici. Le droit de posséder se juge ailleurs. */
export function prixDUneMaison(p: { ville: VilleDesServices | null; landlord: Landlord; quartier: WardKind; tables?: TablesDeServices }): number | null {
  return seVend(p.landlord) ? ANS_D_UNE_MAISON * 12 * loyerDe(p) : null;
}

// ——— Qui ne paie plus ————————————————————————————————————————————————————————

/** Une marche plus bas. `porte` : une porte du secours s'ouvre ici pour cette personne (§5.5). */
export function marcheDuDessous(toit: GenreDeToit, porte: boolean): GenreDeToit {
  if (toit === "rent") return "lodger";
  return toit === "lodger" && porte ? "hall" : "street";
}
/** Au premier mois dû, on réclame ; au deuxième, on met dehors. */
const MOIS_AVANT_D_ETRE_DEHORS = 2;

// ——— Le toit d'un PNJ ————————————————————————————————————————————————————————

export interface PersonneALoger {
  seed: number;
  archetype: string | null;
  adulte: boolean;
  /** Son aisance, de 0 (la misère) à 4 (la richesse). */
  rang: number;
  /** Elle est d'une institution d'ici. */
  institution: boolean;
  /** Quelqu'un la tient (V4-219) : elle dort où on la met. */
  tenue: boolean;
  /** Une intrigue l'a ruinée : elle ne paie plus. */
  ruinee: boolean;
}

const DE_PASSAGE: ReadonlySet<string> = new Set(["marchand_ambulant", "voyageur", "messager", "mercenaire"]);
const EN_CASERNE_OU_AU_TEMPLE: ReadonlySet<string> = new Set(["garde", "pretre"]);
const [MISERE, GENE, MODESTE] = [0, 1, 2];
/** Dans la misère, une personne sur cinq est descendue d'une marche de plus (choix maison, mesuré sur Anteau : un journalier sur douze dort dehors). */
const SANS_TOIT = 0.8;

/** Où dort cette personne ; même personne, même ville, même toit. */
export function toitDe(p: PersonneALoger, ville: { landlord: Landlord; porte: boolean }): GenreDeToit {
  if (p.tenue) return "hall";
  if (!p.adulte) return "kin";
  if (p.archetype !== null && DE_PASSAGE.has(p.archetype)) return p.rang === MISERE ? "street" : "inn";
  if (p.archetype !== null && EN_CASERNE_OU_AU_TEMPLE.has(p.archetype) && p.rang <= MODESTE) return "hall";
  const de = (deriveSeed(p.seed, "toit") % 1_000) / 1_000;
  const avant = ((): GenreDeToit => {
    switch (ville.landlord) {
      case "kin":
        return "kin";
      case "commons":
        return "own";
      case "crown":
        return "hall";
      case "temple":
        return p.rang > MODESTE ? "own" : "rent";
      case "houses":
        return p.rang > MODESTE ? "own" : p.rang === MODESTE ? (de < 0.3 ? "own" : "rent") : p.rang === GENE ? (de < 0.6 ? "rent" : "lodger") : "lodger";
      case "self":
        return p.rang >= MODESTE || de < 0.6 ? "own" : "lodger";
    }
  })();
  // La misère et la ruine sont des mois qu'on n'a pas payés : on est descendu d'une marche, ou de deux.
  if (avant !== "rent" && avant !== "lodger") return avant === "own" && p.ruinee && ville.landlord !== "commons" ? "lodger" : avant;
  const marches = (p.ruinee ? 1 : 0) + (p.rang === MISERE && de >= SANS_TOIT ? 1 : 0);
  let toit: GenreDeToit = avant;
  for (let k = 0; k < marches; k++) toit = marcheDuDessous(toit, ville.porte || p.institution);
  return toit;
}

/** Une maison de secours ou un temple qui recueille, dans cette ville. */
export const porteOuverte = (s: Pick<SettlementBlockData, "history_present">): boolean =>
  s.history_present?.society?.institutions.some((x) => x.key === "relief_house" || x.key === "temple_order") ?? false;

/** Où dort cette personne, lu sur la page de sa ville ; `null` au réglage simple. */
export function toitDansLaVille(p: PersonneALoger, s: SettlementBlockData): GenreDeToit | null {
  const landlord = landlordDeLaPage(s);
  return landlord && toitDe(p, { landlord, porte: porteOuverte(s) });
}

// ——— Le toit du personnage ———————————————————————————————————————————————————————

const zCp = z.number().int().min(0);
export const QUARTIERS = Object.keys(PALIER_DU_QUARTIER) as [WardKind, ...WardKind[]];
/** Là où il loge et ce qu'il doit ; gardé dans la scène, pour qu'« Annuler ce tour » le défasse avec le reste. */
export const zLogis = z.object({
  cityId: z.string().min(1).max(160),
  toit: z.enum(TOITS),
  quartier: z.enum(QUARTIERS),
  /** Un mois, au prix annoncé quand il s'y est installé ; 0 pour un toit qui ne se loue pas. */
  parMoisCp: zCp,
  /** Le jour du prochain terme. */
  prochaine: z.number().int().min(0),
  impayes: z.number().int().min(0).max(MOIS_AVANT_D_ETRE_DEHORS),
  /** Ce qu'il doit encore à qui le logeait avant : une dette envers une personne. */
  arriereCp: zCp,
  /** V4-351 : les maisons achetées où il ne loge pas en ce moment. */
  biens: z.array(z.object({ cityId: z.string().min(1).max(160), quartier: z.enum(QUARTIERS) })).max(4).optional(),
});
export type Logis = z.infer<typeof zLogis>;

/** Avant V4-294, un logis se gardait au site de la carte et non à la ville : personne ne l'y retrouvait. On lui rend sa ville quand le personnage y est. */
export function aSaVille(l: Logis | undefined, ici: { cityId: string | null; siteId?: string }): Logis | undefined {
  const vraie = (id: string) => (ici.cityId && ici.siteId && id === ici.siteId ? ici.cityId : id);
  if (!l || (vraie(l.cityId) === l.cityId && !l.biens?.some((b) => vraie(b.cityId) !== b.cityId))) return l;
  return { ...l, cityId: vraie(l.cityId), ...(l.biens ? { biens: l.biens.map((b) => ({ ...b, cityId: vraie(b.cityId) })) } : {}) };
}

export function sInstaller(p: { cityId: string; toit: GenreDeToit; quartier: WardKind; ville: VilleDesServices | null; jour: number; arriereCp?: number }): Logis {
  return { cityId: p.cityId, toit: p.toit, quartier: p.quartier, parMoisCp: loyerDe(p), prochaine: p.jour + JOURS_DU_LOYER, impayes: 0, arriereCp: p.arriereCp ?? 0 };
}

/**
 * Ce que son toit vaut par jour, à retirer du train de vie quand il est en
 * ville : le train de vie couvre déjà le gîte. Une maison à soi ou un lit au
 * temple en épargnent autant qu'un loyer du même quartier.
 */
export function gitePaye(l: Logis | undefined, p: { cityId: string | null; ville: VilleDesServices | null }): number {
  if (!l || p.cityId === null) return 0;
  const bien = l.biens?.find((b) => b.cityId === p.cityId);
  if (l.cityId !== p.cityId || l.toit === "street" || l.toit === "inn") return bien ? Math.round(loyerDe({ ville: p.ville, quartier: bien.quartier }) / JOURS_DU_LOYER) : 0;
  return Math.round((l.parMoisCp > 0 ? l.parMoisCp : loyerDe({ ville: p.ville, quartier: l.quartier })) / JOURS_DU_LOYER);
}

const CHEZ_QUI: Partial<Record<GenreDeToit, string>> = { rent: "le loyer", lodger: "la chambre chez l'habitant" };
const OU_L_ON_DESCEND: Partial<Record<GenreDeToit, string>> = { lodger: "il reste une chambre chez l'habitant", hall: "il reste un lit à la maison de secours", street: "il ne reste que la rue" };
const TERMES_MAX = 60;

/**
 * Les termes échus. Le plus vieux se paie d'abord, par mois entiers, et
 * seulement quand le personnage est en ville. Au premier mois dû, on réclame ;
 * au deuxième, on met dehors : le toit descend d'une marche, l'arriéré reste dû.
 */
export function payerLeLogis(l: Logis, p: { jour: number; cityId: string | null; bourseCp: number; porte: boolean }): { logis: Logis; payeCp: number; faits: FaitADire[] } {
  let logis = l;
  let payeCp = 0;
  const faits: FaitADire[] = [];
  const dire = (issue: "reussite" | "partielle" | "echec", texte: string, pc = 0) => faits.push({ sorte: "logis", moyen: { cle: logis.toit, nom: "" }, issue, ...(pc > 0 ? { mesures: { pc } } : {}), texte });
  for (let k = 0; k < TERMES_MAX && logis.parMoisCp > 0 && logis.prochaine <= p.jour; k++) {
    const dus = logis.impayes + 1;
    const payes = logis.cityId === p.cityId ? Math.min(dus, Math.floor((p.bourseCp - payeCp) / logis.parMoisCp)) : 0;
    const montant = payes * logis.parMoisCp;
    payeCp += montant;
    logis = { ...logis, prochaine: logis.prochaine + JOURS_DU_LOYER, impayes: dus - payes };
    if (logis.impayes === 0) dire("reussite", `Le mois est échu : ${CHEZ_QUI[logis.toit]} est payé, ${formatCpFr(montant)}.`, montant);
    else if (logis.impayes < MOIS_AVANT_D_ETRE_DEHORS) dire("partielle", `Un mois est dû pour ${CHEZ_QUI[logis.toit]}, ${formatCpFr(logis.parMoisCp)} : on le réclame. Au prochain, ce sera la porte.`, montant);
    else {
      const toit = marcheDuDessous(logis.toit, p.porte);
      const parMoisCp = toit === "lodger" ? Math.round((logis.parMoisCp * PART_DU_TOIT.lodger!) / PART_DU_TOIT.rent!) : 0;
      const arriereCp = logis.arriereCp + logis.impayes * logis.parMoisCp;
      logis = { ...logis, toit, parMoisCp, impayes: 0, arriereCp };
      dire("echec", `Deux mois sont dus : on met le personnage dehors. ${majuscule(OU_L_ON_DESCEND[toit]!)}. Restent dus ${formatCpFr(arriereCp)}.`, montant);
    }
  }
  return { logis, payeCp, faits };
}
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
