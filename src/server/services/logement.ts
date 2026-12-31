import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ecartDesServices } from "@/src/core/economie/carteDesServices";
import { landlordDeLaPage } from "@/src/core/economie/logement";
import { logisAPrendre, paroleDeLogis, repondreAuLogis, type VilleOuSeLoger } from "@/src/core/economie/seLoger";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { phraseDuLogis, vueDuLogis, type VueDuLogis } from "@/src/i18n/logementFr";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** La ville où le personnage pourrait se loger ; `null` : on n'y est pas, ou rien n'y suit la ville. */
function ouSeLoger(scene: SceneState): VilleOuSeLoger | null {
  const cityId = villeDeLaScene(scene);
  const settlement = scene.life?.settlement;
  const landlord = cityId && settlement ? landlordDeLaPage(settlement) : null;
  return cityId && landlord ? { cityId, landlord, ville: servicesDeLaScene(scene), quartiers: scene.life?.quartiers?.ville ?? [] } : null;
}

/**
 * Le personnage prend un logis, le quitte, ou règle ce qu'il doit. Coût : rien
 * si la phrase n'en dit rien ; sinon la bourse, et une révision du sac quand il paie.
 */
export async function repondrePourLeLogis(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene } = p;
  const rien = { scene, faits: [] };
  if (scene.activeCombatId) return rien;
  const parole = paroleDeLogis(p.texte);
  const ou = parole && ouSeLoger(scene);
  if (!parole || !ou) return rien;
  const r = repondreAuLogis(parole, { logis: scene.logis?.[p.pcEntityId], ou, bourseCp: await lireLaBourse(supabase, p), jour: scene.time.day });
  if (!r || !(await bouger(supabase, p, -r.payeCp))) return rien;
  return { scene: r.logis ? { ...scene, logis: { ...(scene.logis ?? {}), [p.pcEntityId]: r.logis } } : scene, faits: [dire({ sorte: "logis_choisi", texte: phraseDuLogis(r.suite) })] };
}

/**
 * « Te loger », pour la personne qui joue : son toit, ce qu'elle doit, ce qui
 * se prend ici et à quel prix. Lu au geste (ouvrir la rubrique), jamais en
 * sondage. Coût : la partie et la scène. `null` : la carte n'existe pas.
 */
export async function lireTonLogis(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<VueDuLogis | null> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  const ou = scene && ouSeLoger(scene);
  if (!scene || !ou) return null;
  return vueDuLogis({ logis: scene.logis?.[qui.entityId], cityId: ou.cityId, jour: scene.time.day, landlord: ou.landlord, offres: logisAPrendre(ou), ecart: ecartDesServices(ou.ville, scene.life?.quartiers?.ici ?? null) });
}
