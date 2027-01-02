import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { ACTE_DE_LA_PRATIQUE, ACTE_DU_HAUT_FAIT, ACTES_DECLARES, ACTES_DE_FOI, avisDeLaFoi, CLES_D_ACTES, doctrineGardee, domainesDe, foiEcriteALaMain, foiSuivie, gesteDeFoi, PART_GARDEE_EN_SE_CONVERTISSANT, prieresDe, prixDeLaPriere, reserveDeFaveur, unDieuRepond, type ActeDeFoi, type AvisDeLaFoi, type FoiEnJeu, type FoiLue, type GesteDeFoi, type SuiteDUnGeste } from "@/src/core/rules/foi";
import { accorder, apprisAvantLeJeu, noterLesHeures, type PratiqueGardee } from "@/src/core/rules/pratique";
import { gestesDeFoiDansLaPhrase } from "@/src/core/psyche/gestesDeFoi";
import type { DeedKind } from "@/src/core/reputation/natures";
import type { FoiGardee } from "@/src/core/schemas/foi";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { Pratique } from "@/src/core/worldgen/coutumes";
import { direLaDoctrine, domainesNommes, type DoctrineDite } from "@/src/i18n/doctrineFr";
import { doctrineDe } from "@/src/core/worldgen/doctrine";
import { FOI_FR } from "@/src/i18n/foiFr";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getOrInitializeRuntimeState, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { lireLaFoiDeLaPage, listerLesFoisEtLeurDoctrine } from "@/src/server/services/foiDuPersonnage";
import { foiDuLieuDeCulte, surPlace } from "@/src/server/services/lieuxDeMagie";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { apprentissageDe, jourDePratique } from "@/src/server/services/pratique";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-34 (`specs/regles-sans-classes.md` §7.7) — la foi en jeu : rendre un rite,
 * et ce que la foi d'une entité pense de ce qu'elle vient de faire. La foi se
 * lit sur sa page et commence au premier rite ; la doctrine voyage ensuite avec
 * la Faveur, dans l'état de jeu, et se relit à chaque rite.
 *
 * Coût (docs/QUOTAS.md) : juger un acte, l'état de jeu lu, et écrit si l'acte
 * compte. Un rite : la page, les fois du monde, l'état, et le lieu en solo.
 * Rien pour qui ne suit aucune foi en jeu.
 */

/** Ce que les heures gagnées laissent à la Ferveur. Elles ne prennent rien aux huit heures d'apprentissage du jour. */
async function gagnerDeLaFerveur(supabase: TypedClient, ctx: CharacterActionContext, pratique: PratiqueGardee | undefined, cle: string, heures: number, jour: string): Promise<PratiqueGardee | undefined> {
  const competence = ctx.competences?.catalogue.find((c) => c.key === cle);
  if (heures <= 0 || !competence) return pratique;
  const dons = await apprentissageDe(supabase, ctx, pratique, cle);
  const debut = pratique ?? { hours: {} };
  return noterLesHeures(debut, apprisAvantLeJeu(debut, competence, heures, dons ?? {}), { key: cle, from: "stake", day: jour });
}

const ecrire = (supabase: TypedClient, ctx: CharacterActionContext, p: { faith: FoiGardee; practice: PratiqueGardee | undefined; note: string; userId: string }) =>
  applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: ctx.campaignId, patch: { faith: p.faith, ...(p.practice ? { practice: p.practice } : {}) }, note: p.note, actor: "player", actorUserId: p.userId });

/** Le barème et le répondant d'une foi gardée, pour cette personne, à cette journée. */
const regles = (f: FoiEnJeu, foi: FoiGardee, jour: string) => ({ avis: avisDeLaFoi(doctrineGardee(foi)), jour, niveau: f.niveau, repond: unDieuRepond(domainesDe(foi), f.dieux), dons: f.dons });

