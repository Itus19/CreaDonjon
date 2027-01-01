import "server-only";
import { emplacementGardeSiEchec, emplacementRendu } from "@/src/core/rules/briseurDeSorts";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { memoireMagique } from "@/src/core/rules/faveursEpiques";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Ability } from "@/src/core/rules/abilities";
import { annulationParSauvegarde, caracDeLaSauvegardeDAnnulation } from "@/src/core/rules/reactionsAuxEvenements";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { incantationDuPnj } from "@/src/core/rules/npcSpells";
import type { Activation } from "@/src/core/schemas/rule-blocks/playable";
import type { Json } from "@/src/types/database";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { slotLevelsAvailable } from "@/src/core/rules/spellCast";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { lireEnPoints, pointsSansForcer, pratiquerLaMagie } from "@/src/server/services/magieDuMonde";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { bonusDeFicheAllegee } from "@/src/server/services/npcSpellCasting";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { loadSpellActivations } from "@/src/server/services/spellActivations";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-109, partagé par V4-127 — le Contresort d'un personnage contre le sort d'un PNJ, en solo comme à
 * la table : la réaction est dépensée par l'appelant ; ici l'emplacement, puis la sauvegarde du PNJ.
 * V4-197 — toute réaction qui annule un sort (`cancel`), d'un sort ou d'une aptitude : Voleur de sorts
 * paie sa ressource, fait sauvegarder le lanceur avec sa caractéristique d'incantation, n'annule le sort
 * que pour celui qui réagit (`seulSurSoi`) et, sur l'échec, vole le sort (effet de 8 heures des deux côtés).
 */
export interface IssueDAnnulation {
  annule: boolean;
  /** V4-197 : le sort n'est annulé que pour celui qui réagit ; il part pour les autres. */
  seulSurSoi: boolean;
  faits: string[];
}

const NOMS_DE_CARAC: Record<Ability, string> = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };
const ROUNDS_PAR_HEURE = 600;

/** Le plus haut niveau de sort que la fiche peut lancer (ses emplacements, ou ceux de pacte). */
function niveauMaxLancable(ctx: CharacterActionContext): number {
  const slots = Object.entries(ctx.sheet.spellcasting?.slots ?? {}).filter(([, n]) => Number(n) > 0).map(([niv]) => Number(niv));
  const pacte = ctx.sheet.spellcasting?.pactSlots;
  return Math.max(0, ...slots, ...(pacte && pacte.count > 0 ? [pacte.slotLevel] : []));
}

