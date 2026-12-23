import { AGE_ADULTE } from "./ages";
import type { CalculFamilial, Foyer, Proche, RelationEcrite } from "./family";

/**
 * V4-238 — Les maisons des notables (`specs/intrigues.md` §16.3).
 *
 * Un notable noble a une maison : un identifiant, un rang pour chacun de ses
 * membres, un héritier ou une héritière (l'aîné·e adulte par défaut, faute
 * des règles de succession de V4-44), et au moins une alliance par mariage
 * quand la ville ou une voisine a une autre maison. Quand l'histoire a des
 * lignées pour cette ville, la maison s'y raccorde ; sinon elle se tire de
 * la ville.
 *
 * Module PUR.
 */

export interface Lignee {
  id: string;
  name: string;
}

export interface Alliance {
  /** La maison alliée. */
  maisonId: string;
  /** Le membre de cette maison marié dans l'autre. */
  parId: string;
  /** Son conjoint, de l'autre maison. */
  avecId: string;
}

export interface Maison {
  id: string;
  /** Le nom de la lignée de l'histoire ; `null` pour une maison tirée de la ville. */
  name: string | null;
  cityId: string;
  chefId: string;
  /** Le rang de chacun : le chef 0, l'héritier 1, puis les enfants, la fratrie, le conjoint. */
  rangs: Record<string, number>;
  heritierId: string | null;
  alliances: Alliance[];
}

/** Une maison d'une ville voisine, avec qui s'allier quand la ville n'en a qu'une. */
export interface MaisonVoisine {
  id: string;
  chefId: string;
}

export interface EntreeDesMaisons {
  cityId: string;
  /** Les nobles de la ville (notables `noble`, pages dont l'archétype est noble), dans un ordre stable. */
  nobles: readonly string[];
  /** Les relations écrites (et celles des notables calculés) : des nobles parents partagent une maison. */
  relations: readonly RelationEcrite[];
  /** Les lignées de l'histoire qui vivent dans cette ville, dans l'ordre. */
  lignees?: readonly Lignee[];
  /** Une maison déjà connue pour un noble (la maison déchue d'une rancune, V3.2-115). */
  connues?: ReadonlyMap<string, Lignee>;
  voisines?: readonly MaisonVoisine[];
}

const FAMILLE = new Set(["married_to", "parent_of", "sibling_of", "half_sibling_of", "adopted_by"]);

const adulteVivant = (p: Proche) => p.vivant && (p.age === null || p.age >= AGE_ADULTE);
const parAge = (a: Proche, b: Proche) => (b.age ?? 0) - (a.age ?? 0) || a.id.localeCompare(b.id);

/** L'héritier d'un foyer : l'aîné·e adulte vivant, sinon l'aîné·e, sinon l'aîné·e de la fratrie. Un membre déshérité est passé. */
export function heritierDe(foyer: Foyer): string | null {
  const desherites = new Set(foyer.secrets.flatMap((s) => (s.kind === "branche_desheritee" ? [s.membreId] : [])));
  const vivants = (lien: Proche["lien"]) => foyer.proches.filter((p) => p.lien === lien && p.vivant && !desherites.has(p.id)).sort(parAge);
  const enfants = vivants("child");
  return enfants.find(adulteVivant)?.id ?? enfants[0]?.id ?? vivants("sibling").find(adulteVivant)?.id ?? null;
}

/** Ceux qu'une maison peut marier : les enfants adultes, puis la fratrie adulte, sans conjoint écrit. */
function aMarier(calc: CalculFamilial, foyer: Foyer, pris: ReadonlySet<string>, heritier: string | null): string[] {
  // Un conjoint écrit au wiki l'emporte : celui qui en a un n'est pas à marier.
  const marieAuWiki = (id: string) => calc.familleDe(id).proches.some((q) => q.lien === "spouse" && !q.calcule);
  const libres = (lien: Proche["lien"]) =>
    foyer.proches
      .filter((p) => p.lien === lien && adulteVivant(p) && !pris.has(p.id))
      .sort(parAge)
      .map((p) => p.id)
      .filter((id) => !marieAuWiki(id));
  const tous = [...libres("child"), ...libres("sibling")];
  // L'héritier se marie aussi, mais on donne d'abord un cadet.
  return [...tous.filter((id) => id !== heritier), ...tous.filter((id) => id === heritier)];
}

/**
 * Les maisons d'une ville, et les mariages d'alliance qu'elles ont noués
 * (`unions`, dans les deux sens) : le calcul des familles les lit comme un
 * conjoint écrit (`ContexteFamilial.unions`).
 */
