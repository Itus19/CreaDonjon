import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ABILITIES, SKILLS, type Ability, type Skill } from "@/src/core/rules/sheet";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { executeIntent, proposeIntentRequest, readClassifyContext, type IntentChoice } from "@/src/server/services/turnIntent";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { retirerCombatNonEngage } from "@/src/server/services/soloCombatOpening";
import type { CheckDetection } from "@/src/core/ai/checkClassify";
import { classifySoloAction } from "@/src/server/ai/soloClassify";
import type { AiProvider } from "@/src/server/ai/provider";
import { playTurn, type ServerTurnOutcome } from "@/src/server/services/turnLoop";
import { jetContreLaMortDuTour } from "@/src/server/services/soloDowned";
import { buildViewerForWorld } from "@/src/server/services/visibility";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import type { Locale } from "@/src/i18n/request";
// La narration n'est appelee QU'APRES que playTurn a rendu son resultat,
// jamais avant (garde-fou de turnIntent.noAi.test.ts, desormais reecrit
// pour verifier cet ORDRE plutot que l'absence totale de ces imports).
import { resolveProviderForUser } from "@/src/server/ai/resolveProvider";
import { narrateSoloTurn, raisonSansNarration, detailSansNarration } from "@/src/server/ai/soloNarration";
import { anchorSketchesNamedInText } from "@/src/server/services/sceneSketches";
import { ensureNpcSheetsForPresents } from "@/src/server/services/npcSheet";
import { ensureNpcAppearancesForPresents } from "@/src/server/services/npcAppearance";
import { revealAcFromAttack, revealCluesFromCheck } from "@/src/server/services/checkClues";
import { ouvrirQuetesDIntrigue } from "@/src/server/services/intrigues";
import { observePcAtSight } from "@/src/server/services/npcKnowledge";
import { entendreParlerDuPersonnage } from "@/src/server/services/reputation";
import { applyPcConcealment } from "@/src/server/services/pcConcealment";
import { discoverWhoIsHere, loadSceneView } from "@/src/server/services/soloScene";
import { abandonnerQueteParLaPhrase, aUneOffreEnAttente, constaterLesEchecs, ddPourNegocier, negocierRecompense, repondreAOffreDeQuete } from "@/src/server/services/soloQuests";
import { abandonDansLaPhrase, reponseDansLaPhrase } from "@/src/core/rules/soloQuests";
import { negociationDansLaPhrase } from "@/src/core/rules/questReward";
import { decideClassement } from "@/src/core/rules/classementDuTour";
import { CATALOGUE_DES_TESTS_FR } from "@/src/i18n/testsDeLaFiche";
import type { NarrationTourResponse, PendingTurnResponse, TurnOutcome } from "@/lib/solo/types";
import { recitManque, reponseEnDeuxTemps } from "@/lib/solo/tourEnDeuxTemps";
import { chronometre } from "@/lib/mesure/chrono";

// V3.2-273 (ADR 0146) : cette route attend un modèle d'IA (jusqu'à trois appels de 45 s) ;
// la durée permise est déclarée, au plafond du plan Hobby de Vercel (300 s).
export const maxDuration = 300;

const advantageField = z.enum(["normal", "advantage", "disadvantage"]);
const dcField = z.number().int().min(1).max(50).nullable();
const targetField = z.string().min(1).max(64).nullable();

/**
 * V3-B1 — Le tour part d'un CHOIX, jamais d'une phrase a interpreter ici.
 *
 * C'est ce qui rend impossible qu'un jet parte sans avoir ete montre : la
 * proposition est lue par le noyau pur cote client (`interpretIntent`),
 * affichee, corrigee au besoin, et seul le choix retenu arrive ici. Le
 * texte d'origine suit pour le journal, jamais pour etre re-devine.
 */
