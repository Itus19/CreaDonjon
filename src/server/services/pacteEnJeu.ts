import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { serviceEnQuete } from "@/src/core/intrigues/gabaritsDePacte";
import { gesteDePacteDansLaPhrase, signeAvecElle } from "@/src/core/psyche/gestesDePacte";
import { competenceDePacte, estActif, heuresALaSignature, prixDuPret, pretsDe, puiser, rompre, sceller, servir, SOURCE_DE_LA_TABLE } from "@/src/core/rules/pacte";
import { accorder, apprisAvantLeJeu, niveauDe, noterLesHeures, type PratiqueGardee } from "@/src/core/rules/pratique";
import type { SceneState } from "@/src/core/rules/scene";
import type { PacteGarde } from "@/src/core/schemas/pacte";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import { zQuestBlockData } from "@/src/core/schemas/blocks/quest";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { puissancesDuResume } from "@/src/core/worldgen/history/present";
import { PHRASE_DE_LA_CONDUITE, PUISSANCES, type Conduite, type GenreDePuissance } from "@/src/core/worldgen/puissances";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { PACTE_FR, REFUS_DE_PACTE_FR } from "@/src/i18n/pacteFr";
import { getBlockById, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { contreeDeLaScene } from "@/src/server/services/contreeDeLaScene";
import { lierLIntrigue } from "@/src/server/services/intrigues";
import { marchesDe } from "@/src/server/services/marche";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { apprentissageDe, jourDePratique } from "@/src/server/services/pratique";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { offrirQuete } from "@/src/server/services/soloQuests";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-35 (`specs/regles-sans-classes.md` §7.7) — le pacte en jeu : signer avec
 * la puissance qui tient ces terres, lui demander davantage, lui rendre le
 * service ou rompre. En solo, la dette se réclame seule (`intrigues.ts`) ; à
 * la table, le MJ décide de tout ce que la puissance décide.
 *
 * Coût (docs/QUOTAS.md) : rien pour qui n'a pas de pacte et n'en parle pas.
 * Un geste : l'état lu et écrit ; signer lit aussi la carte, gardée en
 * mémoire du serveur. Une dette réclamée : l'état et sa quête, à chaque tour
 * tant qu'elle court.
 */

/** Une puissance avec qui l'on peut signer. */
export interface PuissanceEnVue {
  kind: GenreDePuissance;
  name: string;
  source: string;
  /** « un dragon », « rançonne le pays ». */
  genre: string;
  conduite: string;
}
const enVue = (p: { kind: GenreDePuissance; name: string; source: string; conduct: Conduite }): PuissanceEnVue => ({ kind: p.kind, name: p.name, source: p.source, genre: PUISSANCES[p.kind].nom, conduite: PHRASE_DE_LA_CONDUITE[p.conduct] });

/** Les puissances du monde ; avec une scène, celles qui tiennent la contrée où elle se joue, sans celles que le jeu a mises à bas. */
async function puissancesIci(supabase: TypedClient, worldId: string, scene: SceneState | null): Promise<(PuissanceEnVue & { conduct: Conduite })[]> {
  const [marches, liens] = await Promise.all([marchesDe(supabase, worldId), scene && !scene.voyage ? listPartOfRelationsForWorld(supabase, worldId) : Promise.resolve([])]);
  const finies = new Set((scene?.faitsQuiPesent ?? []).map((f) => f.puissance));
  const contree = scene ? contreeDeLaScene(scene, marches, liens) : null;
  return puissancesDuResume(marches?.history)
    .filter((p) => !finies.has(p.source) && (!scene || (contree !== null && p.tient.includes(contree))))
    .map((p) => ({ ...enVue(p), conduct: p.conduct }));
}

const lireLaScene = (supabase: TypedClient, ctx: Pick<CharacterActionContext, "campaignId" | "jourDeJeu">): Promise<SceneState | null> => (ctx.jourDeJeu !== undefined && ctx.campaignId ? getSceneState(supabase, ctx.campaignId) : Promise.resolve(null));

interface Qui {
  userId: string;
  actor?: "player" | "gm" | "system";
  sessionId?: string;
}
const ecrire = (supabase: TypedClient, ctx: Pick<CharacterActionContext, "entityId" | "campaignId">, p: Qui & { pact: PacteGarde; practice?: PratiqueGardee | undefined; note: string }) =>
  applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: ctx.campaignId, patch: { pact: p.pact, ...(p.practice ? { practice: p.practice } : {}) }, note: p.note, actor: p.actor ?? "player", actorUserId: p.actor === "system" ? null : p.userId, ...(p.sessionId ? { sessionId: p.sessionId } : {}) });

