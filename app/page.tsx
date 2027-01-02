import { getLocale } from "next-intl/server";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { listWorldCards } from "@/src/server/services/worlds";
import { listSelectableRulesetsForCurrentUser } from "@/src/server/services/rules";
import { isSuperadmin, peutJouerEnSolo } from "@/src/server/services/account";
import { getOwnHandle, getOwnProfile } from "@/src/server/repos/account";
import { getMyInvite } from "@/src/server/services/campaignInvites";
import { isSyntheticAccountEmail } from "@/src/core/accounts/memberAccountActions";
import { compteDuContexte, proposerLApp, type DonneesCompte } from "@/lib/ui/compte";
import { issueDeLaCopie } from "@/lib/ui/copieDesRegles";
import { lireLaSynchro } from "@/src/server/services/registreDeSynchro";
import { getAppIdentity } from "@/src/server/services/appIdentity";
import { lirePersonnalisation } from "@/src/server/services/personnalisation";
import PersonnalisationPanel from "@/components/shell/PersonnalisationPanel";
import { modePoste } from "@/lib/poste/mode";
import { coteDuClient } from "@/lib/supabase/cote";
import { derniereVersionPubliee } from "@/src/server/services/versionPubliee";
import type { Locale } from "@/src/i18n/request";
import { logout } from "./login/actions";
import CreateWorldForm from "./CreateWorldForm";
import ImportWorldForm from "./ImportWorldForm";
import HomeScreen from "@/components/shell/HomeScreen";
import HomeShell from "@/components/shell/HomeShell";
import PageCompte from "@/components/shell/PageCompte";

export default async function Home({ searchParams }: { searchParams: Promise<{ vue?: string; regles?: string; nombre?: string; ecartes?: string }> }) {
  // V3.1-87 : `/admin` revient au Compte par `/?vue=compte`.
  const adresse = await searchParams;
  const vueInitiale = adresse.vue === "compte" ? "compte" : "mondes";
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  const locale = (await getLocale()) as Locale;
  const [worlds, selectableRulesets, canUseSoloMode, avecAdmin, profile, identite, handle, invite, reglages, version] = await Promise.all([
    user ? listWorldCards(supabase, locale, user.id) : Promise.resolve([]),
    listSelectableRulesetsForCurrentUser(supabase),
    user ? peutJouerEnSolo(supabase, user.id) : Promise.resolve(false),
    user ? isSuperadmin(supabase, user.id) : Promise.resolve(false),
    user ? getOwnProfile(supabase, user.id) : Promise.resolve(null),
    getAppIdentity(),
    user ? getOwnHandle(supabase, user.id) : Promise.resolve(null),
    user ? getMyInvite(supabase, user.id) : Promise.resolve(null),
    // V3.1-81 : la section Apparence du Compte monte le panneau Personnalisation, réglages lus avec la page.
    lirePersonnalisation(supabase),
    // V4-7 : en cache une heure pour tout le portail ; un poste se met à jour seul et ne demande rien.
    user && !modePoste() ? derniereVersionPubliee() : Promise.resolve(null),
  ]);
  // V3.1-80 : la page Compte reçoit tout avec la page (C1). De l'invitation, seuls
  // l'id et la présence d'un mot de passe partent au client (règle 5).
  const contexte = compteDuContexte(worlds);
  const surLaMachine = coteDuClient(supabase) === "machine";
  // V5-5 : un fichier du poste, aucune lecture en base.
  const echanges = surLaMachine && user ? await lireLaSynchro(user.id) : {};
  const mondes = worlds.map((w) => {
    const echange = w.campaignId ? echanges[w.campaignId] : undefined;
    return echange?.etat === "divergente" && echange.divergence ? { ...w, divergence: echange.divergence } : w;
  });
  // AG-18 : bases officielles puis rulesets de la personne (la requête les trie déjà ainsi) ; jamais les copies propres à un autre monde.
  const rulesetsCreation = (selectableRulesets ?? []).filter((r) => r.is_official_base || r.copied_from_ruleset_id === null);
  const compte: DonneesCompte = {
    displayName: profile?.display_name ?? "",
    handle,
    email: user?.email && !isSyntheticAccountEmail(user.email) ? user.email : null,
    invite: invite ? { id: invite.id, hasPassword: invite.hasPassword } : null,
    locale: locale === "en" ? "en" : "fr",
    mondesPossedes: worlds.filter((w) => w.ownerId === user?.id).map((w) => w.name),
    contexte,
    appAInstaller: proposerLApp(contexte, modePoste()) ? version : null,
    surLaMachine,
    // V5-73 : ce que la copie a laissé ici, lu avec la page.
    reglesDeLaTable: surLaMachine ? { jeux: rulesetsCreation.filter((r) => !r.is_official_base).map((r) => r.name), issue: issueDeLaCopie(adresse) } : null,
  };

  return (
    // Accueil en tableau de bord (V3.1-35) : trois destinations — Mondes,
    // Compte, Administration — dans le rail du joueur (grand ecran) ou la
    // barre du bas (telephone). Administration est la page `/admin` (V3.1-87).
    //
    // `h-dvh` est conserve tel quel : ADR 0025 l'a retire des coquilles DE
    // MONDE, ou un ancetre borne resout la hauteur. Cette page est hors
    // `/m` et n'a pas cet ancetre ; le changer est un sujet a part, pas une
    // traine de ce lot.
    <div className="h-dvh overflow-hidden font-sans">
      <HomeShell
        identite={{ name: identite.name, logoKey: identite.logoKey, logoUrl: identite.logoUrl }}
        compte={
          <div className="flex flex-col gap-4">
            <PageCompte
              compte={compte}
              apparence={
                <PersonnalisationPanel
                  currentMode={reglages.mode}
                  currentContrast={reglages.contrast}
                  currentBackgroundRef={reglages.backgroundRef}
                  currentBackgroundAvailableModes={reglages.backgroundAvailableModes}
                  currentBgBlur={reglages.bgBlur}
                />
              }
            />
            {/* Telephone seulement : a partir de 768 px la deconnexion est en
                pied de rail (HomeShell), la barre du bas n'ayant que des
                destinations. */}
            {!compte.surLaMachine && <form action={logout} className="md:hidden">
              <button className="rounded-full border border-edge px-4 py-2 text-sm text-ink transition-colors hover:bg-panel-raised">
                Se déconnecter
              </button>
            </form>}
          </div>
        }
        vueInitiale={vueInitiale}
        avecAdmin={avecAdmin}
        mondes={
          <HomeScreen
            worlds={mondes}
            currentUserId={user?.id ?? ""}
            canUseSoloMode={canUseSoloMode}
            menerPartie={
              <>
                <CreateWorldForm rulesets={rulesetsCreation} canUseSoloMode={canUseSoloMode} />
                <ImportWorldForm canUseSoloMode={canUseSoloMode} />
              </>
            }
            jouerSolo={canUseSoloMode}
          />
        }
      />
    </div>
  );
}
