import { z } from "zod";
import { fait, ref, type FaitADire, type FaitNarrable } from "../plume/fait";
import type { DependenceBlockData, SubstanceBlockData } from "../schemas/rule-blocks/substance";
import { MINUTES_PAR_JOUR, prochaineAube } from "./minutesDeJeu";

/**
 * V4-218 (specs/vie-du-monde.md §16.6) — la dépendance : la prise, la
 * tolérance, le manque et le sevrage. Une même règle pour le personnage et
 * pour les PNJ. Elle s'inspire de *Drugs and Addiction* (Pathfinder, OGL,
 * `NOTICE.md`), traduite en niveaux d'Épuisement et en désavantage.
 *
 * Aucun chiffre ici : ils viennent des blocs `dependence` et `substance` du
 * ruleset, et sont recopiés dans l'état à la prise, pour que le temps qui
 * passe ne relise jamais les règles. Module PUR : les dés viennent de `Jet`.
 */
const zCarac = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
export const zRegleDeDependance = z.object({
  sauvegarde: zCarac,
  dd: z.number().int(),
  premierJet: z.number().int().min(2),
  fenetreJours: z.number().int().positive(),
  delaiJours: z.number().int().positive(),
  reussites: z.number().int().positive(),
  parPrise: z.number().int().nonnegative(),
  parJour: z.number().int().nonnegative(),
  ddDesSoins: z.number().int(),
  manque: z.union([z.object({ desavantage: zCarac }), z.object({ epuisement: z.number().int().positive(), tenace: z.boolean() })]),
});
export type RegleDeDependance = z.infer<typeof zRegleDeDependance>;

/** De quoi couvrir toute fenêtre utile sans laisser l'état enfler. */
const PRISES_GARDEES = 40;

export const zDependance = z.object({
  regle: zRegleDeDependance,
  /** Les minutes de jeu des prises de la fenêtre. */
  prises: z.array(z.number().int()).max(PRISES_GARDEES),
  /** Absent : des prises, pas encore de dépendance. */
  installee: z
    .object({
      dd: z.number().int(),
      /** Le DD le plus haut atteint : une rechute y ramène. */
      plusHaut: z.number().int(),
      /** L'aube du prochain jet. */
      prochain: z.number().int(),
      reussites: z.number().int().nonnegative(),
      /** Le manque se fait sentir jusqu'à la prochaine aube. */
      manque: z.literal(true).optional(),
      /** L'Avantage au prochain jet, gagné par des soins. */
      avantage: z.literal(true).optional(),
    })
    .optional(),
  /** Les niveaux d'Épuisement que le manque a posés, et qu'il reprend. */
  epuisement: z.number().int().positive().optional(),
});
export type Dependance = z.infer<typeof zDependance>;
type Installee = NonNullable<Dependance["installee"]>;

/** La règle d'une substance dans ce ruleset ; `null` : elle n'installe jamais de dépendance. */
export function regleDeDependance(table: DependenceBlockData, s: Pick<SubstanceBlockData, "degree" | "dc" | "withdrawal_ability">): RegleDeDependance | null {
  if (s.degree === "none") return null;
  const d = table.degrees[s.degree];
  return {
    sauvegarde: table.save,
    dd: s.dc ?? d.dc,
    premierJet: d.first_save_at,
    fenetreJours: table.window_days,
    delaiJours: d.delay_days,
    reussites: d.successes,
    parPrise: table.dc_per_dose,
    parJour: table.dc_per_day,
    ddDesSoins: table.care_dc,
    manque: d.withdrawal.kind === "exhaustion" ? { epuisement: d.withdrawal.levels, tenace: d.withdrawal.resists_rest } : { desavantage: s.withdrawal_ability ?? table.save },
  };
}

/** Le total d'une sauvegarde de la caractéristique demandée, avec ou sans Avantage. */
export type JetDeDependance = (carac: RegleDeDependance["sauvegarde"], avantage: "advantage" | "normal") => number;

export interface Etape {
  /** `null` : plus rien à retenir. */
  etat: Dependance | null;
  /** Les niveaux d'Épuisement à ajouter, ou à retirer s'ils sont négatifs. */
  epuisement: number;
  faits: string[];
  /** V4-303 : les mêmes faits, en données. */
  types: FaitNarrable[];
}

