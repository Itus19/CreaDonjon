import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { QuestColumnEntry, SceneView } from "@/lib/solo/types";
import { sceneDateLabel } from "@/src/core/calendar/sceneDateLabel";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import type { RecitPersonne } from "@/src/core/campaigns/recit";
import { genreDeLaFiche } from "@/src/core/plume/fait";
import { carnetDesJournees, journeesDe, lireLEvenement, rappelDOuverture, type EvenementVecu, type Journee, type OuLOnEnEst, type QuiEtComment } from "@/src/core/plume/recapitulatif";
import { rangDeGravite } from "@/src/core/reputation/natures";
import { totalValueCp } from "@/src/core/rules/currency";
import { formatCpFr } from "@/src/i18n/fr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listRencontresDepuis } from "@/src/server/repos/entityDiscoveries";
import { listPcDeeds } from "@/src/server/repos/pcDeeds";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { dernierEvenementDeLaPartie, listEvenementsVecus, type LigneVecue } from "@/src/server/repos/sessions";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-322 (`specs/plume-du-moteur.md` §10) — Le rappel d'ouverture et le carnet des
 * journées, composés par le moteur. Rien n'est stocké : tout se relit du journal,
 * des hauts faits et des rencontres de la personne qui appelle, sous sa RLS. Le
 * texte est pur (`src/core/plume/recapitulatif.ts`) ; ici, les lectures.
 */

/** Une heure sans jouer : on rouvre la partie. Un simple rechargement de la page n'est pas un retour. */
const ABSENCE_MS = 60 * 60 * 1000;
/** Les événements utiles d'une cinquantaine de tours. */
const LIGNES_DU_RAPPEL = 150;
/** Une page du carnet ; une très longue journée peut en demander plusieurs. */
const LIGNES_D_UNE_PAGE = 300;
const PAGES_PAR_LECTURE = 4;

function enCuivre(bourse: unknown): number | null {
  if (typeof bourse !== "object" || bourse === null) return null;
  const b = bourse as Record<string, unknown>;
  const pieces = (k: string) => (typeof b[k] === "number" ? b[k] : 0);
  return totalValueCp({ pp: pieces("pp"), gp: pieces("gp"), ep: pieces("ep"), sp: pieces("sp"), cp: pieces("cp") });
}

/** Sans les tours annulés : ils n'ont pas eu lieu. */
function vecus(lignes: readonly LigneVecue[]): EvenementVecu[] {
  const annules = new Set(lignes.flatMap((l) => (Array.isArray(l.annule) ? l.annule : [])));
  return lignes.filter((l) => !annules.has(l.id)).map((l) => lireLEvenement(l, enCuivre));
}

/** Trois lectures : les hauts faits, les rencontres depuis le premier événement lu, les noms des lieux et des victimes. */
async function lireLesJournees(supabase: TypedClient, p: { campaignId: string; userId: string; pcId: string }, evenements: readonly EvenementVecu[]): Promise<Journee[]> {
  const premier = evenements.reduce<string | null>((min, e) => (min === null || e.ecritLe < min ? e.ecritLe : min), null);
  if (premier === null) return [];
  const [actes, rencontres] = await Promise.all([listPcDeeds(supabase, { campaignId: p.campaignId, subjectEntityId: p.pcId }), listRencontresDepuis(supabase, { campaignId: p.campaignId, userId: p.userId, depuis: premier })]);
  const cites = new Set([...evenements.flatMap((e) => (e.debut ? [e.debut.lieuId] : [])), ...actes.flatMap((a) => a.victimEntityId ?? [])]);
  const noms = new Map((await listEntitiesByIds(supabase, [...cites])).map((e) => [e.id, e.name]));
  return journeesDe({
    pcId: p.pcId,
    evenements,
    actes: actes.map((a) => ({ ...a, gravite: rangDeGravite(a.gravity) })),
    rencontres: rencontres.filter((r) => r.id !== p.pcId),
    noms,
    dire: formatCpFr,
  });
}

/** La quête qui attendait : la dernière que le personnage a prise ou fait avancer, sinon la première de sa liste. */
function queteEnCours(evenements: readonly EvenementVecu[], quetes: readonly QuestColumnEntry[]): OuLOnEnEst["quete"] {
  const suivables = quetes.filter((x) => x.objectives.length > 0);
  const titres = [...evenements].sort((a, b) => b.seq - a.seq).flatMap((e) => e.faits.flatMap((f) => (f.sorte === "quete_acceptee" || f.sorte === "etape_accomplie" ? [f.moyen?.nom] : [])));
  const titre = titres.find((t) => suivables.some((x) => x.title === t));
  const quete = suivables.find((x) => x.title === titre) ?? suivables[0];
  return quete ? { titre: quete.title, etape: quete.objectives.find((o) => !o.done)?.text ?? null } : null;
}

/**
 * Le rappel, ou `null` si la partie vient d'être jouée, ou n'a jamais commencé.
 *
 * Coût (docs/QUOTAS.md) : à chaque ouverture, une ligne sans contenu. Après une
 * heure d'absence seulement, quatre lectures de plus : au plus 150 événements
 * réduits à quelques champs (20 à 60 Ko), les hauts faits, les rencontres, les noms.
 */
