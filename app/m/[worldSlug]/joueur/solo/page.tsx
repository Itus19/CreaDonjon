import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { sacPourLeNavigateur } from "@/src/server/services/maledictionsEtIdentification";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug, getCalendar } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { getCampaignTableSettingsRaw, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { iaPropose, sansRecit } from "@/src/core/campaigns/recit";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { chargerFicheAvecPage } from "@/src/server/services/ficheAvecPage";
import { buildIntentBarData } from "@/src/server/services/turnIntent";
import { listSceneChoices, loadSceneView } from "@/src/server/services/soloScene";
import { sceneDateLabel } from "@/src/core/calendar/sceneDateLabel";
import { buildViewerForWorld } from "@/src/server/services/visibility";
import { unplayableAmong } from "@/src/server/services/rulePlayableBlocks";
import { lireLeRappel } from "@/src/server/services/recapitulatif";
import { buildWikiColumn, buildQuestColumn } from "@/src/server/services/soloWorldColumn";
import EmptyState from "@/components/shell/EmptyState";
import ColonneMonde, { ColonneMondeTelephone } from "@/components/solo/ColonneMonde";
import QuetesTelephone from "@/components/solo/QuetesTelephone";
import EnTeteEtat from "@/components/solo/EnTeteEtat";
import FicheJouableSolo from "@/components/solo/FicheJouableSolo";
import AvertissementReglesNonJouables from "@/components/solo/AvertissementReglesNonJouables";
import SoloScreen from "@/components/solo/SoloScreen";
import RappelDOuverture from "@/components/solo/RappelDOuverture";
import SoloShell from "@/components/solo/SoloShell";
import BandeMonde from "@/components/solo/BandeMonde";
import RondsPresents from "@/components/solo/RondsPresents";
import type { Locale } from "@/src/i18n/request";
import { chronometre } from "@/lib/mesure/chrono";

/**
 * L'ecran solo — **V3-D1 : la coquille a trois colonnes**, qui remplace le
 * toit minimal de V3-B1. **V3-D2** pose l'en-tete d'etat dans le bandeau
 * (lieu a gauche, date/heure a droite) — le nom du personnage qui y vivait
 * provisoirement se reinstalle dans la fiche jouable, V3-D5. **V3-D3** pose
 * la colonne gauche (le monde connu) : Wiki, Quetes, Presents, Regles.
 *
 * **V3-D5** pose la colonne droite : la fiche jouable au format etroit
 * (`FicheJouableSolo`, qui se charge elle-meme — voir son propre
 * commentaire pour pourquoi). La colonne centrale porte deja le vrai
 * ecran de jeu (scene + barre d'intention), deplace tel quel depuis
 * V3-B1 — c'est V3-D4 qui le reprendra en fil.
 *
 * Le personnage et la campagne se resolvent exactement comme l'onglet
 * Personnage (`joueur/page.tsx`) : le PJ revendique de la premiere campagne
 * du monde, jamais une seconde regle parallele.
 */
export default async function JoueurSoloPage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  // V3.2-246 : une ligne de mesure par étape de l'ouverture sous CREADONJON_MESURE=1, rien sinon.
  const marque = chronometre("ouverture");
  const supabase = await createClient();
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) notFound();
  const user = await getAuthUser(supabase);
  if (!user) notFound();

  const campaigns = await listCampaigns(supabase, world.id);
  const campaign = campaigns[0] ?? null;
  const entityId = campaign ? await getClaimedCharacterEntityId(supabase, { campaignId: campaign.id, userId: user.id }) : null;

  // V3.2-88, V3.2-206 : une partie solo sans personnage reprend au choix du personnage (créer le sien, ou un tiré au sort).
  marque("monde, compte, partie et personnage");
  if (campaign?.mode === "solo" && !entityId) redirect(`/m/${worldSlug}/joueur`);

  if (!campaign || !entityId) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState
          title="Aucun personnage à jouer"
          description="Le mode solo part du personnage réclamé dans ce monde. Réclame une fiche depuis l'onglet Personnage, et reviens ici."
        />
      </div>
    );
  }

  const locale = (await getLocale()) as Locale;
  // V3.2-275 : la fiche se calcule une fois ; la barre d'intention la reçoit (V3.2-274) et la colonne de droite aussi.
  const ctx = await resolveCharacterActionContext(supabase, entityId, campaign.id, locale);
  const data = ctx
    ? await buildIntentBarData(supabase, { entityId, campaignId: campaign.id, world: { id: world.id, slug: world.slug }, locale, callerId: user.id, ctx })
    : null;
  marque("barre d'intention (contexte du personnage)");

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState
          title="Fiche incomplète"
          description="Cette fiche n'a pas encore de bloc personnage, ou aucun système de règles n'est résolvable pour cette campagne — sans quoi aucun jet ne peut être calculé."
        />
      </div>
    );
  }

  // V3.2-275 (ADR 0056, CABLAGE C1) : la fiche dérivée et le ruleset résolu partent avec la page, sans être attendus ;
  // la colonne de droite les adopte au lieu d'appeler `/sheet` et `/resolved-ruleset` à l'ouverture.
  // Même client Supabase (RLS) et mêmes droits que les deux routes ; la fiche déjà calculée n'est pas refaite.
  if (!ctx) throw new Error("Contexte du personnage absent alors que la barre d'intention est construite");
  // V4-95 (règle 5) : en solo, un objet magique non identifié part toujours déguisé (aucun MJ humain ne le voit).
  const sacVu = ctx.inventoryData ? await sacPourLeNavigateur(supabase, { worldId: world.id, entityId, userId: user.id, data: ctx.inventoryData, toujoursDeguise: true }) : undefined;
  const ficheAvecPage = chargerFicheAvecPage(supabase, {
    worldId: world.id,
    entityId,
    userId: user.id,
    campaignId: campaign.id,
    locale,
    character: ctx.characterData,
    inventory: sacVu,
    spellcasting: ctx.spellcastingData,
    ctx,
  });
  const blocsDeLaFiche = [
    { blockType: "character", data: ctx.characterData },
    ...(sacVu ? [{ blockType: "inventory", data: sacVu }] : []),
    ...(ctx.spellcastingData ? [{ blockType: "spellcasting", data: ctx.spellcastingData }] : []),
  ];
  const viewer = await buildViewerForWorld(supabase, world.id, user.id);
  const t = await getTranslations("shell");
  const [scene, choices, calendar, wiki, quests, nonJouables, reglages, histoireDuMonde] = await Promise.all([
    loadSceneView(supabase, { campaignId: campaign.id, worldId: world.id, perceivedBy: entityId, userId: user.id }),
    listSceneChoices(supabase, world.id),
    getCalendar(supabase, world.id),
    buildWikiColumn(supabase, world.id, user.id, viewer, t.raw("kindLabels") as Record<string, string>, campaign.id, entityId),
    buildQuestColumn(supabase, world.id, viewer),
    // V3.1-132 : les règles du personnage qui ne sont pas entièrement jouables (trois lectures, une fois par ouverture du solo).
    unplayableAmong(supabase, { worldId: world.id, keys: data.ruleKeys, locale }),
    // V3.2-20 : les réglages de la partie (DD et issue des jets), une lecture légère dans la même vague.
    getCampaignTableSettingsRaw(supabase, campaign.id),
    // V4-277 : ce que l'histoire du monde simule, trois valeurs du bloc, dans la même vague.
    lireLesReglagesDuMonde(supabase, world.id),
  ]);
  marque("lecteur, scène, wiki, quêtes, règles, réglages");
  // V3.2-105 : les réglages de la partie, déjà lus dans la vague ci-dessus, pour le volet « Réglages ».
  const reglagesPartie = parseTableSettings(reglages);
  // V3.2-93 : une partie solo pas encore ouverte reprend à la scène d'ouverture, jamais sur un écran sans lieu.
  // ADR 0130 : après une mort, le personnage qui reprend entre aussi par l'ouverture.
  if (campaign.mode === "solo" && (!scene || scene.releve)) redirect(`/m/${worldSlug}/joueur/ouverture`);
  // V3.2-215 : la saison n'est plus collée à la date ; la météo la dit déjà, en fin de bandeau (elle seule la connaît).
  const dateLabel = scene ? sceneDateLabel(scene.time.day, calendar) : null;

  // V4-322 : « La dernière fois », composé par le moteur quand la partie n'a pas été jouée depuis une heure. Part avec la
  // page sans la retenir ; une panne n'empêche pas de jouer.
  const rappel =
    campaign.mode === "solo" && scene
      ? lireLeRappel(supabase, {
          campaignId: campaign.id,
          userId: user.id,
          pc: { id: entityId, nom: data.actor.name, gender: ctx.characterData?.gender },
          personne: reglagesPartie.recit.personne,
          graine: reglagesPartie.world_seed,
          scene,
          quetes: quests,
        }).catch((e: unknown) => {
          console.error("Rappel d'ouverture impossible à composer", e);
          return null;
        })
      : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <AvertissementReglesNonJouables worldSlug={worldSlug} regles={nonJouables} />
      <SoloShell
        worldSlug={worldSlug}
        entete={<EnTeteEtat worldSlug={worldSlug} scene={scene} dateLabel={dateLabel} />}
        monde={
          <ColonneMonde
            worldSlug={worldSlug}
            campaignId={campaign.id}
            wiki={wiki}
            quests={quests}
            present={scene?.present ?? []}
            sketches={scene?.sketches ?? []}
            auSol={scene?.auSol ?? []}
            entityId={entityId}
            ciel={scene ? { locationId: scene.locationId, nearestCityName: scene.nearestCity?.name ?? null, hour: scene.time.hour, minute: scene.time.minute, weather: scene.weather } : undefined}
            reglages={{
              valeurs: { recit: reglagesPartie.recit, solo_show_outcome: reglagesPartie.solo_show_outcome, solo_permadeath: reglagesPartie.solo_permadeath, solo_hunger_thirst: reglagesPartie.solo_hunger_thirst, solo_lifestyle: reglagesPartie.solo_lifestyle,
                solo_costly_components: reglagesPartie.solo_costly_components,
                solo_intrigue_density: reglagesPartie.solo_intrigue_density,
                solo_destiny: reglagesPartie.solo_destiny,
                solo_road_danger: reglagesPartie.solo_road_danger,
                harmonisation: reglagesPartie.harmonisation,
                aging: reglagesPartie.aging,
                gods: reglagesPartie.gods,
              },
              lecture: { graine: reglagesPartie.world_seed, copie: reglagesPartie.source_world_id !== null, histoire: histoireDuMonde, sansClasses: ctx.competences !== undefined },
            }}
          />
        }
        mondeTelephone={
          <ColonneMondeTelephone
            worldSlug={worldSlug}
            campaignId={campaign.id}
            wiki={wiki}
            present={scene?.present ?? []}
            sketches={scene?.sketches ?? []}
            auSol={scene?.auSol ?? []}
            entityId={entityId}
          />
        }
        bandeMonde={
          <BandeMonde>
            <RondsPresents present={scene?.present ?? []} sketches={scene?.sketches ?? []} />
          </BandeMonde>
        }
        // ADR 0120 (V3.2-55) : le rail de jeu porte les présents ; la scène est déjà chargée, aucune requête de plus.
        railJeu={{ present: scene?.present ?? [], sketches: scene?.sketches ?? [], combatId: scene?.combatId ?? null, charges: scene?.charges ?? false }}
        quetes={<QuetesTelephone quests={quests} campaignId={campaign.id} />}
        jeu={
          <SoloScreen
            worldSlug={worldSlug}
            campaignId={campaign.id}
            entityId={entityId}
            data={data}
            scene={scene}
            locations={choices.locations}
            candidates={choices.candidates}
            montrerIssue={reglagesPartie.solo_show_outcome}
            rappel={
              rappel && (
                <Suspense fallback={null}>
                  <RappelDOuverture rappel={rappel} />
                </Suspense>
              )
            }
            sansRecit={sansRecit(reglagesPartie.recit)}
            iaClasse={iaPropose(reglagesPartie.recit)}
            // V3.2-120 (ADR 0129) : le récit ne lie que ce que l'onglet Wiki montre déjà, aucune lecture de plus.
            fichesConnues={wiki.flatMap((g) => g.entries.map((e) => ({ id: e.id, name: e.name, aliases: e.aliases, slug: e.slug })))}
          />
        }
        fiche={
          <FicheJouableSolo
            champDuTour
            worldSlug={worldSlug}
            entityId={entityId}
            campaignId={campaign.id}
            ficheAvecPage={ficheAvecPage}
            blocsDeLaFiche={blocsDeLaFiche}
            entityName={data.actor.name}
            // V3.2-106 : coupée, la survie ne s'affiche pas ; allumée sans rien compté encore, la journée commence nourrie.
            survie={reglagesPartie.solo_hunger_thirst ? (scene?.survival ?? { faim: "apaisee", soif: "etanchee" }) : null}
          />
        }
      />
    </div>
  );
}
