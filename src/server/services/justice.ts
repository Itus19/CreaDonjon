import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { DeedGravity, DeedKind } from "@/src/core/reputation/natures";
import { avancerLAffaire, demandeLaLoi, quitterLaVille, reponseALaGarde, repondreALaGarde, retenirLAffaire, sansLAffaire, suiteDeLaLoi, type Affaire } from "@/src/core/reputation/justice";
import { totalValueCp } from "@/src/core/rules/currency";
import type { SceneState } from "@/src/core/rules/scene";
import { regimeDeLaVie } from "@/src/core/rules/sceneLife";
import { phraseDeLEdit, type PolitiqueDuLieu } from "@/src/core/economie/politiques";
import { politiquesDeLaVille } from "@/src/core/schemas/blocks/settlement";
import { DELITS, facetteDeLoi, loiDeLaVille, phraseDesPeines, type Delit, type LoiDeLaVille } from "@/src/core/worldgen/loi";
import { apprendreLesEdits } from "@/src/server/services/comptoir";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/** Un haut fait du personnage, tel qu'il vient d'être écrit, et combien de personnes l'ont vu. */
export interface ActeVu {
  kind: DeedKind;
  gravity: DeedGravity;
  temoins: number;
}

interface QuiEtOu {
  campaignId: string;
  pcEntityId: string;
  sessionEventId: string | null;
}

/** La ville où la scène se tient et sa loi ; `null` en route, ou dans un lieu sans ville à fiche. */
function villeDeLaLoi(scene: SceneState): { cityId: string; loi: LoiDeLaVille; politiques: readonly PolitiqueDuLieu[]; seed: number } | null {
  const life = scene.life;
  if (!life?.cityId || life.locationId !== scene.locationId) return null;
  return { cityId: life.cityId, loi: loiDeLaVille(life.settlement, regimeDeLaVie(life)), politiques: politiquesDeLaVille(life.settlement), seed: life.settlement.seed };
}

async function apprendre(supabase: TypedClient, p: QuiEtOu, cityId: string, delits: readonly Delit[]): Promise<Delit[]> {
  try {
    const { revealed } = await revealFacets(supabase, { campaignId: p.campaignId, entityId: cityId, facets: delits.map(facetteDeLoi), sourceEventId: p.sessionEventId });
    return delits.filter((d) => revealed.includes(facetteDeLoi(d)));
  } catch (e) {
    // La loi s'applique quand même ; elle manquera seulement à la page de la ville, jusqu'à la prochaine fois.
    console.error("Loi de la ville non retenue", cityId, e);
    return [];
  }
}

const avecJustice = (scene: SceneState, justice: SceneState["justice"]): SceneState => {
  if (justice === scene.justice) return scene;
  const { justice: _avant, ...reste } = scene;
  void _avant;
  return justice ? { ...reste, justice } : reste;
};

/**
 * V4-47 (specs/vie-du-monde.md §18) — La loi du lieu répond aux actes que des
 * témoins ont vus. Le serveur lance le dé, le moteur décide (règle 8) : la
 * garde ne vient pas, ou une affaire s'ouvre, qu'elle posera au personnage dès
 * que le combat est fini.
 *
 * Coût (docs/QUOTAS.md) : rien sans délit vu ; sinon, quand la garde vient,
 * une lecture et au plus une écriture de facette. L'appelant écrit la scène.
 */
export async function jugerLesActes(supabase: TypedClient, p: QuiEtOu & { scene: SceneState; actes: readonly ActeVu[] }): Promise<SceneState> {
  let { scene } = p;
  const ici = p.actes.length > 0 ? villeDeLaLoi(scene) : null;
  if (!ici) return scene;
  const heure = scene.time.day * 24 + scene.time.hour;
  const vie = scene.trainDeVie?.[p.pcEntityId];
  const palier = vie?.vecu ?? vie?.palier;
  for (const acte of p.actes) {
    const suite = suiteDeLaLoi(ici.loi, { kind: acte.kind, gravite: acte.gravity, temoins: acte.temoins, heure, lieuId: scene.locationId, ...(palier ? { palier } : {}) }, serverRng.nextInt(1_000) / 1_000);
    if (suite.issue === "rien") continue;
    scene = avecJustice(scene, retenirLAffaire(scene.justice, ici.cityId, suite.affaire));
    await apprendre(supabase, p, ici.cityId, [suite.affaire.delit]);
  }
  return scene;
}