export async function lireLeRappel(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; pc: { id: string; nom: string; gender: unknown }; personne: RecitPersonne; graine: number; scene: SceneView; quetes: readonly QuestColumnEntry[]; maintenant?: number }
): Promise<string | null> {
  const dernier = await dernierEvenementDeLaPartie(supabase, p.campaignId);
  if (!dernier || (p.maintenant ?? Date.now()) - Date.parse(dernier.ecritLe) < ABSENCE_MS) return null;
  const evenements = vecus(await listEvenementsVecus(supabase, dernier.sessionId, { avant: null, limit: LIGNES_DU_RAPPEL }));
  if (!evenements.some((e) => e.debut)) return null;
  const journees = await lireLesJournees(supabase, { campaignId: p.campaignId, userId: p.userId, pcId: p.pc.id }, evenements);
  return rappelDOuverture({ graine: p.graine, personne: p.personne, nom: p.pc.nom, genre: genreDeLaFiche(p.pc.gender) }, journees, {
    moment: p.scene.time,
    lieu: p.scene.roomName ?? p.scene.locationName,
    avec: [...p.scene.present.filter((x) => x.entityId !== p.pc.id), ...p.scene.sketches].map((x) => x.name),
    enCombat: p.scene.inCombat,
    enRoute: p.scene.voyage?.destinationName ?? null,
    quete: queteEnCours(evenements, p.quetes),
  });
}

export interface PageDuCarnet {
  journees: { jour: number; date: string | null; texte: string }[];
  /** À redonner pour lire les journées d'avant ; `null` : c'est tout. */
  avant: number | null;
}

/**
 * Une page du carnet : les journées finies, la plus récente d'abord. Une journée
 * lue à moitié attend la page suivante.
 *
 * Coût (docs/QUOTAS.md) : à l'ouverture du volet, puis à chaque « plus ancien »,
 * jamais en sondage. La partie, le personnage, la scène, les réglages, le
 * calendrier, le journal allégé (300 événements, 40 à 120 Ko), les hauts faits,
 * les rencontres, les noms ; la fiche du personnage pour un récit à la troisième
 * personne.
 */
export async function lireLeCarnet(supabase: TypedClient, p: { campaignId: string; userId: string; avant: number | null }): Promise<PageDuCarnet | { refus: "introuvable" | "interdit" }> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return qui;
  const [scene, dernier, reglages, calendrier] = await Promise.all([
    getSceneState(supabase, p.campaignId),
    dernierEvenementDeLaPartie(supabase, p.campaignId),
    getCampaignTableSettingsRaw(supabase, p.campaignId),
    getCalendar(supabase, qui.worldId),
  ]);
  if (!scene || !dernier) return { journees: [], avant: null };

  const lignes: LigneVecue[] = [];
  let avant = p.avant;
  let resteAvant = true;
  for (let n = 0; n < PAGES_PAR_LECTURE && resteAvant; n++) {
    const page = await listEvenementsVecus(supabase, dernier.sessionId, { avant, limit: LIGNES_D_UNE_PAGE });
    lignes.push(...page);
    resteAvant = page.length === LIGNES_D_UNE_PAGE;
    avant = page.at(-1)?.seq ?? avant;
    // Une journée finie entière, au moins : sinon la page serait vide.
    if (new Set(vecus(lignes).flatMap((e) => (e.debut && e.debut.moment.day < scene.time.day ? [e.debut.moment.day] : []))).size > 1) break;
  }
  const evenements = vecus(lignes);
  const jours = [...new Set(evenements.flatMap((e) => (e.debut ? [e.debut.moment.day] : [])))].sort((a, b) => a - b);
  // La plus ancienne n'est peut-être pas entière : elle ouvre la page suivante.
  const coupee = resteAvant && jours.length > 1 ? jours[0]! : null;
  const suite = coupee !== null ? Math.min(...evenements.flatMap((e) => (e.debut && e.debut.moment.day > coupee ? [e.seq] : []))) : resteAvant ? avant : null;

  const { recit, world_seed: graine } = parseTableSettings(reglages);
  const [entite, blocs] = recit.personne === "il" ? await Promise.all([listEntitiesByIds(supabase, [qui.entityId]), listBlocksByTypeForEntities(supabase, [qui.entityId], "character")]) : [[], []];
  const q: QuiEtComment = { graine, personne: recit.personne, nom: entite[0]?.name ?? "Le personnage", genre: genreDeLaFiche((blocs[0]?.data as { gender?: unknown } | undefined)?.gender) };
  const journees = await lireLesJournees(supabase, { campaignId: p.campaignId, userId: p.userId, pcId: qui.entityId }, evenements);
  return {
    journees: carnetDesJournees(q, journees, scene.time.day)
      .filter((j) => coupee === null || j.jour > coupee)
      .map((j) => ({ ...j, date: sceneDateLabel(j.jour, calendrier) })),
    avant: suite,
  };
}
