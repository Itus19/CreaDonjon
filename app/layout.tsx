import type { Metadata } from "next";
import { getAppIdentity } from "@/src/server/services/appIdentity";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import { cookies } from "next/headers";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Libelles from "@/components/i18n/Libelles";
import { modePoste, urlDuPortail } from "@/lib/poste/mode";
import { laMachineEstPrete, origineDuCote } from "@/lib/poste/cote";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { FournisseurCote, type CoteAffiche } from "@/components/shell/Cote";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getOwnProfile } from "@/src/server/repos/account";
import { resolveBackgroundSelection } from "@/src/server/services/backgroundImages";
import ViewAsBanner from "@/components/shell/ViewAsBanner";
import PulseAuClic from "@/components/shared/PulseAuClic";
import RemplissageCurseurs from "@/components/shared/RemplissageCurseurs";
import { MusicPlaybackProvider } from "@/components/shell/MusicPlaybackContext";
import { LEGACY_VIEW_AS_COOKIE, VIEW_AS_RETURN_COOKIE } from "@/src/server/services/viewAs";
import "./globals.css";

// Trois familles chargees localement (auto-hebergees a la build par
// next/font, aucune requete a un CDN tiers au chargement de la page —
// specs/coquille-et-design.md §2, critere V0-03b). Memes polices que
// l'ancienne application (master) : Geist Sans pour le texte courant,
// Outfit pour les titres, Geist Mono pour les valeurs mecaniques.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/**
 * V3.1-86 — l'onglet du navigateur porte l'identité de l'application : son
 * nom pour titre, son logo pour icône (l'image téléversée, sinon la tuile
 * dessinée par `/api/app-identity/icone`). `getAppIdentity` est mis en cache
 * et invalidé à l'enregistrement : un nom changé en administration apparaît
 * au rechargement suivant.
 */
/** V5-72 : les deux côtés n'existent que sur une app installée dont la base est ouverte. */
async function coteAffiche(): Promise<CoteAffiche | null> {
  if (!modePoste() || !laMachineEstPrete()) return null;
  const cote = await coteDeLaRequete();
  return { cote, porte: cote === "machine" ? `${origineDuCote("table")}/` : "/auth/machine" };
}

export async function generateMetadata(): Promise<Metadata> {
  const { name, tagline, logoKey, logoUrl } = await getAppIdentity();
  const ici = await coteAffiche();
  return {
    title: ici?.cote === "machine" ? `${name} · ${(await getTranslations("cote"))("machine")}` : name,
    description: tagline || "Plateforme de création et de simulation de mondes narratifs",
    icons: { icon: logoUrl ?? `/api/app-identity/icone?cle=${logoKey}` },
  };
}

const VALID_MODES = ["dark", "dim", "soft", "light"];

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const modeCookie = cookieStore.get("mode")?.value ?? "dark";
  const mode = VALID_MODES.includes(modeCookie) ? modeCookie : "dark";
  const contrast = cookieStore.get("contrast")?.value === "high" ? "high" : undefined;
  const locale = await getLocale();
  const timeZone = await getTimeZone();

  // Le menu de reglages n'a de sens que pour un utilisateur connecte
  // (compte, suppression...) : absent sur /login, /signup, /partage/*.
  const supabase = await createClient();
  const user = await getAuthUser(supabase);

  // Fond d'ecran personnel (V2-G4 reformule) : meme technique que
  // data-mode/data-contrast ci-dessus (cookie lu et applique cote serveur,
  // avant le premier rendu) — aucun scintillement au chargement.
  const backgroundRef = cookieStore.get("background")?.value;

  // Les deux partent ENSEMBLE (audit P-02) : le profil depend de `user`, le
  // fond ne depend que d'un cookie — rien ne les enchaine. Une vague de
  // moins sur CHAQUE page de l'application, celle-ci etant le layout
  // racine. (`resolveBackgroundSelection` ne fait meme aucune requete pour
  // un fond fourni par l'application : elle repond depuis une constante.)
  const [profile, background] = await Promise.all([
    user ? getOwnProfile(supabase, user.id) : Promise.resolve(null),
    resolveBackgroundSelection(supabase, backgroundRef),
  ]);

  // Flou du fond, reglable (retour utilisateur) : --bg-blur est distinct de
  // --blur (flou verre depoli des fenetres/panneaux, app/globals.css) —
  // 20px par defaut, comportement inchangé pour qui n'a jamais touche au
  // curseur.
  const bgBlurCookie = Number(cookieStore.get("bgBlur")?.value);
  const bgBlur = Number.isFinite(bgBlurCookie) && bgBlurCookie >= 0 && bgBlurCookie <= 40 ? bgBlurCookie : 20;

  // "Voir comme" (retour utilisateur, section Administration) : le cookie
  // httpOnly pose par /api/admin/view-as est la seule trace de ce mode — la
  // session courante EST deja celle du compte cible a ce stade, jamais
  // distinguable autrement. Bandeau rendu ici (racine) pour rester visible
  // sur TOUTE page, pas seulement l'ecran d'accueil.
  // L'ancien cookie (identifiant en clair, avant ADR 0051) garde le bandeau
  // visible, pour que son bouton l'efface ; il ne permet plus aucun retour.
  const viewingAsAdminUid = cookieStore.get(VIEW_AS_RETURN_COOKIE)?.value ?? cookieStore.get(LEGACY_VIEW_AS_COOKIE)?.value;

  return (
    <html
      lang={locale}
      data-mode={mode}
      data-contrast={contrast}
      // V4-4 : sur l'app installée, les liens à copier portent l'adresse du portail (`lib/poste/origineDesLiens.ts`).
      data-portail={modePoste() ? urlDuPortail() : undefined}
      style={{ ["--h" as string]: background.hue, ["--c" as string]: background.chroma, ["--bg-blur" as string]: `${bgBlur}px` }}
      className={`${geistSans.variable} ${outfit.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* V2.1-16 — hauteur DEFINIE (`h-full`), pas seulement minimale. Un
          `min-h-full` ne donne aucune hauteur a resoudre : tout `h-full` en
          dessous retombait sur `auto`, et chaque coquille bornait la sienne
          dans son coin (le `h-dvh` de `PlayerShell`, le `md:h-screen` des
          barres laterales) — d'ou une page qui depassait l'ecran de la
          hauteur exacte de l'en-tete.

          Les pages qui doivent defiler ne perdent rien : la taille minimale
          automatique d'un item flex les empeche d'etre ecrasees, et leur
          debordement remonte au viewport. Mesure avant d'ecrire cette ligne,
          viewport de 1200x800 : contenu de 2000px -> document de 2040px,
          la page defile. Seul un enfant en `min-h-0` (la coquille de monde,
          `AppShell`) se laisse borner. */}
      <body className="h-full flex flex-col">
        <div
          className="app-backdrop"
          style={{ ["--bg-image" as string]: `url("${background.backdropUrl}")` }}
          aria-hidden="true"
        />
        <PulseAuClic />
        <RemplissageCurseurs />
        <Libelles locale={locale} timeZone={timeZone}>
          <FournisseurCote valeur={await coteAffiche()}>
          <MusicPlaybackProvider>
            {viewingAsAdminUid && user && <ViewAsBanner viewingAsEmail={profile?.display_name || user.email || ""} />}
            {children}
          </MusicPlaybackProvider>
          </FournisseurCote>
        </Libelles>
      </body>
    </html>
  );
}