export async function contrerLeSortDUnPnj(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    campaignId: string;
    callerId: string;
    regle: string;
    label: string;
    pnj: CombatParticipantRow;
    sortNom: string;
    /** V4-127 : le bonus de sauvegarde du PNJ déjà connu (une fiche de monstre du catalogue, à la table) ; absent : lu dans sa fiche du wiki. */
    bonusDuPnj?: (ability: Ability) => number;
    /** V4-197 : le sort lancé (clé, niveau), pour le voler ; et la caractéristique d'incantation du lanceur si elle est déjà connue. */
    sort?: { cle: string; niveau: number; /** Son vrai nom : le voleur le connaît une fois volé, même s'il ne l'avait pas reconnu. */ nom?: string };
    caracIncantation?: Ability;
    /** V4-197 : faux, une joueuse répond à la table : l'effet sur la ligne du PNJ passe par l'écriture signée du moteur (ADR 0041). */
    peutEcrireLePnj?: boolean;
  },
): Promise<IssueDAnnulation> {
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const sorts = await loadSpellActivations(supabase, p.ctx);
  const annulante = (a: Activation) => a.trigger?.on === "event" && (a.event_operations ?? []).some((o) => o.op === "cancel");
  const parUnSort = sorts[p.regle]?.activations.find(annulante);
  const activation = parUnSort ?? p.ctx.sheet.features.find((f) => f.key === p.regle)?.activation?.activations.find(annulante);
  const op = activation?.event_operations?.find((o) => o.op === "cancel");
  const nul = (fait: string): IssueDAnnulation => ({ annule: false, seulSurSoi: false, faits: [fait] });
  if (!activation || !op || op.op !== "cancel") return nul(`${p.ctx.entityName} ne peut plus jouer ${p.label}.`);
  const faits: string[] = [];
  let paye = "";
  /** V4-197 (Briseur de sorts) : l'emplacement payé, à rendre si le sort passe malgré tout. */
  let emplacementPaye: number | null = null;
  const enPoints = parUnSort ? await lireEnPoints(supabase, p.ctx, { campaignId: p.campaignId, cle: p.regle }) : null;
  if (enPoints) {
    // V5-50 : la magie vient du monde, la réaction se paie en points.
    const pris = pointsSansForcer(enPoints.ctx, enPoints.prix, etat.resources);
    if (!pris) return nul(`${p.ctx.entityName} ne peut plus lancer ${p.label} (pas assez de points de magie).`);
    await applyRuntimeStateChange(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      patch: { resources: { ...etat.resources, [pris.key]: (etat.resources[pris.key] ?? 0) + pris.points } },
      note: `${p.label} : ${pris.points} point(s) de magie`,
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: "player",
      actorUserId: p.callerId,
    });
    await pratiquerLaMagie(supabase, enPoints.ctx, enPoints.prix.skills);
    paye = ` (${pris.points} point${pris.points > 1 ? "s" : ""} de magie)`;
  } else if (parUnSort) {
    const niveau = activation.cost.slot?.level ?? 3;
    const [emplacement] = slotLevelsAvailable({
      spellLevel: niveau,
      slots: p.ctx.sheet.spellcasting?.slots ?? {},
      used: etat.spell_slots_used,
      pact: p.ctx.sheet.spellcasting?.pactSlots ?? null,
      pactUsed: etat.pact_slots_used,
    });
    if (!emplacement) return nul(`${p.ctx.entityName} ne peut plus lancer ${p.label} (plus d'emplacement).`);
    // V4-133 — Mémoire magique : 1d4 du serveur ; égal au niveau de l'emplacement, il n'est pas dépensé.
    const souvenir = memoireMagique(p.ctx.characterData.choices, emplacement.level, serverRng);
    if (souvenir) faits.push(souvenir.fait);
    if (!souvenir?.gratuit) await applyRuntimeStateChange(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      patch:
        emplacement.pool === "pact"
          ? { pact_slots_used: etat.pact_slots_used + 1 }
          : {
              spell_slots_used: {
                ...etat.spell_slots_used,
                [String(emplacement.level)]: (etat.spell_slots_used[String(emplacement.level)] ?? 0) + 1,
              },
            },
      note: `${p.label} : emplacement de niveau ${emplacement.level}`,
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: "player",
      actorUserId: p.callerId,
    });
    paye = ` (emplacement de niveau ${emplacement.level})`;
    if (!souvenir?.gratuit) emplacementPaye = emplacement.level;
  } else {
    // V4-197 : une aptitude paie ses ressources (Voleur de sorts : une fois par repos long).
    const couts = activation.cost.resources.map((c) => ({ key: c.key, n: c.amount.op === "num" ? c.amount.value : 1 }));
    const max = (key: string) => p.ctx.sheet.resources.find((r) => r.key === key)?.max ?? 0;
    if (couts.some((c) => (etat.resources[c.key] ?? 0) + c.n > max(c.key))) return nul(`${p.ctx.entityName} ne peut plus jouer ${p.label} (déjà employé).`);
    if (couts.length > 0)
      await applyRuntimeStateChange(supabase, {
        entityId: p.ctx.entityId,
        campaignId: p.campaignId,
        patch: { resources: { ...etat.resources, ...Object.fromEntries(couts.map((c) => [c.key, (etat.resources[c.key] ?? 0) + c.n])) } },
        note: p.label,
        sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
        actor: "player",
        actorUserId: p.callerId,
      });
  }
  const dd = (enPoints?.ctx ?? p.ctx).sheet.spellcasting?.saveDc ?? 10;
  let fiche: ReturnType<typeof zStatblockBlockData.safeParse> | null = null;
  if (p.pnj.entity_id && (!p.bonusDuPnj || (op.save?.ability === "spellcasting" && !p.caracIncantation))) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.pnj.entity_id], "statblock");
    fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  }
  const incantation = p.caracIncantation ?? (fiche?.success ? (incantationDuPnj(fiche.data.actions)?.caracteristique ?? null) : null);
  const caracteristique = caracDeLaSauvegardeDAnnulation(op, incantation);
  let bonus = p.bonusDuPnj ? p.bonusDuPnj(caracteristique) : 0;
  if (!p.bonusDuPnj && fiche?.success) bonus = bonusDeFicheAllegee(fiche.data)(caracteristique) + malusDEpuisement(epuisementDesEtats(p.pnj.conditions as readonly unknown[] | null));
  const d20 = serverRng.nextInt(20) + 1;
  const issue = annulationParSauvegarde(op, { dc: dd, d20, bonus });
  const jet = issue.jet ? ` : sauvegarde ${NOMS_DE_CARAC[caracteristique].match(/^[AEIOU]/) ? "d'" : "de "}${NOMS_DE_CARAC[caracteristique]} de ${p.pnj.label} ${issue.jet.total} (dé : ${d20}) contre DD ${dd}, ${issue.annule ? "échec" : "réussite"}` : "";
  const seulSurSoi = op.scope === "self";
  const suite = !issue.annule ? `${p.sortNom} passe.` : seulSurSoi ? `${p.sortNom} n'a aucun effet sur ${p.ctx.entityName}.` : `${p.sortNom} se dissipe sans effet.`;
  faits.push(`${p.ctx.entityName} ${parUnSort ? "lance" : "joue"} ${p.label}${paye}${jet}. ${suite}`);
  // V4-197 (Briseur de sorts) : le sort n'a rien contré ; l'emplacement n'est pas dépensé.
  if (!issue.annule && emplacementPaye !== null && emplacementGardeSiEchec(p.ctx.sheet.features.flatMap((f) => f.modifiers), p.regle)) {
    const apres = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
    const rendu = emplacementRendu(apres, emplacementPaye, p.ctx.sheet.spellcasting?.pactSlots ?? null);
    if (rendu) {
      await applyRuntimeStateChange(supabase, {
        entityId: p.ctx.entityId,
        campaignId: p.campaignId,
        patch: rendu,
        note: `${p.label} : rien n'est contré, l'emplacement de niveau ${emplacementPaye} est gardé`,
        sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
        actor: "player",
        actorUserId: p.callerId,
      });
      faits.push(`L'emplacement de niveau ${emplacementPaye} n'est pas dépensé.`);
    }
  }
  // V4-197 — le vol : un sort de niveau 1 ou plus, d'un niveau que le personnage peut lancer.
  if (issue.annule && op.steal_spell && p.sort) {
    const vole = p.sort.niveau >= 1 && p.sort.niveau <= niveauMaxLancable(p.ctx);
    if (!vole) faits.push(`${p.ctx.entityName} ne peut pas voler ce sort (${p.sort.niveau < 1 ? "un sort mineur" : "d'un niveau qu'il lui est impossible de lancer"}).`);
    else {
      const heures = op.steal_spell.hours;
      const nom = p.sort.nom ?? p.sortNom;
      const signee = p.peutEcrireLePnj === false;
      await poserLeVol(supabase, { campaignId: p.campaignId, bearer: { entityId: p.ctx.entityId }, source: p.ctx.entityId, cle: p.sort.cle, vers: "voleur", label: `Sort volé : ${nom}`, regle: p.regle, heures, signee: false });
      await poserLeVol(supabase, { campaignId: p.campaignId, bearer: { participantId: p.pnj.id }, source: p.ctx.entityId, cle: p.sort.cle, vers: "vole", label: `Sort perdu : ${nom}`, regle: p.regle, heures, signee });
      faits.push(`${p.ctx.entityName} vole ${nom} : préparé pendant ${heures} heures ; ${p.pnj.label} ne peut plus le lancer d'ici là.`);
    }
  }
  // Un sort qu'aucune fiche du ruleset ne décrit (le texte seul d'un PNJ) n'a rien à préparer : le fait le dit.
  if (issue.annule && op.steal_spell && !p.sort) faits.push(`${p.ctx.entityName} déjoue ${p.sortNom}, mais aucune fiche des règles ne le décrit : rien à voler.`);
  return { annule: issue.annule, seulSurSoi, faits };
}