/** Ce que sa foi pense de ces actes ; rien pour qui n'en suit pas. Ce qui compte s'écrit, et se dit. */
export async function jugerParSaFoi(supabase: TypedClient, ctx: CharacterActionContext, actes: readonly ActeDeFoi[], userId: string): Promise<string[]> {
  const f = ctx.competences?.foi;
  if (!f?.foi || actes.length === 0) return [];
  const [{ state }, jour] = await Promise.all([getOrInitializeRuntimeState(supabase, ctx, { persist: true }), jourDePratique(supabase, ctx)]);
  if (!state.faith) return [];
  const bareme = regles(f, state.faith, jour);
  let foi = state.faith;
  let practice = state.practice;
  const faits: string[] = [];
  for (const acte of actes) {
    const s = gesteDeFoi(foi, { geste: "acte", acte }, bareme);
    if (s.issue === "indifferent" || s.issue === "deja_fait") continue;
    foi = s.foi;
    practice = await gagnerDeLaFerveur(supabase, ctx, practice, f.cle, s.heures, jour);
    const dit = FOI_FR.acte(ctx.entityName, foi.of, acte, s);
    if (dit) faits.push(dit);
  }
  if (foi !== state.faith) await ecrire(supabase, ctx, { faith: foi, practice, note: faits.join(" "), userId });
  return faits;
}

const memeTexte = (a: string, b: string): boolean => normalizeForMatching(a).trim() === normalizeForMatching(b).trim();

/** La foi de sa page et sa doctrine ; une foi que le monde ne connaît pas suit les domaines qu'elle nomme. `null` : aucune. */
export async function foiDeLaPage(supabase: TypedClient, ctx: Pick<CharacterActionContext, "entityId" | "worldId">): Promise<({ nom: string } & FoiLue) | null> {
  const nom = (await lireLaFoiDeLaPage(supabase, ctx.entityId)).slice(0, 300);
  if (!nom) return null;
  // Qui suit une foi cachée la connaît : sa page la nomme déjà.
  const connue = (await listerLesFoisEtLeurDoctrine(supabase, ctx.worldId, { cachees: true })).find((x) => memeTexte(x.nom, nom) || memeTexte(x.nom.replace(/\s*\(.*\)$/, ""), nom));
  return connue?.doctrine ? { nom, faits: connue.doctrine, ways: connue.ways ?? [] } : { nom, ...foiEcriteALaMain(nom, domainesNommes(nom)) };
}

/** L'année où compte un pèlerinage, d'après la journée. */
function anneeDe(jour: string): number {
  const [sorte, reste = ""] = jour.split(":");
  const n = Number.parseInt(reste, 10);
  return Number.isFinite(n) ? (sorte === "scene" ? Math.floor(n / 365) : n) : 0;
}

/** Où le rite se rend. À la table, le MJ le dit ; en solo, la scène le sait. */
export type LieuDuRite = { ou: "ailleurs" } | { ou: "temple" } | { ou: "terre_sacree"; lieu: string };

async function lieuDuRite(supabase: TypedClient, ctx: CharacterActionContext, foi: string): Promise<LieuDuRite> {
  const scene = ctx.jourDeJeu !== undefined && ctx.campaignId ? await getSceneState(supabase, ctx.campaignId) : null;
  if (!scene) return { ou: "ailleurs" };
  const [ici, duLieu] = await Promise.all([surPlace(supabase, ctx, { campaignId: ctx.campaignId, scene }), foiDuLieuDeCulte(supabase, scene.locationId)]);
  if (ici.competences?.magie?.lieu?.terre === "sacred") return { ou: "terre_sacree", lieu: (scene.locationId ?? "ici").slice(0, 200) };
  return { ou: duLieu && memeTexte(duLieu, foi) ? "temple" : "ailleurs" };
}

export type RefusDeRite = "sans_regles" | "sans_foi" | "deja_fait";

