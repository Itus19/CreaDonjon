import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { attaqueDesarmee, objetALacherDuSac, gardeSonArme, MARQUE_DESARME } from "@/src/core/rules/desarmement";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { AttaqueDeBloc } from "@/src/core/rules/desarmement";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Désarmement, esquisse A) — avant d'appliquer des effets, la marque
 * `desarme` posée par une sauvegarde ratée (`apply_condition`) est tranchée :
 * un PNJ qui n'a que des attaques naturelles la perd (rien à lâcher) ; un PJ ne
 * la porte jamais, son arme tenue passe de la main au sol (déséquipée dans son
 * sac). Les autres effets passent tels quels.
 *
 * Coût : rien sans marque `desarme` ; sinon, par cible, le bloc du monstre, ou
 * la fiche et le sac du PJ (une écriture du sac).
 */
export async function trancherLesDesarmements(
  supabase: TypedClient,
  p: {
    effects: readonly ResolvedEffect[];
    participants: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    campaignId: string;
    callerId: string;
    /** Un joueur n'écrit pas le sac d'un autre PJ : le MJ le fait. */
    ownEntityIds?: ReadonlySet<string>;
  }
): Promise<{ effects: ResolvedEffect[]; hints: string[] }> {
  const visees = p.effects.filter((e) => e.action === "apply_condition" && e.key === MARQUE_DESARME);
  if (visees.length === 0) return { effects: [...p.effects], hints: [] };
  const hints: string[] = [];
  const ecartees = new Set<ResolvedEffect>();
  const worldId = (await getCampaign(supabase, p.campaignId))?.worldId ?? null;
  for (const e of visees) {
    if (e.action !== "apply_condition") continue;
    const ligne = e.who.startsWith("participant:") ? p.participants.find((l) => `participant:${l.id}` === e.who) : p.participants.find((l) => l.entity_id === e.who);
    const entite = ligne?.entity_id ?? (e.who.startsWith("participant:") ? null : e.who);
    const nom = ligne?.label ?? "La cible";
    if (entite && p.pcEntityIds.has(entite)) {
      ecartees.add(e);
      hints.push(await lacherLArmeDuPj(supabase, { entityId: entite, nom, campaignId: p.campaignId, callerId: p.callerId, peutEcrire: !p.ownEntityIds || p.ownEntityIds.has(entite), etats: Array.isArray(ligne?.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [] }));
      continue;
    }
    const actions = ligne ? await actionsDeLaLigne(supabase, ligne, worldId) : null;
    const perdue = actions ? attaqueDesarmee(actions) : null;
    if (!perdue) {
      ecartees.add(e);
      hints.push(`${nom} n'a pas d'arme à lâcher.`);
      continue;
    }
    hints.push(`${nom} lâche son arme : ${perdue} tombe au sol, une action pour la ramasser.`);
  }
  return { effects: p.effects.filter((e) => !ecartees.has(e)), hints };
}

async function lacherLArmeDuPj(supabase: TypedClient, p: { entityId: string; nom: string; campaignId: string; callerId: string; peutEcrire: boolean; etats: readonly string[] }): Promise<string> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, "fr");
  const sac = await loadInventory(supabase, p.entityId);
  if (!ctx || !sac) return `${p.nom} n'a pas d'arme à lâcher.`;
  const estUneArme = (i: (typeof sac.data.items)[number]) => "ref" in i && i.ref.kind === "rule" && Boolean(ctx.weaponByKey[i.ref.key]);
  // V4-197 (Carte stellaire) : sans arme en main, un autre objet tenu tombe (la carte, et les sorts qu'elle tenait).
  const arme = objetALacherDuSac(sac.data.items, estUneArme);
  if (!arme) return `${p.nom} n'a rien en main à lâcher.`;
  // V4-197 (Arme occulte) : une arme liée ne s'arrache pas, sauf au porteur Neutralisé.
  if (estUneArme(arme) && gardeSonArme(ctx.sheet, p.etats, arme, p.entityId)) return `${p.nom} garde son arme : elle lui est liée.`;
  const cle = "ref" in arme && arme.ref.kind === "rule" ? arme.ref.key : null;
  const nomDeLArme = cle ? ((await resolveRuleNames(supabase, ctx.rulesetId, "fr", [cle])).get(cle) ?? cle) : "label" in arme && typeof arme.label === "string" ? arme.label : "ce qu'elle tient";
  if (!p.peutEcrire) return `${p.nom} lâche ${nomDeLArme} : le MJ la retire de sa main.`;
  const ecrit = await writeInventory(supabase, sac, { ...sac.data, items: sac.data.items.map((i) => (i.id === arme.id ? { ...i, equipped: false } : i)) }, p.callerId);
  if ("error" in ecrit) {
    console.error("V4-197 : arme lâchée non écrite", p.entityId, ecrit.error);
    return `${p.nom} lâche ${nomDeLArme} : le MJ la retire de sa main.`;
  }
  return `${p.nom} lâche ${nomDeLArme} : elle tombe au sol, à rééquiper pour s'en servir.`;
}

/**
 * Les attaques du bloc d'une ligne : la fiche du monstre (`rule_key`), sinon le bloc de stats de son entité (un PNJ
 * du solo, une fiche allégée). `null` : rien de lisible. Une lecture.
 */
export async function actionsDeLaLigne(supabase: TypedClient, ligne: Pick<CombatParticipantRow, "rule_key" | "entity_id">, worldId: string | null): Promise<AttaqueDeBloc[] | null> {
  if (ligne.rule_key && worldId) {
    const bloc = await loadMonsterBlocks(supabase, { worldId, ruleKey: ligne.rule_key, locale: "fr" });
    if (bloc) return bloc.actions;
  }
  if (!ligne.entity_id) return null;
  const [b] = await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock");
  const lu = b ? zStatblockBlockData.safeParse(b.data) : null;
  return lu?.success ? lu.data.actions : null;
}
