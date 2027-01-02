import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { TurnOutcome } from "@/lib/solo/types";
import { compagniesDuTour, type ParamsCompagnies } from "@/src/server/services/compagnies";
import { anchorSketchesNamedInText } from "@/src/server/services/sceneSketches";
import { ensureNpcSheetsForPresents } from "@/src/server/services/npcSheet";
import { revealAcFromAttack, revealCluesFromCheck } from "@/src/server/services/checkClues";
import { ouvrirQuetesDIntrigue } from "@/src/server/services/intrigues";
import { observePcAtSight } from "@/src/server/services/npcKnowledge";
import { entendreParlerDuPersonnage } from "@/src/server/services/reputation";
import { applyPcConcealment } from "@/src/server/services/pcConcealment";
import { discoverWhoIsHere, loadSceneView } from "@/src/server/services/soloScene";
import { abandonnerQueteParLaPhrase, constaterLesEchecs, negocierRecompense, repondreAOffreDeQuete } from "@/src/server/services/soloQuests";
import { echangeDuDetail } from "@/src/core/rules/conversation";
import { abandonDansLaPhrase } from "@/src/core/rules/soloQuests";
import { negoceApresTour } from "@/src/server/services/comptoir";
import { raconterUneHistoire } from "@/src/server/services/conteurs";
import { prendreCeQuOnATrouve, repondreSurLesLieux } from "@/src/server/services/lieuxAventure";
import { repondreSurLesCultes } from "@/src/server/services/lieuxDeCulte";
import { repondreSurLesCreatures } from "@/src/server/services/uniquesEnJeu";
import { repondreSurLeVice } from "@/src/server/services/lieuxDuVice";
import { milieuCherche } from "@/src/server/services/milieux";
import { paroleAuDe } from "@/src/server/services/bruits";
import { connaisseursApresTour, type EstimationSansDe } from "@/src/server/services/connaisseurs";
import { marcheNoirApresTour, type IssueDeLaRecherche } from "@/src/server/services/marcheNoir";
import { piegesApresTour } from "@/src/server/services/piegesSolo";
import { suiteDeLaConversation } from "@/src/server/services/conversation";
import { quetesDuTour } from "@/src/server/services/quetesDuTour";
import { detteDuTour } from "@/src/server/services/pacteEnJeu";
import { presentsDuTour } from "@/src/server/services/presentsDuTour";
import { relireLesFaits, type FaitNarrable } from "@/src/core/plume/fait";
import { dire, faitsRecueillis, recueillir } from "@/src/server/services/recueilDesFaits";
import { noterLesSuites } from "@/src/server/services/suitesAuJournal";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-276 — les suites d'un tour solo, une fois `playTurn` fini et avant la narration.
 *
 * Avant : dix étapes l'une après l'autre (150 à 400 ms chacune, 2,4 s par tour, mesuré par V3.2-246).
 * Maintenant : trois phases, et dans une phase les chaînes partent ensemble.
 *
 * **Les dépendances réelles** (ce qui empêche de tout lancer d'un coup) :
 * 1. Phase 0, en série : les esquisses nommées, puis les fiches allégées des présents. Les fiches ont
 *    besoin des personnes ancrées par l'étape d'avant ; et l'observation (`statblock`) comme les
 *    rumeurs (personnalité, factions) lisent ces fiches.
 * 2. Phase 1, chaînes indépendantes, ensemble :
 *    - quêtes : réponse à l'offre, négociation, abandon, échecs, dans cet ordre (elles écrivent
 *      toutes le même bloc de quêtes, jamais deux écritures en même temps) ;
 *    - indices du jet (lecture des indices découverts, pas d'écriture de quête) ;
 *    - CA de la cible ;
 *    - dissimulation PUIS observation par les PNJ (l'observation lit le sac que la dissimulation vient
 *      de changer) ;
 *    - rumeurs (leur « déjà su » ne recoupe jamais celui de l'observation : facettes d'objets contre
 *      hauts faits) ;
 *    - pièges (V4-96 : leur bloc, que seule cette chaîne écrit ; une fouille écrit les facettes de ce
 *      qu'elle remarque, cette chaîne celles d'un piège qui joue : jamais la même facette) ;
 *    - commerce (V4-86 : la scène pour un marchandage sans dé, et les blocs « Cours connus »), PUIS les
 *      connaisseurs (V4-102 : la scène aussi, une page de PNJ à la rencontre).
 * 3. Phase 2, ensemble : l'ouverture des quêtes d'intrigue (après les quêtes de la phase 1, qui
 *    écrivent le même bloc, et après les indices dont elle part) ; la découverte des présents (après
 *    les fiches allégées et les indices, dont elle ajoute le compte).
 * 4. Phase 2 bis, seule (V4-24) : les étapes que ce tour coche et la quête qu'on offre. Elle écrit les blocs de
 *    quête et d'intrigue comme les phases d'avant, et ancre parfois une esquisse : la scène doit être au repos.
 * 5. Phase 3, seule (V4-21) : ce que les présents font et montrent, et le nouveau venu qu'on appelle. Elle
 *    écrit la scène comme le commerce, et lit ce que les phases d'avant viennent de découvrir.
 * 6. Une seule relecture de la scène, à la fin, si quelque chose l'exige.
 *
 * Les faits s'ajoutent au tour dans l'ordre d'avant, quel que soit l'ordre d'arrivée des étapes : la
 * narration les lit dans cet ordre. Chaque étape garde son `try/catch` : un échec n'en retire aucune autre.
 * « Annuler ce tour » défait les mêmes écritures qu'avant : aucune écriture n'a changé de nature.
 */
export interface ParamsApresTour {
  campaignId: string;
  world: { id: string; slug: string };
  locale: Locale;
  callerId: string;
  /** Le personnage joué. */
  entityId: string;
  /** La phrase du joueur, telle que tapée. */
  text: string;
  sessionId: string;
  /** Le tour joué (`record.eventId` non nul) : ses faits et sa scène sont complétés ici. */
  result: TurnOutcome;
  eventId: string;
  /** V3.2-94 : réponse à une offre de quête à appliquer (sauf à terre). */
  reponseQuete: { blockId: string | null; decision: "accept" | "refuse" } | null;
  aTerre: boolean;
  /** V3.2-116 : la marge d'une négociation de quête réussie ou ratée au dé, 0 quand le pire jet atteignait le DD (sans dé) ; `null` sans négociation. */
  negociation: { marge: number } | null;
  /** V4-86 : un marchandage que le pire jet réussissait (sans dé), ou déjà tenté ici aujourd'hui. */
  marchandage: "automatique" | "deja" | "incompris" | null;
  /** V4-102 : une estimation sans dé (réussite automatique, déjà tentée, ou dite par quelqu'un d'ici). */
  estimation?: EstimationSansDe | null;
  /** V4-88 : une recherche du marché noir sans dé (réussite automatique, déjà tentée aujourd'hui, ou contact déjà connu). */
  marcheNoir?: IssueDeLaRecherche;
  /** V4-339 : la recherche d'un milieu de l'ombre sans dé (réussite automatique, ou déjà tentée aujourd'hui). */
  milieu?: { ban: string; issue: "reussie" | "deja" } | null;
  /** V4-348 : un bruit que le pire jet lançait, démentait ou étouffait déjà. */
  bruit?: boolean;
  /** V3.2-126 : indices d'intrigue remarqués sans chercher. */
  indicesRemarques: { seed: number; text: string }[];
  /** V4-303 — ce que le monde a fait du tour, qu'aucun événement ne garde encore (`ServerTurnOutcome.duMonde`). */
  duMonde?: { faits: readonly string[]; types: readonly FaitNarrable[]; /** V5-35 : le personnage doit un service à une puissance. */ dette?: true };
  /** V4-20 — la scène a bougé ce tour (lieu, pièce, rue) : l'écran la relit. */
  sceneARelire?: boolean;
  /** V4-21 — la partie se joue sans récit : ce que font les présents se lit dans la ligne du tour. */
  sansRecit?: boolean;
  /** Appelé après chaque phase (mesure par étape, V3.2-246). */
  marque?: (etape: string) => void;
}

interface SortieChaine {
  facts: string[];
  /** La colonne Quêtes ou le Wiki a changé : la scène dans la réponse fait relire l'écran (docs/CABLAGE.md C5). */
  sceneARelire: boolean;
  /** V4-354 : la quête prise, et celles perdues ce tour. */
  prise?: ParamsCompagnies["prise"];
  echouees?: number;
}

/** Un recueil à elles : ce que les suites disent se garde avec elles (V4-303). */
export const jouerApresTour = (supabase: TypedClient, p: ParamsApresTour): Promise<void> => recueillir(() => jouerLesSuites(supabase, p));

async function jouerLesSuites(supabase: TypedClient, p: ParamsApresTour): Promise<void> {
  const { campaignId, world, locale, callerId, entityId, sessionId, result, eventId } = p;
  const marque = p.marque ?? (() => {});
  // V4-96 : le tour a déplacé le personnage (la scène d'après est dans la réponse) ; lu avant toute relecture de la scène ici.
  // V4-242 : depuis V4-20, c'est `sceneARelire` qui le dit ; sans lui, un piège au sol ne jouait plus à l'entrée d'une pièce.
  const aBouge = result.scene !== undefined || p.sceneARelire === true;

  // ── Phase 0, en série ───────────────────────────────────────────────────────
  // V3-C2 — « le joueur l'a nommée explicitement » : sur SON texte, avant la narration, pour qu'une esquisse
  // tout juste ancrée y participe déjà comme une vraie fiche. Best-effort : jamais un tour cassé pour ça.
  try {
    await anchorSketchesNamedInText(supabase, { campaignId, worldId: world.id, sessionId, callerId, text: p.text });
  } catch (erreur) {
    // Ignoré volontairement : le tour est déjà acquis.
    console.error("Mémorisation de l'esquisse du tour impossible", erreur);
  }
  // V3.2-47 — rattrapage : les présents sans fiche allégée en reçoivent une. Même discipline.
  try {
    await ensureNpcSheetsForPresents(supabase, { campaignId, worldId: world.id, actorEntityId: entityId, callerId });
  } catch (erreur) {
    // Ignoré volontairement : le tour est déjà acquis ; retenté au tour suivant.
    console.error("Rattrapage des fiches allégées impossible", erreur);
  }
  marque("esquisses nommées et fiches allégées");

  // ── Phase 1, les chaînes indépendantes ensemble ─────────────────────────────
  const chaineQuetes = async (): Promise<SortieChaine> => {
    const sortie: SortieChaine = { facts: [], sceneARelire: false };
    // V3.2-94 — la réponse à l'offre, APRÈS le premier événement du tour : « Annuler ce tour » la défait.
    if (p.reponseQuete && !p.aTerre) {
      try {
        const reponse = await repondreAOffreDeQuete(supabase, { campaignId, sessionId, callerId, playerEntityId: entityId, decision: p.reponseQuete.decision, blockId: p.reponseQuete.blockId });
        if (reponse.ok) {
          sortie.facts.push(reponse.fait, ...(reponse.suites ?? []));
          sortie.prise = reponse.prise ?? null;
          // Acceptée, la quête entre dans la colonne Quêtes, rendue par la page.
          if (p.reponseQuete.decision === "accept") sortie.sceneARelire = true;
        } else console.warn(`Réponse à l'offre de quête non appliquée (${reponse.raison})`);
      } catch (erreur) {
        console.error("Réponse à l'offre de quête impossible", erreur);
      }
    }
    // V3.2-116 — la marge fixe la somme ; sans dé (le pire jet atteignait le DD), elle réussit de justesse (marge nulle).
    if (p.negociation) {
      try {
        const negociee = await negocierRecompense(supabase, { worldId: world.id, campaignId, sessionId, callerId, playerEntityId: entityId, marge: p.negociation.marge });
        if (negociee.ok) sortie.facts.push(negociee.fait);
        else if (negociee.raison !== "rien_a_negocier") console.warn(`Négociation de quête non appliquée (${negociee.raison})`);
      } catch (erreur) {
        console.error("Négociation de quête impossible", erreur);
      }
    }
    // V3.2-95 — « j'abandonne la quête », puis les échecs que le moteur constate (donneur mort, délai passé).
    if (!p.reponseQuete && !p.aTerre && abandonDansLaPhrase(p.text)) {
      try {
        const abandon = await abandonnerQueteParLaPhrase(supabase, { worldId: world.id, campaignId, sessionId, callerId, playerEntityId: entityId, phrase: p.text });
        if (abandon.ok) {
          sortie.facts.push(abandon.fait, ...(abandon.suites ?? []));
          sortie.echouees = 1;
          sortie.sceneARelire = true;
        } else console.warn(`Abandon de quête non appliqué (${abandon.raison})`);
      } catch (erreur) {
        console.error("Abandon de quête impossible", erreur);
      }
    }
    try {
      const echecs = await constaterLesEchecs(supabase, { worldId: world.id, campaignId, sessionId, callerId, playerEntityId: entityId });
      sortie.facts.push(...echecs);
      if (echecs.length > 0) {
        sortie.sceneARelire = true;
        sortie.echouees = (sortie.echouees ?? 0) + 1;
      }
    } catch (erreur) {
      console.error("Échecs de quête impossibles à constater", erreur);
    }
    return sortie;
  };

  // V3.2-50 — un jet réussi sur un PNJ fait découvrir des indices ; la narration les reçoit comme faits établis.
  const chaineIndices = async (): Promise<{ facts: string[]; revealed: number; pistes: { seed: number; text: string }[] }> => {
    try {
      const clues = await revealCluesFromCheck(supabase, {
        campaignId,
        world,
        locale,
        actorEntityId: entityId,
        callerId,
        eventId,
        detail: result.record.detail,
        text: p.text,
      });
      // V3.2-112 — l'indice d'une intrigue ouvre une quête liée (phase 2).
      return { facts: clues.facts, revealed: clues.revealed, pistes: [...(clues.intrigueClues ?? []), ...p.indicesRemarques] };
    } catch (erreur) {
      console.error("Indices du jet impossibles à révéler", erreur);
      return { facts: [], revealed: 0, pistes: [] };
    }
  };

  // V3.2-62 — une attaque contre un PNJ montre sa CA : la fiche découverte la retient.
  const chaineCa = async (): Promise<void> => {
    try {
      await revealAcFromAttack(supabase, { campaignId, worldId: world.id, actorEntityId: entityId, callerId, eventId, detail: result.record.detail });
    } catch (erreur) {
      console.error("CA de la cible impossible à retenir", erreur);
    }
  };

  // V3.2-80 — « je cache ma dague sous ma cape » : un jet réussi la cache. PUIS, dans l'autre sens, les PNJ
  // de la pièce voient ce que le personnage porte à découvert (secret du MJ). Cet ordre est une dépendance.
  const chaineDissimulation = async (): Promise<string | null> => {
    let fait: string | null = null;
    try {
      fait = (await applyPcConcealment(supabase, { world, locale, pcEntityId: entityId, callerId, text: p.text, detail: result.record.detail, sessionId })) ?? null;
    } catch (erreur) {
      console.error("Geste de dissimulation impossible", erreur);
    }
    try {
      await observePcAtSight(supabase, { campaignId, world, locale, pcEntityId: entityId, callerId, sessionEventId: eventId });
    } catch (erreur) {
      console.error("Observation du personnage par les PNJ impossible", erreur);
    }
    return fait;
  };

  // V3.2-168 — les PNJ de la pièce ont peut-être entendu parler de lui. Secret du MJ, best-effort.
  const chaineRumeurs = async (): Promise<void> => {
    try {
      await entendreParlerDuPersonnage(supabase, { worldId: world.id, campaignId, pcEntityId: entityId, callerId, tour: { sessionId, eventId } });
    } catch (erreur) {
      console.error("Rumeurs sur le personnage non tirées", erreur);
    }
  };

  // V4-96 — les pièges de la pièce : entrer sur un piège au sol, ouvrir un objet piégé, neutraliser, se dégager d'un filet.
  const chainePieges = async (): Promise<string[]> => {
    try {
      return await piegesApresTour(supabase, { campaignId, callerId, entityId, text: p.text, eventId, aBouge, detail: result.record.detail });
    } catch (erreur) {
      console.error("Pièges du tour impossibles à jouer", erreur);
      return [];
    }
  };

  // V4-86 — le marchandage sans dé, les cours d'ici retenus devant un comptoir, les nouvelles de prix demandées.
  // Seule chaîne de cette phase à écrire la scène, et le bloc « Cours connus » n'est écrit que par elle.
  /** V4-315 : une rencontre d'affaires a déjà sa phrase, avec ses prix : la plume la laisse telle quelle. */
  const uneLigne = (texte: string) => dire({ sorte: "note", texte });
  const chaineNegoce = async (): Promise<SortieChaine> => {
    let sortie: SortieChaine = { facts: [], sceneARelire: false };
    try {
      sortie = await negoceApresTour(supabase, { worldId: world.id, campaignId, callerId, entityId, text: p.text, detail: result.record.detail, marchandage: p.marchandage });
    } catch (erreur) {
      console.error("Commerce du tour impossible à suivre", erreur);
    }
    // À terre, le personnage ne cherche personne.
    if (p.aTerre) return sortie;
    try {
      const rares = await connaisseursApresTour(supabase, { worldId: world.id, campaignId, callerId, entityId, locale, text: p.text, estimation: p.estimation ?? null });
      sortie = { facts: [...sortie.facts, ...rares.facts.map(uneLigne)], sceneARelire: sortie.sceneARelire || rares.sceneARelire };
    } catch (erreur) {
      console.error("Marché des connaisseurs impossible à suivre", erreur);
    }
    // V4-88 — le marché noir : trouvé sans dé, ou le personnage retourne voir quelqu'un.
    // Cherché au dé, tout s'est joué en résolvant le jet (`turnIntent.ts`) : il ne reste qu'à relire la scène.
    if (result.record.detail.marche_noir === true || result.record.detail.milieu === true || result.record.detail.bruit === true) return { ...sortie, sceneARelire: true };
    if (p.bruit) {
      try {
        const dits = await paroleAuDe(supabase, { worldId: world.id, campaignId, callerId, pcEntityId: entityId, sessionEventId: p.eventId, texte: p.text, reussi: true });
        return { facts: [...sortie.facts, ...dits], sceneARelire: true };
      } catch (erreur) {
        console.error("Bruit impossible à jouer", erreur);
        return sortie;
      }
    }
    if (p.milieu) {
      try {
        const trouve = await milieuCherche(supabase, { worldId: world.id, campaignId, callerId, entityId, ...p.milieu });
        return { facts: [...sortie.facts, ...trouve], sceneARelire: true };
      } catch (erreur) {
        console.error("Milieu de l'ombre impossible à chercher", erreur);
        return sortie;
      }
    }
    try {
      const noir = await marcheNoirApresTour(supabase, { worldId: world.id, campaignId, callerId, entityId, locale, text: p.text, recherche: p.marcheNoir ?? null });
      return { facts: [...sortie.facts, ...noir.facts.map(uneLigne)], sceneARelire: sortie.sceneARelire || noir.sceneARelire };
    } catch (erreur) {
      console.error("Marché noir impossible à suivre", erreur);
      return sortie;
    }
  };

  // V4-43 — « y a-t-il des ruines par ici ? » : ce qu'on raconte d'un lieu des environs. N'écrit ni la scène, ni le sac.
  // V4-45 — « connais-tu une vieille légende ? » : d'abord ce qu'un présent a une raison de raconter. Une seule chaîne : les deux écrivent la carte du monde.
  const chaineLieux = async (): Promise<SortieChaine> => {
    // V4-339 : un milieu cherché au dé a déjà sa réponse ; en redemander le chemin la contredirait.
    if (p.milieu || p.bruit || result.record.detail.milieu === true || result.record.detail.bruit === true) return { facts: [], sceneARelire: false };
    try {
      const histoire = await raconterUneHistoire(supabase, { worldId: world.id, campaignId, callerId, entityId, text: p.text });
      if (histoire.facts.length > 0) return histoire;
      const lieu = await repondreSurLesLieux(supabase, { worldId: world.id, campaignId, callerId, entityId, text: p.text });
      if (lieu.facts.length > 0) return lieu;
      // V5-45 — « une bête rôde-t-elle par ici ? » : une créature que personne n'a écrite, dans la version de cette ville.
      const creature = await repondreSurLesCreatures(supabase, { worldId: world.id, campaignId, callerId, entityId, text: p.text });
      if (creature.facts.length > 0) return creature;
      // V4-217 — « où trouver un tripot ? » : un lieu du vice de la ville, ouvert ou caché.
      const vice = await repondreSurLeVice(supabase, { worldId: world.id, campaignId, callerId, entityId, text: p.text });
      if (vice.facts.length > 0) return vice;
      // V4-326 — « où prier ? » : le temple, les chapelles, ou le lieu caché d'une foi pourchassée.
      return await repondreSurLesCultes(supabase, { worldId: world.id, campaignId, callerId, entityId, text: p.text });
    } catch (erreur) {
      console.error("Histoires des environs impossibles à raconter", erreur);
      return { facts: [], sceneARelire: false };
    }
  };

  const [quetes, indices, , cache, , pieges, negoce, lieux] = await Promise.all([chaineQuetes(), chaineIndices(), chaineCa(), chaineDissimulation(), chaineRumeurs(), chainePieges(), chaineNegoce(), chaineLieux()]);
  // V4-43 — prendre ce qu'on a trouvé dans un lieu d'aventure : après les quêtes et les indices, qui touchent au sac et aux facettes.
  let prises: string[] = [];
  try {
    prises = await prendreCeQuOnATrouve(supabase, { world, campaignId, callerId, entityId, eventId, locale, text: p.text });
  } catch (erreur) {
    console.error("Trouvaille impossible à prendre", erreur);
  }
  marque("quêtes, indices, CA, dissimulation, rumeurs (ensemble)");

  // ── Phase 2 ─────────────────────────────────────────────────────────────────
  const [pistesOuvertes, decouverts] = await Promise.all([
    indices.pistes.length > 0
      ? ouvrirQuetesDIntrigue(supabase, {
          worldId: world.id,
          campaignId,
          sessionId,
          sessionEventId: eventId,
          callerId,
          playerEntityId: entityId,
          clues: indices.pistes,
        }).catch((erreur: unknown) => {
          console.error("Quêtes d'intrigue impossibles à ouvrir", erreur);
          return [] as string[];
        })
      : Promise.resolve([] as string[]),
    // V3.2-53 — ceux qui partagent la pièce sont vus : leur fiche entre au Wiki.
    discoverWhoIsHere(supabase, { campaignId, callerId }).then(
      (n) => n + indices.revealed,
      (erreur: unknown) => {
        console.error("Découverte des présents du tour impossible", erreur);
        return 0;
      }
    ),
  ]);
  marque("quêtes d'intrigue et découverte des présents (ensemble)");

  // ── Phase 2 bis ─────────────────────────────────────────────────────────────
  // V4-24 — une étape se coche sur un fait de ce tour ; on n'offre rien à qui vient de répondre à une offre.
  let quetesFaites = { faits: [] as string[], sceneARelire: false, offre: false };
  try {
    quetesFaites = await quetesDuTour(supabase, { worldId: world.id, campaignId, sessionId, eventId, playerEntityId: entityId, callerId, text: p.text, detail: result.record.detail, entre: aBouge, offrir: !p.aTerre && !p.reponseQuete && !p.negociation && pistesOuvertes.length === 0 });
  } catch (erreur) {
    console.error("Quêtes du tour impossibles à jouer", erreur);
  }
  // V5-35 — la dette d'un pacte : réclamée, elle s'offre en quête ; rendue ou refusée, elle se règle ce tour.
  if (p.duMonde?.dette) {
    try {
      const dette = await detteDuTour(supabase, { worldId: world.id, campaignId, sessionId, eventId, callerId, entityId, locale, refusee: p.reponseQuete?.decision === "refuse" ? { blockId: p.reponseQuete.blockId } : undefined, offrir: !p.aTerre && !p.reponseQuete && !p.negociation && !quetesFaites.offre });
      quetesFaites = { faits: [...quetesFaites.faits, ...dette.faits], sceneARelire: quetesFaites.sceneARelire || dette.faits.length > 0, offre: quetesFaites.offre || dette.offre };
    } catch (erreur) {
      console.error("Dette du pacte non suivie", erreur);
    }
  }
  marque("étapes et offres de quête");
  // V4-354 — les compagnies, en dernier : elles jugent ce que le tour a fait, et la scène n'a plus d'autre écriture.
  let compagnies = { faits: [] as string[], sceneARelire: false };
  try {
    compagnies = await compagniesDuTour(supabase, { worldId: world.id, campaignId, sessionId, playerEntityId: entityId, callerId, text: p.text, prise: quetes.prise ?? null, echouees: quetes.echouees ?? 0, aTerre: p.aTerre });
  } catch (erreur) {
    console.error("Compagnies du tour impossibles à jouer", erreur);
  }
  marque("compagnies");

  // L'ordre des faits est celui d'avant : quêtes, indices, pistes, dissimulation, puis les étapes et l'offre.
  const suites = [...quetes.facts, ...indices.facts, ...pistesOuvertes, ...(cache ? [cache] : []), ...pieges, ...negoce.facts, ...lieux.facts, ...prises, ...quetesFaites.faits, ...compagnies.faits];
  result.record.facts.push(...suites);
  // V4-242 — le journal du tour est déjà écrit : ces faits s'y ajoutent, pour le récit demandé après le dé et « raconter autrement ».
  try {
    await noterLesSuites(supabase, { sessionId, eventId, faits: [...(p.duMonde?.faits ?? []), ...suites], types: [...(p.duMonde?.types ?? []), ...faitsRecueillis()], sansRecit: p.sansRecit === true });
  } catch (erreur) {
    console.error("Suites du tour non gardées au journal", erreur);
  }

  // ── Phase 3 ─────────────────────────────────────────────────────────────────
  // V4-21 — en dernier dans les faits : ce que font les gens autour vient après ce que l'action produit.
  let gensARelire = false;
  // V4-228 : le tour était un échange avec un présent, choisi dans la liste ou tapé.
  const echange = echangeDuDetail(result.record.detail);
  if (!p.aTerre) {
    try {
      const gens = await presentsDuTour(supabase, { worldId: world.id, campaignId, sessionId, eventId, playerEntityId: entityId, callerId, text: p.text, entre: aBouge, sansRecit: p.sansRecit === true, detail: result.record.detail, tempsLong: [...(p.duMonde?.types ?? []), ...relireLesFaits(result.record.detail.types), ...faitsRecueillis()], monde: { slug: world.slug, locale }, seTaisent: quetesFaites.offre, ...(echange ? { echange } : {}) });
      result.record.facts.push(...gens.faits);
      gensARelire = gens.sceneARelire;
      // V4-230 : la liste des sujets repart avec la réponse du tour, sans seconde requête de l'écran (docs/QUOTAS.md).
      if (gens.conversation) {
        const suite = await suiteDeLaConversation(supabase, { worldId: world.id, campaignId, callerId, playerEntityId: entityId }, gens.conversation);
        if (suite) result.conversation = suite;
      }
    } catch (erreur) {
      console.error("Gestes des présents impossibles à tirer", erreur);
    }
  }
  marque("gestes des présents");

  // L'écran ne relit la colonne Quêtes et le Wiki qu'avec une scène dans la réponse (docs/CABLAGE.md C5).
  if (quetes.sceneARelire || quetesFaites.sceneARelire || negoce.sceneARelire || lieux.sceneARelire || prises.length > 0 || pistesOuvertes.length > 0 || decouverts > 0 || gensARelire || p.sceneARelire) {
    try {
      const view = await loadSceneView(supabase, { campaignId, worldId: world.id });
      if (view) result.scene = view;
    } catch (erreur) {
      console.error("Relecture de la scène après le tour impossible", erreur);
    }
  }
  marque("relecture de la scène");
}
