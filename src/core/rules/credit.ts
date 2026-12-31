import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { Aisance, Condition } from "../worldgen/condition";
import { duAuTerme, quiNeRendPas, statutDeLUsure, tauxDuPret, TERMES, type Creancier, type EtapeDuDefaut, type Surete, type Terme, type Usure } from "../worldgen/credit";
import { valeurDe } from "../worldgen/valeurs";
import { PRETS_MAX, type Credit, type Pret } from "./creditEtat";
import { resaleCp } from "./priceList";
import { SERVICES_SRD } from "./servicesSrd";
import type { SceneTabLine } from "./scene";

/**
 * V4-335 (`specs/societes.md` §5.8) — le personnage emprunte et prête, par les
 * règles de `worldgen/credit.ts`, les mêmes que pour un PNJ. Module PUR.
 */

/** Ce qu'on prête au plus : un mois, ou quatre, de vie modeste (choix maison). */
export const PLAFOND_CP = { light: 30 * SERVICES_SRD.trainDeVieCp.modeste, heavy: 120 * SERVICES_SRD.trainDeVieCp.modeste } as const;
/** Sur un gage, la moitié de ce qu'il vaut. */
const PART_DU_GAGE = 0.5;
/** On prévient une semaine avant. */
const JOURS_DE_PREAVIS = 7;
/** Deux jours loin de qui l'on sert, et l'on est en fuite. */
const ABSENCES_AVANT_LA_FUITE = 2;
const PAROLE_HAUTE = 0.25;

export const nouveauCredit = (jour: number): Credit => ({ jour, prets: [], marques: [] });

export interface OffreDePret {
  creancier: Creancier;
  proche?: true;
  cache?: true;
  tauxAn: number;
  suretes: Surete[];
  /** Le plus qu'on prête sans gage ; sur un gage, c'est lui qui décide. */
  plafondCp: number;
}

export interface QuiEmprunte {
  /** Il a un toit et des siens dans la ville. */
  parente: boolean;
  /** Une guilde l'a reçu ici. */
  deGuilde: boolean;
  /** V4-355 — le coffre de la guilde d'aventure lui est ouvert : un mois de vie modeste, au plus. */
  coffre?: boolean;
  /** On sait ici qu'il ne rend pas. */
  marque: boolean;
}

/** Qui prête ici, et à quel prix ; le prêt caché n'est là que pour qui le cherche. */
export function offresDePret(ville: SettlementBlockData, qui: QuiEmprunte): { usure: Usure; offres: OffreDePret[] } {
  const usure = statutDeLUsure(ville);
  const { statut } = usure;
  const h = ville.history_present;
  const aUnTemple = h?.society?.institutions.some((i) => i.key === "temple_order") === true;
  const surParole = (valeurDe(h, "oath") ?? 0) >= PAROLE_HAUTE;
  const offres: OffreDePret[] = [];
  if (qui.parente) offres.push({ creancier: "person", proche: true, tauxAn: 0, suretes: ["word"], plafondCp: PLAFOND_CP.light });
  if (qui.marque) return { usure, offres };
  if (qui.deGuilde || qui.coffre) offres.push({ creancier: "guild", tauxAn: tauxDuPret("guild", statut), suretes: ["word"], plafondCp: qui.deGuilde ? PLAFOND_CP.heavy : PLAFOND_CP.light });
  if (aUnTemple) offres.push({ creancier: "temple", tauxAn: tauxDuPret("temple", statut), suretes: ["pledge", "surety"], plafondCp: PLAFOND_CP.light });
  if (statut === "forbidden") offres.push({ creancier: "person", cache: true, tauxAn: tauxDuPret("person", statut, { cache: true }), suretes: ["word"], plafondCp: PLAFOND_CP.heavy });
  else offres.push({ creancier: "person", tauxAn: tauxDuPret("person", statut), suretes: ["pledge", "surety", ...(surParole ? (["word"] as const) : [])], plafondCp: PLAFOND_CP.heavy });
  return { usure, offres };
}

