import { villeDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import type { SettlementHistoryPresent } from "../../schemas/blocks/settlement";
import type { Mores } from "../moeurs";
import { CAUSES_DE_BANDE, GENRES_DE_BANDE, type BandeDeVille } from "../bandes";
import { GENRES_DE_PASSAGE, type PassageDeVille } from "../passages";

/**
 * V3.2-195 (spec §7.5, lignes directrices) — la porte d'entrée du présent :
 * ce que le jeu lit d'une ville que l'histoire a laissée. Les consommateurs
 * (prix, occupants, météo, événements, rumeurs) passent par `presentDe` et
 * n'ouvrent jamais le résumé eux-mêmes. Un monde sans histoire, ou dont le
 * résumé précède ce ticket, rend `null` : chaque consommateur garde alors son
 * comportement d'avant.
 */

export interface PresentDeVille {
  /** La famine en cours (`fin` nulle) ou finie depuis moins de deux ans ; `source` : l'événement. */
  famine: { depuis: number; fin: number | null; force: number; source: string } | null;
  /** L'épidémie en cours ou finie depuis moins de cinq ans. */
  epidemie: { depuis: number; fin: number | null; source: string } | null;
  /** Les réfugiés arrivés depuis dix ans, en personnes. */
  refugies: number;
  /** La stabilité de l'État qui tient la ville (0 à 1), `null` pour une ville libre. */
  stabilite: number | null;
  /** La guerre que mène l'État de la ville (événement), `null` en paix. */
  guerre: string | null;
  /** Les peuples de la ville au présent, `[peuple, part]`, dès 5 %. */
  peuples: ReadonlyArray<readonly [string, number]>;
  /** L'écart de température du présent, global plus celui de la région, en °C. */
  ecartClimatC: number;
  /** Une sécheresse dure dans la région. */
  secheresse: boolean;
  /** V4-35 — les mœurs de la ville ; `null` pour une histoire plus ancienne. */
  moeurs: Mores | null;
  /** V4-215 — ceux qui y viennent à date fixe, ou tant qu'un fléau dure ; `null` pour une histoire plus ancienne. */
  passages: PassageDeVille[] | null;
  /** V4-216 — les bandes qui tiennent une de ses routes ; `null` pour une histoire plus ancienne. */
  bandes: BandeDeVille[] | null;
}

/** `regionId` : la région de la ville sur la carte (à défaut, la ville elle-même, comme la simulation). */
export function presentDe(siteId: string, resume: HistorySummary | undefined, regionId?: string): PresentDeVille | null {
  const present = resume?.present;
  if (!resume || !present) return null;
  const brut = resume.towns.find((t) => t[0] === siteId);
  const ville = brut ? villeDuResume(brut) : null;
  const touchee = present.towns.find((t) => t[0] === siteId);
  const maitre = ville?.masters[ville.masters.length - 1]?.[1] ?? null;
  const etat = maitre !== null ? present.states.find((s) => s[0] === maitre) : undefined;
  const region = present.regions.find((r) => r[0] === (regionId ?? siteId));
  const famine = touchee?.[1] ?? null;
  const epidemie = touchee?.[2] ?? null;
  return {
    famine: famine ? { depuis: famine[0], fin: famine[1], force: famine[2], source: famine[3] } : null,
    epidemie: epidemie ? { depuis: epidemie[0], fin: epidemie[1], source: epidemie[2] } : null,
    refugies: touchee?.[3] ?? 0,
    stabilite: etat?.[1] ?? null,
    guerre: etat?.[2] ?? null,
    peuples: ville?.peoples ?? [],
    ecartClimatC: Math.round((resume.climate.globalAnomalyC + (region?.[1] ?? 0)) * 100) / 100,
    secheresse: region?.[2] === 1,
    moeurs: present.mores?.towns.find((t) => t[0] === siteId)?.[1] ?? null,
    passages: present.passages?.filter((p) => p[1] === siteId).map(([genre, , weeks, from]) => ({ genre: GENRES_DE_PASSAGE[genre], weeks, from })) ?? null,
    bandes: present.bands ? bandesDeLaVille(siteId, present.bands) : null,
  };
}

export const FAMINE_PRIX_MIN = 1.15;
export const FAMINE_PRIX_MAX = 2;

/**
 * Ce qu'une famine fait au prix de ce qui se mange et se boit : 1 + sa force,
 * de 1,15 à 2 ; la moitié de la hausse quand elle est finie depuis peu ; 1
 * sans histoire ni famine. V4-85 : un plancher sous le facteur de l'abondance
 * (`src/core/economie/prix.ts`), qui compte déjà la famine et la guerre.
 */
export function facteurDeFamine(present: PresentDeVille | null): number {
  if (!present?.famine) return 1;
  const pleine = Math.min(FAMINE_PRIX_MAX, Math.max(FAMINE_PRIX_MIN, 1 + present.famine.force));
  return present.famine.fin === null ? pleine : 1 + (pleine - 1) / 2;
}

/** Ce que le bloc Ville garde du présent (sans les peuples ni le climat, déjà recopiés à leur place). */
export function presentPourLaVille(present: PresentDeVille): SettlementHistoryPresent {
  return {
    stability: present.stabilite,
    famine: present.famine ? { since: present.famine.depuis, end: present.famine.fin, force: present.famine.force, source: present.famine.source } : null,
    epidemic: present.epidemie ? { since: present.epidemie.depuis, end: present.epidemie.fin, source: present.epidemie.source } : null,
    refugees: present.refugies,
    war: present.guerre,
    ...(present.moeurs ? { mores: present.moeurs } : {}),
    ...(present.passages ? { passages: present.passages } : {}),
    ...(present.bandes ? { bands: present.bandes } : {}),
  };
}

/** V4-216 — les bandes dont cette ville entend parler : la sienne, et celles qui tiennent une route jusqu'à elle. */
function bandesDeLaVille(siteId: string, bandes: NonNullable<PresentDuResume["bands"]>): BandeDeVille[] {
  return bandes
    .filter(([, , , origine, , , vers]) => origine === siteId || vers.some(([id]) => id === siteId))
    .slice(0, BANDES_PAR_VILLE)
    .map(([id, genre, cause, , effectif, chefs, vers, ville]) => ({ id, genre: GENRES_DE_BANDE[genre], cause: CAUSES_DE_BANDE[cause], effectif, chefs, ville, vers: vers.map(([, nom]) => nom) }));
}
const BANDES_PAR_VILLE = 16;

type PresentDuResume = NonNullable<HistorySummary["present"]>;
type VilleAuPresent = PresentDuResume["towns"][number];

/**
 * V4-220 (§13.8) — le résumé après le rattrapage d'UNE ville : sa famine, son
 * épidémie et ceux qui y viennent (`frais`, le présent recalculé sur son état), rien d'autre.
 * Un malheur en cours qui n'y est plus vient de finir. `null` : rien n'a changé.
 */
export function resumeApresLeRattrapage(resume: HistorySummary, siteId: string, frais: PresentDuResume, annee: number): HistorySummary | null {
  const present = resume.present;
  if (!present) return null;
  const avant = present.towns.find((t) => t[0] === siteId) ?? ([siteId, null, null, 0] as VilleAuPresent);
  const neuf = frais.towns.find((t) => t[0] === siteId);
  const famine: VilleAuPresent[1] = neuf?.[1] ?? (avant[1] && avant[1][1] === null ? [avant[1][0], annee, avant[1][2], avant[1][3]] : avant[1]);
  const epidemie: VilleAuPresent[2] = neuf?.[2] ?? (avant[2] && avant[2][1] === null ? [avant[2][0], annee, avant[2][2]] : avant[2]);
  const apres: VilleAuPresent = [siteId, famine, epidemie, avant[3]];
  const ici = (p: PresentDuResume["passages"]) => (p ?? []).filter((x) => x[1] === siteId);
  const passages = frais.passages && present.passages ? [...present.passages.filter((x) => x[1] !== siteId), ...ici(frais.passages)] : present.passages;
  if (JSON.stringify(apres) === JSON.stringify(avant) && JSON.stringify(ici(passages)) === JSON.stringify(ici(present.passages))) return null;
  return { ...resume, present: { ...present, ...(passages ? { passages } : {}), towns: [...present.towns.filter((t) => t[0] !== siteId), apres] } };
}