export type GesteFait = { ok: true; faits: string[] } | { ok: false; refus: string };

/** Signer. `power` : celle que le MJ nomme ; absente, celle qui tient les terres où la scène se joue. */
export async function scellerLePacte(supabase: TypedClient, ctx: CharacterActionContext, p: Qui & { power?: PacteGarde["power"]; phrase?: string }): Promise<GesteFait> {
  const c = ctx.competences?.pacte;
  if (!c) return { ok: false, refus: PACTE_FR.sans_regles };
  let { power } = p;
  if (!power) {
    const [ici] = await puissancesIci(supabase, ctx.worldId, await lireLaScene(supabase, ctx));
    if (!ici) return { ok: false, refus: PACTE_FR.personne };
    if (p.phrase && !signeAvecElle(p.phrase, ici.name)) return { ok: false, refus: PACTE_FR.autre(ici.name) };
    power = { kind: ici.kind, name: ici.name, source: ici.source };
  }
  const etat = await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId);
  const debut = etat.practice ?? { hours: {} };
  const acquises = debut.hours[c.cle] ?? 0;
  const heures = heuresALaSignature(acquises, etat.pact, power.source);
  const r = sceller(etat.pact, power, { niveau: niveauDe(heures), jour: ctx.jourDeJeu ?? null, graine: deriveSeed(0, "echeance", power.source, ctx.entityId, ctx.jourDeJeu ?? 0) });
  if (!r.ok) return { ok: false, refus: REFUS_DE_PACTE_FR[r.refus] };
  const fait = PACTE_FR.scelle(ctx.entityName, power.name, r.pacte.points);
  await ecrire(supabase, ctx, { ...p, pact: r.pacte, practice: accorder(debut, { key: c.cle, hours: heures - acquises }), note: fait });
  return { ok: true, faits: [fait] };
}

/** Demander davantage de crédit. */
export async function demanderDavantage(supabase: TypedClient, ctx: CharacterActionContext, p: Qui): Promise<GesteFait> {
  const c = ctx.competences?.pacte;
  if (!c) return { ok: false, refus: PACTE_FR.sans_regles };
  const { pact } = await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId);
  const r = puiser(pact, { niveau: c.niveau, jour: ctx.jourDeJeu ?? null, graine: deriveSeed(0, "echeance", pact?.power.source ?? "", ctx.entityId, ctx.jourDeJeu ?? 0) });
  if (!r.ok) return { ok: false, refus: REFUS_DE_PACTE_FR[r.refus] };
  const fait = PACTE_FR.davantage(ctx.entityName, r.pacte.power.name, r.pacte.points, r.pacte.debt!.weight);
  await ecrire(supabase, ctx, { ...p, pact: r.pacte, note: fait });
  return { ok: true, faits: [fait] };
}

/** Rompre, ou constater que la puissance n'est plus. */
export async function rompreLePacte(supabase: TypedClient, ctx: Pick<CharacterActionContext, "entityId" | "entityName" | "campaignId" | "jourDeJeu">, p: Qui & { comment: "refused" | "gone" }): Promise<GesteFait> {
  const { pact } = await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId);
  if (!estActif(pact)) return { ok: false, refus: REFUS_DE_PACTE_FR.sans_pacte };
  const fait = (p.comment === "gone" ? PACTE_FR.disparue : PACTE_FR.rompu)(ctx.entityName, pact.power.name);
  await ecrire(supabase, ctx, { ...p, pact: rompre(pact, p.comment, ctx.jourDeJeu ?? null), note: fait });
  return { ok: true, faits: [fait] };
}

/** Le service est rendu : la dette tombe, et le Lien y gagne. Ses heures ne prennent rien à l'apprentissage du jour. */
export async function rendreLeService(supabase: TypedClient, ctx: CharacterActionContext, p: Qui): Promise<GesteFait> {
  const c = ctx.competences?.pacte;
  if (!c) return { ok: false, refus: PACTE_FR.sans_regles };
  const etat = await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId);
  if (!estActif(etat.pact) || !etat.pact.debt) return { ok: false, refus: REFUS_DE_PACTE_FR.sans_pacte };
  const { pacte, heures } = servir(etat.pact, c.niveau);
  const competence = competenceDePacte(ctx.competences!.catalogue)!;
  const debut = etat.practice ?? { hours: {} };
  const [dons, jour] = await Promise.all([apprentissageDe(supabase, ctx, etat.practice, c.cle), jourDePratique(supabase, ctx)]);
  const practice = noterLesHeures(debut, apprisAvantLeJeu(debut, competence, heures, dons ?? {}), { key: c.cle, from: "stake", day: jour });
  const fait = PACTE_FR.servi(ctx.entityName, pacte.power.name);
  await ecrire(supabase, ctx, { ...p, pact: pacte, practice, note: fait });
  return { ok: true, faits: [fait] };
}