export interface Demande {
  /** `null` : autant qu'on lui en prête. */
  montantCp: number | null;
  terme: Terme;
  gage: { ligne: InventoryItem; nom: string; valeurCp: number } | null;
  caution: { id: string; nom: string } | null;
  /** Il cherche un prêt caché. */
  cache: boolean;
  chez: Creancier | null;
}

export type Refus = "personne" | "surete" | "trop" | "plein";

/** Le prêt qu'on lui fait, au moins cher d'abord parmi ceux que ses sûretés ouvrent ; ou pourquoi personne ne prête. */
export function emprunter(c: Credit, offres: readonly OffreDePret[], d: Demande, p: { cityId: string; jour: number }): { credit: Credit; pret: Pret } | Refus {
  if (c.prets.length >= PRETS_MAX) return "plein";
  const surete: Surete = d.gage ? "pledge" : d.caution ? "surety" : "word";
  const visees = offres.filter((o) => (o.cache === true) === d.cache && (d.chez === null || o.creancier === d.chez)).sort((a, b) => a.tauxAn - b.tauxAn);
  if (visees.length === 0) return "personne";
  const possibles = visees.filter((o) => o.suretes.includes(surete));
  if (possibles.length === 0) return "surete";
  const plafond = (o: OffreDePret) => (d.gage ? Math.floor(d.gage.valeurCp * PART_DU_GAGE) : o.plafondCp);
  const o = possibles.find((x) => plafond(x) >= Math.max(1, d.montantCp ?? 1));
  if (!o) return "trop";
  const principalCp = d.montantCp ?? plafond(o);
  const pret: Pret = {
    du: true,
    creancier: o.creancier,
    ...(o.proche ? { proche: true as const } : {}),
    ...(o.cache ? { cache: true as const } : {}),
    cityId: p.cityId,
    principalCp,
    resteCp: duAuTerme(principalCp, o.tauxAn, d.terme),
    surete,
    ...(d.gage ? { gage: { ligne: d.gage.ligne, nom: d.gage.nom } } : {}),
    ...(surete === "surety" && d.caution ? { caution: d.caution } : {}),
    terme: p.jour + TERMES[d.terme],
  };
  return { credit: { ...c, jour: p.jour, prets: [...c.prets, pret] }, pret };
}

/** Le personnage prête à quelqu'un d'ici. À intérêt, seulement là où l'on en demande au grand jour. */
export function preter(c: Credit, p: { avec: { id: string; nom: string }; montantCp: number; terme: Terme; interet: boolean; usure: Usure; cityId: string; jour: number }): { credit: Credit; pret: Pret } | "plein" | "defendu" | "deja" {
  if (c.prets.length >= PRETS_MAX) return "plein";
  if (c.prets.some((x) => !x.du && x.avec?.id === p.avec.id)) return "deja";
  // Réservé ou défendu : le personnage n'est pas de ceux à qui ce prêt revient.
  if (p.interet && (p.usure.statut === "reserved" || p.usure.statut === "forbidden")) return "defendu";
  const tauxAn = p.interet ? tauxDuPret("person", p.usure.statut) : 0;
  const pret: Pret = { du: false, creancier: "person", avec: p.avec, cityId: p.cityId, principalCp: p.montantCp, resteCp: duAuTerme(p.montantCp, tauxAn, p.terme), surete: "word", terme: p.jour + TERMES[p.terme] };
  return { credit: { ...c, prets: [...c.prets, pret] }, pret };
}

