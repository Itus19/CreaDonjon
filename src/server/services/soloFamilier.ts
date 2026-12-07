import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { enterScene, leaveScene, type SceneState } from "@/src/core/rules/scene";
import { statblockFromMonsterBlocks } from "@/src/core/rules/srdMapping";
import { eclaireurDemande, faitDEclaireur, FORMES_DU_FAMILIER, formeDemandee, pieceVisee, typeDemande, TYPES_DE_FAMILIER } from "@/src/core/rules/familier";
import { esquissesAilleurs, presentsAilleurs } from "@/src/core/rules/scenePresence";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { knownAsByTarget } from "@/src/server/services/turnContext";
import type { ActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { promoteToEntity } from "@/src/server/services/promotion";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-220 — Appel de familier lancé en solo. Le premier appel crée la page
 * du familier dans le wiki (fiche de la créature du SRD, type Céleste, Fée ou
 * Fiélon), visible de la personne qui joue : c'est son compagnon. Un appel
 * suivant le rappelle auprès du personnage (il avait disparu à 0 PV) ; changer de forme garde la même page (règle 2024 : le
 * familier reprend une forme au choix à chaque lancer, on garde sa forme
 * d'origine ici, la page du wiki ne change pas).
 *
 * Coût : au premier appel, une lecture de la fiche de règle et la création
 * d'une entité et de son bloc ; ensuite, rien (la scène est déjà en main).
 */
export async function appelerFamilier(
  supabase: TypedClient,
  params: { worldId: string; callerId: string; scene: SceneState; pc: { id: string; nom: string }; texte: string }
): Promise<{ scene: SceneState; fait: string } | { erreur: string }> {
  const deja = params.scene.familiers?.[params.pc.id];
  if (deja) {
    const ici = enterScene(leaveScene(params.scene, deja.entityId), { entityId: deja.entityId, zone: "engaged", disposition: "familier" });
    return {
      scene: { ...ici, familiers: { ...(ici.familiers ?? {}), [params.pc.id]: { entityId: deja.entityId, forme: deja.forme } } },
      fait: `Le familier de ${params.pc.nom} reparaît à ses côtés.`,
    };
  }

  const forme = formeDemandee(params.texte);
  const type = typeDemande(params.texte);
  const entry = await getRuleEntryForWorld(supabase, params.worldId, forme.key, "fr");
  const statBlock = entry?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData | undefined;
  if (!entry || !statBlock) return { erreur: `La fiche de la créature « ${forme.nom} » manque au ruleset : le familier ne peut pas apparaître.` };
  const fiche = statblockFromMonsterBlocks({
    statBlock,
    traits: entry.blocks.find((b) => b.blockType === "traits")?.data as TraitsBlockData | undefined,
    actions: entry.blocks.find((b) => b.blockType === "actions")?.data as ActionsBlockData | undefined,
  });
  const nom = `${forme.nom}, familier de ${params.pc.nom}`;
  const cree = await promoteToEntity(supabase, {
    worldId: params.worldId,
    createdBy: params.callerId,
    name: nom,
    entityKind: "character",
    visibilityLevel: "public",
    visibilityScopeId: null,
    blocks: [
      {
        label: "Description",
        text: `Un esprit ${TYPES_DE_FAMILIER[type].toLowerCase()} qui a pris la forme d'une créature (${forme.nom.toLowerCase()}), lié à ${params.pc.nom} par Appel de familier. Il agit à son tour, ne peut pas attaquer, et partage ses sens par télépathie.`,
      },
    ],
    statblock: { label: "Fiche", data: { ...fiche, creature_type: TYPES_DE_FAMILIER[type] } },
  });
  if (!cree.ok) return { erreur: "La page du familier n'a pas pu être créée dans le wiki." };

  const ici = enterScene(params.scene, { entityId: cree.entity.id, zone: "engaged", disposition: "familier" });
  return {
    scene: { ...ici, familiers: { ...(ici.familiers ?? {}), [params.pc.id]: { entityId: cree.entity.id, forme: forme.key } } },
    fait: `${nom} apparaît auprès de ${params.pc.nom} : un esprit ${TYPES_DE_FAMILIER[type].toLowerCase()}.`,
  };
}

/**
 * V3.2-220 — Voir par les sens du familier : la phrase l'envoie dans une
 * pièce voisine (« j'envoie mon corbeau dans la cuisine ») ; il y file, le
 * moteur dit qui s'y trouve, nommé comme la personne qui joue le connaît
 * (une entité que la RLS cache est tue, règle 11), et il revient dans le même
 * tour. Les pièces candidates : celles où le moteur sait quelqu'un, et les
 * pièces esquissées du lieu. `null` : la phrase ne parle pas d'éclairer, ou
 * le personnage n'a pas de familier présent.
 *
 * Coût : rien hors d'une phrase d'éclaireur ; alors deux lectures (entités,
 * `known_as`) seulement si quelqu'un est dans la pièce visée.
 */
export async function eclairerParLeFamilier(
  supabase: TypedClient,
  params: { scene: SceneState; pcId: string; texte: string }
): Promise<string | null> {
  const fam = params.scene.familiers?.[params.pcId];
  if (!fam || fam.absent) return null;
  const forme = FORMES_DU_FAMILIER.find((f) => f.key === fam.forme) ?? FORMES_DU_FAMILIER[0]!;
  const demande = eclaireurDemande(params.texte, forme.mots);
  if (demande === null) return null;
  const nomFamilier = `ton familier (${forme.nom.toLowerCase()})`;

  const ailleurs = presentsAilleurs(params.scene).filter((p) => p.entityId !== params.pcId && p.entityId !== fam.entityId);
  const esquisses = esquissesAilleurs(params.scene);
  const lieu = params.scene.locationId;
  const pieces = [
    ...new Set([
      ...ailleurs.map((p) => p.room).filter((r): r is string => typeof r === "string"),
      ...esquisses.map((e) => e.room).filter((r): r is string => typeof r === "string"),
      ...(params.scene.roomSketches ?? []).filter((r) => r.locationId === lieu).map((r) => r.name),
    ]),
  ];
  const piece = pieceVisee(demande, pieces);
  if (!piece) return `${nomFamilier[0]!.toUpperCase()}${nomFamilier.slice(1)} ne trouve pas « ${demande || "cet endroit"} » à portée de son lien télépathique.`;

  const reels = ailleurs.filter((p) => p.room === piece);
  const noms: string[] = esquisses.filter((e) => e.room === piece).map((e) => e.name);
  if (reels.length > 0) {
    const [entites, connus] = await Promise.all([listEntitiesByIds(supabase, reels.map((p) => p.entityId)), knownAsByTarget(supabase, params.pcId)]);
    const nomDe = new Map(entites.map((e) => [e.id, e.name]));
    for (const p of reels) {
      const nom = connus.get(p.entityId) ?? nomDe.get(p.entityId);
      if (nom) noms.push(nom);
    }
  }
  return faitDEclaireur({ familier: nomFamilier, piece: `la pièce « ${piece} »`, vus: noms });
}
