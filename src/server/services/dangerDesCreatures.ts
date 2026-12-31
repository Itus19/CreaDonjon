import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import type { ProfilDeCompagnon } from "@/src/core/rules/compagnonAFiche";
import { dangerFace, roundDAttaques, type NombresDeCombat } from "@/src/core/rules/creatureSansClasse";
import { moyenneDegats } from "@/src/core/rules/npcRolls";
import { getClaimedCharacterEntityId, listClaimedCharacterEntityIds } from "@/src/server/repos/campaigns";
import { getEntityById } from "@/src/server/repos/entities";
import { getAuthUser } from "@/lib/supabase/server";
import { listCampaigns } from "@/src/server/services/campaignSummary";
import { profilsDesCompagnonsAFiche } from "@/src/server/services/compagnonsAFiche";
import { getRuleEntryPageData, type RuleEntryDetail } from "@/src/server/services/rules";
import { getWorldBySlug } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/** Ce que vaut un personnage au combat, lu sur sa fiche jouable : ses PV au complet, sa CA, son round d'attaques le plus fort. */
export function nombresDuPersonnage(profil: Pick<ProfilDeCompagnon, "statblock" | "attaques" | "multiattaque">): NombresDeCombat {
  const round = roundDAttaques(profil.attaques, profil.multiattaque);
  return {
    pv: profil.statblock.hp.value,
    ca: profil.statblock.ac.value,
    attaque: Math.max(0, ...round.map((a) => a.attackBonus)),
    degatsParRound: round.reduce((s, a) => s + moyenneDegats(a), 0),
  };
}

/**
 * V5-43 (`specs/regles-sans-classes.md` §9) — le danger d'une créature comparé
 * au personnage de la personne connectée, ou au groupe pour qui mène.
 *
 * Coût (docs/QUOTAS.md) : rien dans un jeu à classes (le bloc n'y porte pas de
 * danger). Sinon la réclamation, puis le contexte de chaque fiche comparée,
 * comme un jet de ce personnage ; seulement à l'ouverture d'une fiche de créature.
 */
export async function comparerLeDanger(supabase: TypedClient, bloc: StatBlockBlockData, p: { campaignId: string; userId: string | null; locale: Locale }): Promise<StatBlockBlockData> {
  if (!bloc.danger) return bloc;
  const sien = p.userId ? await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId }) : null;
  const entityIds = sien ? [sien] : await listClaimedCharacterEntityIds(supabase, p.campaignId);
  const profils = await profilsDesCompagnonsAFiche(supabase, { entityIds, campaignId: p.campaignId, locale: p.locale, usagesDesLignes: new Map() });
  const face = dangerFace(
    { pv: bloc.hit_points, ca: bloc.armor_class, attaque: bloc.danger.attack, degatsParRound: bloc.danger.damage_per_round },
    [...profils.values()].map((c) => nombresDuPersonnage(c.profil))
  );
  if (!face) return bloc;
  const [seul] = profils.size === 1 ? [...profils.keys()] : [];
  const against = seul ? ((await getEntityById(supabase, seul))?.name ?? null) : null;
  return { ...bloc, danger: { ...bloc.danger, face: { danger: face.danger, against, falls_in: face.tombeEn, fells_in: face.faitTomberEn } } };
}

/** La fiche de règle telle que la page et la fenêtre la montrent : celle d'une créature, dans un jeu sans classes, dit son danger. */
export async function ficheDeRegleAvecDanger(supabase: TypedClient, worldSlug: string, entryKey: string, locale: Locale): Promise<RuleEntryDetail | null> {
  const entry = await getRuleEntryPageData(supabase, worldSlug, entryKey, locale);
  const bloc = entry?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData | undefined;
  if (!entry || !bloc?.danger) return entry;
  const world = await getWorldBySlug(supabase, worldSlug);
  const campaignId = world ? (await listCampaigns(supabase, world.id))[0]?.id : undefined;
  if (!campaignId) return entry;
  const user = await getAuthUser(supabase);
  const compare = await comparerLeDanger(supabase, bloc, { campaignId, userId: user?.id ?? null, locale });
  return { ...entry, blocks: entry.blocks.map((b) => (b.blockType === "stat_block" ? { ...b, data: compare } : b)) };
}
