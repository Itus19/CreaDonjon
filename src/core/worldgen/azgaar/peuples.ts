import { cleDEspeceDeLaLangue, type EspeceDePeuple } from "../longevite";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { azgaarToAbstractWorld, zAzgaarExport } from "./import";

/**
 * V4-41 (spec §18.2) — l'espèce de chaque peuple d'une carte. Azgaar n'en
 * connaît pas : au mieux, la langue du peuple en a une (« Elven »). L'écran
 * propose, la personne choisit ou tire au sort. Module PUR.
 */

export interface PeupleDeCarte {
  id: string;
  name: string;
  parentId: string | null;
  /** Ses villes sur la carte, pour montrer les grands peuples d'abord. */
  villes: number;
  /** La clé de l'espèce que dit sa langue, `null` si elle n'en dit rien. */
  proposee: string | null;
}

/** L'espèce de référence : un monde sans autre choix est celui d'avant V4-41. */
export const ESPECE_ORDINAIRE = "human";

/** Les peuples d'une carte, du plus grand au plus petit ; une carte illisible n'en a pas (l'import dira pourquoi). */
export function peuplesDeLaCarte(json: unknown): PeupleDeCarte[] {
  const lu = zAzgaarExport.safeParse(json);
  if (!lu.success) return [];
  const world = azgaarToAbstractWorld(lu.data);
  const baseDe = new Map(lu.data.pack.cultures.map((c) => [`c-${c.i}`, c.base === undefined ? null : (lu.data.nameBases?.[c.base]?.name ?? null)]));
  const villes = new Map<string, number>();
  for (const s of world.sites) if (s.cultureId !== null) villes.set(s.cultureId, (villes.get(s.cultureId) ?? 0) + 1);
  return world.cultures
    .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null, villes: villes.get(c.id) ?? 0, proposee: cleDEspeceDeLaLangue(baseDe.get(c.id)) }))
    .sort((a, b) => b.villes - a.villes || a.name.localeCompare(b.name));
}

/** Le choix d'office : l'espèce que dit la langue, sinon l'espèce ordinaire. */
export function choixDOffice(peuples: readonly PeupleDeCarte[]): Record<string, string> {
  return Object.fromEntries(peuples.map((p) => [p.id, p.proposee ?? ESPECE_ORDINAIRE]));
}

/** La part des peuples restés de l'espèce ordinaire dans un tirage. */
const PART_ORDINAIRE = 0.35;

/** Une espèce tirée pour chaque peuple, la même pour une même graine ; un peuple issu d'un autre garde son espèce. */
export function tirerLesEspeces(peuples: readonly PeupleDeCarte[], cles: readonly string[], graine: number): Record<string, string> {
  const autres = cles.filter((c) => c !== ESPECE_ORDINAIRE);
  const parId = new Map(peuples.map((p) => [p.id, p]));
  const ancetre = (p: PeupleDeCarte): PeupleDeCarte => {
    const vus = new Set([p.id]);
    let a = p;
    for (;;) {
      const parent = a.parentId === null ? undefined : parId.get(a.parentId);
      if (!parent || vus.has(parent.id)) return a;
      vus.add(parent.id);
      a = parent;
    }
  };
  return Object.fromEntries(peuples.map((p) => {
    const u = deriveSeed(graine, `espece:${ancetre(p).id}`);
    if (autres.length === 0 || (u % 1_000) / 1_000 < PART_ORDINAIRE) return [p.id, ESPECE_ORDINAIRE];
    return [p.id, autres[Math.floor(u / 1_000) % autres.length]!];
  }));
}

/** Le choix devenu l'espèce de chaque peuple ; rien quand tout le monde est de l'espèce ordinaire (le monde d'avant V4-41). */
export function especesChoisies(choix: Readonly<Record<string, string>>, especes: readonly EspeceDePeuple[]): Record<string, EspeceDePeuple> | undefined {
  const parCle = new Map(especes.map((e) => [e.key, e]));
  if (Object.values(choix).every((cle) => cle === ESPECE_ORDINAIRE || !parCle.has(cle))) return undefined;
  return Object.fromEntries(Object.entries(choix).flatMap(([id, cle]) => {
    const e = parCle.get(cle);
    return e ? [[id, e]] : [];
  }));
}

/** Le monde dont chaque peuple a l'espèce choisie. */
export function avecLesEspeces(world: AbstractWorld, especes: Readonly<Record<string, EspeceDePeuple>> | undefined): AbstractWorld {
  if (!especes) return world;
  return { ...world, cultures: world.cultures.map((c) => (especes[c.id] ? { ...c, species: especes[c.id] } : c)) };
}
