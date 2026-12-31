import { cleDEspeceDeLaLangue } from "../longevite";
import { azgaarToAbstractWorld, zAzgaarExport, baseDeNoms } from "./import";
import type { PeupleDeCarte } from "./especesDesPeuples";

/**
 * V4-41 (spec §22.2) — les peuples que porte une carte. Azgaar ne connaît pas
 * leur espèce : au mieux, leur langue en dit une (« Elven »). Ce qu'on en fait
 * est dans `especesDesPeuples.ts`. Module PUR, qui lit toute la carte : à
 * charger à la demande depuis un écran.
 */

/** Les peuples d'une carte, du plus grand au plus petit ; une carte illisible n'en a pas (l'import dira pourquoi). */
export function peuplesDeLaCarte(json: unknown): PeupleDeCarte[] {
  const lu = zAzgaarExport.safeParse(json);
  if (!lu.success) return [];
  const world = azgaarToAbstractWorld(lu.data);
  const baseDe = new Map(lu.data.pack.cultures.map((c) => [`c-${c.i}`, baseDeNoms(lu.data, c.base)?.name ?? null]));
  const villes = new Map<string, number>();
  for (const s of world.sites) if (s.cultureId !== null) villes.set(s.cultureId, (villes.get(s.cultureId) ?? 0) + 1);
  return world.cultures
    .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null, villes: villes.get(c.id) ?? 0, proposee: cleDEspeceDeLaLangue(baseDe.get(c.id)) }))
    .sort((a, b) => b.villes - a.villes || a.name.localeCompare(b.name));
}