/** Rend ce que la bourse permet sur un prêt ; le gage revient quand tout est rendu, et la marque s'efface avec la dernière dette d'ici. */
export function rembourser(c: Credit, pret: Pret, bourseCp: number): { credit: Credit; payeCp: number; fini: boolean } | null {
  const payeCp = Math.min(pret.resteCp, bourseCp);
  if (!pret.du || payeCp <= 0) return null;
  const fini = payeCp === pret.resteCp;
  const prets = c.prets.flatMap((x) => (x !== pret ? [x] : fini ? [] : [{ ...x, resteCp: x.resteCp - payeCp }]));
  const marques = prets.some((x) => x.enFuite && x.cityId === pret.cityId) ? c.marques : c.marques.filter((v) => !fini || !pret.enFuite || v !== pret.cityId);
  return { credit: { ...c, prets, marques }, payeCp, fini };
}

// ——— Les échéances, jour après jour ———————————————————————————————————————————

export type SuiteDuCredit =
  | { quoi: "preavis"; pret: Pret; jours: number }
  | { quoi: "defaut"; pret: Pret; etape: EtapeDuDefaut }
  /** Une personne à qui il a prêté rend, ou non. */
  | { quoi: "rendu"; pret: Pret; cp: number }
  | { quoi: "pas_rendu"; pret: Pret; etape: EtapeDuDefaut }
  | { quoi: "libere" }
  | { quoi: "evade" };

export interface Debiteur {
  aisance: Aisance;
  travail: Condition["travail"];
}

/** Ce qu'une personne peut rendre d'un prêt, d'après sa condition ; là où la parole est haute, on rend avant de manger. */
export function cePeutRendre(resteCp: number, d: Debiteur, paroleHaute: boolean): number {
  if (d.aisance === "destitute") return 0;
  if (d.aisance === "poor") return paroleHaute ? resteCp : d.travail === "none" ? 0 : Math.floor(resteCp / 2);
  return resteCp;
}

/** Ce que la saisie ouvre à qui juge, aujourd'hui : un prêt sur parole, connu, échu, dans la ville où il est ; le reste ne se saisit pas. */
export const saisieDuJour = (c: Credit, p: { jour: number; cityId: string | null }): number => c.prets.reduce((s, x) => (x.du && x.surete === "word" && !x.cache && x.cityId === p.cityId && p.jour >= x.terme ? s + x.resteCp : s), 0);

/** Les bêtes qu'on lui prend quand sa bourse ne suffit pas (§5.9), la moins chère qui couvre d'abord, sinon la plus chère ; vendues, elles valent la moitié. */
export function betesASaisir(betes: readonly { id: string; nom: string; qty: number; prixCp: number }[], manqueCp: number): { id: string; nom: string; cp: number }[] {
  const libres = betes.flatMap((b) => Array.from({ length: Math.floor(b.qty) }, () => ({ id: b.id, nom: b.nom, cp: resaleCp(b.prixCp) }))).filter((b) => b.cp > 0).sort((a, b) => a.cp - b.cp);
  const prises: { id: string; nom: string; cp: number }[] = [];
  let manque = manqueCp;
  while (manque > 0 && libres.length > 0) {
    const i = libres.findIndex((b) => b.cp >= manque);
    const [b] = libres.splice(i === -1 ? libres.length - 1 : i, 1);
    prises.push(b!);
    manque -= b!.cp;
  }
  return prises;
}