interface Qui {
  /** Le nom du porteur et celui de la substance, pour les faits. */
  qui: string;
  nom: string;
  /** V4-303 : leurs identifiants, pour le fait typé. */
  porteur?: string;
  substance?: string;
}

/** Une étape et ce qu'elle dit. */
function etape(etat: Dependance | null, epuisement: number, ...dits: FaitADire[]): Etape {
  const types: FaitNarrable[] = [];
  return { etat, epuisement, faits: dits.map((f) => fait(types, f)), types };
}

/** Ce que tout fait de dépendance porte : qui, et avec quoi. */
const de = (sorte: FaitADire["sorte"], x: Qui): FaitADire => ({ sorte, acteur: ref(x.porteur ?? "", x.qui), moyen: { cle: x.substance ?? "", nom: x.nom } });

const CARACS_FR: Record<RegleDeDependance["sauvegarde"], string> = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };
const jetDit = (r: RegleDeDependance, total: number, dd: number) => ({ sauvegarde: CARACS_FR[r.sauvegarde], mesures: { total, dd } });

const premiereAubeDuManque = (r: RegleDeDependance, prise: number) => prochaineAube(prise + r.delaiJours * MINUTES_PAR_JOUR);
const dansLaFenetre = (e: Dependance, maintenant: number) => e.prises.filter((m) => m > maintenant - e.regle.fenetreJours * MINUTES_PAR_JOUR);

function sansEpuisement(e: Dependance): Dependance {
  const reste = { ...e };
  delete reste.epuisement;
  return reste;
}

/** Ce que le manque fait, en mots. */
export function manqueEnMots(r: RegleDeDependance): string {
  return "desavantage" in r.manque ? `désavantage aux tests de ${CARACS_FR[r.manque.desavantage]}` : `Épuisement +${r.manque.epuisement}`;
}

/**
 * Une prise. Avant le seuil, rien ne se joue ; à partir de lui, chaque prise
 * demande une sauvegarde, plus dure à chaque dose de la fenêtre. Déjà
 * dépendante, la personne retombe : le manque cesse, ses réussites s'effacent
 * et la dose ne dure que la moitié (`tolerance`).
 */
export function prendreUneDose(avant: Dependance | null, regle: RegleDeDependance, x: Qui & { maintenant: number }, jet: JetDeDependance): Etape & { tolerance: boolean } {
  const base: Dependance = avant ? { ...avant, regle } : { regle, prises: [] };
  const prises = [...dansLaFenetre(base, x.maintenant), x.maintenant].slice(-PRISES_GARDEES);
  const dd = regle.dd + regle.parPrise * Math.max(0, prises.length - regle.premierJet);
  const prochain = premiereAubeDuManque(regle, x.maintenant);
  const deja = base.installee;
  if (deja) {
    const plusHaut = Math.max(deja.plusHaut, dd);
    const etat: Dependance = { ...sansEpuisement(base), prises, installee: { dd: plusHaut, plusHaut, prochain, reussites: 0 } };
    const dits: FaitADire[] = deja.manque ? [de("manque_quitte", x)] : [];
    if (deja.reussites > 0) dits.push(de("rechute", x));
    return { ...etape(etat, -(base.epuisement ?? 0) || 0, ...dits), tolerance: true };
  }
  const etat: Dependance = { ...base, prises };
  if (prises.length < regle.premierJet) return { ...etape(etat, 0), tolerance: false };
  const total = jet(regle.sauvegarde, "normal");
  const jetFait = jetDit(regle, total, dd);
  if (total >= dd) return { ...etape(etat, 0, { ...de("envie_sans_dependre", x), ...jetFait, issue: "reussite" }), tolerance: false };
  return { ...etape({ ...etat, installee: { dd, plusHaut: dd, prochain, reussites: 0 } }, 0, { ...de("devient_dependant", x), ...jetFait, issue: "echec" }), tolerance: false };
}

/** Le manque s'arrête : son Épuisement s'en va avec lui. */
function guerie(e: Dependance, x: Qui, pourquoi: Partial<FaitADire>): Etape {
  return etape(null, -(e.epuisement ?? 0) || 0, { ...de("ne_depend_plus", x), ...pourquoi });
}

function soulagee(i: Installee): Installee {
  const reste = { ...i };
  delete reste.manque;
  delete reste.avantage;
  return reste;
}