const bodySchema = z.object({
  entityId: z.string().uuid(),
  campaignId: z.string().uuid().nullable(),
  worldSlug: z.string().min(1),
  text: z.string().min(1).max(500),
  corrected: z.boolean(),
  choice: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("weapon_attack"),
      actionId: z.string().min(1),
      targetId: targetField,
      advantage: advantageField,
      extra: z.literal("light").optional(),
    }),
    z.object({
      kind: z.literal("skill_check"),
      actionId: z.enum(SKILLS as [Skill, ...Skill[]]),
      targetId: targetField,
      advantage: advantageField,
      dc: dcField,
    }),
    z.object({
      kind: z.literal("ability_check"),
      actionId: z.enum(ABILITIES as [Ability, ...Ability[]]),
      targetId: targetField,
      advantage: advantageField,
      dc: dcField,
    }),
    z.object({
      kind: z.literal("saving_throw"),
      actionId: z.enum(ABILITIES as [Ability, ...Ability[]]),
      targetId: targetField,
      advantage: advantageField,
      dc: dcField,
    }),
    // V3.2-96 : un sort ne porte que sa clé et le niveau d'emplacement ; le serveur relit la fiche et refuse ce qu'elle ne permet pas.
    z.object({
      kind: z.literal("cast_spell"),
      actionId: z.string().min(1).max(120),
      targetId: targetField,
      advantage: advantageField,
      slotLevel: z.number().int().min(0).max(9),
      // V3.2-97 : les autres présents d'une zone ; le serveur ne garde que ceux qu'il connaît, et seulement pour un sort à zone.
      targetIds: z.array(z.string().min(1).max(64)).max(12).optional(),
    }),
    // V3.2-10 : un échange ne porte que l'identifiant de l'offre ou de l'objet — jamais un prix, relu par le serveur.
    z.object({
      kind: z.literal("trade"),
      direction: z.enum(["buy", "sell", "give", "settle"]),
      entryId: z.string().min(1).max(120),
      targetId: targetField,
      // V3.2-11 : « Mettre sur l'ardoise » — un achat consommé sur place, dû plutôt que payé.
      onTab: z.boolean().optional(),
    }),
    // V3.2-24 : « Sans jet » sur la pastille — la demande posée est abandonnée, la phrase se joue sans dé.
    z.object({ kind: z.literal("free"), sansJet: z.literal(true).optional() }),
  ]),
  // V3.2-94 : le bouton de la carte d'une offre de quête — la phrase suit pour le journal et la narration.
  questAnswer: z.object({ blockId: z.string().uuid(), decision: z.enum(["accept", "refuse"]) }).optional(),
});

const isSkill = (id: string): id is Skill => (SKILLS as readonly string[]).includes(id);
const isAbility = (id: string): id is Ability => (ABILITIES as readonly string[]).includes(id);

/**
 * V3.2-24 (ADR 0113) — le classement du modèle remplace la lecture du
 * lexique. Le DD n'en fait pas partie : seul le palier passe, et c'est
 * `proposeIntentRequest` qui en tire le DD. La cible et l'avantage choisis
 * dans la barre sont gardés.
 */
function choiceFromDetection(choice: IntentChoice, detection: CheckDetection): IntentChoice {
  if (detection.kind === "none") return { kind: "free" };
  if (detection.kind === "trivial") return { kind: "free", sansJet: { raison: "evidente" } };
  // V3.2-101 (ADR 0125) : aucune compétence en jeu ; le moteur lance l'oracle en jouant le tour.
  if (detection.kind === "oracle") return { kind: "free", oracle: detection.likelihood };
  const targetId = choice.kind === "free" || choice.kind === "trade" ? null : choice.targetId;
  const advantage = choice.kind === "free" || choice.kind === "trade" ? "normal" : choice.advantage;
  const { action, tier } = detection;
  if (action.kind === "skill_check" && isSkill(action.id)) return { kind: "skill_check", actionId: action.id, targetId, advantage, dc: null, tier };
  if (action.kind !== "skill_check" && isAbility(action.id)) return { kind: action.kind, actionId: action.id, targetId, advantage, dc: null, tier };
  return choice;
}

/**
 * Les raisons viennent des resolveurs reutilises (`characterActions`,
 * `checkRolls`, `soloSpells`) ; aucune n'est reecrite ici. Un refus de sort
 * arrive avant tout dé : le tour n'est pas perdu, la phrase reste au champ.
 */
