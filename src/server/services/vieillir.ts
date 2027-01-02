import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { yearLength } from "@/src/core/calendar/sortKey";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { PV_PAR_VIGUEUR, type CompetenceDuJeu } from "@/src/core/rules/competences";
import { longeviteSousDons, pvParVigueur } from "@/src/core/rules/dons";
import type { PratiqueGardee } from "@/src/core/rules/pratique";
import { sceneCalendarDate } from "@/src/core/rules/scene";
import { ageDeLaVie, duCorps, facteurDeLAge, regler, vieDansLaPartie, vivreJusqua, type NiveauPerdu } from "@/src/core/rules/vieillir";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import { VIE_DE_REFERENCE } from "@/src/core/worldgen/longevite";
import { direLesAnnees } from "@/src/i18n/vieillirFr";
import { horsDuTemps } from "@/src/core/rules/horsDuTemps";
import { getOrInitializeRuntimeState, type CharacterActionContext } from "@/src/server/services/characterActions";
import { viesDesEspeces } from "@/src/server/services/longevites";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-28 (`specs/regles-sans-classes.md` §4) — les années d'une entité sans
 * classe. En solo, l'horloge de la scène les compte ; à la table, le MJ les
 * fait passer (jamais le calendrier du monde : une date corrigée ne doit user
 * personne). Le noyau tire et retire ; ici, lire et écrire.
 *
 * Coût (docs/QUOTAS.md) : rien avec un ruleset à classes. Sinon, par jour de
 * jeu passé, l'état et le calendrier relus ; une écriture par année vécue.
 */

const parEspece = new Map<string, EnMemoire<number>>();
/** Pour les tests : tout oublier. */
export const oublierLesVies = (): void => parEspece.clear();

/** La longévité de l'espèce dans ce monde, avant ses dons ; gardée cinq minutes : chaque heure apprise la demande. */
function vieDeLEspece(supabase: TypedClient, worldId: string, espece: string | undefined): Promise<number> {
  if (!espece) return Promise.resolve(VIE_DE_REFERENCE);
  return retenir(parEspece, supabase, `${worldId}:${espece}`, async () => Math.round(((await viesDesEspeces(supabase, worldId, [espece])).get(espece) ?? 1) * VIE_DE_REFERENCE));
}

/** Ce que son âge change à l'apprentissage de cette compétence ; 1 tant que ses années n'ont jamais été comptées. */
export async function facteurDuTemps(supabase: TypedClient, qui: Pick<CharacterActionContext, "worldId" | "speciesKey" | "competences" | "sansVieillesse">, pratique: PratiqueGardee | undefined, c: Pick<CompetenceDuJeu, "core" | "book_max"> | "langue"): Promise<number> {
  if (!pratique?.aged || !qui.competences || (c !== "langue" && !duCorps(c))) return 1;
  const vie = longeviteSousDons(await vieDeLEspece(supabase, qui.worldId, qui.speciesKey), qui.competences.dons);
  return facteurDeLAge(ageDeLaVie(pratique.aged.age, vie), { corps: c !== "langue", langue: c === "langue" }, !qui.sansVieillesse);
}

/** Les points de vie suivent la Vigueur perdue : on n'en garde jamais plus que le nouveau maximum. */
function pvApres(ctx: CharacterActionContext, etat: RuntimeState, pertes: readonly NiveauPerdu[]): { hp?: { current: number } } {
  const { catalogue, dons } = ctx.competences!;
  const vigueur = catalogue.find((c) => c.core === "vigor")?.key;
  const perdus = pertes.filter((p) => p.key === vigueur).length;
  const parNiveau = PV_PAR_VIGUEUR + pvParVigueur(dons).reduce((s, d) => s + d.value, 0);
  const max = Math.max(1, ctx.sheet.hitPoints.max - perdus * parNiveau);
  return perdus > 0 && etat.hp.current > max ? { hp: { current: max } } : {};
}