/** Le temps passe jusqu'à cette minute : un jet à chaque aube une fois le délai écoulé, et les prises trop vieilles s'oublient. */
export function passerLeTemps(avant: Dependance, jusqua: number, x: Qui, jet: JetDeDependance): Etape {
  const r = avant.regle;
  let etat = avant;
  let epuisement = 0;
  const dits: FaitADire[] = [];
  while (etat.installee && etat.installee.prochain <= jusqua) {
    const i = etat.installee;
    const total = jet(r.sauvegarde, i.avantage ? "advantage" : "normal");
    const jetFait = jetDit(r, total, i.dd);
    const suite = { ...soulagee(i), dd: Math.max(r.dd, i.dd - r.parJour), prochain: i.prochain + MINUTES_PAR_JOUR };
    const pose = etat.epuisement ?? 0;
    if (total >= i.dd) {
      const reussites = i.reussites + 1;
      if (reussites >= r.reussites) {
        const fin = guerie(etat, x, { sauvegarde: jetFait.sauvegarde, mesures: { ...jetFait.mesures, compte: reussites }, issue: "reussite" });
        const avantLaFin = etape(null, 0, ...dits);
        return { etat: null, epuisement: epuisement + fin.epuisement, faits: [...avantLaFin.faits, ...fin.faits], types: [...avantLaFin.types, ...fin.types] };
      }
      epuisement -= pose;
      etat = { ...sansEpuisement(etat), installee: { ...suite, reussites } };
      dits.push({ ...de("tient_sans_sa_substance", x), sauvegarde: jetFait.sauvegarde, mesures: { ...jetFait.mesures, compte: reussites, sur: r.reussites }, issue: "reussite" });
      continue;
    }
    // Le manque ne s'empile pas d'une aube à l'autre : il remonte seulement à ce que dit son degré.
    const voulu = "epuisement" in r.manque ? r.manque.epuisement : 0;
    epuisement += voulu - pose;
    etat = { ...sansEpuisement(etat), ...(voulu > 0 ? { epuisement: voulu } : {}), installee: { ...suite, reussites: 0, manque: true } };
    dits.push({ ...de("en_manque", x), ...jetFait, issue: "echec", texte: manqueEnMots(r) });
  }
  if (!etat.installee && dansLaFenetre(etat, jusqua).length === 0) return etape(null, epuisement, ...dits);
  return etape(etat, epuisement, ...dits);
}

/** Un Repos long a retiré un niveau d'Épuisement : c'est celui du manque, quand il n'est pas tenace. */
export function apresUnReposLong(e: Dependance): Dependance {
  if (!e.epuisement || !("epuisement" in e.regle.manque) || e.regle.manque.tenace) return e;
  return e.epuisement > 1 ? { ...e, epuisement: e.epuisement - 1 } : sansEpuisement(e);
}

/** Les niveaux d'Épuisement qu'aucun repos ne retire tant que dure ce manque. */
export const epuisementTenace = (e: Dependance): number => ("epuisement" in e.regle.manque && e.regle.manque.tenace ? (e.epuisement ?? 0) : 0);

/** Un sort de soin : Restauration partielle vaut une réussite et lève l'effet du jour ; les plus fortes guérissent. */
export function soignerParUnSort(e: Dependance, sort: "partielle" | "complete", x: Qui): Etape {
  const i = e.installee;
  if (!i) return etape(e, 0);
  if (sort === "complete") return guerie(e, x, { texte: "un soin magique" });
  const reussites = i.reussites + 1;
  if (reussites >= e.regle.reussites) return guerie(e, x, { texte: "un soin magique" });
  return etape(
    { ...sansEpuisement(e), installee: { ...soulagee(i), ...(i.avantage ? { avantage: true as const } : {}), reussites } },
    -(e.epuisement ?? 0) || 0,
    { ...de("soin_apaise", x), mesures: { compte: reussites, sur: e.regle.reussites } },
  );
}

/** Un jour de repos sous les soins de quelqu'un : réussi, l'Avantage au prochain jet. */
export function veillerSurLeSevrage(e: Dependance, total: number, x: Qui): Etape {
  if (!e.installee) return etape(e, 0);
  const mesures = { total, dd: e.regle.ddDesSoins };
  if (total < e.regle.ddDesSoins) return etape(e, 0, { ...de("soins_sans_effet", x), mesures, issue: "echec" });
  return etape({ ...e, installee: { ...e.installee, avantage: true } }, 0, { ...de("soins_aident", x), mesures, issue: "reussite" });
}
