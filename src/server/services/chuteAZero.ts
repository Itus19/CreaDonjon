import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { TurnActor } from "@/src/core/rules/turn";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { robustesseDesTraits, type OpResterA1 } from "@/src/core/rules/reactionsAuxEvenements";
import { monsterSaveBonus } from "@/src/core/rules/targeting";
import { abilityModifier } from "@/src/core/rules/combat";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zStatBlockBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { getCampaign } from "@/src/server/services/campaigns";
import { serverRng } from "@/src/server/services/rng";
import { evaluate } from "@/src/core/formula";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { RAGE, RAGE_EFFECT, RAGE_IMPLACABLE, ddRageImplacable, pvRageImplacable } from "@/src/core/rules/barbare";
import { pageDesNoms, PRESENT_DES_SAUVEURS, RESSOURCE_DU_PRESENT } from "@/src/core/rules/pacteDeLaChaine";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { requirementMet } from "@/src/core/rules/activation";
import { clesDesAptitudes } from "@/src/core/rules/sheet";
import { distance } from "@/src/core/rules/geometry";
import { depenserReactionPour } from "@/src/server/services/turnBudgetWrite";

/** V4-130 : la ressource qui compte les usages de Rage implacable depuis le dernier repos (`playable-2024.json`). */
const COMPTEUR_RAGE_IMPLACABLE = "relentless-rage";

type TypedClient = SupabaseClient<Database>;
type Chute = NonNullable<TurnActor["chuteAZero"]>;

/** Trois d20 lancés par le serveur (règle 8) : un par chute possible dans le même lot ; les autres ne servent pas. */
function d20s(): number[] {
  return [0, 1, 2].map(() => serverRng.nextInt(20) + 1);
}

/**
 * V4-109 (brique A10) — ce qui fait rester un personnage à 1 PV : une
 * activation de sa fiche au déclencheur `drops_to_zero` qui porte
 * `stay_at_1` (Acharnement). Sa ressource, lue dans son état de jeu.
 */
async function chuteDuPersonnage(supabase: TypedClient, p: { entityId: string; campaignId: string; locale: Locale }): Promise<Chute | null> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return null;
  for (const f of ctx.sheet.features ?? []) {
    for (const a of f.activation?.activations ?? []) {
      // V4-197 (Revitalisation) : une chute d'allié se rattrape par `chuteParUnAllie`, pas la sienne.
      if (a.trigger?.on !== "event" || a.trigger.event !== "drops_to_zero" || a.trigger.subject !== "self") continue;
      const op = (a.event_operations ?? []).find((o): o is OpResterA1 => o.op === "stay_at_1");
      if (!op) continue;
      const cout = a.cost.resources[0];
      const etat = cout ? await getEntityRuntimeState(supabase, p.entityId, p.campaignId) : null;
      const max = cout ? (ctx.sheet.resources.find((r) => r.key === cout.key)?.max ?? 0) : 0;
      // V4-197 (Sentinelle impérissable) : 1 PV, plus ce que la formule fait regagner (nombres du porteur, de cette règle).
      const soin = op.heal ? Math.max(0, Math.floor(evaluate(op.heal, actorNumbersFor(ctx, f.key), serverRng, "roll").value)) : 0;
      return {
        label: a.label[p.locale] ?? a.label.fr ?? a.id,
        nom: ctx.entityName,
        op,
        ...(soin > 0 ? { pv: 1 + soin } : {}),
        ...(cout ? { ressource: { key: cout.key, disponible: (etat?.resources[cout.key] ?? 0) < max } } : {}),
        ...(op.save ? { sauvegarde: { bonus: ctx.sheet.savingThrows[op.save.ability].mod, d20s: d20s() } } : {}),
      };
    }
  }
  // V4-130 : Rage implacable — en Rage, la sauvegarde de Constitution (DD 10, +5 par usage depuis le repos) ; réussie, deux fois le niveau en PV.
  if (ctx.sheet.features.some((f) => f.key === RAGE_IMPLACABLE) && ctx.activeEffects.some((e) => e.ruleKey === RAGE && e.effectId === RAGE_EFFECT)) {
    const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
    const usages = etat.resources[COMPTEUR_RAGE_IMPLACABLE] ?? 0;
    const niveau = actorNumbersFor(ctx, RAGE_IMPLACABLE)["class.level"] ?? 11;
    return {
      label: "Rage implacable",
      nom: ctx.entityName,
      op: { op: "stay_at_1", save: { ability: "con", dc: { op: "num", value: ddRageImplacable(usages) } } },
      pv: pvRageImplacable(niveau),
      // Le compteur des usages : toujours « disponible », chaque tentative l'avance (le DD monte de 5).
      ressource: { key: COMPTEUR_RAGE_IMPLACABLE, disponible: true },
      sauvegarde: { bonus: ctx.sheet.savingThrows.con.mod, d20s: d20s() },
    };
  }
  return null;
}