export function passerLesEcheances(
  c: Credit,
  p: { jour: number; cityId: string | null; bourseCp: number; servitude: boolean; paroleHaute: boolean; gageDuJourCp: number; debiteurs: ReadonlyMap<string, Debiteur> },
): { credit: Credit; mouvementCp: number; suites: SuiteDuCredit[] } {
  const n = p.jour - c.jour;
  if (n <= 0) return { credit: c, mouvementCp: 0, suites: [] };
  const suites: SuiteDuCredit[] = [];
  let bourse = p.bourseCp;
  let { servitude } = c;
  const marques = new Set(c.marques);
  const nouveaux: Pret[] = [];

  if (servitude) {
    if (p.cityId === servitude.cityId) {
      const jours = servitude.jours - n;
      if (jours <= 0) suites.push({ quoi: "libere" });
      servitude = jours > 0 ? { ...servitude, jours, absent: 0 } : undefined;
    } else {
      const absent = servitude.absent + n;
      if (absent >= ABSENCES_AVANT_LA_FUITE) {
        suites.push({ quoi: "evade" });
        marques.add(servitude.cityId);
      }
      servitude = absent >= ABSENCES_AVANT_LA_FUITE ? undefined : { ...servitude, absent };
    }
  }

  const prets = c.prets.flatMap((x): Pret[] => {
    const surPlace = p.cityId === x.cityId;
    if (!x.du) {
      const d = x.avec?.id ? p.debiteurs.get(x.avec.id) : undefined;
      if (p.jour < x.terme || !surPlace || !d) return [x];
      const cp = cePeutRendre(x.resteCp, d, p.paroleHaute);
      if (cp > 0) {
        bourse += cp;
        suites.push({ quoi: "rendu", pret: x, cp });
      }
      const etape = cp < x.resteCp ? quiNeRendPas({ surete: x.surete, duCp: x.resteCp - cp, cache: false, saisissableCp: 0, servitude: p.servitude })[0] : undefined;
      if (etape) suites.push({ quoi: "pas_rendu", pret: x, etape });
      // Qui l'on peut asservir travaille pour rendre : le reste vient une saison plus tard ; de qui se dérobe, plus rien.
      return etape?.quoi === "bonded" ? [{ ...x, resteCp: etape.cp, terme: p.jour + TERMES.season }] : [];
    }
    if (p.jour < x.terme) {
      if (x.prevenu || p.jour < x.terme - JOURS_DE_PREAVIS) return [x];
      suites.push({ quoi: "preavis", pret: x, jours: x.terme - p.jour });
      return [{ ...x, prevenu: true }];
    }
    // En fuite, on ne le retrouve que s'il revient ; un prêt caché n'a pas de juge pour le saisir.
    if (x.enFuite && (!surPlace || x.cache)) return [x];
    let reste = x.resteCp;
    let garde: Pret[] = [];
    // Loin d'ici, il n'y a personne à saisir ni à prendre : il est en fuite.
    for (const etape of quiNeRendPas({ surete: x.surete, duCp: x.resteCp, cache: x.cache === true, saisissableCp: surPlace ? bourse : 0, servitude: surPlace && p.servitude && !servitude })) {
      if (!(x.enFuite && etape.quoi === "flight")) suites.push({ quoi: "defaut", pret: x, etape });
      if (etape.quoi === "seized") {
        bourse -= etape.cp;
        reste -= etape.cp;
      } else if (etape.quoi === "bonded") servitude = { cityId: x.cityId, jours: Math.min(TERMES.year, Math.max(1, Math.ceil(etape.cp / Math.max(1, p.gageDuJourCp)))), absent: 0 };
      else if (etape.quoi === "flight") {
        marques.add(x.cityId);
        garde = [{ ...x, resteCp: reste, enFuite: true }];
      } else if (etape.quoi === "surety_pays" && x.caution) {
        // Une dette d'honneur : sans intérêt, sur la parole.
        nouveaux.push({ du: true, creancier: "person", proche: true, avec: x.caution, cityId: x.cityId, principalCp: etape.cp, resteCp: etape.cp, surete: "word", terme: p.jour + TERMES.year });
      }
    }
    if (garde.length === 0 && x.enFuite) marques.delete(x.cityId);
    return garde;
  });
  // Une seule dette encore cherchée suffit à garder la marque.
  for (const x of prets) if (x.enFuite) marques.add(x.cityId);
  const { servitude: _avant, ...reste } = c;
  void _avant;
  return { credit: { ...reste, jour: p.jour, prets: [...prets, ...nouveaux].slice(0, PRETS_MAX), marques: [...marques].slice(-20), ...(servitude ? { servitude } : {}) }, mouvementCp: bourse - p.bourseCp, suites };
}

