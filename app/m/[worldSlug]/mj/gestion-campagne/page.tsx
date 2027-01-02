import { notFound } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { listEntities } from "@/src/server/services/entities";
import { listCampaigns } from "@/src/server/services/campaigns";
import { peutJouerEnSolo } from "@/src/server/services/account";
import { isWorldAdmin } from "@/src/server/services/permissions";
import CampaignsPanel from "@/components/shell/CampaignsPanel";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";
import FaconDeJouerPanel from "@/components/distance/FaconDeJouerPanel";
import NiveauJoueursPanel from "@/components/shell/NiveauJoueursPanel";
import RecitPanel from "@/components/shell/RecitPanel";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";

/**
 * Gestion de campagne (V2-M7 suite, retour utilisateur : "separe les deux
 * outils Journal et Campagne") — permissions et attribution uniquement,
 * le journal d'historique vit desormais dans son propre outil
 * (`journal-historique/page.tsx`).
 *
 * Sur son propre sous-chemin (`/mj/gestion-campagne`), pas sur la racine
 * `/mj` (retour utilisateur : "les boutons rouges pour fermer les fenetres
 * MJ ne fonctionnent pas") — bug reel trouve en verifiant : fermer une
 * fenetre primaire navigue vers `sectionHomeHref(worldSlug, "mj")`, qui
 * valait `/mj` ; tant que cet outil vivait justement sur `/mj`, "fermer"
 * navigait vers lui-meme, donc rien ne changeait a l'ecran. `/mj` est
 * desormais un accueil neutre (`app/m/[worldSlug]/mj/page.tsx`), sans
 * fenetre primaire — meme motif que Monde/Regles, qui ont deja chacun un
 * accueil sans fiche ouverte.
 */
export default async function MjGestionCampagnePage({
  params,
}: {
  params: Promise<{ worldSlug: string }>;
}) {
  const { worldSlug } = await params;
  const supabase = await createClient();
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) notFound();

  const user = await getAuthUser(supabase);

  const [entities, campaigns, defaultRulesetId, superadmin, gm] = await Promise.all([
    listEntities(supabase, world.id, user?.id ?? null),
    listCampaigns(supabase, world.id),
    getWorldDefaultRulesetId(supabase, world.id),
    user ? peutJouerEnSolo(supabase, user.id) : Promise.resolve(false),
    user ? isWorldAdmin(supabase, { worldId: world.id, userId: user.id }) : Promise.resolve(false),
  ]);
  // ADR 0103 : la façon de jouer, lue seulement pour le MJ d'une campagne existante.
  const campagne = campaigns[0] ?? null;
  const reglages = gm && campagne ? await getCampaignTableSettingsRaw(supabase, campagne.id) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <RegisterPrimaryWindow
        windowRef={{ kind: "mj", key: "gestion-campagne" }}
        name="Gestion de campagne"
        badge=""
        homeHref={`/m/${worldSlug}/mj`}
      />
      <CampaignsPanel
        worldSlug={worldSlug}
        defaultRulesetId={defaultRulesetId}
        initialCampaigns={campaigns}
        worldEntities={entities.filter((e) => e.entity_kind === "character").map((e) => ({ id: e.id, name: e.name }))}
        // V2-M9 (Lot M) : "Octrois d'edition" doit pouvoir porter sur
        // N'IMPORTE QUELLE fiche du monde (lieu, faction, objet...), pas
        // seulement les personnages — distinct de `worldEntities` ci-dessus,
        // qui reste reserve a "Personnages attribues" (assigner un PJ/PNJ
        // n'a de sens que pour une fiche de type personnage). `notes` deja
        // exclu par `listEntities` (fiches privees).
        grantableEntities={entities.map((e) => ({ id: e.id, name: e.name }))}
        canUseSoloMode={superadmin}
        canManage={gm}
      />
      {campagne && reglages !== undefined && (
        <FaconDeJouerPanel worldSlug={worldSlug} campaignId={campagne.id} initial={parseTableSettings(reglages).play_style} />
      )}
      {campagne && reglages !== undefined && gm && (
        <NiveauJoueursPanel campaignId={campagne.id} initial={parseTableSettings(reglages).players_level} />
      )}
      {campagne && reglages !== undefined && gm && <RecitPanel campaignId={campagne.id} initial={parseTableSettings(reglages).recit} />}
    </div>
  );
}