/**
 * V4-138 — le Présent des sauveurs : une créature dont le nom est sur la page
 * d'un occultiste de la partie reste à 1 PV, une fois par repos long de cet
 * occultiste (sa ressource, payée sur sa fiche : `ressource.entityId`).
 *
 * Coût : les blocs de personnage des PJ de la partie (une lecture), puis la
 * fiche de l'occultiste qui porte le nom ; seulement quand une chute à 0 PV
 * n'a pas d'autre règle.
 */
async function chuteDuPresent(supabase: TypedClient, p: { entityId: string; nom: string; campaignId: string; locale: Locale }): Promise<Chute | null> {
  const pjs = (await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id);
  if (pjs.length === 0) return null;
  const blocs = await listBlocksByTypeForEntities(supabase, pjs, "character");
  for (const b of blocs) {
    const data = b.data as { choices?: Record<string, unknown> } | null;
    if (!pageDesNoms(data?.choices ?? {}).includes(p.entityId)) continue;
    const ctx = await resolveCharacterActionContext(supabase, b.entity_id, p.campaignId, p.locale);
    if (!ctx?.sheet.features.some((f) => f.key === PRESENT_DES_SAUVEURS)) continue;
    const etat = await getEntityRuntimeState(supabase, b.entity_id, p.campaignId);
    const max = ctx.sheet.resources.find((r) => r.key === RESSOURCE_DU_PRESENT)?.max ?? 1;
    return {
      label: `Présent des sauveurs (${ctx.entityName})`,
      nom: p.nom,
      op: { op: "stay_at_1" },
      ressource: { key: RESSOURCE_DU_PRESENT, disponible: (etat.resources[RESSOURCE_DU_PRESENT] ?? 0) < max, entityId: b.entity_id },
    };
  }
  return null;
}

/**
 * V4-197 (Revitalisation) — un personnage joueur de son camp, à portée, rattrape la créature qui tombe : une activation
 * de sa fiche au déclencheur `drops_to_zero` d'un allié (`subject: "ally"`, portée sur le plan ; sans plan, permise),
 * permise par ses `requires` (sous la forme qui l'offre), sa ressource encore là, sa Réaction libre ce round (dépensée ici,
 * le MJ écrit, une joueuse par le changement signé). Jouée d'office ; la ressource se paie sur sa fiche (`entityId`).
 *
 * Coût : les PJ de la partie (une lecture), la fiche de chacun des autres PJ du combat, son état de jeu s'il porte une
 * telle activation, puis la Réaction ; seulement quand une chute à 0 PV n'a pas d'autre règle.
 */
async function chuteParUnAllie(
  supabase: TypedClient,
  p: { entityId: string | null; ligne: CombatParticipantRow | undefined; nom: string; participants: readonly CombatParticipantRow[]; campaignId: string; locale: Locale; callerIsGm: boolean }
): Promise<Chute | null> {
  const pjs = (await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id);
  const tombeEstPj = p.entityId !== null && pjs.includes(p.entityId);
  // Seulement une créature du camp des personnages : un personnage joueur ou un allié de leur côté.
  if (!tombeEstPj && p.ligne?.is_ally !== true) return null;
  for (const pjId of pjs) {
    if (pjId === p.entityId) continue;
    const sienne = p.participants.find((x) => x.entity_id === pjId);
    if (!sienne || (sienne.hp_current ?? 0) <= 0) continue;
    const ctx = await resolveCharacterActionContext(supabase, pjId, p.campaignId, p.locale);
    if (!ctx) continue;
    for (const f of ctx.sheet.features ?? []) {
      for (const a of f.activation?.activations ?? []) {
        if (a.trigger?.on !== "event" || a.trigger.event !== "drops_to_zero" || a.trigger.subject !== "ally") continue;
        const op = (a.event_operations ?? []).find((o): o is OpResterA1 => o.op === "stay_at_1");
        if (!op) continue;
        const soi = { conditions: [] as string[], features: clesDesAptitudes(ctx.sheet.features), numbers: {}, marks: ctx.activeEffects.map((e) => ({ effect: e.effectId, source: e.source })) };
        if (a.requires && !requirementMet(a, { actors: { [pjId]: soi } }, pjId, serverRng)) continue;
        const portee = a.trigger.range?.value;
        const ici = p.ligne && p.ligne.pos_x !== null && p.ligne.pos_y !== null ? { x: Number(p.ligne.pos_x), y: Number(p.ligne.pos_y) } : null;
        const la = sienne.pos_x !== null && sienne.pos_y !== null ? { x: Number(sienne.pos_x), y: Number(sienne.pos_y) } : null;
        if (portee !== undefined && ici && la && distance(ici, la) > portee + 0.01) continue;
        const cout = a.cost.resources[0];
        if (cout) {
          const etat = await getEntityRuntimeState(supabase, pjId, p.campaignId);
          const max = ctx.sheet.resources.find((r) => r.key === cout.key)?.max ?? 0;
          if ((etat.resources[cout.key] ?? 0) >= max) continue;
        }
        if (a.cost.action === "reaction" && !(await depenserReactionPour(supabase, { campaignId: p.campaignId, participantId: sienne.id, callerIsGm: p.callerIsGm }))) continue;
        const soin = op.heal ? Math.max(0, Math.floor(evaluate(op.heal, actorNumbersFor(ctx, f.key), serverRng, "roll").value)) : 0;
        return {
          label: `${a.label[p.locale] ?? a.label.fr ?? a.id} (${ctx.entityName})`,
          nom: p.nom,
          op,
          ...(soin > 0 ? { pv: 1 + soin } : {}),
          ...(cout ? { ressource: { key: cout.key, disponible: true, entityId: pjId } } : {}),
        };
      }
    }
  }
  return null;
}

