import "server-only";
import type { PlayStyle } from "@/src/core/remote/feed";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { nextSlugCandidate, slugify } from "@/src/core/slug/slug";
import { zCalendarConfig, type CalendarConfigInput } from "@/src/core/schemas/calendar";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import {
  deleteWorldRow,
  getWorldById,
  getWorldCalendar,
  getWorldOwnerId,
  insertWorld,
  listWorldAdminUserIds,
  listWorldCardsForCurrentUser,
  listWorldsForCurrentUser,
  ownerHasSlug,
  setWorldCalendar,
  setWorldEntityKindOrder,
  setWorldWikiWelcomeMessage,
  updateWorldName,
  type WorldCard,
  type WorldSummary,
} from "@/src/server/repos/worlds";
import { createCampaign, type CampaignSummary } from "@/src/server/services/campaigns";
import { listWorldPlayerCharacters } from "@/src/server/services/worldPlayerCharacters";
import { getDisplayNamesForUsers } from "@/src/server/repos/activityJournal";
import { listNextSessionsForCampaigns } from "@/src/server/repos/scheduling";
import type { ReglagesDeNaissance } from "@/src/core/rules/reglagesDeNaissance";
import type { SourcesChoisies } from "@/src/core/rules/profil";
import { copyRulesetForWorld, deleteRuleset, getRulesetById } from "@/src/server/repos/rules";
import { drawGameSeed } from "@/src/core/worldgen/gameSeed";

type TypedClient = SupabaseClient<Database>;

const MAX_SLUG_ATTEMPTS = 50;

export async function listWorlds(supabase: TypedClient): Promise<WorldSummary[]> {
  return listWorldsForCurrentUser(supabase);
}

/**
 * `players` par carte (retour utilisateur, V2-G1 suite ; "jouée par ..."
 * ajoute plus tard) : une ligne par PJ avec espece et classe(s)/niveau,
 * jamais un simple nom — reutilise `listWorldPlayerCharacters` (deja la
 * source de la page d'accueil d'un monde), aucune seconde resolution de
 * regles ecrite ici. `gmNames` (retour utilisateur : "marquer les MJ qui
 * sont sur la campagne/monde") vient de `listWorldAdminUserIds`. Les deux
 * necessitent un nom de compte : une SEULE requete groupee
 * (`getDisplayNamesForUsers`) pour tous les id de tous les mondes, jamais
 * une par PJ/MJ. Un appel par monde pour le reste (N+1 assume, meme
 * convention que `listMyGmCampaignsWithMembers` — un compte gere en
 * pratique quelques mondes, pas des milliers).
 */
export async function listWorldCards(supabase: TypedClient, locale: Locale, userId: string): Promise<WorldCard[]> {
  const cards = await listWorldCardsForCurrentUser(supabase, userId);
  // V3.1-62, étape 3 (C3) : les PJ et les MJ d'une carte, et les prochaines
  // séances de toutes les cartes, ne s'attendent pas les uns les autres.
  const campaignIds = cards.map((card) => card.campaignId).filter((id): id is string => id !== null);
  const [perCard, nextSessions] = await Promise.all([
    Promise.all(
      cards.map(async (card) => {
        const [characters, adminIds] = await Promise.all([
          listWorldPlayerCharacters(supabase, card.id, locale),
          listWorldAdminUserIds(supabase, { worldId: card.id, ownerId: card.ownerId }),
        ]);
        return { card, characters, adminIds };
      })
    ),
    listNextSessionsForCampaigns(supabase, campaignIds, new Date()),
  ]);

  const allUserIds = perCard.flatMap(({ characters, adminIds }) => [
    ...characters.map((c) => c.claimedByUserId).filter((id): id is string => id !== null),
    ...adminIds,
  ]);
  const namesByAccount = await getDisplayNamesForUsers(supabase, allUserIds);
  const nameFor = (id: string) => namesByAccount.get(id) || "Compte sans nom";

  return perCard.map(({ card, characters, adminIds }) => ({
    ...card,
    players: characters.map((c) => ({
      entityId: c.entityId,
      entitySlug: c.entitySlug,
      name: c.entityName,
      speciesLabel: c.speciesLabel,
      classesLabel: c.classesLabel,
      claimedByDisplayName: c.claimedByUserId ? nameFor(c.claimedByUserId) : null,
    })),
    gmNames: adminIds.map(nameFor),
    nextSession: (() => {
      const session = card.campaignId ? nextSessions.get(card.campaignId) : undefined;
      return session ? { startsAt: `${session.scheduled_date}T${session.starts_at}`, durationMinutes: session.duration_minutes } : null;
    })(),
  }));
}

export async function getWorld(supabase: TypedClient, id: string): Promise<WorldSummary | null> {
  return getWorldById(supabase, id);
}