export function maisonsDeLaVille(calc: CalculFamilial, e: EntreeDesMaisons): { maisons: Maison[]; unions: Map<string, string> } {
  // Les nobles parents l'un de l'autre partagent une maison.
  const groupe = new Map<string, string>();
  const racine = (id: string): string => {
    let r = id;
    while (groupe.get(r) && groupe.get(r) !== r) r = groupe.get(r)!;
    return r;
  };
  const nobles = [...e.nobles];
  for (const n of nobles) groupe.set(n, n);
  for (const r of e.relations) {
    if (!FAMILLE.has(r.type) || !groupe.has(r.from) || !groupe.has(r.to)) continue;
    const a = racine(r.from);
    const b = racine(r.to);
    if (a !== b) groupe.set(a < b ? b : a, a < b ? a : b);
  }
  const groupes = new Map<string, string[]>();
  for (const n of nobles) groupes.set(racine(n), [...(groupes.get(racine(n)) ?? []), n]);

  const lignees = [...(e.lignees ?? [])];
  const prises = new Set<string>();
  const maisons: Maison[] = [];
  const foyers = new Map<string, Foyer>();
  let tiree = 0;
  for (const membres of [...groupes.values()].sort((a, b) => a[0]!.localeCompare(b[0]!))) {
    const chefId = membres[0]!;
    const connue = membres.map((m) => e.connues?.get(m)).find((x) => x !== undefined);
    const lignee = connue ?? lignees.find((l) => !prises.has(l.id));
    if (lignee) prises.add(lignee.id);
    const id = lignee?.id ?? `house:${e.cityId}:${tiree++}`;
    const foyer = calc.familleDe(chefId);
    foyers.set(id, foyer);
    const heritierId = heritierDe(foyer);
    const rangs: Record<string, number> = { [chefId]: 0 };
    let rang = 1;
    const range = (pid: string) => {
      if (!(pid in rangs)) rangs[pid] = rang++;
    };
    if (heritierId) range(heritierId);
    for (const lien of ["child", "sibling", "spouse"] as const) for (const p of foyer.proches.filter((q) => q.lien === lien).sort(parAge)) range(p.id);
    for (const m of membres.slice(1)) range(m);
    maisons.push({ id, name: lignee?.name ?? null, cityId: e.cityId, chefId, rangs, heritierId, alliances: [] });
  }

  // Les alliances : chaque maison sans alliance s'unit à la suivante qui a quelqu'un à marier, ici d'abord, puis chez une voisine.
  const unions = new Map<string, string>();
  const pris = new Set<string>();
  const unir = (a: string, b: string) => {
    unions.set(a, b);
    unions.set(b, a);
    pris.add(a);
    pris.add(b);
  };
  const voisines = (e.voisines ?? []).filter((v) => !maisons.some((m) => m.id === v.id));
  for (let i = 0; i < maisons.length; i++) {
    const a = maisons[i]!;
    if (a.alliances.length > 0) continue;
    const candidatsA = aMarier(calc, foyers.get(a.id)!, pris, a.heritierId);
    if (candidatsA.length === 0) continue;
    const autres: { id: string; foyer: Foyer; heritier: string | null; locale: Maison | null }[] = [
      ...[...maisons.slice(i + 1), ...maisons.slice(0, i)].map((m) => ({ id: m.id, foyer: foyers.get(m.id)!, heritier: m.heritierId, locale: m })),
      ...voisines.map((v) => {
        const foyer = calc.familleDe(v.chefId);
        return { id: v.id, foyer, heritier: heritierDe(foyer), locale: null };
      }),
    ];
    for (const b of autres) {
      const candidatsB = aMarier(calc, b.foyer, pris, b.heritier).filter((id) => !candidatsA.includes(id));
      if (candidatsB.length === 0) continue;
      const par = candidatsA[0]!;
      const avec = candidatsB[0]!;
      unir(par, avec);
      a.alliances.push({ maisonId: b.id, parId: par, avecId: avec });
      b.locale?.alliances.push({ maisonId: a.id, parId: avec, avecId: par });
      break;
    }
  }
  return { maisons, unions };
}

/** La maison de chacun, pour les porteurs d'un tort (`LiensDuTort.maisons`). */
export function membresDesMaisons(maisons: readonly Maison[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of maisons) for (const id of Object.keys(m.rangs)) out[id] ??= m.id;
  return out;
}
