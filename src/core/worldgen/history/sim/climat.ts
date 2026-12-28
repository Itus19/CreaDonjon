import type { SeededRng } from "../../../dice/rng";
import { gauss, uniform } from "./couches";
import type { ClimatSim, WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";

/**
 * V3.2-187 (specs/histoire-du-monde.md §5.1, lignes directrices du ticket) —
 * La couche climat. Un écart global lent (siècles froids et siècles doux), des
 * éruptions qui refroidissent le monde un à trois ans, et, par région, un
 * écart rapide et des sécheresses de deux à six ans.
 *
 * Le climat de l'année `Y` ne dépend que de l'état à la fin de `Y − 1`
 * (§12.7) : le rattrapage d'une ville (V3.2-201) peut le tirer d'avance, et le
 * pas annuel ne le retire pas (`climat.annee`). La couche ne touche à aucune
 * ville : elle note les éruptions de l'année, la couche récoltes en tire la
 * récolte perdue, V3.2-188 les morts.
 */

/**
 * L'écart lent garde 99 % de sa valeur d'une année à l'autre (il oublie en un
 * siècle environ) ; son bruit est choisi pour un écart type de 0,5 °C à
 * l'équilibre. Réglage du 7 décembre : avec la mémoire de 0,995 et les seuils
 * ±0,5 / ±0,2 du brouillon, Anteau avait dix âges en 2 000 ans, certains de
 * 700 ans ; avec ceux-ci, neuf graines sur dix tiennent 2 à 6 âges de 40 à
 * 200 ans (spec §12.8).
 */
const LENT_MEMOIRE = 0.99;
export const LENT_ECART_TYPE = 0.5;
const LENT_BRUIT = LENT_ECART_TYPE * Math.sqrt(1 - LENT_MEMOIRE * LENT_MEMOIRE);
/** Un âge froid (doux) commence quand l'écart lent passe −0,8 (+0,8) °C, finit quand il repasse −0,3 (+0,3). */
const ERE_DEBUT = 0.8;
const ERE_FIN = 0.3;
/** Un âge plus court ne s'écrit pas : ce n'est qu'une suite d'années fraîches. */
export const ERE_DUREE_MIN = 40;
/** Un volcan entre en éruption une année sur tant. */
const ERUPTION_CHANCES = 350;
/** Une éruption refroidit le monde de 0,6 à 1,2 °C ; la moitié s'efface chaque année. */
const ERUPTION_FROID_MIN = 0.6;
const ERUPTION_FROID_ETENDUE = 0.6;
const VOLCANIQUE_MEMOIRE = 0.5;
/** L'écart régional garde la moitié de sa valeur d'une année à l'autre. */
const REGION_MEMOIRE = 0.5;
const REGION_BRUIT_TEMP = 0.5;
const REGION_BRUIT_PREC = 0.12;
/**
 * L'écart type des écarts de tous les ans, pour la perte d'une année
 * ordinaire (`perteHabituelle`) : celui de l'écart régional (bruit et mémoire
 * ci-dessus) et, pour la température, celui de l'écart lent ajouté.
 */
export const SIGMA_PREC = REGION_BRUIT_PREC / Math.sqrt(1 - REGION_MEMOIRE * REGION_MEMOIRE);
export const SIGMA_TEMP = Math.hypot(REGION_BRUIT_TEMP / Math.sqrt(1 - REGION_MEMOIRE * REGION_MEMOIRE), LENT_BRUIT / Math.sqrt(1 - LENT_MEMOIRE * LENT_MEMOIRE));
/** Une région sans sécheresse en commence une, une année sur tant ; elle dure de 2 à 6 ans. */
const SECHERESSE_CHANCES = 42;
const SECHERESSE_MIN = 2;
const SECHERESSE_ETENDUE = 2;
/** Une sécheresse retire tant de pluie, en fraction de la normale. */
export const SECHERESSE_DEFICIT = 0.5;

type Emit = (event: HistoryEvent) => void;

/** Les villes fondées d'une liste d'indices, en identifiants : seulement quand un événement s'écrit. */
function fondees(state: WorldSimState, monde: MondeSim, villes: readonly number[]): string[] {
  const out: string[] = [];
  for (const i of villes) if (state.sites[i].founded) out.push(monde.siteIds[i]);
  return out;
}

function ecrireSecheresse(state: WorldSimState, monde: MondeSim, r: number, debut: number, fin: number | null, emit: Emit): void {
  if (monde.regionSeule[r]) return;
  // Les villes qui l'ont vécue, même désertées avant sa fin : une famine qu'elle a causée la cite.
  const siteIds = monde.regionVilles[r].filter((i) => state.sites[i].founded || (state.population.ruinee[i] ?? -Infinity) >= debut).map((i) => monde.siteIds[i]);
  if (siteIds.length > 0) emit({ kind: "drought", year: debut, endYear: fin, regionId: monde.regionIds[r], siteIds });
}

export function stepClimat(state: WorldSimState, year: number, rng: SeededRng, monde: MondeSim, emit: Emit): void {
  const c = state.climat;
  if (c.annee >= year) return;
  c.annee = year;

  // 1. L'écart global lent, et l'âge froid ou doux qu'il dessine.
  c.lent = LENT_MEMOIRE * c.lent + LENT_BRUIT * gauss(rng);
  if (c.ereTon === null) {
    if (c.lent <= -ERE_DEBUT) [c.ereTon, c.ereDebut] = ["froid", year];
    else if (c.lent >= ERE_DEBUT) [c.ereTon, c.ereDebut] = ["doux", year];
  } else if ((c.ereTon === "froid" && c.lent > -ERE_FIN) || (c.ereTon === "doux" && c.lent < ERE_FIN)) {
    const debut = c.ereDebut ?? year;
    if (year - debut >= ERE_DUREE_MIN) emit({ kind: "climate_era", year: debut, endYear: year - 1, tone: c.ereTon });
    c.ereTon = null;
    c.ereDebut = null;
  }

  // 2. Les volcans : le refroidissement passé s'efface, une éruption peut en ajouter un.
  c.volcanique *= VOLCANIQUE_MEMOIRE;
  c.eruptionsDeLAnnee.length = 0;
  for (let v = 0; v < monde.volcans.length; v++) {
    if (rng.nextInt(ERUPTION_CHANCES) !== 0) continue;
    c.volcanique -= ERUPTION_FROID_MIN + ERUPTION_FROID_ETENDUE * uniform(rng);
    c.eruptionsDeLAnnee.push(v);
    const volcan = monde.volcans[v];
    emit({ kind: "eruption", year, volcanoId: volcan.id, name: volcan.name, siteIds: fondees(state, monde, volcan.villes) });
  }
  c.global = c.lent + c.volcanique;
  c.series.push(c.global);

  // 3. Les régions, dans l'ordre de leurs indices. Une sécheresse s'écrit à sa fin (§12.2).
  for (let r = 0; r < monde.regionIds.length; r++) {
    c.regionTemp[r] = REGION_MEMOIRE * c.regionTemp[r] + REGION_BRUIT_TEMP * gauss(rng);
    c.regionPrec[r] = REGION_MEMOIRE * c.regionPrec[r] + REGION_BRUIT_PREC * gauss(rng);
    if (c.secheresseReste[r] > 0) {
      c.secheresseReste[r] -= 1;
      if (c.secheresseReste[r] === 0) {
        const debut = c.secheresseDebut[r] ?? year;
        ecrireSecheresse(state, monde, r, debut, year - 1, emit);
        c.secheresseDerniere[r] = debut;
        c.secheresseDerniereFin[r] = year - 1;
        c.secheresseDebut[r] = null;
      }
    } else if (rng.nextInt(SECHERESSE_CHANCES) === 0) {
      c.secheresseReste[r] = SECHERESSE_MIN + rng.nextInt(SECHERESSE_ETENDUE);
      c.secheresseDebut[r] = year;
    }
  }
}

/** L'écart de précipitations d'une région cette année, sécheresse comprise, en fraction de la normale. */
export function precipitationOf(c: ClimatSim, r: number): number {
  return c.regionPrec[r] - (c.secheresseReste[r] > 0 ? SECHERESSE_DEFICIT : 0);
}

/** À la fin de la simulation : l'âge et les sécheresses encore en cours s'écrivent, sans fin. */
export function finishClimat(state: WorldSimState, monde: MondeSim, emit: Emit): void {
  const c = state.climat;
  if (c.ereTon !== null && c.ereDebut !== null && state.presentYear - c.ereDebut >= ERE_DUREE_MIN) {
    emit({ kind: "climate_era", year: c.ereDebut, endYear: null, tone: c.ereTon });
  }
  for (let r = 0; r < monde.regionIds.length; r++) {
    const debut = c.secheresseDebut[r];
    if (c.secheresseReste[r] > 0 && debut !== null) ecrireSecheresse(state, monde, r, debut, null, emit);
  }
}