/** Le rite du jour : il ouvre sa foi en jeu, en relit la doctrine, et vaut pèlerinage en terre sacrée. */
export async function rendreUnRite(supabase: TypedClient, ctx: CharacterActionContext, p: { userId: string; lieu?: LieuDuRite }): Promise<{ ok: true; faits: string[] } | { ok: false; refus: RefusDeRite }> {
  const f = ctx.competences?.foi;
  if (!f) return { ok: false, refus: "sans_regles" };
  const lue = await foiDeLaPage(supabase, ctx);
  if (!lue) return { ok: false, refus: "sans_foi" };
  const [{ state }, jour, lieu] = await Promise.all([getOrInitializeRuntimeState(supabase, ctx, { persist: true }), jourDePratique(supabase, ctx), p.lieu ?? lieuDuRite(supabase, ctx, lue.nom)]);
  const { foi, convertie } = foiSuivie(state.faith, lue);
  let practice = state.practice;
  const avant = practice?.hours[f.cle] ?? 0;
  if (convertie && practice && avant > 0) practice = accorder(practice, { key: f.cle, hours: -avant * (1 - PART_GARDEE_EN_SE_CONVERTISSANT) });
  const bareme = { ...regles(f, foi, jour), ...(convertie ? { niveau: Math.floor(f.niveau / 2) } : {}) };
  const rite = (g: GesteDeFoi): SuiteDUnGeste => gesteDeFoi(foi, g, bareme);
  const pelerinage = lieu.ou === "terre_sacree" ? rite({ geste: "pelerinage", lieu: lieu.lieu, annee: anneeDe(jour) }) : null;
  const s = pelerinage?.issue === "gagne" ? pelerinage : rite({ geste: "rite", ...(lieu.ou === "ailleurs" ? {} : { auTemple: true }) });
  if (s.issue === "deja_fait" && !convertie) return { ok: false, refus: "deja_fait" };
  practice = await gagnerDeLaFerveur(supabase, ctx, practice, f.cle, s.heures, jour);
  const faits = [...(convertie ? [FOI_FR.conversion(ctx.entityName, foi.of)] : []), ...(s.issue === "gagne" ? [s === pelerinage ? FOI_FR.pelerinage(ctx.entityName, foi.of, s) : FOI_FR.rite(ctx.entityName, foi.of, s, lieu.ou === "ailleurs" ? "ailleurs" : "temple")] : [])];
  await ecrire(supabase, ctx, { faith: s.foi, practice, note: faits.join(" "), userId: p.userId });
  return { ok: true, faits };
}

/** Le tour de solo : le rite et les actes que la phrase déclare, puis ceux que le moteur a constatés. */
export async function vivreSaFoi(supabase: TypedClient, ctx: CharacterActionContext, p: { texte: string; hautsFaits: readonly DeedKind[]; pratiques: ReadonlySet<Pratique>; userId: string }): Promise<string[]> {
  if (!ctx.competences?.foi) return [];
  const dits = gestesDeFoiDansLaPhrase(p.texte);
  const faits: string[] = [];
  let aJour = ctx;
  if (dits.includes("rite")) {
    const rite = await rendreUnRite(supabase, ctx, { userId: p.userId });
    if (rite.ok) {
      faits.push(...rite.faits);
      // Le premier rite ouvre la foi : les actes du même tour comptent déjà.
      const foi = (await getOrInitializeRuntimeState(supabase, ctx, { persist: true })).state.faith;
      if (foi) aJour = { ...ctx, competences: { ...ctx.competences, foi: { ...ctx.competences.foi, foi } } };
    } else if (rite.refus === "deja_fait") faits.push(FOI_FR.deja_fait);
    else if (rite.refus === "sans_foi") faits.push(FOI_FR.prie_sans_foi(ctx.entityName));
  }
  const actes = [
    ...dits.filter((g) => g !== "rite"),
    ...p.hautsFaits.flatMap((k) => ACTE_DU_HAUT_FAIT[k] ?? []),
    ...[...p.pratiques].flatMap((k) => ACTE_DE_LA_PRATIQUE[k] ?? []),
  ];
  return [...faits, ...(await jugerParSaFoi(supabase, aJour, actes.filter((a, i) => ACTES_DE_FOI[a] && (actes.indexOf(a) === i || a === "murder" || a === "betray" || a === "profane")), p.userId))];
}

/** Le MJ accorde ou retire de la Faveur, dans la réserve. */
export async function accorderDeLaFaveur(supabase: TypedClient, ctx: CharacterActionContext, p: { points: number; userId: string }): Promise<{ ok: true; points: number } | { ok: false; refus: "sans_regles" | "sans_foi" }> {
  const f = ctx.competences?.foi;
  if (!f) return { ok: false, refus: "sans_regles" };
  const { state } = await getOrInitializeRuntimeState(supabase, ctx, { persist: true });
  if (!state.faith) return { ok: false, refus: "sans_foi" };
  const points = Math.max(0, Math.min(reserveDeFaveur(f.niveau), state.faith.points + p.points));
  await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: ctx.campaignId, patch: { faith: { ...state.faith, points } }, note: `Faveur accordée par le MJ : ${p.points > 0 ? "+" : ""}${p.points}`, actor: "gm", actorUserId: p.userId });
  return { ok: true, points };
}

