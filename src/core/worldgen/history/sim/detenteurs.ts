import { formeDeSociete } from "../../groupes";
import { CLES_DE_TRACES } from "../../reponses";
import { keeperDe, SECTEUR_DU_SAVOIR, type Keeper, type Savoir, type VilleDuDetenteur } from "../../savoirs";
import { proprietaireDuSecteur, SECTEURS, type Owner, type Secteur } from "../../travail";
import { formeLueDansLHistoire } from "./formeLue";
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

type Base = Omit<VilleDuDetenteur, "venuDAilleurs" | "proprietaires"> & { proprietaire: (s: Secteur) => Owner | undefined };
/** Ce que la ville est, lu une fois par année et par ville : hors de l'instantané. */
const BASES = new WeakMap<WorldSimState, { annee: number; lu: Map<number, Base> }>();

function baseDe(state: WorldSimState, monde: MondeSim, i: number): Base {
  let c = BASES.get(state);
  if (c === undefined || c.annee !== state.year) BASES.set(state, (c = { annee: state.year, lu: new Map() }));
  const deja = c.lu.get(i);
  if (deja !== undefined) return deja;
  const v = formeLueDansLHistoire(state, monde, i, false);
  const forme = formeDeSociete(v);
  // Qui possède un secteur coûte à lire : seulement pour un savoir qui fait vivre ce secteur-là.
  let travail: ReturnType<typeof villeDuTravailDeLHistoire> | undefined;
  const proprietaire = (s: Secteur): Owner | undefined => {
    if (travail === undefined) travail = villeDuTravailDeLHistoire(state, monde, i, v, forme);
    return travail !== null && travail.poids[s] > 0 ? proprietaireDuSecteur(travail, s) : undefined;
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
  const base: Base = { forme, proprietaire, poids, temple_order: forceDe(state, i, "temple_order") > 0, peupleAQuartier: quartier };
  c.lu.set(i, base);
  return base;
}

export function keeperDansLHistoire(state: WorldSimState, monde: MondeSim, i: number, savoir: Savoir): Keeper {
  const rang = CLES_DE_TRACES.indexOf(savoir);
  const trace = (state.reponses?.traces[i] ?? []).find((x) => x[0] === rang);
  const { proprietaire, ...base } = baseDe(state, monde, i);
  const secteur = SECTEUR_DU_SAVOIR[savoir];
  const owner = secteur === undefined ? undefined : proprietaire(secteur);
  return keeperDe({ ...base, proprietaires: secteur !== undefined && owner !== undefined ? { [secteur]: owner } : {}, venuDAilleurs: trace?.[4] === 1 }, savoir);
}