/** La Robustesse de mort-vivant d'un monstre : son bloc de règle (créature du SRD) ou sa fiche allégée du wiki. */
async function chuteDuMonstre(supabase: TypedClient, p: { row: CombatParticipantRow; campaignId: string; locale: Locale }): Promise<Chute | null> {
  if (p.row.rule_key) {
    const campagne = await getCampaign(supabase, p.campaignId);
    const entree = campagne ? await getRuleEntryForWorld(supabase, campagne.worldId, p.row.rule_key, p.locale) : null;
    const bloc = (type: string) => entree?.blocks.find((b) => b.blockType === type)?.data;
    const traits = zTraitsBlockData.safeParse(bloc("traits"));
    const stat = zStatBlockBlockData.safeParse(bloc("stat_block"));
    const r = traits.success ? robustesseDesTraits(traits.data.traits.map((t) => ({ name: t.name, text: t.description }))) : null;
    if (!r) return null;
    return { label: r.label, nom: p.row.label, op: r.op, sauvegarde: { bonus: stat.success ? monsterSaveBonus(stat.data, r.op.save?.ability ?? "con") : 0, d20s: d20s() } };
  }
  if (p.row.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.row.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (!lu?.success) return null;
    const r = robustesseDesTraits(lu.data.traits);
    if (!r) return null;
    const carac = r.op.save?.ability ?? "con";
    const bonus = lu.data.saving_throws?.[carac] ?? abilityModifier(lu.data.abilities[carac]);
    return { label: r.label, nom: p.row.label, op: r.op, sauvegarde: { bonus, d20s: d20s() } };
  }
  return null;
}

/**
 * Les règles de chute à 0 PV des acteurs nommés (clés du tour : `participant:<id>`
 * ou l'id d'entité du personnage qui agit). Lues seulement pour ceux qu'un
 * premier passage à blanc fait tomber : une fiche de plus, jamais à chaque coup.
 */
export async function reglesDeChute(
  supabase: TypedClient,
  p: { keys: readonly string[]; participants: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; campaignId: string; locale: Locale; /** V4-197 : qui écrit la Réaction d'un allié qui rattrape (Revitalisation). */ callerIsGm?: boolean }
): Promise<Record<string, Chute>> {
  const out: Record<string, Chute> = {};
  for (const key of p.keys) {
    try {
      let chute: Chute | null = null;
      if (key.startsWith("participant:")) {
        const row = p.participants.find((x) => x.id === key.slice("participant:".length));
        if (!row) continue;
        chute =
          row.entity_id && p.pcEntityIds.has(row.entity_id)
            ? await chuteDuPersonnage(supabase, { entityId: row.entity_id, campaignId: p.campaignId, locale: p.locale })
            : await chuteDuMonstre(supabase, { row, campaignId: p.campaignId, locale: p.locale });
        // V4-138 : sans règle à elle, la page des noms d'un occultiste (une créature du wiki : PJ, compagnon, PNJ).
        if ((!chute || chute.ressource?.disponible === false) && row.entity_id) chute = (await chuteDuPresent(supabase, { entityId: row.entity_id, nom: row.label, campaignId: p.campaignId, locale: p.locale })) ?? chute;
      } else {
        chute = await chuteDuPersonnage(supabase, { entityId: key, campaignId: p.campaignId, locale: p.locale });
        if (!chute || chute.ressource?.disponible === false) {
          const nom = p.participants.find((x) => x.entity_id === key)?.label ?? "La créature";
          chute = (await chuteDuPresent(supabase, { entityId: key, nom, campaignId: p.campaignId, locale: p.locale })) ?? chute;
        }
      }
      // V4-197 (Revitalisation) : sans règle à elle, un personnage de son camp, à portée, peut la rattraper.
      if (!chute || chute.ressource?.disponible === false) {
        const ligne = key.startsWith("participant:") ? p.participants.find((x) => x.id === key.slice("participant:".length)) : p.participants.find((x) => x.entity_id === key);
        const entite = key.startsWith("participant:") ? (ligne?.entity_id ?? null) : key;
        chute = (await chuteParUnAllie(supabase, { entityId: entite, ligne, nom: ligne?.label ?? "La créature", participants: p.participants, campaignId: p.campaignId, locale: p.locale, callerIsGm: p.callerIsGm ?? false })) ?? chute;
      }
      if (chute) out[key] = chute;
    } catch (e) {
      // Le coup passe d'abord : une fiche illisible laisse tomber à 0 PV, et on le consigne.
      console.error(`Règle de chute à 0 PV non lue pour ${key}`, e);
    }
  }
  return out;
}
