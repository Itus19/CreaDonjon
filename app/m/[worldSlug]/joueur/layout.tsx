import { redirect } from "next/navigation";
import { modePoste, urlDuPortail } from "@/lib/poste/mode";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { resolveCampaignId, hasHumanGm, listCampaigns } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { countUnansweredRequests, getNextSession } from "@/src/server/services/scheduling";
import PlayerShell from "@/components/shell/PlayerShell";
import { getMyOpenDevoir } from "@/src/server/services/sessionJournal";
import { getCampaignTableSettingsRaw, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getPlayerCombatView } from "@/src/server/services/playerCombatView";
import { FournisseurCombatJoueuse } from "@/components/shell/combat/FournisseurCombatJoueuse";
import { VUE_AUCUN_COMBAT } from "@/lib/ui/combatJoueur";
import { parseTableSettings, showsRemotePlay } from "@/src/core/campaigns/tableSettings";

/**
 * Coquille joueur (V2-M7b) — a l'ecart de `MondeShell`/`WindowsDesktop`
 * (paradigme fenetres flottantes, desktop uniquement) : herite
 * `AppShell`/`DesktopWindowsProvider` du layout parent
 * (`app/m/[worldSlug]/layout.tsx`, inevitable en Next.js App Router,
 * imbrication par dossier) mais ne les utilise jamais — `WindowsDesktop`
 * sans fenetre enregistree rend simplement ses enfants (verifie en lisant
 * le code, `WindowsDesktop.tsx`).
 */
export default async function JoueurLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ worldSlug: string }>;
}) {
  const { worldSlug } = await params;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");

  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) redirect("/");

  // V4-4 (`specs/app-sur-le-poste.md` §4) : l'app installée sert à mener ou à jouer en solo ; à la table d'une autre personne, on joue sur le portail.
  if (modePoste() && (await coteDeLaRequete()) === "table" && !(await isWorldAdmin(supabase, { worldId: world.id, userId: user.id }))) {
    redirect(`${urlDuPortail()}/m/${encodeURIComponent(worldSlug)}/joueur`);
  }

  const campaignId = await resolveCampaignId(supabase, world.id);
  // V3.1-62 (docs/CABLAGE.md, C1) : le badge « Prochaine session » est
  // toujours visible ; ses donnees arrivent avec la page, en une vague,
  // au lieu de deux appels `/api` apres l'affichage sur chaque page joueuse.
  // V3.1-150 : le devoir de journal (sous « Édition », dans le rail) part
  // dans la même vague ; le calendrier ne se lit que si un devoir existe.
  // V3.1-190 : le nombre de demandes qui attendent ma réponse (la pastille),
  // dans la même vague — quatre lectures légères quel que soit le nombre de
  // demandes (`countUnansweredRequests`).
  // V4-163 : le combat en cours et la fiche réclamée partent dans la même vague ; la coquille s'en sert
  // (entrée « Combat » de la barre, fenêtre « C'est ton tour »), et la page Personnage ne les relit plus.
  const [humanGm, nextSession, demandesEnAttente, devoir, estAdmin, reglages, campagnes, entiteReclamee, vueCombat] = await Promise.all([
    campaignId ? hasHumanGm(supabase, campaignId) : Promise.resolve(false),
    campaignId ? getNextSession(supabase, campaignId) : Promise.resolve(null),
    campaignId ? countUnansweredRequests(supabase, campaignId, user.id) : Promise.resolve(0),
    campaignId ? getMyOpenDevoir(supabase, { worldId: world.id, campaignId, userId: user.id }) : Promise.resolve(null),
    // V3.1-222 : dans la même vague (docs/CABLAGE.md C1), jamais un appel de plus après l'affichage.
    isWorldAdmin(supabase, { worldId: world.id, userId: user.id }),
    // ADR 0103 : la façon de jouer décide si l'onglet du jeu à distance s'affiche ; une lecture légère, même vague.
    campaignId ? getCampaignTableSettingsRaw(supabase, campaignId) : Promise.resolve(undefined),
    // V3.2-205 : une partie solo a sa propre coquille hors du jeu. `listCampaigns` est mis en cache par requête (les pages la relisent).
    listCampaigns(supabase, world.id),
    campaignId ? getClaimedCharacterEntityId(supabase, { campaignId, userId: user.id }) : Promise.resolve(null),
    campaignId ? getPlayerCombatView(supabase, campaignId, user.id) : Promise.resolve(null),
  ]);
  const solo = campagnes.find((c) => c.id === campaignId)?.mode === "solo";
  const prochaineSession = campaignId ? { date: nextSession?.scheduled_date ?? null, demandesEnAttente } : null;

  const coquille = (
    <PlayerShell worldSlug={worldSlug} worldName={world.name} hasHumanGm={humanGm} solo={solo} jeuADistance={reglages !== undefined && showsRemotePlay(parseTableSettings(reglages))} estAdminDuMonde={estAdmin} prochaineSession={prochaineSession} devoir={devoir}>
      {children}
    </PlayerShell>
  );
  // Une partie solo a sa propre coquille et son propre combat : pas de fournisseur.
  if (!campaignId || solo) return coquille;
  return (
    <FournisseurCombatJoueuse campaignId={campaignId} entityId={entiteReclamee} vueInitiale={vueCombat?.kind === "ok" ? vueCombat : VUE_AUCUN_COMBAT}>
      {coquille}
    </FournisseurCombatJoueuse>
  );
}