/** Un jour a passé en solo : les années pleines se règlent. Rend ce que le récit doit en dire. */
export async function vieillirAuFilDesJours(supabase: TypedClient, ctx: CharacterActionContext, jour: number): Promise<string[]> {
  if (!ctx.competences || !ctx.campaignId) return [];
  const [{ state }, calendrier] = await Promise.all([getOrInitializeRuntimeState(supabase, ctx, { persist: true }), getCalendar(supabase, ctx.worldId)]);
  if (state.death_saves.fail >= 3) return [];
  const avant = state.practice ?? { hours: {} };
  const joursParAn = joursDUnAn(calendrier);
  // Le jour ordinaire s'arrête ici, sans autre lecture.
  if (avant.aged && jour >= avant.aged.day && jour - avant.aged.day < joursParAn) return [];
  const [vie, graine] = await Promise.all([vieDeLEspece(supabase, ctx.worldId, ctx.speciesKey), readGameSeed(supabase, ctx.campaignId)]);
  const { catalogue, dons } = ctx.competences;
  const r = regler(avant, { id: ctx.entityId, graine, vie: vieDansLaPartie(vie, !ctx.sansVieillesse), dons, catalogue }, { ageConnu: ageFromCharacter(ctx.characterData, sceneCalendarDate(jour, calendrier)), jour, joursParAn, suspendu: state.conditions.includes("petrified") || horsDuTemps(state.conditions) });
  if (!r) return [];
  const dit = direLesAnnees({ ans: (r.pratique.aged?.age ?? 0) - (avant.aged?.age ?? 0), pertes: r.pertes, mort: r.mort });
  await applyRuntimeStateChange(supabase, {
    entityId: ctx.entityId,
    campaignId: ctx.campaignId,
    patch: { practice: r.pratique, ...(r.mort !== null ? { hp: { current: 0 }, death_saves: { success: 0, fail: 3 } } : pvApres(ctx, state, r.pertes)) },
    note: dit ?? "",
    actor: "system",
  });
  return dit ? [dit] : [];
}

/** Une année du calendrier du monde ; 365 jours pour un calendrier sans mois. */
export const joursDUnAn = (calendrier: CalendarConfig): number => yearLength(calendrier) || 365;

/** Le MJ fait passer des années à la table. Le jour compté reste le sien : aucune horloge n'y avance. La mort se dit, le MJ la décide. */
export async function anneesAccordees(supabase: TypedClient, ctx: CharacterActionContext, etat: RuntimeState, ans: number, /** Faux : ces années passent sans user. Un sort qui dessèche use toujours. */ vieillesse = true): Promise<{ patch: { practice: PratiqueGardee; hp?: { current: number } }; dit: string; /** L'âge où la vieillesse l'emporte. */ mort?: number } | null> {
  const [calendrier, vie, graine] = await Promise.all([
    getCalendar(supabase, ctx.worldId),
    vieDeLEspece(supabase, ctx.worldId, ctx.speciesKey),
    ctx.campaignId ? readGameSeed(supabase, ctx.campaignId) : Promise.resolve(0),
  ]);
  const avant = etat.practice ?? { hours: {} };
  const age = avant.aged?.age ?? ageFromCharacter(ctx.characterData, calendrier.currentDate);
  if (age === null) return null;
  const { catalogue, dons } = ctx.competences!;
  const aged = avant.aged ?? { age: Math.floor(age), day: 0 };
  const r = vivreJusqua({ ...avant, aged }, { id: ctx.entityId, graine, vie: vieDansLaPartie(vie, vieillesse), dons, catalogue }, aged.age, aged.age + ans);
  const dit = direLesAnnees({ ans, pertes: r.pertes, mort: r.mort }) ?? "";
  return { patch: { practice: { ...r.pratique, aged: { ...(r.pratique.aged ?? aged), age: aged.age + ans } }, ...pvApres(ctx, etat, r.pertes) }, dit, ...(r.mort !== null ? { mort: r.mort } : {}) };
}