/** L'ardoise d'un lieu (V3.2-11), lue comme un prêt : un créancier d'ici, sur parole, sans intérêt ni terme. L'ardoise reste où elle est. */
export const pretDeLArdoise = (l: SceneTabLine): { creancier: Creancier; surete: Surete; tauxAn: 0; resteCp: number; nom: string | null; pour: string } => ({ creancier: "person", surete: "word", tauxAn: 0, resteCp: l.priceCp, nom: l.creditor, pour: l.label });

// ——— Ce que dit la personne qui joue ——————————————————————————————————————————

const simple = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’`]/g, "'");
export type ParoleDeCredit = "demande" | "emprunter" | "preter" | "rembourser";
const DEMANDE = /\b(?:qui (?:prete|pretent|peut me preter)|ou (?:trouver|cherche\w*) un pret|(?:cherche|trouver) (?:un |une )?(?:preteu\w*|usurie\w*)|a quel (?:taux|interet))\b/;
const EMPRUNTE = /\b(?:emprunt\w*|(?:demande|prends?|voudrais|veux|obtenir|contracter?) un pret|mets? .{1,60} en gage|laisse .{1,60} en gage|(?:me|m'en) (?:preter|prete[zr]?|pretes?))\b/;
const PRETE = /\b(?:je (?:lui |leur |te |vous )?prete)\b(?! (?:serment|attention|main|l'oreille|allegeance|foi|a ))/;
const REND = /\b(?:rembours\w*|rends? (?:l'argent|la somme|ce que je dois)|recuper\w* (?:mon|le) gage|reprends? (?:mon|le) gage|paie (?:mon pret|mon emprunt|mon creancier))\b/;

export function paroleDeCredit(texte: string): ParoleDeCredit | null {
  const t = simple(texte);
  if (REND.test(t)) return "rembourser";
  if (DEMANDE.test(t)) return "demande";
  if (EMPRUNTE.test(t)) return "emprunter";
  return PRETE.test(t) ? "preter" : null;
}

const PIECES: readonly (readonly [RegExp, number])[] = [
  [/\b(\d{1,6})\s*(?:pp\b|pieces? de platine)/, 1_000],
  [/\b(\d{1,6})\s*(?:po\b|pieces? d'or)/, 100],
  [/\b(\d{1,6})\s*(?:pe\b|pieces? d'electrum)/, 50],
  [/\b(\d{1,6})\s*(?:pa\b|pieces? d'argent)/, 10],
  [/\b(\d{1,6})\s*(?:pc\b|pieces? de cuivre)/, 1],
];
/** La somme dite, en cuivre ; `null` : aucune. */
export function sommeDite(texte: string): number | null {
  const t = simple(texte);
  const cp = PIECES.reduce((s, [r, v]) => s + Number(r.exec(t)?.[1] ?? 0) * v, 0);
  return cp > 0 ? cp : null;
}
export const termeDit = (texte: string): Terme => (/\b(?:un an|une annee|l'an prochain|douze mois)\b/.test(simple(texte)) ? "year" : "season");
export const enCachette = (texte: string): boolean => /\b(?:en cachette|en secret|sous le manteau|usurie\w*)\b/.test(simple(texte));
export const aInteret = (texte: string): boolean => /\b(?:a|avec|contre) (?:un |des )?interets?\b/.test(simple(texte));
export function creancierNomme(texte: string): Creancier | null {
  const t = simple(texte);
  return /\b(?:temple|pretres?|pretresses?|clerge)\b/.test(t) ? "temple" : /\bguildes?\b/.test(t) ? "guild" : /\b(?:marchande?s?|negociante?s?|preteu\w*|usurie\w*|aux miens|a ma famille|les miens|des miens)\b/.test(t) ? "person" : null;
}
