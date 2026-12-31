import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { blockLabel } from "@/src/core/ai/npcPortrait";
import { contientParole, npcAddressedBy, npcNomme } from "@/src/core/ai/npcAddressed";
import { ecouteDe, gesteSansMots, peutLuiParler, saisitLesNuances, saisitSesParoles } from "@/src/core/rules/barriereDeLaLangue";
import { notablesOfCity } from "@/src/core/intrigues/notables";
import { absentNomme, demandeOu, demandeUnRendezVous, legendesDeLHistoire, raconterLaLegende, temoigner, tirerLaParole, type LegendeDeLaVille, type PresentQuiParle, type VieDeLAbsent } from "@/src/core/rules/parolesDuTour";
import { estUneLangueDesRegles } from "@/src/core/rules/languesDesRegles";
import type { SceneState } from "@/src/core/rules/scene";
import { zResumeLegende } from "@/src/core/schemas/blocks/historySummary";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { enHeures, type LigneAgenda } from "@/src/core/worldgen/agenda";
import { legendeDuResume } from "@/src/core/worldgen/history/legendes";
import { lignesDuBloc, TITRE_HISTOIRE } from "@/src/core/worldgen/history/histoire";
import { archetypeDeVie, metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { deriveSeed } from "@/src/core/worldgen/seed";
import type { Absent } from "@/src/core/worldgen/testimony";
import { getLegendsForWorld, listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listReputationFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listActiveAgenda } from "@/src/server/repos/lifeAgenda";
import { direLeGeste, direLIncompris, direQuIlEcoute } from "@/src/i18n/barriereFr";
import { motsEntendus } from "@/src/server/services/accents";
import { absentsDontParler } from "@/src/server/services/absents";
import { appliquerAveu } from "@/src/server/services/aveux";
import { inscrireRendezVous } from "@/src/server/services/lifeAgenda";
import { shareNpcKnowledge, spreadRumour } from "@/src/server/services/npcKnowledge";
import { raconterSaReputation } from "@/src/server/services/reputation";
import { noterTemoignage } from "@/src/server/services/testimony";
import { resolveMoveTargets } from "@/src/server/services/turnContext";
import { buildViewerForWorld } from "@/src/server/services/visibility";

type TypedClient = SupabaseClient<Database>;

export interface ParamsDeLaParole {
  worldId: string;
  campaignId: string;
  sessionId: string;
  eventId: string;
  playerEntityId: string;
  callerId: string;
  text: string;
}

export interface ParoleDite {
  /** Le fait donné au récit. */
  texte: string;
  /** Le rendez-vous annoncé, pour ne pas le redire au tour suivant. */
  annonce?: string;
}

interface Tablee {
  scene: SceneState;
  graine: number;
  presents: readonly PresentQuiParle[];
  dejaAnnonces: ReadonlySet<string>;
}

/**
 * V4-22 (ADR 0148) — Ce qu'un présent dit ce tour, décidé avant le récit et
 * aussitôt appliqué par les services qui jugeaient jusqu'ici les propositions de
 * l'IA : l'aveu découvre un élément de sa fiche, la rumeur entre dans ce que
 * sait celui qui l'écoute, le rendez-vous dans l'agenda, le témoignage sur la
 * page de l'absent. Tout est lié au tour : « Annuler ce tour » le défait.
 *
 * Un mensonge s'écrit comme une vérité, attribuée à qui l'a dite : rien n'en
 * avertit la personne qui joue, qui lit aussi le journal de sa partie.
 *
 * Coût : rien de plus pour un tour sans parole. Les absents, les lieux, les
 * rumeurs déjà entendues et les légendes ne se lisent que si la phrase ou un
 * présent les met en jeu. Un échec n'ôte rien au tour.
 */
export async function direLaParole(supabase: TypedClient, p: ParamsDeLaParole, t: Tablee): Promise<ParoleDite | null> {
  if (t.presents.length === 0) return null;
  try {
    return (await sansLangueCommune(supabase, p, t)) ?? (await temoignageDemande(supabase, p, t)) ?? (await paroleTiree(supabase, p, t));
  } catch (erreur) {
    console.error("Parole d'un présent impossible à jouer", erreur);
    return null;
  }
}

/**
 * V4-378 — on parle à quelqu'un qui ne comprend pas le personnage : un des cinq
 * gestes, ou une réponse dont il ne saisit que la langue. Ce qu'elle a dit n'est
 * ni décidé ni écrit : rien n'en part à l'écran ni au récit (règle 5).
 * Coût : une lecture, au cran des langues du monde seulement.
 */
async function sansLangueCommune(supabase: TypedClient, p: ParamsDeLaParole, t: Tablee): Promise<ParoleDite | null> {
  const geste = gesteSansMots(p.text);
  if (!geste && !contientParole(p.text) && !demandeUnRendezVous(p.text) && !demandeOu(p.text)) return null;
  const nomme = npcNomme(p.text, [...t.presents]);
  const vise = t.presents.find((x) => x.id === nomme) ?? (t.presents.every((x) => !peutLuiParler(ecouteDe(t.scene, p.playerEntityId, x))) ? t.presents[deriveSeed(t.graine, "a-la-cantonade", p.eventId) % t.presents.length]! : null);
  const ecoute = vise && ecouteDe(t.scene, p.playerEntityId, vise);
  if (!vise || !ecoute || peutLuiParler(ecoute)) return null;
  const graine = deriveSeed(t.graine, "barriere", p.eventId);
  if (geste) return { texte: direLeGeste(geste, vise.name, graine) };
  if (saisitSesParoles(ecoute)) return { texte: direQuIlEcoute(vise.name) };
  const { langue } = ecoute;
  const mots = langue && !estUneLangueDesRegles(langue.key) ? await motsEntendus(supabase, { worldId: p.worldId, peuple: langue.key }) : [];
  return { texte: direLIncompris({ nom: vise.name, langue, mots, graine }) };
}

async function temoignageDemande(supabase: TypedClient, p: ParamsDeLaParole, t: Tablee): Promise<ParoleDite | null> {
  if (!demandeOu(p.text)) return null;
  const { scene, graine } = t;
  const absents = await absentsDontParler(supabase, { worldId: p.worldId, campaignId: p.campaignId, scene, presentIds: t.presents.map((x) => x.id), playerEntityId: p.playerEntityId });
  const absent = absentNomme(p.text, absents, t.presents);
  if (!absent) return null;
  const adresse = npcAddressedBy(p.text, [...t.presents]);
  // À la cantonade, quelqu'un répond : toujours la même personne pour ce tour, et parmi qui a compris la question.
  const compris = t.presents.filter((x) => peutLuiParler(ecouteDe(scene, p.playerEntityId, x)));
  const informateur = compris.find((x) => x.id === adresse) ?? compris[deriveSeed(graine, "a-la-cantonade", p.eventId) % compris.length];
  if (!informateur) return null;
  const dit = temoigner({ graine, day: scene.time.day, hour: scene.time.hour, informateur, absent, vie: await vieDeLAbsent(supabase, p.campaignId, scene, absent) });
  if (dit.claim !== null) {
    const note = await noterTemoignage(supabase, {
      worldId: p.worldId,
      campaignId: p.campaignId,
      sessionId: p.sessionId,
      sessionEventId: p.eventId,
      callerId: p.callerId,
      propose: { informant_id: informateur.id, about_id: absent.id, claim: dit.claim },
      informants: [{ id: informateur.id, name: informateur.name }],
      absents: [absent],
    });
    if (!note.ok) console.warn(`Témoignage non noté (${note.raison})`);
  }
  return { texte: dit.texte };
}

/** Sa routine (celle du notable qu'il est, sinon celle de sa fiche) et son agenda. */
export async function vieDeLAbsent(supabase: TypedClient, campaignId: string, scene: SceneState, absent: Absent): Promise<VieDeLAbsent> {
  const life = scene.life;
  const notable = life?.cityId && absent.notableId ? notablesOfCity(life.settlement, life.cityId).people.find((n) => n.id === absent.notableId) : undefined;
  const calcule = /:/.test(absent.id);
  const [blocs, agenda] = await Promise.all([
    notable || calcule ? Promise.resolve([]) : listBlocksByTypesForEntities(supabase, [absent.id], ["personality", "infobox"]),
    calcule ? Promise.resolve([]) : listActiveAgenda(supabase, { campaignId, now: enHeures(scene.time) }),
  ]);
  const routine = blocs.flatMap((b) => (b.block_type === "personality" ? [zPersonalityBlockData.safeParse(b.data).data?.routine ?? null] : []))[0] ?? null;
  const metier = metierDesEntrees(blocs.flatMap((b) => (b.block_type === "infobox" ? (zInfoboxBlockData.safeParse(b.data).data?.entries ?? []) : [])));
  return {
    archetype: notable ? notable.archetype : routine || metier ? archetypeDeVie({ routine, metier }).key : null,
    agenda: agenda.filter((l) => "entityId" in l.who && l.who.entityId === absent.id),
  };
}

const personneDe = (l: LigneAgenda) => ("entityId" in l.who ? l.who.entityId : `calc-${l.who.seed}`);

/** Le lieu où l'on est, puis ceux où l'on peut aller, tels que la personne qui joue les connaît. */
async function lieuxDeRendezVous(supabase: TypedClient, p: ParamsDeLaParole, scene: SceneState): Promise<{ id: string; name: string }[]> {
  const viewer = await buildViewerForWorld(supabase, p.worldId, p.callerId);
  const [ici, autres] = await Promise.all([listEntitiesByIds(supabase, [scene.locationId]), scene.voyage ? Promise.resolve([]) : resolveMoveTargets(supabase, p.worldId, scene.locationId, viewer)]);
  return [...ici.map((e) => ({ id: e.id, name: e.name })), ...autres];
}

async function paroleTiree(supabase: TypedClient, p: ParamsDeLaParole, t: Tablee): Promise<ParoleDite | null> {
  const { scene } = t;
  // V4-378 : une parole que le personnage ne saisit pas ne se tire pas ; à demi, on ne se confie pas à lui.
  const presents = t.presents.flatMap((x): PresentQuiParle[] => {
    const ecoute = ecouteDe(scene, p.playerEntityId, x);
    return !saisitSesParoles(ecoute) ? [] : saisitLesNuances(ecoute) ? [x] : [{ ...x, confidences: [] }];
  });
  if (presents.length === 0) return null;
  const agenda = scene.life?.agenda ?? [];
  const aLieu = demandeUnRendezVous(p.text) || agenda.some((l) => l.kind === "agenda" && l.startsAt > enHeures(scene.time) && presents.some((x) => x.id === personneDe(l)));
  const aRumeur = presents.some((x) => x.sait.some((k) => k.facet?.startsWith("rumour:")));
  const [lieux, entendues] = await Promise.all([
    aLieu ? lieuxDeRendezVous(supabase, p, scene) : Promise.resolve([]),
    aRumeur ? listReputationFacetDiscoveries(supabase, { campaignId: p.campaignId, userId: p.callerId }) : Promise.resolve([]),
  ]);
  const parole = tirerLaParole({
    graine: t.graine,
    tour: p.eventId,
    day: scene.time.day,
    hour: scene.time.hour,
    phrase: p.text,
    // « Bran, retrouvons-nous demain » s'adresse à lui sans verbe de parole.
    adresseId: (demandeUnRendezVous(p.text) ? npcNomme : npcAddressedBy)(p.text, [...presents]),
    presents,
    agenda,
    lieux,
    dejaEntendus: new Set(entendues.flatMap((e) => (e.facet.startsWith("rumour:") ? [e.facet.slice("rumour:".length)] : []))),
    dejaAnnonces: t.dejaAnnonces,
  });
  if (!parole) return null;
  const commun = { worldId: p.worldId, campaignId: p.campaignId, callerId: p.callerId };
  const duSavoir = { ...commun, pcEntityId: p.playerEntityId, sourceEventId: p.eventId };
  switch (parole.sorte) {
    case "silence":
      return { texte: parole.texte };
    case "annonce":
      return { texte: parole.texte, annonce: parole.cle };
    case "confidence": {
      const aveu = await appliquerAveu(supabase, { ...commun, sessionEventId: p.eventId, npcId: parole.id, repere: parole.repere, presentIds: [parole.id] });
      return aveu.ok ? { texte: parole.texte } : null;
    }
    case "reputation":
      await raconterSaReputation(supabase, { ...commun, pcEntityId: p.playerEntityId, npcId: parole.id, deedId: parole.deedId, sessionEventId: p.eventId });
      return { texte: parole.texte };
    case "repetition":
      return (await shareNpcKnowledge(supabase, { ...duSavoir, fromId: parole.id, toId: parole.versId, fait: parole.fait })) ? { texte: parole.texte } : null;
    case "rumeur_fausse":
      return (await spreadRumour(supabase, { ...duSavoir, fromId: parole.id, toId: parole.versId, claim: parole.claim })) ? { texte: parole.texte } : null;
    case "rendez_vous": {
      const inscrit = await inscrireRendezVous(supabase, { ...commun, sessionEventId: p.eventId, propose: parole.propose, personnes: [parole.id], lieux: lieux.map((l) => l.id) });
      if (inscrit.ok) return { texte: parole.texte };
      console.warn(`Rendez-vous non inscrit (${inscrit.raison})`);
      return null;
    }
    case "legende": {
      const informateur = presents.find((x) => x.id === parole.id)!;
      return { texte: raconterLaLegende({ graine: t.graine, informateur, ...(await legendesDeLaVille(supabase, p.worldId, scene)) }) };
    }
  }
}

/**
 * Les légendes de la ville où l'on est : les lignes de sa section « Histoire »
 * (écrites depuis le résumé du monde) dont la simulation a fait une légende.
 */
export async function legendesDeLaVille(supabase: TypedClient, worldId: string, scene: SceneState): Promise<{ presentYear: number; legendes: LegendeDeLaVille[] }> {
  const cityId = scene.life?.cityId;
  const rien = { presentYear: 0, legendes: [] };
  if (!cityId) return rien;
  const [monde, blocs] = await Promise.all([getLegendsForWorld(supabase, worldId), listBlocksByTypesForEntities(supabase, [cityId], ["text"])]);
  const presentYear = typeof monde?.presentYear === "number" ? monde.presentYear : null;
  const lues = zResumeLegende.array().safeParse(monde?.legends);
  const histoire = zTextBlockData.safeParse(blocs.find((b) => blockLabel(b) === TITRE_HISTOIRE)?.data);
  if (presentYear === null || !lues.success || !histoire.success) return rien;
  return { presentYear, legendes: legendesDeLHistoire(lignesDuBloc(histoire.data), lues.data.map(legendeDuResume)) };
}
