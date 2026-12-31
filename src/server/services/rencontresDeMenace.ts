import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { TerreDeNaissance } from "@/src/core/nature/naissance";
import { terreDuSite } from "@/src/core/nature/terreDuSite";
import { creaturesDeLaMenace } from "@/src/core/threats/creatures";
import type { RoadDanger } from "@/src/core/voyage/imprevus";
import { BIOME_TERRAIN, type TravelTerrain } from "@/src/core/voyage/terrain";
import { deriveSeed } from "@/src/core/worldgen/seed";
import type { Locale } from "@/src/i18n/request";
import { getBlockById } from "@/src/server/repos/blocks";
import { faireSurgirLaRencontre, type RencontreSurgie } from "@/src/server/services/embuscade";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { fichesDeLaPartie, lireLesMenaces, menacesDesBlocs } from "@/src/server/services/menaces";

type TypedClient = SupabaseClient<Database>;

/** V4-240 (specs/intrigues.md §17.3) — Les créatures d'une menace, sur la route et à sa source. */
interface Surgissement {
  worldId: string;
  campaignId: string;
  callerId: string;
  pcEntityId: string;
  locale: Locale;
  terrain: TravelTerrain;
  danger: RoadDanger;
  seed: number;
  pcLevel: number;
  perceptionPassive: number;
}

const RIEN: RencontreSurgie = { faits: [], creatures: [], noms: [], combat: false };

/** Les créatures d'une menace prennent corps et attaquent. Toutes ont leur fiche dans le ruleset ; sans fiche, rien ne surgit. */
export async function faireSurgirLaMenace(supabase: TypedClient, p: Surgissement & { blockId: string; aLaSource: boolean; /** V5-46 : la terre où elles naissent ; la menace s'y ajoute. */ naissance?: { terre: TerreDeNaissance } }): Promise<RencontreSurgie> {
  const block = await getBlockById(supabase, p.blockId);
  const [m] = block ? menacesDesBlocs([block]) : [];
  if (!m || m.state.status === "destroyed") return RIEN;
  const creatures = creaturesDeLaMenace(m.state.kind, m.state.stage, await fichesDeLaPartie(supabase, p.campaignId)).map((c) => ({ key: c.key, xp: c.xp, nom: c.name }));
  if (creatures.length === 0) return RIEN;
  return faireSurgirLaRencontre(supabase, { ...p, genre: "menace", attaque: true, menace: { blockId: m.block.id, aLaSource: p.aLaSource, creatures }, naissance: { terre: { ...p.naissance?.terre, menace: m.state.kind } } });
}

/**
 * Le personnage arrive dans la ruine où une menace a sa source : ses
 * créatures défendent le lieu. La source d'une ville qui vit (un culte, un
 * fléau) ne se prend pas d'assaut en y entrant : elle se cherche, par la quête.
 *
 * Coût : une lecture à chaque changement de lieu ; la carte (deux lectures)
 * seulement s'il existe une menace dont la source est une ruine.
 */
export async function defendreLaSource(supabase: TypedClient, p: Omit<Surgissement, "terrain" | "danger" | "seed"> & { locationId: string; day: number }): Promise<RencontreSurgie> {
  const menaces = (await lireLesMenaces(supabase, p.worldId)).filter((m) => m.state.status !== "destroyed" && m.state.source.ruin && m.state.source.siteId !== null);
  if (menaces.length === 0) return RIEN;
  const carte = await lireLaCarte(supabase, p.worldId);
  const siteId = [...(carte?.map.ruinPages ?? []), ...(carte?.map.places ?? [])].find((x) => x.entity.id === p.locationId)?.siteId;
  const m = siteId ? menaces.find((x) => x.state.source.siteId === siteId) : undefined;
  if (!m) return RIEN;
  const biome = carte?.map.world.sites.find((s) => s.id === siteId)?.settlement.biome;
  return faireSurgirLaMenace(supabase, { ...p, blockId: m.block.id, aLaSource: true, terrain: biome ? BIOME_TERRAIN[biome] : "hill", danger: "normal", seed: deriveSeed(m.state.seed, "source", p.day), ...(carte && siteId ? { naissance: { terre: terreDuSite(carte.map, siteId) } } : {}) });
}
