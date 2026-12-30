import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { adresseEnvers, estEnColere, niveauDe, rangDe, rangPrete, type GenreDuTitre, type Langue } from "@/src/core/plume/niveauDeLangue";
import { dispositionEnvers } from "@/src/core/psyche/disposition";
import { gendersFromPronounSets } from "@/src/core/psyche/orientation";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { zPronouns } from "@/src/core/rules/pronouns";
import { maniereDe, tonDe } from "@/src/core/rules/repliques";
import type { SceneState } from "@/src/core/rules/scene";
import { rangDuPresent } from "@/src/core/rules/sceneLife";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { surnomQuiHonore } from "@/src/i18n/surnomsFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listPcTitles } from "@/src/server/repos/pcTitles";

type TypedClient = SupabaseClient<Database>;

/** Ses pronoms disent comment on l'appelle ; plusieurs, ou aucun : une forme qui va à tout le monde. */
function genreDuTitre(fiche: unknown): GenreDuTitre {
  const lus = zPronouns.safeParse((fiche as { pronouns?: unknown } | null | undefined)?.pronouns).data;
  const genres = gendersFromPronounSets(lus?.sets ?? []);
  return genres.length === 1 ? genres[0]! : "n";
}

/**
 * V4-318 — Comment cette personne parle au personnage : son niveau de langue, et
 * l'adresse d'après le rang qu'elle lui prête. Recalculé, jamais stocké (règle 16).
 * De la fiche du personnage, seuls servent ses pronoms et ce qu'il porte à la vue de tous.
 *
 * Coût (docs/QUOTAS.md) : une lecture de deux blocs du personnage, et dans une
 * ville une de ses surnoms (quelques lignes) ; par réplique, jamais en boucle.
 */
export async function langueEnvers(supabase: TypedClient, p: { campaignId: string; playerEntityId: string; scene: SceneState; present: PresentQuiParle; graine: number }): Promise<Langue> {
  const { scene, present } = p;
  const life = scene.life?.locationId === scene.locationId ? scene.life : undefined;
  const cityId = life?.cityId ?? null;
  const [blocs, surnoms] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [p.playerEntityId], ["character", "inventory"]),
    cityId ? listPcTitles(supabase, { campaignId: p.campaignId, subjectEntityId: p.playerEntityId }) : Promise.resolve([]),
  ]);
  const du = (type: string) => blocs.filter((b) => b.entity_id === p.playerEntityId && b.block_type === type);
  const objets = du("inventory").flatMap((b) => zInventoryBlockData.safeParse(b.data).data?.items ?? []);

  const qui = rangDuPresent(scene, present);
  const montre = dispositionEnvers(present.facade ?? present.ressenti);
  const niveau = niveauDe({ ...qui, metier: present.metier ?? null, colere: estEnColere({ montre, poles: present.poles }) });
  const prete = rangPrete({
    vecu: scene.trainDeVie?.[p.playerEntityId]?.vecu ?? null,
    porte: objets.flatMap((i) => (i.equipped === true && !i.concealed && "ref" in i && i.ref.kind === "rule" ? [i.ref.key] : [])),
    honore: surnoms.some((s) => s.cityEntityId === cityId && surnomQuiHonore(s.title)),
  });
  return {
    niveau,
    adresse: adresseEnvers({
      parle: rangDe(qui),
      prete,
      ton: tonDe(present),
      niveau,
      maniere: maniereDe({ graine: p.graine, pnj: present.id, register: present.parle?.register ?? null }),
      genre: genreDuTitre(du("character")[0]?.data),
      ...(life?.settlement.history_present?.mores ? { mores: life.settlement.history_present.mores } : {}),
    }),
  };
}
