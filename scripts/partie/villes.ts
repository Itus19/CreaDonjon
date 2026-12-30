import { createEntity } from "../../src/server/services/entities";
import { createBlockWithData } from "../../src/server/services/blocks";
import { addRelation } from "../../src/server/services/relations";
import { lireLaCarte } from "../../src/server/services/lieuxAlentour";
import { itineraire } from "../../src/core/voyage/itineraire";
import { clientDuBanc } from "./base";
import type { Partie } from "./ecran";

/**
 * V4-262 — Une carte importée ne donne à une ville aucun lieu où entrer : ni
 * auberge, ni marché. Dans une vraie partie c'est la personne qui mène (ou
 * l'ancien récit de l'IA) qui les écrit ; le banc écrit donc, dans chaque ville
 * où il arrive, les six pages qu'une journée ordinaire demande. Sans elles, la
 * scène reste vide et aucun PNJ n'apparaît (relevé du 30 décembre 2026).
 */
const LIEUX = { auberge: "Auberge", taverne: "Taverne", marche: "Marché", temple: "Temple", atelier: "Atelier", caserne: "Caserne" } as const;
export type LieuDeVille = keyof typeof LIEUX;
export interface Ville {
  id: string;
  siteId: string;
  nom: string;
  lieux: Record<LieuDeVille, { id: string; nom: string }>;
}

const villes = new Map<string, Ville>();
export function oublierLesVilles(): void {
  villes.clear();
}

export async function ecrireLaVille(p: Partie, entite: { id: string; nom: string }): Promise<Ville> {
  const connue = villes.get(entite.id);
  if (connue) return connue;
  const carte = await lireLaCarte(clientDuBanc(), p.world.id);
  const siteId = carte?.map.places.find((l) => l.entity.id === entite.id)?.siteId;
  if (!siteId) throw new Error(`${entite.nom} n'est pas une ville de la carte.`);
  const lieux = {} as Ville["lieux"];
  for (const [cle, mot] of Object.entries(LIEUX) as [LieuDeVille, string][]) {
    const nom = `${mot} de ${entite.nom}`;
    const page = await createEntity(clientDuBanc(), { worldId: p.world.id, createdBy: p.userId, name: nom, entityKind: "location", aliases: [] });
    await addRelation(clientDuBanc(), { worldId: p.world.id, sourceEntityId: page.id, targetEntityId: entite.id, relationType: "part_of", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId });
    // Un bloc visible : la personne connaît l'endroit, elle peut donc y aller (`resolveMoveTargets`).
    await createBlockWithData(clientDuBanc(), { entityId: page.id, blockType: "infobox", label: "Repères", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data: { __v: 1, entries: [{ label: "Type", value: mot }] } });
    lieux[cle] = { id: page.id, nom };
  }
  const ville = { id: entite.id, siteId, nom: entite.nom, lieux };
  villes.set(entite.id, ville);
  return ville;
}

/** Les villes où la route mène à pied, de la plus proche à la plus lointaine. */
export async function villesVoisines(p: Partie, siteId: string, combien: number): Promise<{ siteId: string; nom: string; km: number }[]> {
  const carte = await lireLaCarte(clientDuBanc(), p.world.id);
  if (!carte) return [];
  return carte.map.world.sites
    .filter((s) => s.id !== siteId && s.settlement.population > 0)
    .flatMap((s) => {
      const route = itineraire(carte.map.world, siteId, s.id, { rythme: "normal", moyen: "pied", mer: false });
      return route.ok ? [{ siteId: s.id, nom: s.name, km: route.km }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, combien);
}
