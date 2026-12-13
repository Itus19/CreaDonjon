import { aLaManifestation } from "@/lib/ui/pacteDeLaChaine";
import { PERCEPTION_TRANSFEREE } from "@/src/core/rules/pacteDeLaChaine";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { getCartePersonnage, listCartesPersonnage } from "@/src/server/services/choixPersonnage";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getEntityById } from "@/src/server/repos/entities";
import { listVisibleBlocks } from "@/src/server/services/blocks";
import { lancerFicheAvecPage } from "@/src/server/services/ficheAvecPage";
import type { Locale } from "@/src/i18n/request";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import type { ReperesFiche } from "@/lib/ui/ecranJoueuse";
import ParticipantCharacterSheet from "@/components/shell/ParticipantCharacterSheet";
import CombatJoueur from "@/components/shell/combat/CombatJoueur";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { choixDuRodeur } from "@/lib/ui/rodeurALaTable";
import ChooseCharacterScreen from "./ChooseCharacterScreen";
import { listerPersonnagesTires } from "@/src/server/services/personnagesTires";

/**
 * Onglet Personnage (V2-M7b suite, retour utilisateur 31 août) : premier
 * onglet par defaut de la coquille joueur — uniquement la fiche jouable
 * (stats, actions, inventaire), jamais l'identite/bio/relations qui restent
 * dans l'onglet Fiche (`/joueur/fiche`). Reutilise `ParticipantCharacterSheet`
 * tel quel (ecran Initiative, V1-E4 suite) : il se charge deja lui-meme et
 * transmet un `campaignId` reel — les jets et changements de PV comptent
 * pour de vrai, contrairement a `EntityBlocks.tsx` (`campaignId: null`).
 */
