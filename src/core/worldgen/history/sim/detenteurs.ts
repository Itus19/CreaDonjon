import { formeDeSociete } from "../../groupes";
import { CLES_DE_TRACES } from "../../reponses";
import { keeperDe, SECTEUR_DU_SAVOIR, type Keeper, type Savoir, type VilleDuDetenteur } from "../../savoirs";
import { regimeDeTravail, SECTEURS, type Owner, type Secteur } from "../../travail";
import { formeLueDansLHistoire } from "./contestations";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { forceDe } from "./societe";
import { villeDuTravailDeLHistoire } from "./travail";

/**
 * V4-344 (`specs/societes.md` §8.3) — qui tient un savoir dans une ville de
 * l'histoire, lu de la forme de la ville, de qui possède ses secteurs (le
 * réglage `travail` vivant le dit) et de ses gens. Rien n'est gardé. Lu
 * seulement quand un savoir pourrait passer : `reponses.ts` le reçoit par son
 * travail (le lire d'ici ferait une boucle d'imports).
 */

/** Un peuple a son quartier à partir d'un dixième de la ville (choix maison, §2.2). */
const QUARTIER = 0.1;

type Base = Omit<VilleDuDetenteur, "venuDAilleurs" | "proprietaires"> & { proprietaires: () => Partial<Record<Secteur, Owner>> };
/** Ce que la ville est, lu une fois par année et par ville : hors de l'instantané. */
const BASES = new WeakMap<WorldSimState, { annee: number; lu: Map<number, Base> }>();

function baseDe(state: WorldSimState, monde: MondeSim, i: number): Base {
  let c = BASES.get(state);
  if (c === undefined || c.annee !== state.year) BASES.set(state, (c = { annee: state.year, lu: new Map() }));
  const deja = c.lu.get(i);
  if (deja !== undefined) return deja;
  const v = formeLueDansLHistoire(state, monde, i, false);
  const forme = formeDeSociete(v);
  // Qui possède les secteurs coûte à lire : seulement pour un savoir qui fait vivre un secteur.
  let lus: Partial<Record<Secteur, Owner>> | undefined;
  const proprietaires = (): Partial<Record<Secteur, Owner>> => {
    if (lus !== undefined) return lus;
    lus = {};
    const travail = villeDuTravailDeLHistoire(state, monde, i, v, forme);
    if (travail !== null) for (const s of SECTEURS) if (travail.poids[s] > 0) lus[s] = regimeDeTravail(travail, s).owner;
    return lus;
  };
  const source = monde.secteurs ?? monde.poidsDesSavoirs;
  const poids: Partial<Record<Secteur, number>> = {};
  if (source) SECTEURS.forEach((s, k) => (poids[s] = source[i * SECTEURS.length + k]!));
  const p = state.population;
  const K = p.nbParts;
  let premier = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k]! > p.parts[i * K + premier]!) premier = k;
  let quartier = false;
  for (let k = 0; k < K; k++) if (k !== premier && p.parts[i * K + k]! >= QUARTIER) quartier = true;
  const base: Base = { forme, proprietaires, poids, temple_order: forceDe(state, i, "temple_order") > 0, peupleAQuartier: quartier };
  c.lu.set(i, base);
  return base;
}

export function keeperDansLHistoire(state: WorldSimState, monde: MondeSim, i: number, savoir: Savoir): Keeper {
  const rang = CLES_DE_TRACES.indexOf(savoir);
  const trace = (state.reponses?.traces[i] ?? []).find((x) => x[0] === rang);
  const base = baseDe(state, monde, i);
  return keeperDe({ ...base, proprietaires: SECTEUR_DU_SAVOIR[savoir] === undefined ? {} : base.proprietaires(), venuDAilleurs: trace?.[4] === 1 }, savoir);
}
