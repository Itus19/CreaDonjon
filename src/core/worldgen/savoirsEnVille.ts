import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { formeDeSociete, villeDuPresent, type FormeDeSociete } from "./groupes";
import { fertiliteDe, lieuDe, type TerreDuSite } from "./milieu";
import { estUnSavoir, keeperDe, langueDeLEcrit, lettres, CHAMPS_MINIMUM, COMMERCE_MINIMUM, type Keeper, type LangueDeLEcrit, type Lettres, type Savoir, type VilleDuDetenteur, type VilleDuSavoir } from "./savoirs";
import type { Parler, ParlersDeVille } from "./parlers";
import { MAGIE_CONNUE } from "./puissances";
import { CRISES, TRACES_MAX } from "./reponses";
import type { Owner, Secteur } from "./travail";
import { travailDeLaPage } from "./travailEnVille";
import { valeurDe } from "./valeurs";

/**
 * V4-345 (`specs/societes.md` §8.3, §8.8) — les savoirs d'une ville, lus sur sa
 * page : qui tient chacun, qui lit, ce que la ville pourrait tenir. Les mêmes
 * tables que l'histoire (`savoirs.ts`) ; rien n'est gardé. `null` : un monde où
 * le savoir est resté simple. Module PUR.
 */

/** Un peuple a son quartier à partir d'un dixième de la ville, comme dans l'histoire. */
const QUARTIER = 0.1;
const VALEUR_HAUTE = 0.2;

export interface SavoirsDeLaPage {
  forme: FormeDeSociete;
  savoirs: { savoir: Savoir; keeper: Keeper }[];
  ecole: boolean;
  lettres: Lettres;
  langue: LangueDeLEcrit | null;
}

const LUS = new WeakMap<object, SavoirsDeLaPage | null>();
export function savoirsDeLaPage(s: SettlementBlockData): SavoirsDeLaPage | null {
  let r = LUS.get(s);
  if (r === undefined) LUS.set(s, (r = lire(s)));
  return r;
}

function lire(s: SettlementBlockData): SavoirsDeLaPage | null {
  const h = s.history_present;
  if (h?.knowledge !== 1) return null;
  const v = villeDuPresent(s);
  const forme = formeDeSociete(v);
  const travail = travailDeLaPage(s);
  const proprietaires: Partial<Record<Secteur, Owner>> = {};
  for (const r of travail?.regimes ?? []) proprietaires[r.secteur] = r.regime.owner;
  const parts = h.ancestry?.peoples ?? s.peoples;
  const total = parts.reduce((n, p) => n + p.share, 0);
  const commun: Omit<VilleDuDetenteur, "venuDAilleurs"> = {
    forme,
    proprietaires,
    // Un monde au travail « simple » ne dit pas ses secteurs : un savoir y fait vivre son métier, comme dans l'histoire.
    poids: travail?.ville.poids ?? { land: 1, wilds: 1, mines: 1, workshops: 1, trade: 1 },
    temple_order: v.institutions.some((i) => i.cle === "temple_order"),
    peupleAQuartier: parts.filter((p) => total > 0 && p.share / total >= QUARTIER).length > 1,
  };
  const savoirs = (h.traces ?? []).flatMap((t) => (estUnSavoir(t.key) ? [{ savoir: t.key, keeper: keeperDe({ ...commun, venuDAilleurs: t.borrowed }, t.key), ailleurs: t.borrowed }] : []));
  const ecrit = savoirs.find((x) => x.savoir === "writing");
  const ecole = v.institutions.some((i) => i.cle === "school");
  return {
    forme,
    savoirs: savoirs.map(({ savoir, keeper }) => ({ savoir, keeper })),
    ecole,
    lettres: lettres({ ecrit: ecrit?.keeper ?? null, forme, comptes: savoirs.some((x) => x.savoir === "accounts"), ecole, savoirHaut: (valeurDe(h, "knowledge") ?? 0) >= VALEUR_HAUTE }),
    langue: langueDeLEcrit({ ecrit: ecrit?.keeper ?? null, venuDAilleurs: ecrit?.ailleurs ?? false, distinctes: true }),
  };
}

/** Le peuple dont on parle la langue ici tous les jours ; `null` : la page ne le dit pas. */
export const peupleDIci = (s: SettlementBlockData): string | null => [...(s.history_present?.ancestry?.peoples ?? [])].sort((a, b) => b.share - a.share)[0]?.key ?? null;
/** Un scribe, une école ou des clercs peuvent-ils rendre ici ce qui est écrit dans cette langue ? */
export const seTraduitIci = (l: SavoirsDeLaPage): boolean => l.lettres !== "none" || l.ecole;

/** V4-381 — et ce livre-ci ? Une langue morte ne se lit plus que dans une école, ou là où la foi d'ici s'y récite et où l'on sait lire. */
export const seLitIci = (l: SavoirsDeLaPage, langues: ParlersDeVille | undefined, langue: Pick<Parler, "key" | "dead">): boolean =>
  langue.dead === undefined ? seTraduitIci(l) : l.ecole || (l.lettres !== "none" && langues?.cult?.key === langue.key);

/** Ce que la ville réunit, d'après sa page et ce que la carte seule en dit (la rivière, les villes de son État). */
export function villeDuSavoirDeLaPage(s: SettlementBlockData, carte: { riviere: boolean; villesDeLEtat: number; land?: TerreDuSite | undefined }): VilleDuSavoir {
  const h = s.history_present;
  const port = s.townFeatures?.port === true;
  const traces = new Set<string>((h?.traces ?? []).map((t) => t.key));
  return {
    population: s.population,
    ressources: new Set(s.resources ?? []),
    champs: fertiliteDe(lieuDe({ biome: s.biome, ...(s.climate ? { climate: s.climate } : {}), river: carte.riviere, port, land: carte.land })) >= CHAMPS_MINIMUM,
    eau: carte.riviere,
    port,
    temple: (h?.society?.institutions ?? []).some((i) => i.key === "temple_order"),
    magie: h?.magic === undefined || h.magic === "absent" ? 0 : MAGIE_CONNUE,
    magieInterdite: traces.has("magic_ban"),
    commerce: s.population >= COMMERCE_MINIMUM || port,
    villesDeLEtat: carte.villesDeLEtat,
    savoirs: traces,
  };
}

/**
 * V4-345 — la ville, avec les savoirs qu'un personnage y a portés : des traces
 * comme les autres, venues d'ailleurs. Rejouée à chaque arrivée d'après la
 * scène : la page de la ville ne change pas, et « Annuler ce tour » les ôte.
 * Une ville pleine cède sa trace la moins vive, comme dans l'histoire.
 */
export function avecLesSavoirsPortes(s: SettlementBlockData, portes: readonly { savoir: Savoir; an: number }[]): SettlementBlockData {
  const h = s.history_present;
  if (h?.knowledge !== 1) return s;
  const deja = h.traces ?? [];
  const neuves = portes.filter((p) => !deja.some((t) => t.key === p.savoir)).slice(-TRACES_MAX);
  if (neuves.length === 0) return s;
  const traces = [...deja.slice(0, TRACES_MAX - neuves.length), ...neuves.map((p) => ({ key: p.savoir, since: p.an, crisis: CRISES[0], borrowed: true }))];
  return { ...s, history_present: { ...h, traces } };
}
