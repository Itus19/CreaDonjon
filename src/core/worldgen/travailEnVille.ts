import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { paieIci } from "./financesEnVille";
import { formeDeSociete, villeDuPresent } from "./groupes";
import { parenteDeLaPage } from "./parenteEnVille";
import { regimeDepuisRangs } from "./regimeAxes";
import { portesDuSecours, regimeDeTravail, RENTE_QUI_NOURRIT, SECTEURS, type LabourEcrit, type PorteDuSecours, type RegimeDeTravail, type Secteur, type VilleDuTravail } from "./travail";

/**
 * V4-334 (`specs/societes.md` §5.11) — comment on travaille dans la ville d'une
 * page, et ses portes du secours : ce que l'histoire a laissé au présent
 * (`history_present.labour`), et ce que le MJ a écrit à la main (`labour`), qui
 * l'emporte. Les règles sont celles de `travail.ts`, pour le personnage comme
 * pour un PNJ. `null` : un monde où le travail est resté simple.
 *
 * Module PUR.
 */

export interface TravailDeLaPage {
  ville: VilleDuTravail;
  /** Les secteurs de la ville, le plus lourd d'abord. */
  regimes: { secteur: Secteur; regime: RegimeDeTravail }[];
  portes: PorteDuSecours[];
}

const LUS = new WeakMap<object, TravailDeLaPage | null>();

export function travailDeLaPage(s: SettlementBlockData): TravailDeLaPage | null {
  let t = LUS.get(s);
  if (t === undefined) {
    t = lire(s);
    LUS.set(s, t);
  }
  return t;
}

function lire(s: SettlementBlockData): TravailDeLaPage | null {
  const h = s.history_present;
  if (!h?.labour) return null;
  const v = villeDuPresent(s);
  const presents = [...h.labour.map((x) => x.sector), ...SECTEURS.filter((x) => s.labour?.[x] !== undefined && !h.labour!.some((y) => y.sector === x))];
  const ecrit: LabourEcrit = {};
  for (const secteur of presents) {
    const mj = s.labour?.[secteur];
    const lu = h.labour.find((x) => x.sector === secteur);
    const { sector: _secteur, ...axes } = lu ?? { sector: secteur };
    void _secteur;
    // Un propriétaire écrit par le MJ fait relire les autres axes d'après lui (§5.3), au lieu de garder ceux de l'histoire.
    ecrit[secteur] = mj?.owner !== undefined && mj.owner !== lu?.owner ? mj : mj?.bond !== undefined && mj.bond !== lu?.bond ? { ...(lu ? { owner: lu.owner, entry: lu.entry } : {}), ...mj } : { ...axes, ...mj };
  }
  const poids = Object.fromEntries(SECTEURS.map((x) => [x, presents.includes(x) ? presents.length - presents.indexOf(x) : 0])) as Record<Secteur, number>;
  const care = parenteDeLaPage(s)?.care;
  const ville: VilleDuTravail = {
    forme: formeDeSociete(v),
    valeurs: v.valeurs,
    population: s.population,
    emprise: v.emprise,
    institutions: v.institutions,
    politiques: [],
    servitude: h.bondage?.law ?? null,
    asservis: v.asservis,
    poids,
    ...(care ? { care } : {}),
    // §5.5 : le grain distribué est une dépense du pouvoir (V4-341) ; là où il la paie, la rente nourrit et l'on a voix.
    ...(paieIci(s, "dole") ? { renteParTete: RENTE_QUI_NOURRIT, voice: h.politics ? regimeDepuisRangs(h.politics.axes).voice : ("adults" as const) } : {}),
    ecrit,
  };
  return { ville, regimes: presents.map((secteur) => ({ secteur, regime: regimeDeTravail(ville, secteur) })), portes: portesDuSecours(ville) };
}