export default async function JoueurPersonnagePage({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<{ reclame?: string }>;
}) {
  const { worldSlug } = await params;
  // V3.1-82 : retour de la réclamation (`claimCharacterAction`) — un message, une fois.
  const vientDeReclamer = (await searchParams).reclame === "1";
  const supabase = await createClient();
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) notFound();
  const user = await getAuthUser(supabase);
  if (!user) notFound();

  const campaigns = await listCampaigns(supabase, world.id);
  const campaign = campaigns[0] ?? null;
  if (!campaign) {
    return <p className="mx-auto max-w-[70ch] text-sm text-ink-muted">Aucun personnage réclamé pour l&apos;instant dans ce monde.</p>;
  }

  const entityId = await getClaimedCharacterEntityId(supabase, { campaignId: campaign.id, userId: user.id });
  if (!entityId) {
    // Ecran "Choisis ton personnage" (V3.1-10) : membre du monde sans PJ
    // assigné (ajoutée par email, ou personnage réinitialisé par le MJ) —
    // jamais imposé à la création du compte.
    // V3.1-100 : le serveur dit quoi montrer et sur quelle carte s'ouvrir.
    // V3.1-82 : le carrousel reçoit des cartes complètes (portrait, phrase, identité).
    const locale = (await getLocale()) as Locale;
    // V3.2-206 : en partie solo, un personnage tiré au sort par classe, dans la même vague (docs/CABLAGE.md C1).
    const [{ cartes, startOn }, tires] = await Promise.all([
      listCartesPersonnage(supabase, {
        campaignId: campaign.id,
        rulesetId: campaign.rulesetId,
        worldId: world.id,
        userId: user.id,
        locale,
      }),
      campaign.mode === "solo"
        ? listerPersonnagesTires(supabase, { worldId: world.id, worldSlug, campaignId: campaign.id, locale })
        : Promise.resolve([]),
    ]);
    return (
      <ChooseCharacterScreen
        worldSlug={worldSlug}
        worldName={world.name}
        campaignName={campaign.name}
        cartes={cartes}
        startOn={startOn}
        tires={tires}
      />
    );
  }

  // V3.2-205 : en partie solo, l'onglet Personnage n'est que le choix du départ ; un personnage joué mène à la partie (sa fiche est dans le volet du jeu).
  if (campaign.mode === "solo") redirect(`/m/${worldSlug}/joueur/solo`);

  // Nom/version necessaires seulement pour amorcer l'assistant de creation
  // (retour utilisateur : "si le PJ reclame n'a pas de fiche de personnage")
  // — `ParticipantCharacterSheet` ne les connaissait pas jusqu'ici, il ne
  // charge que les BLOCS de l'entite, jamais l'entite elle-meme.
  // V3.1-62, étape 3 (C1, ADR 0056) : les blocs arrivent avec la page (même
  // filtre de visibilité que `GET /api/entities/[id]/blocks`), et la fiche
  // calculée part en promesse, pour la campagne que la fiche demandera.
  // V4-163 : le combat en cours arrive avec le layout de la coquille joueuse (une seule lecture pour toutes les pages).
  const [entity, blocks, locale] = await Promise.all([
    getEntityById(supabase, entityId),
    listVisibleBlocks(supabase, world.id, entityId, user.id),
    getLocale(),
  ]);
  if (!entity) notFound();
  // V3.1-154 : PJ sans fiche de personnage — sa carte (portrait, phrase),
  // lue seulement dans ce cas, pour l'écran « Créer la fiche de … ».
  const carteSansFiche = blocks.some((b) => b.blockType === "character")
    ? null
    : await getCartePersonnage(supabase, { entityId, entityName: entity.name, rulesetId: campaign.rulesetId, worldId: world.id, userId: user.id, locale: locale as Locale });
  const t = await getTranslations("choixPersonnage");
  const ficheAvecPage = lancerFicheAvecPage(supabase, {
    worldId: world.id,
    entityId,
    userId: user.id,
    campaignId: campaign.id,
    locale: locale as Locale,
    blocks,
  });

  // V4-173 (esquisse 4A) : le Savoir du chasseur ne se lit que pour une fiche de Chasseur de niveau 3 ou plus.
  const fiche = zCharacterBlockData.safeParse(blocks.find((b) => b.blockType === "character")?.data);
  const savoirDuChasseur = fiche.success && choixDuRodeur({ classes: fiche.data.classes, choices: fiche.data.choices }).savoir;

  // V4-138 : le bandeau de la Perception transférée ne se lit que pour une fiche qui porte la manifestation.
  const perceptionTransferee = fiche.success && aLaManifestation(fiche.data.choices, PERCEPTION_TRANSFEREE);

  // V4-163 : la CA et la vitesse de l'écran de combat, tirées de la fiche déjà lancée (aucune lecture de plus).
  const reperes: Promise<ReperesFiche | null> | null = ficheAvecPage
    ? ficheAvecPage.then(
        (f) => (f.remote ? { ca: f.remote.sheet.ac.value, vitesseMetres: feetToPlanMetres(f.remote.sheet.speed.value) } : null),
        (erreur: unknown) => {
          console.error("Fiche avec la page : CA et vitesse indisponibles", erreur);
          return null;
        }
      )
    : null;

  return (
    // `max-w-5xl` (pas `70ch`, retour utilisateur : "les boutons des actions
    // soient sur une même ligne") — la fiche jouable est un tableau de bord
    // a deux colonnes (caracteristiques + onglet Actions), pas de la prose :
    // assez large pour que les lignes Attaquer/Degats d'une arme restent sur
    // une seule ligne, contrairement a `70ch` qui forcait la bascule mobile
    // (`md:flex-row`, PlayableCharacterSheet.tsx) meme sur grand ecran.
    // V4-163 : la largeur de lecture (`max-w-5xl`) est posée par `CombatJoueur` autour de la fiche ; l'écran de combat, lui, prend toute la place.
    <div>
      {vientDeReclamer && (
        <p role="status" className="mx-auto mb-3 max-w-5xl rounded-2xl border border-accent/50 bg-accent/10 px-3 py-2.5 text-sm text-ink">
          {t("reclame", { prenom: entity.name.split(" ")[0] })}
        </p>
      )}
      <CombatJoueur worldSlug={worldSlug} campaignId={campaign.id} entityId={entityId} entityName={entity.name} reperes={reperes} savoirDuChasseur={savoirDuChasseur} perceptionTransferee={perceptionTransferee}>
        <ParticipantCharacterSheet
          worldSlug={worldSlug}
          campaignId={campaign.id}
          entityId={entityId}
          entityName={entity.name}
          entityVersion={entity.version}
          initialBlocks={blocks}
          ficheAvecPage={ficheAvecPage}
          carteSansFiche={carteSansFiche}
        />
      </CombatJoueur>
    </div>
  );
}