// ——— Ce que l'écran montre ————————————————————————————————————————————————————

export interface FoiVue {
  competence: { nom: string; niveau: number };
  /** La foi en jeu, ou celle que dit la page tant qu'aucun rite n'est rendu ; `null` : la page n'en dit aucune. */
  foi: { nom: string; doctrine: DoctrineDite } | null;
  /** Un premier rite l'a ouverte. */
  commencee: boolean;
  faveur: number;
  max: number;
  dieux: FoiEnJeu["dieux"];
  repond: boolean;
  honni: boolean;
  riteRendu: boolean;
  /** En solo, la scène dit où l'on est et la phrase déclare les actes ; à la table, le MJ les note. */
  enSolo: boolean;
  mene: boolean;
  actes: { acte: ActeDeFoi; avis: AvisDeLaFoi; declare: boolean; faitAujourdhui: boolean }[];
  prieres: { cle: string; nom: string; niveau: number; points: number; horsDePortee: boolean }[];
}

/** `null` : les fois n'ont pas d'effet dans cette partie. Coût : la fiche, l'état, les sorts de ses dieux ; la page et les fois du monde tant qu'aucun rite n'est rendu. */
export async function foiVue(supabase: TypedClient, p: { entityId: string; campaignId: string | null; userId: string; locale: Locale }): Promise<FoiVue | null> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  const f = ctx?.competences?.foi;
  if (!ctx || !f) return null;
  const lue = f.foi ? { nom: f.foi.of, ...doctrineGardee(f.foi) } : await foiDeLaPage(supabase, ctx);
  const domaines = lue ? domainesDe(foiSuivie(undefined, lue).foi) : [];
  const repond = unDieuRepond(domaines, f.dieux) && !f.dons.honni;
  const cles = repond && ctx.competences?.magie ? prieresDe(ctx.competences.catalogue, domaines) : [];
  const [jour, mene, fiches, noms] = await Promise.all([
    jourDePratique(supabase, ctx),
    isWorldAdmin(supabase, { worldId: ctx.worldId, userId: p.userId }),
    cles.length > 0 ? resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, cles) : null,
    cles.length > 0 ? resolveRuleNames(supabase, ctx.rulesetId, p.locale, cles) : null,
  ]);
  const avis = lue ? avisDeLaFoi(lue) : null;
  const prieres = cles.flatMap((cle) => {
    const sort = zSpellCastingBlockData.safeParse(fiches?.get(cle)?.blocksByType.get("spell_casting"));
    if (!sort.success) return [];
    const prix = prixDeLaPriere(f.cle, f.niveau, sort.data.level);
    return [{ cle, nom: noms?.get(cle) ?? cle, niveau: sort.data.level, points: prix.points, horsDePortee: prix.effort.geste !== "libre" }];
  });
  return {
    competence: { nom: f.nom, niveau: f.niveau },
    foi: lue ? { nom: lue.nom, doctrine: direLaDoctrine(doctrineDe(lue.faits, lue.ways)) } : null,
    commencee: f.foi !== null,
    faveur: f.foi?.points ?? 0,
    max: f.max,
    dieux: f.dieux,
    repond,
    honni: f.dons.honni === true,
    enSolo: ctx.jourDeJeu !== undefined,
    mene,
    riteRendu: f.foi?.acts.rite === jour,
    actes: avis ? CLES_D_ACTES.filter((a) => avis[a].avis !== "indifferent").map((acte) => ({ acte, avis: avis[acte], declare: ACTES_DECLARES.includes(acte), faitAujourdhui: f.foi?.acts[acte] === jour })) : [],
    prieres: prieres.sort((a, b) => a.niveau - b.niveau || a.nom.localeCompare(b.nom, p.locale)),
  };
}