/** V4-197 — un côté du vol, posé comme un effet qui dure `heures` heures. */
async function poserLeVol(
  supabase: TypedClient,
  p: { campaignId: string; bearer: { entityId: string } | { participantId: string }; source: string; cle: string; vers: "voleur" | "vole"; label: string; regle: string; heures: number; /** Au nom d'une joueuse : la ligne d'un PNJ s'écrit par le changement signé du moteur. */ signee: boolean },
): Promise<void> {
  const bearer = "entityId" in p.bearer ? p.bearer.entityId : `participant:${p.bearer.participantId}`;
  const effet: ActiveDurableEffect = {
    instanceId: `vol:${p.cle}:${bearer}`,
    effectId: p.regle,
    activationId: `vol:${p.cle}`,
    label: p.label,
    bearer,
    source: p.source,
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: p.heures * ROUNDS_PAR_HEURE,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: null,
    sortVole: { cle: p.cle, vers: p.vers },
  };
  const row = effectToRow(effet, p.regle);
  if (p.signee && "participantId" in p.bearer) {
    await applySignedEngineChange(supabase, {
      campaignId: p.campaignId,
      changes: [{ kind: "effect_add", id: p.bearer.participantId, bearer: "participant", effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers as unknown[], duration: row.duration as unknown as Record<string, unknown>, payload: row.payload as unknown as Record<string, unknown> } }],
    });
    return;
  }
  await insertFeatureEffect(supabase, {
    campaignId: p.campaignId,
    bearer: p.bearer,
    label: row.label,
    sourceKey: row.source_key,
    modifiers: row.modifiers as unknown as Json,
    duration: row.duration as unknown as Json,
    payload: row.payload as unknown as Json,
  });
}