const REASON_STATUS = {
  not_found: 404,
  forbidden: 403,
  item_not_found: 404,
  not_a_weapon: 400,
  total_cover: 409,
  not_a_spellcaster: 400,
  // V3.2-10 : les refus d'un échange (turnIntent.ts, `TradeErrorReason`).
  offer_not_found: 404,
  no_resale_price: 400,
  conflict: 409,
  trade_refused: 400,
  no_tab_here: 409,
  tab_full: 409,
  tab_services_only: 400,
  // V3.2-96 : les refus d'un sort (soloSpells.ts).
  spell_not_known: 400,
  slot_too_low: 400,
  no_slot_available: 409,
  spell_needs_target: 400,
  no_save_data: 400,
  spell_too_long_for_combat: 400,
  not_prepared: 400,
  not_a_ritual: 400,
  // V3.2-222 : les composantes du sort.
  hands_not_free: 400,
  mouth_not_free: 400,
  costly_component_missing: 400,
} as const;
const REASON_MESSAGE = {
  not_found: "Fiche de personnage introuvable ou sans ruleset résolvable.",
  forbidden: "Vous n'avez pas le droit de jouer cette fiche.",
  item_not_found: "Cet objet n'est plus dans l'inventaire.",
  not_a_weapon: "Cet objet n'est pas une arme.",
  total_cover: "La cible est entièrement à l'abri : on ne peut pas la viser d'ici.",
  not_a_spellcaster: "Cette fiche ne lance pas de sorts.",
  offer_not_found: "Cette offre n'est plus à la carte du lieu.",
  no_resale_price: "Cet objet n'a pas de prix connu : il ne se vend pas au prix de la table.",
  conflict: "L'inventaire a changé entre-temps : réessaie.",
  trade_refused: "Le système monétaire du monde ne connaît pas la pièce de ce prix.",
  no_tab_here: "Rien n'est dû sur l'ardoise de ce lieu.",
  tab_full: "L'ardoise est pleine : règle-la avant d'y ajouter quelque chose.",
  tab_services_only: "Seul ce qui se consomme sur place va sur l'ardoise.",
  spell_not_known: "Ta fiche ne permet pas de lancer ce sort.",
  slot_too_low: "Ce sort demande un emplacement d'un niveau plus élevé.",
  no_slot_available: "Plus aucun emplacement de ce niveau : un repos long les rend.",
  spell_needs_target: "Sur qui ? Choisis la cible du sort parmi les présents.",
  no_save_data: "Ce sort ne dit pas quelle sauvegarde il demande : il ne se joue pas encore.",
  spell_too_long_for_combat: "Ce sort demande une minute ou plus d'incantation : il ne se lance pas pendant un combat.",
  not_prepared: "Ce sort est dans ton grimoire, mais pas parmi tes sorts préparés. Un rituel peut se lancer sans le préparer : écris « en rituel ».",
  not_a_ritual: "Ce sort ne porte pas l'étiquette Rituel : il demande un emplacement.",
  hands_not_free: "Il te faut une main libre pour les gestes du sort : tes deux mains sont prises.",
  mouth_not_free: "Il te faut parler pour lancer ce sort, et ta bouche n'est pas libre.",
  costly_component_missing: "Ce sort demande une composante coûteuse que tu n'as pas dans ton sac (réglage « Composantes coûteuses » allumé).",
} as const;