// `getWorldBySlug` vit dans `worldLookup.ts` (V3.1-120) : `rules.ts` en a
// besoin, et ce fichier tire `rules.ts` par `worldPlayerCharacters.ts`.
// Reexporte ici : meme fonction, donc meme memoisation `React.cache()`.
export { getWorldBySlug } from "@/src/server/services/worldLookup";

/** Panneau de publication (V2-G2, extension) : `message` vide efface la personnalisation. */
export async function updateWikiWelcomeMessage(
  supabase: TypedClient,
  worldId: string,
  message: string
): Promise<{ updated: boolean }> {
  return setWorldWikiWelcomeMessage(supabase, worldId, message === "" ? null : message);
}

/** Ordre des categories de la sidebar (V2-G9, glisser-depose) : remplace le tableau entier. */
export async function updateEntityKindOrder(
  supabase: TypedClient,
  worldId: string,
  order: string[]
): Promise<{ updated: boolean }> {
  return setWorldEntityKindOrder(supabase, worldId, order);
}

/**
 * Calendrier d'un monde (V2-H2, specs/wiki-blocs.md §3) : `{}` (jamais
 * regle) ou une valeur corrompue (journalisee) retombent sur
 * `DEFAULT_CALENDAR` plutot que de faire echouer la fiche qui en depend —
 * la validation stricte n'intervient qu'a l'ECRITURE (`updateCalendar`).
 */
export async function getCalendar(supabase: TypedClient, worldId: string): Promise<CalendarConfigInput> {
  const raw = await getWorldCalendar(supabase, worldId);
  const parsed = zCalendarConfig.safeParse(raw);
  if (parsed.success) return parsed.data;
  // Jamais regle (`null` ou `{}`) : le defaut est normal. Autre chose = valeur
  // abimee en base : on retombe sur le defaut MAIS on le dit (pas de catch muet).
  const jamaisRegle = raw === null || (typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0);
  if (!jamaisRegle) console.error("Calendrier du monde mal forme, repli sur le calendrier par defaut", worldId, parsed.error.issues);
  return DEFAULT_CALENDAR;
}

/** Remplace le calendrier entier (deja valide par l'appelant via `zCalendarConfig`, meme profil que `updateEntityKindOrder`). */
export async function updateCalendar(
  supabase: TypedClient,
  worldId: string,
  calendar: CalendarConfigInput
): Promise<{ updated: boolean }> {
  return setWorldCalendar(supabase, worldId, calendar);
}

/**
 * Renommage (V2, retour utilisateur, ecran d'accueil) : verification
 * explicite du proprietaire, meme si RLS (`worlds_write`) la refuserait de
 * toute facon — meme convention que la route de duplication
 * (`/api/worlds/[worldSlug]/duplicate`), qui distingue deja "monde
 * introuvable" de "pas le proprietaire" plutot que de laisser la base
 * echouer silencieusement.
 */
export async function renameWorld(
  supabase: TypedClient,
  params: { worldId: string; userId: string; name: string }
): Promise<{ updated: boolean; error?: "not_found" | "forbidden" }> {
  const ownerId = await getWorldOwnerId(supabase, params.worldId);
  if (ownerId === null) return { updated: false, error: "not_found" };
  if (ownerId !== params.userId) return { updated: false, error: "forbidden" };
  return updateWorldName(supabase, params.worldId, params.name);
}

/**
 * Suppression definitive (V2, retour utilisateur, ecran d'accueil) : la
 * confirmation doit egaler le nom EXACT du monde (pas un mot fixe) — verifie
 * ici, cote serveur, jamais seulement dans le formulaire. Meme verification
 * de proprietaire explicite que `renameWorld` ci-dessus.
 */
export async function deleteWorldWithConfirmation(
  supabase: TypedClient,
  params: { worldId: string; userId: string; confirmation: string }
): Promise<{ deleted: boolean; error?: "not_found" | "forbidden" | "mismatch" }> {
  const world = await getWorldById(supabase, params.worldId);
  if (!world) return { deleted: false, error: "not_found" };
  const ownerId = await getWorldOwnerId(supabase, params.worldId);
  if (ownerId !== params.userId) return { deleted: false, error: "forbidden" };
  if (params.confirmation !== world.name) return { deleted: false, error: "mismatch" };
  return deleteWorldRow(supabase, params.worldId);
}

/** Derive un slug unique (parmi les mondes du meme proprietaire) a partir du nom, en suffixant -2, -3... en cas de collision. */
export async function generateUniqueSlug(
  supabase: TypedClient,
  ownerId: string,
  name: string
): Promise<string> {
  const base = slugify(name);
  const baseSlug = base === "" ? "monde" : base;

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const candidate = attempt === 0 ? baseSlug : nextSlugCandidate(baseSlug, attempt);
    if (!(await ownerHasSlug(supabase, ownerId, candidate))) {
      return candidate;
    }
  }
  throw new Error("Impossible de générer un slug unique.");
}

