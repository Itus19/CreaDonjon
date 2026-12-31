import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { SeededRng } from "@/src/core/dice/rng";
import {
  ajouterUnFossile, connaitLesOs, DD_POUR_COMPRENDRE, fouiller, gesteSurLesOs, MINUTES_DE_FOUILLE_D_OS, nommerLesOs, noterLeSite, osADire, raconterLesOs, siteDeFossilesIci, siteVu, SURVIE_POUR_UN_OS, vaALaCarriere,
} from "@/src/core/nature/fossiles";
import { especeDeBete } from "@/src/core/nature/betes";
import { normaliser } from "@/src/core/nature/lexique";
import type { MondeDesOs } from "@/src/core/nature/terresPerdues";
import { deNom } from "@/src/core/plume/accord";
import type { SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { PlaceFossils } from "@/src/core/schemas/blocks/nature";
import { deriveSeed } from "@/src/core/worldgen/seed";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { dateDuJour } from "@/src/server/services/comptoir";
import { marchesDe } from "@/src/server/services/marche";
import { noterLesOsDuLieu } from "@/src/server/services/pagesDeLaNature";
import { changerLeSac, gensDIci, nouvelId } from "@/src/server/services/plantes";
import { contreeDeLaScene } from "@/src/server/services/contreeDeLaScene";
import { paysDuTour } from "@/src/server/services/recolte";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-101 (specs/faune-et-flore.md §3.9) — les os de pierre en solo : fouiller
 * un pays, écouter ce qu'on en raconte, comprendre de quelle bête ils
 * viennent. Le noyau (`src/core/nature/fossiles.ts`) dit où et quoi ; ici, les
 * dés, le sac et la page du lieu. L'espèce ne part au navigateur que comprise
 * (règle 5).
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase. Fouiller : le pays,
 * comme une récolte, puis le sac et la page du lieu si un os sort. Demander :
 * la version de la carte, les noms et les infobox des présents, la page du
 * lieu. Étudier ou montrer : le sac, la version de la carte, la page.
 */
interface Ici {
  worldId: string;
  userId: string;
  scene: SceneState;
  calendrier: CalendarConfig;
}

async function noter(supabase: TypedClient, p: Ici, neufs: readonly Omit<PlaceFossils, "day" | "date">[]): Promise<void> {
  if (neufs.length === 0) return;
  const day = p.scene.time.day;
  await noterLesOsDuLieu(supabase, { userId: p.userId, locationId: p.scene.locationId, os: neufs.map((n) => ({ ...n, day, date: dateDuJour(day, p.calendrier) })) });
}

const nomDuPays = (monde: MondeDesOs, siteId: string) => monde.sites.find((s) => s.id === siteId)?.name ?? "";

export interface TourDesOs {
  /** `null` : le geste ne prend pas de temps à lui, l'horloge suit son cours. */
  minutes: number | null;
  faits: string[];
  scene: SceneState;
}

/** « Je cherche des fossiles », « je demande les légendes du pays », « j'étudie le crâne de pierre ». `null` : une autre phrase. */
export async function gesteSurLesOsSolo(
  supabase: TypedClient,
  p: Omit<Ici, "calendrier"> & {
    campaignId: string; entityId: string; nom: string; texte: string; contexte: WeatherContext; motsDuLieu: string; inventaire: InventoryBlockData | null | undefined;
    /** Le meilleur d'Investigation ou de Nature, dés du serveur. */
    jetDeFouille: () => number;
    jetDeNature: () => number;
    modNature: number;
    placeLb: number | null;
  }
): Promise<TourDesOs | null> {
  const geste = gesteSurLesOs(p.texte);
  if (!geste || p.scene.activeCombatId) return null;
  const { scene } = p;
  const ici: Ici = { worldId: p.worldId, userId: p.userId, scene, calendrier: p.contexte.calendar };

  if (geste === "fouiller") {
    const pays = await paysDuTour(supabase, { ...p, texte: vaALaCarriere(p.texte) ? `${p.texte} dans la campagne` : p.texte });
    if (pays === "pas_ici") return { minutes: null, faits: ["Ici, rien ne laisse voir la roche : il faut d'abord sortir dans la nature."], scene };
    const site = pays.marches ? siteDeFossilesIci(pays.marches.world, pays.contree.id) : null;
    const f = fouiller({ site, connu: scene.fossiles?.find((c) => c.contree === pays.contree.id), total: p.jetDeFouille(), nature: p.jetDeNature, placeLb: p.placeLb });
    if (!f.trouve || !site) return { minutes: MINUTES_DE_FOUILLE_D_OS, faits: [f.fait], scene };
    const fossile = f.fossile;
    if (fossile && !(await changerLeSac(supabase, p, (sac) => ({ sac: { ...sac, inv: ajouterUnFossile(sac.inv, fossile, nouvelId()) }, rendu: true })))) {
      return { minutes: MINUTES_DE_FOUILLE_D_OS, faits: [f.fait, "L'os n'a pas pu être rangé dans le sac : il reste là."], scene: { ...scene, fossiles: noterLeSite(scene.fossiles ?? [], site.siteId, 0) } };
    }
    await noter(supabase, ici, [siteVu(nomDuPays(pays.marches!.world, site.siteId), site, fossile?.species ?? null)]);
    return { minutes: MINUTES_DE_FOUILLE_D_OS, faits: [f.fait], scene: { ...scene, fossiles: noterLeSite(scene.fossiles ?? [], site.siteId, fossile ? 1 : 0) } };
  }

  if (geste === "demander") {
    const troncon = scene.voyage?.troncons[scene.voyage.index];
    const [marches, liens, gens] = await Promise.all([marchesDe(supabase, p.worldId), troncon ? Promise.resolve([]) : listPartOfRelationsForWorld(supabase, p.worldId), gensDIci(supabase, scene, p.entityId)]);
    const contree = marches && contreeDeLaScene(scene, marches, liens);
    if (!marches || !contree) return null;
    const phrase = normaliser(p.texte);
    const qui = gens.find((g) => phrase.includes(normaliser(g.nom))) ?? gens[0];
    if (!qui) return { minutes: null, faits: ["Il n'y a personne ici à qui le demander."], scene };
    const r = raconterLesOs(marches.world, contree, qui.nom);
    await noter(supabase, ici, r.appris);
    return { minutes: null, faits: [r.fait], scene: r.sites.length > 0 ? { ...scene, fossiles: r.sites.reduce((s, id) => noterLeSite(s, id, 0), [...(scene.fossiles ?? [])]) } : scene };
  }

  const aDire = osADire(p.inventaire?.items ?? []);
  if (aDire.length === 0) return null;
  let debut: string;
  if (geste === "montrer") {
    const savant = (await gensDIci(supabase, scene, p.entityId)).find((g) => connaitLesOs(g.metier));
    if (!savant) return { minutes: null, faits: ["Personne ici ne saurait dire de quelle bête vient un os de pierre."], scene };
    debut = `${savant.nom} regarde l'os longuement`;
  } else {
    // Un test par jour : le même jour, les mêmes dés, donc la même réponse.
    const total = new SeededRng(deriveSeed(scene.time.day, "etude-d-un-os", p.campaignId, p.entityId)).nextInt(20) + 1 + p.modNature;
    if (total < DD_POUR_COMPRENDRE) return { minutes: null, faits: [`${p.nom} étudie l'os (Nature ${total}) sans parvenir à dire de quelle bête il vient aujourd'hui.`], scene };
    debut = `${p.nom} étudie l'os (Nature ${total})`;
  }
  const marches = await marchesDe(supabase, p.worldId);
  const sites = marches ? [...new Set(aDire.map((f) => f.from))].flatMap((id) => siteDeFossilesIci(marches.world, id) ?? []) : [];
  if (!marches || sites.length === 0) return { minutes: null, faits: [`${debut}, sans rien pouvoir en dire.`], scene };
  const range = await changerLeSac(supabase, p, (sac) => ({ sac: { ...sac, inv: sites.reduce((inv, s) => nommerLesOs(inv, s.siteId, s.espece), sac.inv) }, rendu: true }));
  if (!range) return { minutes: null, faits: ["Le sac a changé pendant ce temps : recommence."], scene };
  await noter(supabase, ici, sites.map((s) => siteVu(nomDuPays(marches.world, s.siteId), s, s.espece)));
  const betes = sites.map((s) => `${deNom((especeDeBete(s.espece)?.name ?? "").toLowerCase())}, trouvé près de ${nomDuPays(marches.world, s.siteId)}`);
  return { minutes: null, faits: [`${debut} : c'est un os ${betes.join(" ; un os ")}. Une bête disparue de ces pays, ni dragon ni géant.`], scene };
}

/** Des heures à battre un pays où des os affleurent : un signe, la première fois. Rend le fait, et la scène qui s'en souvient. */
export async function signeDesOs(supabase: TypedClient, p: Ici & { contree: string; survie: number }): Promise<{ fait: string; fossiles: NonNullable<SceneState["fossiles"]> } | null> {
  if (p.survie < SURVIE_POUR_UN_OS || p.scene.fossiles?.some((c) => c.contree === p.contree)) return null;
  const marches = await marchesDe(supabase, p.worldId);
  const site = marches ? siteDeFossilesIci(marches.world, p.contree) : null;
  if (!marches || !site) return null;
  await noter(supabase, p, [siteVu(nomDuPays(marches.world, site.siteId), site)]);
  return { fait: "Au passage, un os de pierre dépasse de la terre, trop grand pour une bête du pays : fouiller ici en dirait plus.", fossiles: noterLeSite(p.scene.fossiles ?? [], p.contree, 0) };
}