/** Le tour de solo : ce que la phrase signe, demande ou rompt. Un refus se dit aussi. */
export async function vivreSonPacte(supabase: TypedClient, ctx: CharacterActionContext, p: { texte: string; userId: string; sessionId?: string }): Promise<string[]> {
  if (!ctx.competences?.pacte) return [];
  const geste = gesteDePacteDansLaPhrase(p.texte);
  if (!geste) return [];
  const qui = { userId: p.userId, ...(p.sessionId ? { sessionId: p.sessionId } : {}) };
  const r = geste === "sceller" ? await scellerLePacte(supabase, ctx, { ...qui, phrase: p.texte }) : geste === "puiser" ? await demanderDavantage(supabase, ctx, qui) : await rompreLePacte(supabase, ctx, { ...qui, comment: "refused" });
  return r.ok ? r.faits : [r.refus];
}

export interface ParamsDeLaDette {
  worldId: string;
  campaignId: string;
  sessionId: string;
  eventId: string;
  callerId: string;
  entityId: string;
  locale: Locale;
  /** L'offre à laquelle on vient de répondre non ; `undefined` : aucune. */
  refusee?: { blockId: string | null } | undefined;
  /** Une offre peut se poser ce tour. */
  offrir: boolean;
}

/**
 * V5-35 — la dette réclamée, après chaque tour tant qu'elle court : le service
 * s'offre en quête ; réussie, la dette tombe ; refusée, abandonnée ou manquée,
 * le pacte se rompt, et l'intrigue va jusqu'au bout.
 */