export async function createWorld(
  supabase: TypedClient,
  params: { ownerId: string; name: string; calendar?: CalendarConfigInput; defaultRulesetId?: string }
): Promise<WorldSummary> {
  const slug = await generateUniqueSlug(supabase, params.ownerId, params.name);
  return insertWorld(supabase, { ...params, calendar: params.calendar as Json | undefined, slug });
}

/**
 * AG-18 (ADR 0106) — le ruleset d'un monde qui naît. Une base officielle se
 * partage telle quelle ; un ruleset de la personne devient une copie propre à
 * ce monde (« Ma variante · Faerûn »), qui retient sa source pour proposer
 * ensuite ses mises à jour. La copie se fait avant le monde : si elle échoue,
 * aucun monde n'est créé avec un ruleset qu'on n'a pas choisi.
 */
export async function rulesetPourNouveauMonde(supabase: TypedClient, rulesetId: string, worldName: string): Promise<{ id: string; copie: boolean }> {
  const ruleset = await getRulesetById(supabase, rulesetId);
  if (!ruleset) throw new Error("Ruleset introuvable.");
  if (ruleset.is_official_base) return { id: ruleset.id, copie: false };
  // La fonction SQL refuse le ruleset d'un autre compte, même lisible parce qu'on joue dans son monde.
  return { id: await copyRulesetForWorld(supabase, ruleset.id, `${ruleset.name} · ${worldName}`), copie: true };
}

/**
 * V4-421 — une naissance de monde qui échoue en chemin ne laisse rien
 * derrière elle : le monde entamé et la copie de règles faite pour lui sont
 * retirés, puis l'erreur d'origine remonte à l'écran. Sans cela, réessayer
 * ferait un deuxième monde à côté d'un monde à moitié écrit.
 */
export async function defaireLaNaissance(supabase: TypedClient, cree: { worldId?: string; copieDeRegles?: string }): Promise<void> {
  try {
    if (cree.worldId) await deleteWorldRow(supabase, cree.worldId);
    if (cree.copieDeRegles) await deleteRuleset(supabase, cree.copieDeRegles);
  } catch (error) {
    console.error("Monde entamé non retiré", cree, error);
  }
}

/**
 * Un monde = une campagne (decision produit, prepa V2-G1 export/import) :
 * la creation d'un monde cree toujours, dans la foulee, sa campagne unique
 * (contrainte d'unicite en base, migration 20260826100001) — jamais un
 * monde orphelin qu'il faudrait completer plus tard via un second
 * formulaire. Ecritures sequentielles (comme `createCampaign` elle-meme,
 * qui enchaine deja faction puis campagne puis membre sans transaction
 * explicite) : le risque d'echec partiel est le meme qu'ailleurs dans ce
 * depot, pas aggrave par cet ajout.
 */
export async function createWorldWithCampaign(
  supabase: TypedClient,
  params: { ownerId: string; name: string; rulesetId: string; mode: "campaign" | "solo"; playStyle?: PlayStyle; worldSeed?: number; calendar?: CalendarConfigInput; reglages?: CampaignTableSettingsPatch; sources?: SourcesChoisies; birth?: ReglagesDeNaissance }
): Promise<{ world: WorldSummary; campaign: CampaignSummary }> {
  const regles = await rulesetPourNouveauMonde(supabase, params.rulesetId, params.name);
  let world: WorldSummary | undefined;
  try {
    world = await createWorld(supabase, { ownerId: params.ownerId, name: params.name, defaultRulesetId: regles.id, ...(params.calendar ? { calendar: params.calendar } : {}) });
    const campaign = await createCampaign(supabase, {
      worldId: world.id,
      createdBy: params.ownerId,
      name: params.name,
      rulesetId: regles.id,
      mode: params.mode,
      playStyle: params.playStyle,
      // V3.2-90 : une partie solo a sa graine, saisie ou tirée ici au hasard.
      ...(params.mode === "solo" ? { worldSeed: params.worldSeed ?? drawGameSeed() } : {}),
      ...(params.reglages ? { reglages: params.reglages } : {}),
      ...(params.sources ? { sources: params.sources } : {}),
      ...(params.birth ? { birth: params.birth } : {}),
    });
    // Un monde tout juste cree ne peut jamais avoir de campagne existante —
    // si cette branche est atteinte, c'est un bug ailleurs (cle generee deux
    // fois ?), jamais un cas a avaler silencieusement.
    if (campaign === "world_already_has_campaign") {
      throw new Error("Le monde vient d'être créé mais possède déjà une campagne : incohérence interne.");
    }
    return { world, campaign };
  } catch (error) {
    await defaireLaNaissance(supabase, { ...(world ? { worldId: world.id } : {}), ...(regles.copie ? { copieDeRegles: regles.id } : {}) });
    throw error;
  }
}
