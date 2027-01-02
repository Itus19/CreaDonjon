import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { evaluate } from "@/src/core/formula/evaluate";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "@/src/core/rules/competences";
import { lecteurSurPlace, lieuDeMagie, type LieuDeMagie } from "@/src/core/rules/lieuxDeMagie";
import type { FoiEnJeu } from "@/src/core/rules/foi";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { foiEcrite } from "@/src/core/worldgen/lieuxDeCulte";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { puitsInterieur } from "@/src/core/rules/magie";
import { plusDHeures } from "@/src/core/rules/pratique";
import type { SceneState } from "@/src/core/rules/scene";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { marchesDe } from "@/src/server/services/marche";
import { contreeDeLaScene } from "@/src/server/services/contreeDeLaScene";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { listerCompagnons } from "@/src/server/services/soloCompagnons";
import { heuresDuPnj } from "@/src/server/services/viesDesPnj";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-36 (`specs/regles-sans-classes.md` §7.4 et §7.7) — le lieu où l'on lance
 * un sort en points, et qui prête la main à un rituel. Rien n'est stocké : le
 * lieu se relit de la carte, gardée en mémoire du serveur (`marche.ts`), sous
 * les droits de l'appelant ; il n'en sort que ce qu'il change.
 *
 * Coût (docs/QUOTAS.md) : rien quand la magie vient des règles. Sinon la
 * scène (sauf fournie), la version de la carte, et hors d'un voyage les lieux
 * parents. Un rituel : l'attitude et l'état de chaque présent.
 */
async function lieuDeLaPartie(supabase: TypedClient, p: { worldId: string; campaignId: string; scene?: SceneState | null }): Promise<LieuDeMagie | null> {
  const scene = p.scene === undefined ? await getSceneState(supabase, p.campaignId) : p.scene;
  const troncon = scene?.voyage?.troncons[scene.voyage.index];
  if (!scene || troncon?.kind === "sea") return null;
  const [marches, liens] = await Promise.all([marchesDe(supabase, p.worldId), troncon ? Promise.resolve([]) : listPartOfRelationsForWorld(supabase, p.worldId)]);
  const contree = marches ? contreeDeLaScene(scene, marches, liens) : null;
  return marches && contree ? lieuDeMagie(marches, contree) : null;
}

/** V5-34 — la foi que tient un lieu de culte, telle que sa page la dit ; `null` : ce n'en est pas un. Une lecture. */
export async function foiDuLieuDeCulte(supabase: TypedClient, lieuId: string | null | undefined): Promise<string | null> {
  if (!lieuId) return null;
  const blocs = await listBlocksByTypeForEntities(supabase, [lieuId], "infobox");
  return foiEcrite(blocs.flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? []));
}

/** V5-34 — des dieux distants n'entendent qu'en terre sacrée ou dans un lieu de culte. Sans scène (une table), le MJ en juge : on est entendu. */
async function entendu(supabase: TypedClient, foi: FoiEnJeu, lieu: LieuDeMagie | null, p: { campaignId: string | null; scene?: SceneState | null }): Promise<{ entendu?: boolean }> {
  if (foi.dieux !== "distant" || !foi.repond || !p.campaignId) return {};
  const scene = p.scene === undefined ? await getSceneState(supabase, p.campaignId) : p.scene;
  return { entendu: !scene || lieu?.terre === "sacred" || (await foiDuLieuDeCulte(supabase, scene.locationId)) !== null };
}

/** La même fiche, lue là où elle se trouve ; sans effet quand la magie vient des règles, ou si le lieu est déjà lu. */
export async function surPlace<C extends Pick<CharacterActionContext, "competences" | "worldId">>(supabase: TypedClient, ctx: C, p: { campaignId: string | null; scene?: SceneState | null }): Promise<C> {
  const c = ctx.competences;
  if (!c?.magie || c.magie.lieu !== undefined || !p.campaignId) return ctx;
  const lieu = await lieuDeLaPartie(supabase, { worldId: ctx.worldId, campaignId: p.campaignId, ...(p.scene === undefined ? {} : { scene: p.scene }) });
  return { ...ctx, competences: { ...c, lecteur: lecteurSurPlace(c.catalogue, c.lecteur, lieu), magie: { ...c.magie, lieu }, ...(c.foi ? { foi: { ...c.foi, ...(await entendu(supabase, c.foi, lieu, p)) } } : {}) } };
}

/** Qui prête ses points à un rituel. */
export interface AideAuRituel {
  entityId: string;
  nom: string;
  key: string;
  reste: number;
  depenses: number;
}

const SANS_DE = new SeededRng(0);
/** La réserve de quelqu'un d'après ses seules heures, qu'il ait une fiche ou non ; ses dons n'y sont pas lus. */
function reserveDApresLesHeures(catalogue: CatalogueDeCompetences, heures: Readonly<Record<string, number>>): { key: string; max: number } | null {
  const puits = puitsInterieur(catalogue, lecteurDeCompetences(catalogue, heures), [])[0];
  const r = puits?.resources[0];
  return puits && r ? { key: r.key, max: Math.max(0, Math.floor(evaluate(r.max, { "class.level": puits.niveau }, SANS_DE, "average").value)) } : null;
}

/** Les présents qui suivent ou aiment cette personne et savent canaliser ; ceux que la phrase nomme, si elle en nomme. */
export async function aidesDuRituel(supabase: TypedClient, ctx: CharacterActionContext, p: { campaignId: string; texte: string }): Promise<AideAuRituel[]> {
  const catalogue = ctx.competences?.catalogue ?? [];
  const compagnons = await listerCompagnons(supabase, { campaignId: p.campaignId, pjId: ctx.entityId, scene: await getSceneState(supabase, p.campaignId) });
  const phrase = normalizeForMatching(p.texte);
  const nommes = compagnons.filter((c) => normalizeForMatching(c.nom).split(/\s+/).some((mot) => mot.length > 2 && new RegExp(`(?:^|[^a-z0-9])${mot.replace(/[^a-z0-9]/g, "")}(?:[^a-z0-9]|$)`).test(phrase)));
  const aides = await Promise.all(
    (nommes.length > 0 ? nommes : compagnons).map(async (c): Promise<AideAuRituel | null> => {
      const [siennes, etat] = await Promise.all([heuresDuPnj(supabase, c.id), getEntityRuntimeState(supabase, c.id, p.campaignId)]);
      const r = reserveDApresLesHeures(catalogue, plusDHeures(siennes, etat.practice?.hours));
      if (!r) return null;
      const depenses = etat.resources[r.key] ?? 0;
      return { entityId: c.id, nom: c.nom, key: r.key, reste: Math.max(0, r.max - depenses), depenses };
    }),
  );
  return aides.filter((a) => a !== null);
}
