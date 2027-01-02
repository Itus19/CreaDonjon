import { NextResponse, after, type NextRequest } from "next/server";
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
import { attaqueInterditeParLaConduite, conduiteDuTourDuPj, prendLeTour } from "@/src/server/services/conduiteALaBascule";
import { estFinDeTour } from "@/src/core/rules/tourSolo";
import { actionCommuneEnCombat } from "@/src/server/services/actionsCommunesSolo";
import { seTenirPretEnCombat } from "@/src/server/services/seTenirPretSolo";
import { lutteEnCombat } from "@/src/server/services/lutteSolo";
import { selleEnCombat } from "@/src/server/services/selleSolo";
import { ordreAuxConvoquesEnCombat } from "@/src/server/services/soloConvocations";
import { attaqueDuFamilierEnCombat } from "@/src/server/services/familierDuPacte";
import { jetContreLaMortDuTour } from "@/src/server/services/soloDowned";
import { vengeanceAvantLeJetSolo } from "@/src/server/services/vengeanceAveuglante";
import { buildViewerForWorld } from "@/src/server/services/visibility";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import type { Locale } from "@/src/i18n/request";
// La narration n'est appelee QU'APRES que playTurn a rendu son resultat,
// jamais avant (garde-fou de turnIntent.noAi.test.ts, desormais reecrit
// pour verifier cet ORDRE plutot que l'absence totale de ces imports).
import { leMoteurRaconte, resolveProviderForUser, roleDeLIa } from "@/src/server/ai/resolveProvider";
import { reformulerLeTour } from "@/src/server/ai/soloReformulation";
import { narrateSoloTurn, raisonSansNarration, detailSansNarration } from "@/src/server/ai/soloNarration";
import { jouerApresTour } from "@/src/server/services/apresTour";
import { gesteDePiege } from "@/src/core/rules/pieges";
import { ensureNpcAppearance, preparerLesPresents } from "@/src/server/services/npcAppearance";
import { aUneOffreEnAttente, ddPourNegocier } from "@/src/server/services/soloQuests";
import { CLE_DE_SUJET, POUR_FAIRE_PARLER, type CleDeSujet, type ResultatInfluence } from "@/src/core/rules/conversation";
import { preparerLaConversation } from "@/src/server/services/conversation";
import { reponseDansLaPhrase } from "@/src/core/rules/soloQuests";
import { ddPourMarchander } from "@/src/server/services/comptoir";
import { ddPourLeMarcheNoir } from "@/src/server/services/marcheNoir";
import { ddPourUnMilieu } from "@/src/server/services/milieux";
import { ddPourLaParole } from "@/src/server/services/bruits";
import { ddPourEstimer, type EstimationSansDe } from "@/src/server/services/connaisseurs";
import { QUANTITE_MAX } from "@/src/core/rules/quantite";
import { negociationDansLaPhrase } from "@/src/core/rules/questReward";
import { decideClassement, decideSansModele } from "@/src/core/rules/classementDuTour";
import { CATALOGUE_DES_TESTS_FR } from "@/src/i18n/testsDeLaFiche";
import { TESTS_PROBABLES_FR } from "@/src/i18n/testsProbablesFr";
import type { NarrationTourResponse, PendingTurnResponse, TurnOutcome } from "@/lib/solo/types";
import { recitManque, reponseEnDeuxTemps } from "@/lib/solo/tourEnDeuxTemps";
import { chronometre } from "@/lib/mesure/chrono";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// V4-197 (Fragilisation occulte) : la suite d'une réaction automatique se joue par l'activation d'aptitude.
brancherLesSuitesAutomatiques();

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
      direction: z.enum(["buy", "sell", "give", "settle", "hire", "dismiss", "spell_service"]),
      entryId: z.string().min(1).max(120),
      targetId: targetField,
      // V3.2-11 : « Mettre sur l'ardoise » — un achat consommé sur place, dû plutôt que payé.
      onTab: z.boolean().optional(),
      // V4-86 : combien (« deux sacs de sel ») ; le prix de chacun reste celui du serveur.
      qty: z.number().int().min(1).max(QUANTITE_MAX).optional(),
    }),
    // V3.2-24 : « Sans jet » sur la pastille — la demande posée est abandonnée, la phrase se joue sans dé.
    z.object({ kind: z.literal("free"), sansJet: z.literal(true).optional() }),
  ]),
  // V4-228 : un sujet choisi dans la liste d'un présent ; sans clé, la liste elle-même. La phrase suit, pour le journal.
  sujet: z.object({ npcId: z.string().min(1).max(80), cle: z.string().regex(CLE_DE_SUJET).nullable() }).optional(),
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
  // V4-93 : le tir, refusé avant tout dé.
  beyond_range: 409,
  beyond_reach: 409,
  no_ammunition: 409,
  // V4-116 : sous Verrou magique, aucun jet pour ouvrir sans magie.
  magic_lock: 409,
  charmed_by_target: 409,
  not_a_spellcaster: 400,
  // V3.2-10 : les refus d'un échange (turnIntent.ts, `TradeErrorReason`).
  offer_not_found: 404,
  no_resale_price: 400,
  no_buyer_here: 400,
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
  // V5-41 : le temps et la matière.
  nothing_to_rewind: 409,
  not_enough_matter: 409,
  time_has_no_hold: 409,
  no_save_data: 400,
  spell_too_long_for_combat: 400,
  not_prepared: 400,
  not_a_ritual: 400,
  // V3.2-222 : les composantes du sort.
  hands_not_free: 400,
  weapon_not_held: 400,
  mouth_not_free: 400,
  costly_component_missing: 400,
  wild_shape_no_spell: 409,
  wild_shape_costly_material: 409,
  armor_untrained: 409,
  item_not_mastered: 409,
  // V4-134 : une Métamagie nommée par la phrase et refusée.
  metamagic_refused: 400,
  // V4-59 : un sort lancé depuis un objet.
  item_attunement_required: 400,
  item_attunement_not_allowed: 400,
  item_spell_missing: 400,
  spell_not_on_class_list: 400,
  item_no_charges: 409,
  // V5-32 : la magie payée en points.
  no_channeling: 409,
  no_magic_points: 409,
  beyond_mastery: 409,
  // V5-34 : les prières.
  no_favor: 409,
  beyond_fervor: 409,
  god_too_far: 409,
  no_credit: 409,
  beyond_pact: 409,
  // V4-171 : l'Intervention divine.
  not_cleric_spell: 409,
  level_too_high: 409,
  reaction_spell: 409,
  intervention_spent: 409,
  no_divine_intervention: 409,
} as const;
const REASON_MESSAGE = {
  not_found: "Fiche de personnage introuvable ou sans ruleset résolvable.",
  forbidden: "Vous n'avez pas le droit de jouer cette fiche.",
  item_not_found: "Cet objet n'est plus dans l'inventaire.",
  not_a_weapon: "Cet objet n'est pas une arme.",
  total_cover: "La cible est entièrement à l'abri : on ne peut pas la viser d'ici.",
  beyond_range: "La cible est au-delà de la longue portée de ton arme : rapproche-toi d'abord.",
  beyond_reach: "La cible est hors de l'allonge de ton arme : approche-toi d'abord.",
  no_ammunition: "Tu n'as plus de munitions pour cette arme.",
  magic_lock: "Sous Verrou magique, cela ne s'ouvre pas sans magie : il faut un sort comme Déblocage, ou la personne qui l'a posé.",
  charmed_by_target: "Charmé par cette cible, le personnage ne peut pas l\'attaquer.",
  not_a_spellcaster: "Cette fiche ne lance pas de sorts.",
  offer_not_found: "Cette offre n'est plus à la carte du lieu.",
  no_resale_price: "Cet objet n'a pas de prix connu : il ne se vend pas au prix de la table.",
  no_buyer_here: "Personne ici n'achète de denrées en gros : il faut un marché, ou quelqu'un qui en fait commerce, dans une ville de la carte.",
  conflict: "L'inventaire a changé entre-temps : réessaie.",
  trade_refused: "Le système monétaire du monde ne connaît pas la pièce de ce prix.",
  no_tab_here: "Rien n'est dû sur l'ardoise de ce lieu.",
  tab_full: "L'ardoise est pleine : règle-la avant d'y ajouter quelque chose.",
  tab_services_only: "Seul ce qui se consomme sur place va sur l'ardoise.",
  spell_not_known: "Ta fiche ne permet pas de lancer ce sort.",
  slot_too_low: "Ce sort demande un emplacement d'un niveau plus élevé.",
  no_slot_available: "Plus aucun emplacement de ce niveau : un repos long les rend.",
  spell_needs_target: "Sur qui ? Choisis la cible du sort parmi les présents.",
  nothing_to_rewind: "Il n'y a pas de round à reprendre ici. Le sort ne part pas, et tu gardes tes points.",
  not_enough_matter: "Il n'y a pas là de quoi faire un seul lot. Le sort ne part pas, et tu gardes tes points.",
  time_has_no_hold: "Le temps n'a pas de prise là-dessus. Le sort ne part pas, et tu gardes tes points.",
  no_save_data: "Ce sort ne dit pas quelle sauvegarde il demande : il ne se joue pas encore.",
  spell_too_long_for_combat: "Ce sort demande une minute ou plus d'incantation : il ne se lance pas pendant un combat.",
  not_prepared: "Ce sort est dans ton grimoire, mais pas parmi tes sorts préparés. Un rituel peut se lancer sans le préparer : écris « en rituel ».",
  not_a_ritual: "Ce sort ne porte pas l'étiquette Rituel : il demande un emplacement.",
  hands_not_free: "Il te faut une main libre pour les gestes du sort : tes deux mains sont prises.",
  weapon_not_held: "Ce sort imprègne l'arme que tu tiens : prends d'abord une arme en main.",
  mouth_not_free: "Il te faut parler pour lancer ce sort, et ta bouche n'est pas libre.",
  costly_component_missing: "Ce sort demande une composante coûteuse que tu n'as pas dans ton sac (réglage « Composantes coûteuses » allumé).",
  wild_shape_no_spell: "Sous Forme sauvage, tu ne peux pas lancer de sort : reprends d'abord ta forme.",
  item_not_mastered: "L'objet n'a pas répondu : ton jet d'activation est raté, et l'usage est dépensé. Pratique les Arcanes ou son élément.",
  armor_untrained: "Tu portes une armure sans y être formé : impossible de lancer un sort tant que tu ne l'as pas retirée.",
  wild_shape_costly_material: "Même avec Sorts de bête, un sort à composante coûteuse ou consumée ne se lance pas sous forme de Bête.",
  metamagic_refused: "Cette Métamagie ne joue pas ici : option que tu n'as pas choisie, sort qui ne s'y prête pas, une option de trop, ou plus assez de points de sorcellerie.",
  item_attunement_required: "Cet objet demande un lien : harmonise-toi avec lui (un repos court) avant de t'en servir.",
  item_attunement_not_allowed: "Cet objet ne se lie qu'à certaines classes, et la tienne n'en est pas.",
  item_spell_missing: "Cet objet ne porte pas ce sort, ou la fiche du sort est introuvable.",
  spell_not_on_class_list: "Ce sort n'est sur la liste d'aucune de tes classes : le parchemin reste illisible pour toi.",
  item_no_charges: "L'objet n'a plus assez de charges : l'aube lui en rend.",
  no_channeling: "Tu sais ce sort, mais tu n'as jamais canalisé : entraîne-toi d'abord à la compétence qui canalise, et les points de magie viendront.",
  no_magic_points: "Tu n'as plus assez de points de magie pour ce sort : le repos les rend.",
  no_favor: "Tu n'as plus assez de Faveur pour cette prière : tes rites et les actes que ta foi valorise la rendent.",
  beyond_fervor: "Cette prière demande plus de Ferveur que tu n'en as : elle reste sans réponse.",
  god_too_far: "Les dieux sont loin : on ne les entend qu'en terre sacrée ou dans un lieu de culte.",
  no_credit: "Tu n'as plus assez de crédit auprès de la puissance : demande-lui davantage, ou rends le service dû.",
  beyond_pact: "Ce sort demande un lien plus fort avec la puissance : elle ne te le prête pas encore.",
  beyond_mastery: "Ce sort dépasse de trop loin ce que tu maîtrises : même en forçant, il ne partira pas.",
  // V4-171 : l'Intervention divine.
  not_cleric_spell: "L'Intervention divine ne lance qu'un sort de la liste du Clerc.",
  level_too_high: "L'Intervention divine lance un sort du 5e niveau ou moins (Souhait seulement au niveau 20).",
  reaction_spell: "L'Intervention divine ne lance pas un sort dont l'incantation est une réaction.",
  intervention_spent: "Intervention divine déjà employée : un repos long la rend (plusieurs après Souhait).",
  no_divine_intervention: "Ce personnage n'a pas l'Intervention divine (Clerc 10).",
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
  // V4-225 : au cran « sans récit », il n'y a pas de fournisseur pour ce tour (ni classement, ni récit, ni portrait).
  const campaignId = parsed.data.campaignId;
  const roleIa = campaignId ? await roleDeLIa(supabase, campaignId) : "complet";
  const sansRecit = leMoteurRaconte(roleIa);
  // V4-25 : quand l'IA ne fait que conter, elle ne classe rien non plus ; la barre a posé la question à la personne.
  const propose = campaignId !== undefined && roleIa === "complet";
  let provider: AiProvider | null | undefined;
  const fournisseur = async () => {
    if (sansRecit) return null;
    if (provider === undefined) provider = await resolveProviderForUser(supabase, user.id);
    return provider;
  };

  // V4-197 (Vengeance aveuglante) : sur le point de faire son jet contre la mort, une aptitude qui y répond se joue
  // d'office ; relevé, le personnage joue son tour comme d'habitude, ces phrases en tête.
  const releve = campaignId ? await vengeanceAvantLeJetSolo(supabase, { campaignId, entityId: parsed.data.entityId, callerId: user.id, locale }) : null;
  // À 0 PV, ni stabilisé ni mort : le tour est un jet contre la mort, quoi que dise la phrase (règles 2024).
  const tourATerre = campaignId && !releve ? await jetContreLaMortDuTour(supabase, { campaignId, entityId: parsed.data.entityId, callerId: user.id, locale }) : null;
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
  // V4-86 : « je marchande » devant un comptoir ou une carte — Persuasion ou Intimidation, un essai par jour et par lieu.
  const marchandage =
    !reponseQuete && !aTerre && ddNegociation === null && campaignId && !parsed.data.corrected && (received.kind === "free" || (received.kind === "skill_check" && received.dc === null))
      ? await ddPourMarchander(supabase, { campaignId, entityId: parsed.data.entityId, phrase: parsed.data.text })
      : null;
  // V4-102 : « j'estime la valeur de la cape » — Arcanes ou Histoire, un seul essai par objet.
  const estimation =
    !reponseQuete && !aTerre && ddNegociation === null && marchandage === null && campaignId && !parsed.data.corrected && (received.kind === "free" || (received.kind === "skill_check" && received.dc === null))
      ? await ddPourEstimer(supabase, { campaignId, entityId: parsed.data.entityId, phrase: parsed.data.text, locale })
      : null;
  // V4-88 : « je cherche le marché noir » — Investigation ou Persuasion, un essai par jour et par ville.
  const marcheNoir =
    !reponseQuete && !aTerre && ddNegociation === null && marchandage === null && estimation === null && campaignId && !parsed.data.corrected && (received.kind === "free" || (received.kind === "skill_check" && received.dc === null))
      ? await ddPourLeMarcheNoir(supabase, { worldId: world.id, campaignId, entityId: parsed.data.entityId, phrase: parsed.data.text })
      : null;
  // V4-339 : « je cherche la résistance » — un milieu de l'ombre, au DD de son degré ; un essai par jour.
  const milieu =
    !reponseQuete && !aTerre && ddNegociation === null && marchandage === null && estimation === null && marcheNoir === null && campaignId && !parsed.data.corrected && (received.kind === "free" || (received.kind === "skill_check" && received.dc === null))
      ? await ddPourUnMilieu(supabase, { campaignId, entityId: parsed.data.entityId, phrase: parsed.data.text })
      : null;
  // V4-348 : « je fais courir le bruit que… » — lancer, démentir ou faire taire un bruit ; le moteur dit s'il faut un dé.
  const bruit = !reponseQuete && !aTerre && campaignId && !parsed.data.corrected && !parsed.data.sujet && received.kind !== "cast_spell" ? await ddPourLaParole(supabase, { worldId: world.id, campaignId, entityId: parsed.data.entityId, phrase: parsed.data.text }) : null;
  marque("avant le tour (à terre, quête, négociation)");

  // V4-228 (ADR 0183) : parler à un présent d'un sujet, choisi dans la liste ou tapé ; le moteur a décidé de la réponse avant tout récit.
  // Aucune lecture pour une phrase qui ne parle à personne. Un sujet non reconnu ne coûte pas de tour : la phrase reste au champ.
  let sujet: CleDeSujet | undefined;
  let hesitation: string | undefined;
  if (campaignId && !aTerre && received.kind === "skill_check" && parsed.data.corrected && POUR_FAIRE_PARLER.has(received.actionId)) {
    // La personne change de compétence sur la pastille (Intimidation plutôt que Persuasion) : le sujet reste le même.
    const attente = (await getEntityRuntimeState(supabase, parsed.data.entityId, campaignId)).pending_request;
    if (attente?.influence?.sujet && attente.player_action_text === parsed.data.text) {
      sujet = attente.influence.sujet as CleDeSujet;
      hesitation = attente.influence.replique;
    }
  }
  if (campaignId && !aTerre && received.kind === "free" && received.sansJet) {
    // Renoncer à insister : la demande tombe, et aucun tour n'est joué (§B4.4).
    const attente = (await getEntityRuntimeState(supabase, parsed.data.entityId, campaignId)).pending_request;
    if (attente?.influence?.sujet) {
      const sessionId = await getOrOpenSessionForCampaign(supabase, campaignId);
      await applyRuntimeStateChange(supabase, { entityId: parsed.data.entityId, campaignId, patch: { pending_request: null }, note: "Demande abandonnée : le personnage n'insiste pas", sessionId, actor: "player", actorUserId: user.id });
      return NextResponse.json({ pending: null } satisfies PendingTurnResponse, { status: 200 });
    }
  }
  const conversation =
    campaignId && !aTerre && bruit === null && received.kind === "free" && !received.sansJet && !parsed.data.corrected && (parsed.data.sujet || (!reponseQuete && ddNegociation === null && marchandage === null))
      ? await preparerLaConversation(supabase, {
          worldId: world.id,
          campaignId,
          callerId: user.id,
          playerEntityId: parsed.data.entityId,
          text: parsed.data.text,
          sujet: parsed.data.sujet ? { npcId: parsed.data.sujet.npcId, cle: parsed.data.sujet.cle as CleDeSujet | null } : null,
          avecModele: async () => (await fournisseur()) !== null,
        })
      : null;
  if (parsed.data.sujet && !conversation) return NextResponse.json({ error: "Cette personne n'est plus là pour en parler." }, { status: 409 });
  if (conversation?.kind === "sujets") return NextResponse.json({ error: conversation.message, conversation: conversation.conversation }, { status: 409 });
  marque("conversation");

  if (conversation?.kind === "tour") {
    // « Du travail » : rien à classer, les suites du tour disent ce que la personne confie.
    choice = { kind: "free" };
  } else if (conversation) {
    if (conversation.hesite) {
      sujet = conversation.echange.cle;
      hesitation = conversation.hesite;
      choice = { kind: "skill_check", actionId: "persuasion", targetId: `entity:${conversation.echange.npcId}`, advantage: "normal", dc: null };
    } else choice = { kind: "free", echange: conversation.echange };
  } else if (aTerre) {
    choice = { kind: "free" };
  } else if (reponseQuete && campaignId) {
    choice = { kind: "free" };
  } else if (bruit === "sans") {
    choice = { kind: "free" };
  } else if (bruit !== null) {
    choice = { kind: "skill_check", actionId: bruit.competence, targetId: null, advantage: "normal", dc: bruit.dc, bruit: true };
  } else if (competenceNegociation && ddNegociation !== null) {
    choice = { kind: "skill_check", actionId: competenceNegociation, targetId: null, advantage: "normal", dc: ddNegociation };
  } else if (marchandage === "deja" || marchandage === "incompris") {
    choice = { kind: "free" };
  } else if (marchandage !== null) {
    choice = { kind: "skill_check", actionId: marchandage.competence, targetId: null, advantage: "normal", dc: marchandage.dc, marchandage: true };
  } else if (estimation !== null && "etat" in estimation) {
    choice = { kind: "free" };
  } else if (estimation !== null) {
    choice = { kind: "skill_check", actionId: estimation.competence, targetId: null, advantage: "normal", dc: estimation.dc, estimation: { objet: estimation.objet } };
  } else if (marcheNoir === "deja" || marcheNoir === "connu") {
    choice = { kind: "free" };
  } else if (marcheNoir !== null) {
    choice = { kind: "skill_check", actionId: marcheNoir.competence, targetId: null, advantage: "normal", dc: marcheNoir.dc, marcheNoir: true };
  } else if (milieu !== null && milieu.issue === "deja") {
    choice = { kind: "free" };
  } else if (milieu !== null) {
    choice = { kind: "skill_check", actionId: milieu.competence, targetId: null, advantage: "normal", dc: milieu.dc, milieu: milieu.ban };
  } else if (received.kind === "free" && estFinDeTour(parsed.data.text)) {
    // V4-64 (ADR 0151) : « je finis mon tour » n'a rien à classer ; la boucle du tour fait jouer les autres.
    choice = { kind: "free" };
  } else if (
    campaignId &&
    !parsed.data.corrected &&
    (received.kind === "free" || (received.kind === "skill_check" && received.actionId === "acrobatics" && received.dc === null)) &&
    ((await ordreAuxConvoquesEnCombat(supabase, { campaignId, entityId: parsed.data.entityId, text: parsed.data.text })) ||
      (await attaqueDuFamilierEnCombat(supabase, { campaignId, entityId: parsed.data.entityId, text: parsed.data.text })) ||
      (await lutteEnCombat(supabase, { campaignId, entityId: parsed.data.entityId, text: parsed.data.text })) ||
      (await selleEnCombat(supabase, { campaignId, entityId: parsed.data.entityId, text: parsed.data.text })) ||
      (await actionCommuneEnCombat(supabase, { campaignId, text: parsed.data.text })) ||
      (await seTenirPretEnCombat(supabase, { campaignId, text: parsed.data.text })) ||
      gesteDePiege(parsed.data.text))
  ) {
    // V4-123 : un ordre à une créature convoquée (« le dragon attaque le garde ») — aucune action, rien à classer.
    // V4-138 : l'attaque du familier (Pacte de la chaîne) — la boucle du tour la paie et la joue.
    // V4-68 : empoigner, pousser, se dégager, se relever, lâcher prise — le moteur joue la lutte, les dés au serveur.
    // V4-188 : monter en selle, mettre pied à terre, l'ordre à une monture contrôlée.
    // V4-66 : Esquiver, Se désengager, Foncer, Aider en combat — rien à classer, aucun jet ; la boucle du tour les joue.
    // V4-242 : désarmer un piège, se dégager d'un filet — le moteur lance lui-même le test au DD du piège (`piegesSolo.ts`).
    // V4-67 : Se tenir prêt aussi (son déclencheur est lu par le lexique, jamais par un modèle).
    choice = { kind: "free" };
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
    const decision = propose
      ? decideClassement({ text: parsed.data.text, choice, catalog: CATALOGUE_DES_TESTS_FR })
      : decideSansModele({ text: parsed.data.text, choice, lexique: TESTS_PROBABLES_FR });
    if (decision.kind === "test" && choice.kind !== "free") {
      choice = { ...choice, tier: decision.tier };
    } else if (decision.kind === "oracle") {
      choice = { kind: "free", oracle: decision.likelihood };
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
    ...(tourATerre ? { typesDuTexte: tourATerre.types } : {}),
    corrected: parsed.data.corrected,
    choice,
  };

  // V4-114 (esquisse solo A) — sous un ordre (Injonction, Suggestion, Confusion, Domination), en combat : un ordre qui
  // prend le tour se joue en action libre (le moteur joue le geste, la phrase colore le récit) ; un ordre qui le laisse
  // libre refuse l'attaque qu'il interdit, avant tout dé. Coût : la lecture du tour (le combat, ses lignes) et des
  // effets du personnage, à chaque tour en campagne (une seule lecture hors combat).
  const sousConduite = campaignId && !aTerre ? await conduiteDuTourDuPj(supabase, { campaignId, entityId: parsed.data.entityId }) : null;
  if (sousConduite) {
    const choix = common.choice;
    if (prendLeTour(sousConduite.conduite)) common.choice = { kind: "free" };
    else if ((choix.kind === "weapon_attack" || choix.kind === "cast_spell") && choix.targetId) {
      const id = choix.targetId;
      const cible = sousConduite.lu.lignes.find((l) => `participant:${l.id}` === id || (l.entity_id !== null && `entity:${l.entity_id}` === id)) ?? null;
      const refus = attaqueInterditeParLaConduite(sousConduite.conduite, cible);
      if (refus) return NextResponse.json({ error: refus }, { status: 409 });
    }
  }

  // V3-B5 — un choix MECANIQUE en campagne ne se joue plus ici : il se
  // POSE. Rien n'est lance, rien n'est journalise au-dela de la demande
  // elle-meme ; c'est `POST .../encaisser` qui recevra le nombre annonce.
  // L'action libre garde son chemin d'avant ce ticket — rien a differer
  // quand aucun jet n'est en jeu.
  // V3.2-10 : un échange non plus — il se règle tout de suite, sans dé.
  // V3.2-96 : un sort non plus — le serveur lance tout, comme les boutons de la fiche.
  if (common.choice.kind !== "free" && common.choice.kind !== "trade" && common.choice.kind !== "cast_spell" && campaignId) {
    const demande = common.choice;
    const outcome = await proposeIntentRequest(supabase, { ...common, campaignId, choice: demande, ...(sujet ? { sujet, ...(hesitation ? { hesitation } : {}) } : {}) });
    marque("pose de la demande");
    if ("error" in outcome) {
      return NextResponse.json({ error: REASON_MESSAGE[outcome.error] }, { status: REASON_STATUS[outcome.error] });
    }
    if (outcome.kind === "pending") {
      const response: PendingTurnResponse = { pending: outcome.request };
      return NextResponse.json(response, { status: 200 });
    }
    // V4-228 : elle a déjà repoussé cette demande, ou ne la comprend pas : rien n'est joué, la phrase reste au champ.
    if (sujet && outcome.kind === "refus") return NextResponse.json({ error: outcome.fait }, { status: 409 });
    // V3.2-24 : le pire jet atteint le DD — aucun dé, le tour se joue comme une action réussie.
    // V4-110 : ou le test rate d'office (Assourdi qui écoute) — aucun dé, le tour se joue comme un échec.
    const acquis: ResultatInfluence = outcome.kind === "auto" ? "reussie" : "ratee";
    common.choice =
      sujet && demande.targetId ? { kind: "free", echange: { npcId: demande.targetId.slice("entity:".length), cle: sujet, minutes: 1, influence: acquis } } :
      outcome.kind === "auto_fail"
        ? { kind: "free", sansJet: { raison: "echec_automatique", what: outcome.what, pourquoi: outcome.pourquoi } }
        : // V4-90 : aucun test n'est dû (Influence accordée ou refusée, se cacher à découvert) ; le fait du moteur le dit.
          outcome.kind === "sans_test"
          ? { kind: "free", sansJet: { raison: "sans_test", fait: outcome.fait } }
          : outcome.kind === "refus"
          ? { kind: "free", sansJet: { raison: "refus", fait: outcome.fait } }
          : { kind: "free", sansJet: { raison: "automatique", what: outcome.what, dc: outcome.dc } };
  }

  // Hors campagne, il n'y a ni scene, ni etat de jeu, ni session ou
  // journaliser : le tour se resout et s'affiche, mais ne change rien. La
  // boucle complete (V3-B2) demande une campagne, et le dit en ne
  // s'executant que la.
  const result = parsed.data.campaignId
    ? await playTurn(supabase, { ...common, campaignId: parsed.data.campaignId, ...(sousConduite ? { sousConduite } : {}), ...(releve ? { faitsAvant: releve } : {}) })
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
  // V4-303 : l'écran l'a déjà dans `changes` ; il part au journal avec les suites du tour.
  const duMonde = serveur.duMonde;
  delete serveur.duMonde;
  // V4-20 : un déplacement lu dans la phrase fait relire la scène, avec les suites du tour.
  const sceneARelire = serveur.sceneARelire === true;
  delete serveur.sceneARelire;

  // La narration : TOUJOURS apres, TOUJOURS best-effort. Le tour ci-dessus
  // est deja complet et journalise — un fournisseur injoignable, une
  // sortie invalide ou une limite de debit ne doit rien lui retirer
  // (specs/cible-locale-et-ia.md §4 : "aucune fonction essentielle ne doit
  // dependre du succes d'un appel").
  if (parsed.data.campaignId && result.record.eventId) {
    const sessionId = await getOrOpenSessionForCampaign(supabase, parsed.data.campaignId);

    // V3.2-276 : les suites du tour (esquisses, fiches, quêtes, indices, CA, dissimulation, rumeurs, découverte)
    // partent ensemble là où elles ne dépendent pas l'une de l'autre ; l'ordre réel est écrit dans `apresTour.ts`.
    const estimationSansDe: EstimationSansDe | null =
      estimation === null ? null : "etat" in estimation ? estimation : common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique" ? { objet: estimation.objet, etat: "automatique" } : null;
    await jouerApresTour(supabase, {
      campaignId: parsed.data.campaignId,
      world: { id: world.id, slug: world.slug },
      locale,
      callerId: user.id,
      entityId: parsed.data.entityId,
      text: parsed.data.text,
      sessionId,
      result,
      eventId: result.record.eventId,
      reponseQuete,
      aTerre: Boolean(aTerre),
      negociation: ddNegociation !== null && common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique" ? { marge: 0 } : null,
      marchandage: marchandage === "deja" || marchandage === "incompris" ? marchandage : marchandage !== null && common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique" ? "automatique" : null,
      estimation: estimationSansDe,
      marcheNoir: typeof marcheNoir === "string" ? marcheNoir : marcheNoir !== null && common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique" ? "reussie" : null,
      milieu: milieu === null ? null : milieu.issue === "deja" ? { ban: milieu.ban, issue: "deja" } : common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique" ? { ban: milieu.ban, issue: "reussie" } : null,
      bruit: bruit !== null && bruit !== "sans" && common.choice.kind === "free" && common.choice.sansJet?.raison === "automatique",
      indicesRemarques,
      ...(duMonde ? { duMonde } : {}),
      sceneARelire,
      sansRecit,
      marque,
    });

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
    const campagne = parsed.data.campaignId;
    const eventId = result.record.eventId;
    // V4-31 (ADR 0148) : les présents sans traits physiques les reçoivent du moteur, avant le récit qui les montrera.
    // Leur paragraphe « Apparence » s'écrit une fois, APRÈS la réponse : la personne ne l'attend pas.
    let presents: Promise<{ portraitAFaire: string | null }> | null = null;
    const presentsPrets = () =>
      (presents ??= preparerLesPresents(supabase, { worldId: world.id, campaignId: campagne, actorEntityId: parsed.data.entityId, callerId: user.id }).catch((erreur: unknown) => {
        // Ignoré volontairement : le tour est joué ; retenté au suivant.
        console.error("Traits des présents impossibles", erreur);
        return { portraitAFaire: null };
      }));
    after(async () => {
      try {
        const { portraitAFaire } = await presentsPrets();
        if (portraitAFaire) await ensureNpcAppearance(supabase, provider, { world: { id: world.id, slug: world.slug }, campaignId: campagne, sessionEventId: eventId, entityId: portraitAFaire, actorEntityId: parsed.data.entityId, callerId: user.id, locale });
      } catch (erreur) {
        // Ignoré volontairement : le tour est joué ; retenté au suivant.
        console.error("Portrait d'un PNJ impossible", erreur);
      }
    });
    // V4-317 : le texte de la plume part tout de suite ; un petit modèle le récrit ensuite, et le fil relu montre sa version si elle est gardée.
    if (roleIa === "reformule") {
      return reponseEnDeuxTemps(result, async () => {
        await reformulerLeTour(supabase, { userId: user.id, campaignId: campagne, sessionId, eventId });
        return recitManque("reformule");
      });
    }
    if (!provider) return NextResponse.json({ ...result, sansNarration: sansRecit ? "sans_recit" : "aucun_fournisseur" }, { status: 200 });
    const fournisseurDuTour = provider;

    // V3.2-273 (ADR 0146) : le tour part MAINTENANT, en première ligne ; le récit
    // suit dans la même réponse. La narration n'est appelée qu'une fois cette
    // ligne écrite (règle 8), et TOUJOURS best-effort : un fournisseur
    // injoignable, une sortie invalide ou une limite de débit ne retirent rien
    // au tour déjà affiché (specs/cible-locale-et-ia.md §4).
    marque("première ligne (le tour)");
    return reponseEnDeuxTemps(result, async (emettre): Promise<NarrationTourResponse> => {
      try {
        const [viewer] = await Promise.all([buildViewerForWorld(supabase, world.id, user.id), presentsPrets()]);
        marque("lecteur, traits des présents");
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
          surRecit: emettre,
        });
        marque("narration (contexte et IA)");
        if (!outcome.ok || !outcome.narration) return recitManque("inutilisable");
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