export async function POST(request: NextRequest) {
  // V3.2-246 : une ligne de mesure par étape sous CREADONJON_MESURE=1, rien sinon.
  const marque = chronometre("tour");
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const world = await getWorldBySlug(supabase, parsed.data.worldSlug);
  if (!world) {
    return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
  }

  const locale = (await getLocale()) as Locale;
  marque("authentification et monde");
  const received = parsed.data.choice;
  let choice: IntentChoice = received.kind === "free" ? (received.sansJet ? { kind: "free", sansJet: { raison: "joueur" } } : { kind: "free" }) : received;

  // Le fournisseur du compte, résolu une seule fois pour le classement et la narration.
  let provider: AiProvider | null | undefined;
  const fournisseur = async () => {
    if (provider === undefined) provider = await resolveProviderForUser(supabase, user.id);
    return provider;
  };

  const campaignId = parsed.data.campaignId;
  // À 0 PV, ni stabilisé ni mort : le tour est un jet contre la mort, quoi que dise la phrase (règles 2024).
  const tourATerre = campaignId ? await jetContreLaMortDuTour(supabase, { campaignId, entityId: parsed.data.entityId, callerId: user.id, locale }) : null;
  // Mort, en solo : la partie est terminée (choix de l'auteur). Plus aucun tour ne se joue.
  if (tourATerre?.kind === "mort") return NextResponse.json({ error: "Ton personnage est mort : la partie est terminée." }, { status: 409 });
  const aTerre = tourATerre?.phrase ?? null;
  // V3.2-94 : une réponse à une offre de quête (le bouton, ou « j'accepte » quand une offre attend) se joue sans jet.
  // Le journal n'est lu que si la phrase ressemble à une réponse.
  const lueDansLaPhrase = !parsed.data.questAnswer && campaignId && received.kind === "free" ? reponseDansLaPhrase(parsed.data.text) : null;
  const reponseQuete =
    parsed.data.questAnswer ??
    (lueDansLaPhrase && campaignId && (await aUneOffreEnAttente(supabase, await getOrOpenSessionForCampaign(supabase, campaignId))) ? { blockId: null, decision: lueDansLaPhrase } : null);
  // V3.2-116 : « je veux 50 po » quand une quête se négocie ici — le moteur choisit Persuasion ou Intimidation et fixe le DD (ADR 0113).
  // La quête n'est cherchée que si la phrase parle d'argent.
  const competenceNegociation = !reponseQuete && !aTerre && campaignId && received.kind === "free" && !parsed.data.corrected ? negociationDansLaPhrase(parsed.data.text) : null;
  const ddNegociation =
    competenceNegociation && campaignId ? await ddPourNegocier(supabase, { worldId: world.id, campaignId, sessionId: await getOrOpenSessionForCampaign(supabase, campaignId) }) : null;
  marque("avant le tour (à terre, quête, négociation)");
  if (aTerre) {
    choice = { kind: "free" };
  } else if (reponseQuete && campaignId) {
    choice = { kind: "free" };
  } else if (competenceNegociation && ddNegociation !== null) {
    choice = { kind: "skill_check", actionId: competenceNegociation, targetId: null, advantage: "normal", dc: ddNegociation };
  } else if (campaignId && choice.kind === "free" && choice.sansJet?.raison === "joueur") {
    // V3.2-24 : « Sans jet » — la demande posée part, tracée au journal comme toute demande abandonnée.
    const sessionId = await getOrOpenSessionForCampaign(supabase, campaignId);
    // Reste de V3.2-66 : si cette demande avait ouvert un combat, il n'a pas eu lieu.
    const avant = await getEntityRuntimeState(supabase, parsed.data.entityId, campaignId);
    await retirerCombatNonEngage(supabase, { campaignId, callerId: user.id, combatId: avant.pending_request?.combat_opened_id });
    await applyRuntimeStateChange(supabase, { entityId: parsed.data.entityId, campaignId, patch: { pending_request: null }, note: "Demande abandonnée : jouée sans jet", sessionId, actor: "player", actorUserId: user.id });
  } else if (
    campaignId &&
    !parsed.data.corrected &&
    (choice.kind === "free" || ((choice.kind === "skill_check" || choice.kind === "ability_check" || choice.kind === "saving_throw") && choice.dc === null))
  ) {
    // V3.2-24 (ADR 0113) : faut-il un jet ? Le modèle CLASSE la phrase, il ne
    // raconte ni ne chiffre rien ; sans réponse utilisable, la lecture du
    // lexique (V3.2-21) reste. Un choix corrigé à la main, une attaque ou un
    // DD saisi ne lui sont pas soumis : le joueur a déjà décidé.
    // V3.2-272 (ADR 0145) : le lexique tranche d'abord ce dont il est sûr ;
    // seule une phrase ambiguë part au modèle. Un sommeil n'a pas de jet (le
    // moteur applique le repos long) ; un test que la phrase désigne sans
    // doute prend le palier moyen, et la réussite automatique reste.
    const decision = decideClassement({ text: parsed.data.text, choice, catalog: CATALOGUE_DES_TESTS_FR });
    if (decision.kind === "test" && choice.kind !== "free") {
      choice = { ...choice, tier: decision.tier };
    } else if (decision.kind === "modele") {
      const p = await fournisseur();
      if (p) {
        const contexte = await readClassifyContext(supabase, { entityId: parsed.data.entityId, campaignId });
        const detection = await classifySoloAction(supabase, p, { userId: user.id, campaignId, text: parsed.data.text, ...contexte });
        if (detection) choice = choiceFromDetection(choice, detection);
      }
    }
  }

  marque("classement");
  const common = {
    entityId: parsed.data.entityId,
    callerId: user.id,
    world: { id: world.id, slug: world.slug },
    locale,
    text: aTerre ?? parsed.data.text,
    corrected: parsed.data.corrected,
    choice,
  };

  // V3-B5 — un choix MECANIQUE en campagne ne se joue plus ici : il se
  // POSE. Rien n'est lance, rien n'est journalise au-dela de la demande
  // elle-meme ; c'est `POST .../encaisser` qui recevra le nombre annonce.
  // L'action libre garde son chemin d'avant ce ticket — rien a differer
  // quand aucun jet n'est en jeu.
  // V3.2-10 : un échange non plus — il se règle tout de suite, sans dé.
  // V3.2-96 : un sort non plus — le serveur lance tout, comme les boutons de la fiche.
  if (choice.kind !== "free" && choice.kind !== "trade" && choice.kind !== "cast_spell" && campaignId) {
    const outcome = await proposeIntentRequest(supabase, { ...common, campaignId, choice });
    marque("pose de la demande");
    if ("error" in outcome) {
      return NextResponse.json({ error: REASON_MESSAGE[outcome.error] }, { status: REASON_STATUS[outcome.error] });
    }
    if (outcome.kind === "pending") {
      const response: PendingTurnResponse = { pending: outcome.request };
      return NextResponse.json(response, { status: 200 });
    }
    // V3.2-24 : le pire jet atteint le DD — aucun dé, le tour se joue comme une action réussie.
    common.choice = { kind: "free", sansJet: { raison: "automatique", what: outcome.what, dc: outcome.dc } };
  }

  // Hors campagne, il n'y a ni scene, ni etat de jeu, ni session ou
  // journaliser : le tour se resout et s'affiche, mais ne change rien. La
  // boucle complete (V3-B2) demande une campagne, et le dit en ne
  // s'executant que la.
  const result = parsed.data.campaignId
    ? await playTurn(supabase, { ...common, campaignId: parsed.data.campaignId })
    : await (async () => {
        const record = await executeIntent(supabase, { ...common, campaignId: null });
        if ("error" in record) return record;
        const outcome: TurnOutcome = { record, changes: [], hints: [], ignored: [], time: null, narration: null };
        return outcome;
      })();

  marque("playTurn");
  if ("error" in result) {
    return NextResponse.json({ error: REASON_MESSAGE[result.error] }, { status: REASON_STATUS[result.error] });
  }
  // V3.2-126 : les indices d'intrigue remarqués sans chercher ouvrent une quête, comme ceux d'un jet ; jamais envoyés au client.
  const serveur: ServerTurnOutcome = result;
  const indicesRemarques = serveur.indicesRemarques ?? [];
  delete serveur.indicesRemarques;

  // La narration : TOUJOURS apres, TOUJOURS best-effort. Le tour ci-dessus
  // est deja complet et journalise — un fournisseur injoignable, une
  // sortie invalide ou une limite de debit ne doit rien lui retirer
  // (specs/cible-locale-et-ia.md §4 : "aucune fonction essentielle ne doit
  // dependre du succes d'un appel").
  if (parsed.data.campaignId && result.record.eventId) {
    const sessionId = await getOrOpenSessionForCampaign(supabase, parsed.data.campaignId);

    // V3-C2 — « le joueur l'a nommée explicitement » : vérifié sur SON
    // propre texte, avant la narration, pour qu'une esquisse tout juste
    // ancrée y participe déjà comme une vraie fiche. Best-effort, même
    // raison que la narration ci-dessous : jamais un tour cassé pour ça.
    try {
      await anchorSketchesNamedInText(supabase, {
        campaignId: parsed.data.campaignId,
        worldId: world.id,
        sessionId,
        callerId: user.id,
        text: parsed.data.text,
      });
    } catch (erreur) {
      // Ignoré volontairement : le tour ci-dessus est déjà acquis.
      console.error("Mémorisation de l'esquisse du tour impossible", erreur);
    }
    marque("session et esquisses nommées");

    // V3.2-47 — rattrapage : les présents sans fiche allégée en reçoivent une
    // (Mabelle, ancrée avant que la fiche existe). Même discipline : best-effort.
    try {
      await ensureNpcSheetsForPresents(supabase, {
        campaignId: parsed.data.campaignId,
        worldId: world.id,
        actorEntityId: parsed.data.entityId,
        callerId: user.id,
      });
    } catch (erreur) {
      // Ignoré volontairement : le tour ci-dessus est déjà acquis ; retenté au tour suivant.
      console.error("Rattrapage des fiches allégées impossible", erreur);
    }
    marque("fiches allégées des présents");

    // V3.2-94 — la réponse à l'offre, APRÈS le premier événement du tour : « Annuler ce tour » la défait.
    if (reponseQuete && !aTerre) {
      try {
        const reponse = await repondreAOffreDeQuete(supabase, {
          campaignId: parsed.data.campaignId,
          sessionId,
          callerId: user.id,
          decision: reponseQuete.decision,
          blockId: reponseQuete.blockId,
        });
        if (reponse.ok) {
          result.record.facts.push(reponse.fait);
          // Acceptée, la quête entre dans la colonne Quêtes, rendue par la page : la scène dans la réponse fait relire l'écran (docs/CABLAGE.md C5).
          if (reponseQuete.decision === "accept") {
            const view = await loadSceneView(supabase, { campaignId: parsed.data.campaignId, worldId: world.id });
            if (view) result.scene = view;
          }
        }
        else console.warn(`Réponse à l'offre de quête non appliquée (${reponse.raison})`);
      } catch (erreur) {
        console.error("Réponse à l'offre de quête impossible", erreur);
      }
    }

    // V3.2-95 — « j'abandonne la quête », puis les échecs que le moteur constate (donneur mort, délai passé).
    // Dans ce tour, pour qu'« Annuler ce tour » les défasse ; la narration les reçoit comme faits établis.
    // V3.2-116 — le pire jet atteignait le DD : la négociation réussit de justesse, sans dé (marge nulle).
    if (ddNegociation !== null && common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique") {
      try {
        const negociee = await negocierRecompense(supabase, { worldId: world.id, campaignId: parsed.data.campaignId, sessionId, callerId: user.id, playerEntityId: parsed.data.entityId, marge: 0 });
        if (negociee.ok) result.record.facts.push(negociee.fait);
        else console.warn(`Négociation de quête non appliquée (${negociee.raison})`);
      } catch (erreur) {
        console.error("Négociation de quête impossible", erreur);
      }
    }

    let queteChangee = false;
    if (!reponseQuete && !aTerre && abandonDansLaPhrase(parsed.data.text)) {
      try {
        const abandon = await abandonnerQueteParLaPhrase(supabase, { worldId: world.id, campaignId: parsed.data.campaignId, sessionId, callerId: user.id, phrase: parsed.data.text });
        if (abandon.ok) {
          result.record.facts.push(abandon.fait);
          queteChangee = true;
        } else console.warn(`Abandon de quête non appliqué (${abandon.raison})`);
      } catch (erreur) {
        console.error("Abandon de quête impossible", erreur);
      }
    }
    try {
      const echecs = await constaterLesEchecs(supabase, { worldId: world.id, campaignId: parsed.data.campaignId, sessionId, callerId: user.id });
      result.record.facts.push(...echecs);
      if (echecs.length > 0) queteChangee = true;
    } catch (erreur) {
      console.error("Échecs de quête impossibles à constater", erreur);
    }
    marque("quêtes (réponse, négociation, abandon, échecs)");
    // La colonne Quêtes a changé : la scène dans la réponse fait relire l'écran (docs/CABLAGE.md C5).
    if (queteChangee && !result.scene) {
      try {
        const view = await loadSceneView(supabase, { campaignId: parsed.data.campaignId, worldId: world.id });
        if (view) result.scene = view;
      } catch (erreur) {
        console.error("Relecture de la scène après un changement de quête impossible", erreur);
      }
    }

    // V3.2-50 — un jet réussi sur un PNJ fait découvrir des indices ; la narration les reçoit comme faits établis.
    let indices = 0;
    try {
      const clues = await revealCluesFromCheck(supabase, {
        campaignId: parsed.data.campaignId,
        world: { id: world.id, slug: world.slug },
        locale,
        actorEntityId: parsed.data.entityId,
        callerId: user.id,
        eventId: result.record.eventId,
        detail: result.record.detail,
        text: common.text,
      });
      indices = clues.revealed;
      result.record.facts.push(...clues.facts);
      // V3.2-112 — l'indice d'une intrigue ouvre une quête liée (une annonce, sans nom ni coupable).
      const pistesDIntrigue = [...(clues.intrigueClues ?? []), ...indicesRemarques];
      if (pistesDIntrigue.length > 0) {
        const pistes = await ouvrirQuetesDIntrigue(supabase, {
          worldId: world.id,
          campaignId: parsed.data.campaignId,
          sessionId,
          sessionEventId: result.record.eventId,
          callerId: user.id,
          playerEntityId: parsed.data.entityId,
          clues: pistesDIntrigue,
        });
        result.record.facts.push(...pistes);
        if (pistes.length > 0 && !result.scene) {
          const view = await loadSceneView(supabase, { campaignId: parsed.data.campaignId, worldId: world.id });
          if (view) result.scene = view;
        }
      }
    } catch (erreur) {
      console.error("Indices du jet impossibles à révéler", erreur);
    }
    marque("indices du jet");

    // V3.2-62 — une attaque contre un PNJ montre sa CA (le fait la dit déjà) : la fiche découverte la retient.
    try {
      await revealAcFromAttack(supabase, {
        campaignId: parsed.data.campaignId,
        worldId: world.id,
        actorEntityId: parsed.data.entityId,
        callerId: user.id,
        eventId: result.record.eventId,
        detail: result.record.detail,
      });
    } catch (erreur) {
      console.error("CA de la cible impossible à retenir", erreur);
    }
    marque("CA de la cible");

    // V3.2-80 — « je cache ma dague sous ma cape » : un jet réussi la cache, avec son total pour DD secret. Avant que les PNJ regardent.
    try {
      const cache = await applyPcConcealment(supabase, {
        world: { id: world.id, slug: world.slug },
        locale,
        pcEntityId: parsed.data.entityId,
        callerId: user.id,
        text: parsed.data.text,
        detail: result.record.detail,
        sessionId,
      });
      if (cache) result.record.facts.push(cache);
    } catch (erreur) {
      console.error("Geste de dissimulation impossible", erreur);
    }
    marque("dissimulation");

    // V3.2-80 — dans l'autre sens, les PNJ de la pièce voient ce que le personnage porte à découvert. Secret du MJ, best-effort.
    try {
      await observePcAtSight(supabase, {
        campaignId: parsed.data.campaignId,
        world: { id: world.id, slug: world.slug },
        locale,
        pcEntityId: parsed.data.entityId,
        callerId: user.id,
        sessionEventId: result.record.eventId,
      });
    } catch (erreur) {
      console.error("Observation du personnage par les PNJ impossible", erreur);
    }
    marque("observation par les PNJ");

    // V3.2-168 — les PNJ de la pièce ont peut-être entendu parler de lui (rumeurs de leur ville, de leurs factions). Secret du MJ, best-effort.
    try {
      await entendreParlerDuPersonnage(supabase, {
        worldId: world.id,
        campaignId: parsed.data.campaignId,
        pcEntityId: parsed.data.entityId,
        callerId: user.id,
      });
    } catch (erreur) {
      console.error("Rumeurs sur le personnage non tirées", erreur);
    }
    marque("rumeurs");

    // V3.2-53 — ceux qui partagent la pièce sont vus : leur fiche entre au Wiki.
    try {
      const decouverts = (await discoverWhoIsHere(supabase, { campaignId: parsed.data.campaignId, callerId: user.id })) + indices;
      // L'écran ne relit le Wiki qu'avec une scène dans la réponse (`router.refresh`, docs/CABLAGE.md C5) :
      // sans elle, la fiche découverte n'apparaissait qu'au rechargement de la page.
      if (decouverts > 0) {
        const view = await loadSceneView(supabase, { campaignId: parsed.data.campaignId, worldId: world.id });
        if (view) result.scene = view;
      }
    } catch (erreur) {
      console.error("Découverte des présents du tour impossible", erreur);
    }
    marque("découverte des présents");

    // V3.1-224 (ADR 0103) : le fournisseur de CE compte ; sans lui, le tour reste joué, muet.
    let provider: AiProvider | null;
    try {
      provider = await fournisseur();
    } catch (erreur) {
      console.error("Fournisseur d'IA du compte illisible", erreur);
      result.sansNarration = raisonSansNarration(erreur);
      result.sansNarrationDetail = detailSansNarration(erreur);
      return NextResponse.json(result, { status: 200 });
    }
    if (!provider) return NextResponse.json({ ...result, sansNarration: "aucun_fournisseur" }, { status: 200 });
    const campagne = parsed.data.campaignId;
    const eventId = result.record.eventId;
    const fournisseurDuTour = provider;

    // V3.2-273 (ADR 0146) : le tour part MAINTENANT, en première ligne ; le récit
    // suit dans la même réponse. La narration n'est appelée qu'une fois cette
    // ligne écrite (règle 8), et TOUJOURS best-effort : un fournisseur
    // injoignable, une sortie invalide ou une limite de débit ne retirent rien
    // au tour déjà affiché (specs/cible-locale-et-ia.md §4).
    marque("première ligne (le tour)");
    return reponseEnDeuxTemps(result, async (): Promise<NarrationTourResponse> => {
      try {
        const viewer = await buildViewerForWorld(supabase, world.id, user.id);
        marque("lecteur");
        const outcome = await narrateSoloTurn(supabase, fournisseurDuTour, {
          worldId: world.id,
          campaignId: campagne,
          playerEntityId: parsed.data.entityId,
          viewer,
          userId: user.id,
          sessionId,
          fromEventId: eventId,
          playerAction: parsed.data.text,
          facts: result.record.facts,
          changes: result.changes,
          hints: result.hints,
          playerHpMax: result.actorHpMax ?? null,
        });
        marque("narration (contexte et IA)");
        if (!outcome.ok || !outcome.narration) return recitManque("inutilisable");
        // V3.2-54 — un PNJ de la pièce sans portrait reçoit son bloc « Apparence »,
        // nourri de ce que la narration vient de montrer. Best-effort, un par tour.
        try {
          await ensureNpcAppearancesForPresents(supabase, fournisseurDuTour, {
            world: { id: world.id, slug: world.slug },
            campaignId: campagne,
            sessionEventId: eventId,
            actorEntityId: parsed.data.entityId,
            callerId: user.id,
            locale,
            narration: outcome.narration,
          });
        } catch (erreur) {
          // Ignoré volontairement : la narration est acquise ; retenté au tour suivant.
          console.error("Portrait d'un PNJ impossible", erreur);
        }
        marque("portraits des présents");
        // V3.2-18 : l'heure atteinte après la narration, pour l'en-tête ; V3.2-19 : la scène si elle a bougé.
        return {
          narration: { text: outcome.narration, npcReaction: outcome.npcReaction ?? null },
          time: outcome.time ?? null,
          ...(outcome.scene ? { scene: outcome.scene } : {}),
        };
      } catch (erreur) {
        // L'appel a échoué : le tour reste valide sans narration, jamais une
        // erreur renvoyée au joueur pour ça — seulement sa raison (V3.1-223).
        console.error("Narration du tour impossible", erreur);
        marque("narration (échec)");
        return recitManque(raisonSansNarration(erreur), detailSansNarration(erreur));
      }
    });
  }

  marque("fin");
  return NextResponse.json(result, { status: 200 });
}