export async function detteDuTour(supabase: TypedClient, p: ParamsDeLaDette): Promise<{ faits: string[]; offre: boolean }> {
  const rien = { faits: [], offre: false };
  const { pact } = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  const debt = pact?.debt;
  if (!estActif(pact) || !debt || debt.seed === undefined) return rien;
  const qui = { userId: p.callerId, actor: "system" as const, sessionId: p.sessionId };

  if (debt.quest) {
    const quete = zQuestBlockData.safeParse((await getBlockById(supabase, debt.quest))?.data).data;
    // L'offre annulée avec son tour, ou la page jetée : elle se repose.
    if (quete) {
      const refusee = p.refusee !== undefined && (p.refusee.blockId === null || p.refusee.blockId === debt.quest) && quete.state === "not_started";
      const manquee = refusee || quete.state === "failed" || quete.state === "abandoned";
      if (!manquee && quete.state !== "succeeded") return rien;
      const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
      if (!ctx) return rien;
      const r = manquee ? await rompreLePacte(supabase, ctx, { ...qui, comment: "refused" }) : await rendreLeService(supabase, ctx, qui);
      return { faits: r.ok ? r.faits : [], offre: false };
    }
  }

  if (!p.offrir) return rien;
  const [blocs, scene] = await Promise.all([listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue"), getSceneState(supabase, p.campaignId)]);
  const intrigue = blocs.flatMap((b) => zIntrigueBlockData.safeParse(b.data).data ?? []).find((i) => i.seed === debt.seed);
  if (!scene || scene.activeCombatId || !intrigue || intrigue.status !== "active") return rien;
  const [fiches, marches] = await Promise.all([listEntitiesByIds(supabase, [intrigue.siteId, ...Object.values(intrigue.roles).filter((id): id is string => id !== null)]), marchesDe(supabase, p.worldId)]);
  const noms = new Map(fiches.map((e) => [e.id, e.name]));
  const conduite = puissancesDuResume(marches?.history).find((x) => x.source === pact.power.source)?.conduct ?? null;
  const quete = serviceEnQuete({ puissance: pact.power.name, conduite, poids: debt.weight, intrigue, noms, ville: noms.get(intrigue.siteId) ?? "la ville", jour: scene.time.day });
  // Un pacte servi plus d'une fois redemande : le titre reste unique dans le wiki.
  const titre = pact.served > 0 ? `${quete.title} (${pact.served + 1})` : quete.title;
  const offre = await offrirQuete(supabase, { worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, sessionEventId: p.eventId, callerId: p.callerId, playerEntityId: p.entityId, offre: { kind: "annonce", quete: { ...quete, title: titre } }, sansSomme: true });
  if (!offre.ok) {
    console.warn(`Service du pacte non offert (${offre.raison})`);
    return rien;
  }
  await lierLIntrigue(supabase, { worldId: p.worldId, sessionId: p.sessionId, callerId: p.callerId, seed: debt.seed, questBlockId: offre.blockId });
  await ecrire(supabase, p, { ...qui, pact: { ...pact, debt: { ...debt, quest: offre.blockId } }, note: `Service réclamé par ${pact.power.name}.` });
  return { faits: [PACTE_FR.service(offre.title, offre.etapes)], offre: true };
}

// ——— Ce que l'écran montre ————————————————————————————————————————————————————

export interface PacteVu {
  lien: { nom: string; niveau: number };
  /** Le pacte en cours, ou le dernier, rompu ; `null` : aucun. */
  pacte: { puissance: string; genre: string; credit: number; rompu: "refused" | "gone" | null; dette: { poids: number; reclamee: boolean } | null; services: number } | null;
  max: number;
  enSolo: boolean;
  mene: boolean;
  /** Avec qui signer : ici en solo, dans le monde pour qui mène la table. */
  puissances: PuissanceEnVue[];
  sorts: { cle: string; nom: string; niveau: number; points: number; horsDePortee: boolean }[];
}

/** `null` : ces règles n'ont pas de pacte. Coût : la fiche, les sorts de la puissance ; sans pacte, la carte et la scène. */
export async function pacteVu(supabase: TypedClient, p: { entityId: string; campaignId: string | null; userId: string; locale: Locale }): Promise<PacteVu | null> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  const c = ctx?.competences?.pacte;
  if (!ctx || !c) return null;
  const actif = estActif(c.pacte);
  const enSolo = ctx.jourDeJeu !== undefined;
  const cles = actif ? pretsDe(ctx.competences!.catalogue, c.pacte!.power.kind) : [];
  const mene = await isWorldAdmin(supabase, { worldId: ctx.worldId, userId: p.userId });
  const [fiches, noms, puissances] = await Promise.all([
    cles.length > 0 ? resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, cles) : null,
    cles.length > 0 ? resolveRuleNames(supabase, ctx.rulesetId, p.locale, cles) : null,
    // À la table, le MJ seul voit les puissances du monde : un joueur les apprend en jeu (règle 5).
    !actif && (enSolo || mene) ? lireLaScene(supabase, ctx).then((scene) => puissancesIci(supabase, ctx.worldId, scene)) : [],
  ]);
  const sorts = cles.flatMap((cle) => {
    const sort = zSpellCastingBlockData.safeParse(fiches?.get(cle)?.blocksByType.get("spell_casting"));
    if (!sort.success) return [];
    const prix = prixDuPret(c.cle, c.niveau, sort.data.level);
    return [{ cle, nom: noms?.get(cle) ?? cle, niveau: sort.data.level, points: prix.points, horsDePortee: prix.effort.geste !== "libre" }];
  });
  return {
    lien: { nom: c.nom, niveau: c.niveau },
    pacte: c.pacte ? { puissance: c.pacte.power.name, genre: PUISSANCES[c.pacte.power.kind].nom, credit: c.pacte.points, rompu: c.pacte.ended ?? null, dette: c.pacte.debt && actif ? { poids: c.pacte.debt.weight, reclamee: c.pacte.debt.seed !== undefined } : null, services: c.pacte.served } : null,
    max: c.max,
    enSolo,
    mene,
    puissances: puissances.map(({ source, name, kind, genre, conduite }) => ({ source, name, kind, genre, conduite })),
    sorts: sorts.sort((a, b) => a.niveau - b.niveau || a.nom.localeCompare(b.nom, p.locale)),
  };
}

/** Une puissance que le MJ nomme lui-même, dans un monde sans histoire générée. */
export const puissanceDeLaTable = (name: string, kind: GenreDePuissance): PacteGarde["power"] => ({ kind, name, source: `${SOURCE_DE_LA_TABLE}${name}`.slice(0, 200) });
/** Celle que le MJ choisit dans la liste du monde ; `null` : elle n'y est pas. */
export async function puissanceDuMonde(supabase: TypedClient, worldId: string, source: string): Promise<PacteGarde["power"] | null> {
  const p = (await puissancesIci(supabase, worldId, null)).find((x) => x.source === source);
  return p ? { kind: p.kind, name: p.name, source: p.source } : null;
}