/**
 * V4-47 — Ce que la justice fait de ce tour : le personnage répond à la garde
 * (payer, la soudoyer, se rendre, partir, se dérober), ou son affaire suit
 * son cours ; et s'il demande la loi du lieu, il l'apprend.
 *
 * Coût : rien sans affaire ni question. Payer lit l'inventaire et la monnaie,
 * puis débite ; demander la loi lit et écrit les facettes de la ville.
 */
export async function suivreLaJustice(supabase: TypedClient, p: QuiEtOu & { scene: SceneState; texte: string; callerId: string }): Promise<{ scene: SceneState; faits: string[] }> {
  let { scene } = p;
  const faits: string[] = [];
  const ici = villeDeLaLoi(scene);
  if (!ici || scene.activeCombatId) return { scene, faits };
  const heure = scene.time.day * 24 + scene.time.hour;

  // Les affaires des autres villes : il en est parti.
  const ailleurs = Object.entries(scene.justice ?? {}).filter(([id]) => id !== ici.cityId);
  const quittees = ailleurs.map(([id, a]) => [id, quitterLaVille(a, heure)] as const);
  if (quittees.some(([, a], i) => a !== ailleurs[i]![1])) scene = avecJustice(scene, { ...scene.justice, ...Object.fromEntries(quittees) });

  const affaire = scene.justice?.[ici.cityId];
  if (affaire) {
    const suite = (await repondre(supabase, p, ici.loi, affaire, scene.locationId, heure)) ?? avancerLAffaire(affaire, { loi: ici.loi, heure, lieuId: scene.locationId, seed: ici.seed });
    if (suite) {
      scene = avecJustice(scene, suite.affaire ? { ...scene.justice, [ici.cityId]: suite.affaire } : sansLAffaire(scene.justice, ici.cityId));
      faits.push(suite.fait);
    }
  }

  if (demandeLaLoi(p.texte)) {
    const nouveaux = await apprendre(supabase, p, ici.cityId, DELITS);
    if (nouveaux.length > 0) faits.push(`On explique au personnage la loi d'ici. ${phraseDesPeines(ici.loi.peines)}`);
    // V4-87 : la loi dit aussi ce que l'État règle du commerce.
    const edits = await apprendreLesEdits(supabase, { campaignId: p.campaignId, cityId: ici.cityId, politiques: ici.politiques, sourceEventId: p.sessionEventId });
    if (edits.length > 0) faits.push(`On lui dit aussi ce que l'État règle du commerce. ${edits.map(phraseDeLEdit).join(" ")}`);
  }
  return { scene, faits };
}

/** La réponse du personnage à une garde qui l'attend, dans le lieu où elle l'attend ; `null` : il parlemente. */
async function repondre(supabase: TypedClient, p: QuiEtOu & { texte: string; callerId: string }, loi: LoiDeLaVille, affaire: Affaire, lieuId: string, heure: number): Promise<{ affaire: Affaire | null; fait: string } | null> {
  if (affaire.statut !== "posee" || affaire.lieuId !== lieuId) return null;
  const reponse = reponseALaGarde(p.texte);
  if (!reponse) return null;
  const [inventaire, system] = await Promise.all([readInventorySnapshot(supabase, p.pcEntityId), readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId })]);
  const suite = repondreALaGarde(loi, affaire, reponse, { bourseCp: inventaire ? totalValueCp(inventaire.currency, system) : 0, heure });
  if (suite.debitCp > 0) {
    const ecrit = await changeCurrency(supabase, { entityId: p.pcEntityId, delta: { cp: -suite.debitCp }, actorUserId: p.callerId, system });
    if ("error" in ecrit) {
      console.error("Justice : la bourse n'a pas pu être débitée", p.pcEntityId, ecrit.error);
      return null;
    }
  }
  return suite;
}
