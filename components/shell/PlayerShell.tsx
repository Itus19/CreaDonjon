"use client";

import { useState } from "react";
import Link from "@/components/shared/Lien";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import BarreFlottante, { RESERVE_BARRE, type EntreeBarre } from "./BarreFlottante";
import { OutilsDalle, Rail, RailPart, RailRow, TraitSvg, useRailReplie } from "./Rail";
import { useChatUnread } from "./useChatUnread";
import NextSessionBadge, { type ProchaineSession } from "./scheduling/NextSessionBadge";
import { adresseVue, vueDepuisAdresse, type VueSolo } from "@/lib/ui/solo";
import SousEntreeDevoir, { type DevoirRail } from "./sessionJournal/SousEntreeDevoir";
import { FournisseurEmplacementRailJeu } from "@/components/solo/RailJeu";
import { useCombatJoueuse } from "./combat/FournisseurCombatJoueuse";
import FenetreTonTour from "./combat/FenetreTonTour";
import DemandeDeVigilant from "./demandes/DemandeDeVigilant";
import { statutPourLaBarre } from "@/lib/ui/ecranJoueuse";
import { VUE_AUCUN_COMBAT } from "@/lib/ui/combatJoueur";

interface Destination {
  href: string;
  label: string;
  icon: string;
  match: (pathname: string) => boolean;
}

/**
 * Coquille joueur (V2-M7b, retour utilisateur avec maquette) — responsive,
 * un seul composant pour telephone/tablette/PC plutot que deux
 * implementations : barre d'onglets en bas sous 768px (zone du pouce,
 * inspiration DnD Beyond), rail lateral au-dessus. Jamais `MondeShell`
 * (fenetres flottantes, paradigme desktop) ni `MjSidebar` (outils MJ) —
 * six destinations fixes, Personnage/Fiche/Notes/Wiki/Regles/Chat, jamais
 * l'onglet MJ. Personnage (V2-M7b suite, retour utilisateur 31 aout) :
 * ajoute par-dessus les quatre d'origine, premiere/racine de la coquille —
 * la fiche jouable seule, plus rapide d'acces pour jouer que le profil
 * complet (Fiche, deplace vers `/joueur/fiche`). Chat (V2-M12, retour
 * utilisateur 1er sept.) : salon partage avec le MJ, pastille de messages
 * non lus (`useChatUnread`, mont sur `AppShell` — partage avec `MjSidebar`
 * cote MJ, un seul salon par campagne).
 *
 * V3.1-29 : sous 768 px la barre d'onglets du bas est la barre flottante a six
 * entrees (`BarreFlottante`, de encoche au centre) : Perso., Edition, Notes |
 * Wiki, Regles, Chat — « Solo » prend la place de « Chat » dans un monde sans
 * MJ humain, seul moyen d'atteindre le solo sur telephone. Le badge
 * « Prochaine session » n'est plus dans la barre : il ouvre la page Perso.
 *
 * V3.1-36 : sur la page solo, la barre flottante devient celle du solo — Jeu,
 * Monde, Fiche | Quetes, Regles, Notes. Jeu, Monde, Fiche et Quetes sont des
 * vues de la page (`?vue=`), changees par `history.replaceState` : l'adresse
 * suit, aucun aller-retour serveur. Regles et Notes menent a leurs pages.
 *
 * En-tete/pied (retour utilisateur, suite) : "retirer cette barre en haut
 * et tout mettre sur la side bar" — `AppShell.tsx` ne rend plus son en-tete
 * pour cette coquille, le nom du monde/la radio/"Mes mondes" vivent
 * desormais ici. Desktop uniquement (`md:`) : sur telephone la coquille
 * reste la simple barre d'onglets d'origine, un nom de monde et une radio
 * n'y ont pas leur place (memes contraintes qu'avant pour `Clock`, retire
 * de la coquille joueur — un outil de suivi de seance, plus proche du MJ).
 * Jamais de bouton Reglages ici : "les joueurs n'ont pas besoin d'avoir
 * acces au menu de reglages" — de toute facon retire de l'application
 * entiere (retour utilisateur, ses options ont rejoint la sidebar MJ et
 * l'ecran d'accueil du compte).
 */
export default function PlayerShell({
  worldSlug,
  worldName,
  hasHumanGm,
  solo = false,
  jeuADistance = false,
  estAdminDuMonde,
  prochaineSession,
  devoir,
  children,
}: {
  worldSlug: string;
  worldName: string;
  /** V3.1-11 : masque l'onglet Solo — ce mode (V3, IA locale) n'a de sens que sans MJ humain sur ce monde. */
  hasHumanGm: boolean;
  /**
   * V3.2-205 (esquisse C) : la campagne est une partie solo. Hors du jeu
   * (choix du personnage, création, ouverture, pages de consultation), ni
   * rail ni barre flottante : un bandeau « Mes parties » et les étapes de la
   * partie. En jeu, le rail de jeu ne change pas.
   */
  solo?: boolean;
  /** ADR 0103 : la campagne se joue à distance (« À distance » ou « Les deux ») — l'onglet du jeu à distance s'affiche. */
  jeuADistance?: boolean;
  /** V3.1-222 : l'appelant administre ce monde (propriétaire ou éditeur) — il garde une porte vers l'atelier. */
  estAdminDuMonde: boolean;
  /** Badge « Prochaine session », lu par le layout joueur (`null` : monde sans campagne). */
  prochaineSession: ProchaineSession | null;
  /** V3.1-150 : le devoir de journal pas encore validé, lu par le layout joueur (`null` : aucun). */
  devoir: DevoirRail | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const t = useTranslations("shell");
  const tSolo = useTranslations("solo");
  const tDistance = useTranslations("distance");
  const vueSolo = vueDepuisAdresse(useSearchParams().get("vue"));
  const base = `/m/${worldSlug}/joueur`;
  const { unreadCount } = useChatUnread();
  const { replie, basculer } = useRailReplie();
  // V4-163 : pendant un combat où elle a un jeton, l'entrée « Perso » de la barre devient « Combat » (vue partagée, rien de relu).
  const combat = useCombatJoueuse();
  const { enCombat, monTour } = statutPourLaBarre(combat?.vue ?? VUE_AUCUN_COMBAT, combat?.entityId ?? null);
  // Un devoir à rendre se signale sur « Édition » même rail replié ou au téléphone.
  const badgeEdition = devoir?.mention === "a_rendre" ? 1 : undefined;
  // ADR 0120 (V3.2-55) : sur la page solo, le rail devient le rail de jeu ; la page remplit cet emplacement par un portail (`RailJeu`).
  const [emplacementJeu, setEmplacementJeu] = useState<HTMLElement | null>(null);
  const railDeJeu = pathname.startsWith(`${base}/solo`);

  if (solo && !railDeJeu) {
    return (
      <CoquilleSoloHorsJeu base={base} pathname={pathname}>
        {children}
      </CoquilleSoloHorsJeu>
    );
  }

  const destinations: Destination[] = [
    { href: base, label: "Personnage", icon: "user", match: (p) => p === base },
    { href: `${base}/fiche`, label: "Édition", icon: "card", match: (p) => p.startsWith(`${base}/fiche`) },
    // V3-B1 : septieme destination, la barre d'intention. Elle s'ajoute aux
    // six d'origine plutot que d'en remplacer une — un ecran qu'on ne peut
    // atteindre qu'en tapant son adresse n'est pas un ecran. V3.1-11 :
    // retiree quand la campagne a deja un MJ humain, le mode solo (IA
    // locale) n'a de sens que sans lui.
    ...(hasHumanGm ? [] : [{ href: `${base}/solo`, label: "Solo", icon: "dice", match: (p: string) => p.startsWith(`${base}/solo`) }]),
    // ADR 0103 : le jeu à distance, quand la façon de jouer de la campagne l'ouvre.
    ...(jeuADistance ? [{ href: `${base}/distance`, label: tDistance("nav"), icon: "remote", match: (p: string) => p.startsWith(`${base}/distance`) }] : []),
    { href: `${base}/notes`, label: "Notes", icon: "notes", match: (p) => p.startsWith(`${base}/notes`) },
    { href: `${base}/wiki`, label: "Wiki", icon: "map", match: (p) => p.startsWith(`${base}/wiki`) },
    // V3.1-99 : la frise des joueurs, juste après Wiki. Rail seulement : la barre
    // du téléphone (`ordreBarre`) ne la liste pas, on l'y atteint par Wiki › Chronologie.
    { href: `${base}/chronologie`, label: t("chronologie"), icon: "frise", match: (p) => p.startsWith(`${base}/chronologie`) },
    { href: `${base}/regles`, label: "Règles", icon: "books", match: (p) => p.startsWith(`${base}/regles`) },
    { href: `${base}/chat`, label: "Chat", icon: "chat", match: (p) => p.startsWith(`${base}/chat`) },
  ];

  // Barre flottante du telephone : six des destinations d'au-dessus, libelles courts.
  const libellesBarre: Record<string, string> = {
    user: enCombat ? t("combat") : t("perso"),
    card: t("edition"),
    notes: t("notes"),
    map: t("wiki"),
    books: t("regles"),
    chat: t("chat"),
    dice: t("solo"),
    remote: tDistance("nav"),
  };
  // ADR 0103 : à distance, la dernière place va au jeu à distance (le chat privé du MJ y est, onglet « MJ, en privé »).
  const ordreBarre = ["user", "card", "notes", "map", "books", jeuADistance ? "remote" : hasHumanGm ? "chat" : "dice"];
  const entreesBarre: EntreeBarre[] = ordreBarre.flatMap((icon) => {
    const d = destinations.find((dest) => dest.icon === icon);
    if (!d) return [];
    // Un lien ordinaire : retoucher l'entree active ramene a son ecran d'accueil.
    return [
      {
        cle: icon,
        libelle: libellesBarre[icon] ?? d.label,
        icone: <Icon name={icon} />,
        actif: d.match(pathname),
        // Combat en cours : un « 1 » à son tour, sinon un simple point.
        badge: icon === "chat" ? unreadCount : icon === "card" ? badgeEdition : icon === "user" && monTour ? 1 : undefined,
        pastille: icon === "user" && enCombat,
        // V3.1-30 : Wiki ouvre son accueil du telephone (`?accueil=1` evite la
        // redirection vers la derniere entree du Livre de sessions).
        href: icon === "map" ? `${d.href}?accueil=1` : d.href,
      },
    ];
  });

  // V3.1-36 : la barre du solo. Une vue ne recharge rien : on ecrit l'adresse, la page la relit.
  // ADR 0103 : le jeu à distance reprend la coquille du solo, donc sa barre de vues.
  const surDistance = pathname.startsWith(`${base}/distance`);
  const surSolo = pathname.startsWith(`${base}/solo`) || surDistance;
  const cheminVues = surDistance ? `${base}/distance` : `${base}/solo`;
  const entreeVue = (vue: VueSolo, icon: string, libelle: string): EntreeBarre => ({
    cle: `solo-${vue}`,
    libelle,
    icone: <Icon name={icon} />,
    actif: vueSolo === vue,
    href: adresseVue(cheminVues, "", vue),
    onClick: (e) => {
      e.preventDefault();
      window.history.replaceState(null, "", adresseVue(pathname, window.location.search, vue));
    },
  });
  const entreesSolo: EntreeBarre[] = [
    entreeVue("jeu", "dice", tSolo("barre.jeu")),
    entreeVue("monde", "map", tSolo("barre.monde")),
    entreeVue("fiche", "user", tSolo("barre.fiche")),
    entreeVue("quetes", "quest", tSolo("barre.quetes")),
    { cle: "solo-regles", libelle: tSolo("barre.regles"), icone: <Icon name="books" />, actif: false, href: `${base}/regles` },
    { cle: "solo-notes", libelle: tSolo("barre.notes"), icone: <Icon name="notes" />, actif: false, href: `${base}/notes` },
  ];

  return (
    // V2.1-16 — `h-full` a la place du `h-dvh` d'avant. Ce `h-dvh` etait un
    // contournement, et il le disait : `<body>` etant `min-h-full`, aucun
    // ancetre n'avait de hauteur a resoudre, et ce conteneur grandissait avec
    // son contenu au lieu de laisser `aside`/`main` defiler chacun dans son
    // cadre. La cause est corrigee a la racine (`<body>` en `h-full`), donc
    // le contournement peut partir — et il le DOIT : une unite de viewport
    // ignore le bandeau "voir comme", qu'un pourcentage soustrait tout seul.
    // Les deux retours d'origine restent tenus ("la sidebar prend toute la
    // hauteur", "la partie centrale ne defile pas avec le sommaire").
    <div className="flex h-full min-h-0 w-full flex-col md:flex-row">
      {/* V3.1-27 : a partir de 768 px la colonne de 80 px devient le rail
          flottant commun (parties arrondies, repliable, dalle « Outils »).
          Sous 768 px, il disparait : la barre flottante (plus bas) le remplace. */}
      <Rail ouvert={false} replie={replie} onBasculer={basculer} barreBasse>
        <RailPart className="md:min-h-0 md:flex-1">
          <div className="hidden shrink-0 items-center gap-2.5 px-[14px] py-3 md:flex">
            <Link
              href={`${base}/accueil`}
              title={worldName}
              aria-label={worldName}
              className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-bold text-accent-ink"
            >
              {worldName.trim().charAt(0).toUpperCase() || "?"}
            </Link>
            {!replie && (
              <Link
                href={`${base}/accueil`}
                className="min-w-0 flex-1 truncate font-chrome text-sm font-semibold text-ink transition-colors hover:text-accent"
              >
                {worldName}
              </Link>
            )}
          </div>

          {/* Retour utilisateur : "pas d'ascenseur ... plutot une adaptation de
              la taille des boutons" — sous 768 px, dimensionnement fluide
              (icone/marges/texte en `clamp(.., vh, ..)`) plutot que
              `overflow-y-auto`. Dans le rail (V3.1-27), les lignes ont une
              hauteur fixe et la liste defile (`overflow-y-auto` ET
              `overflow-x-hidden`, sinon une barre horizontale apparait
              pendant l'animation de largeur). `md:min-h-0` : necessaire pour
              qu'un enfant `flex-1` accepte de descendre sous sa taille de
              contenu (memes causes que le commentaire de hauteur plus haut). */}
          <div className="flex flex-1 justify-around md:min-h-0 md:flex-col md:items-center md:justify-start md:gap-0.5 md:overflow-y-auto md:overflow-x-hidden md:p-2 md:pb-5">
            {railDeJeu ? (
              <div className="hidden w-full flex-col gap-0.5 md:flex">
                {/* En jeu : Quitter ramène à l'accueil, la liste des parties, comme l'écran de fin
                    (EcranDeFin). Avant, il menait à Personnage, l'écran joueur de la table du MJ.
                    Chat et Prochaine session n'ont rien à faire ici. */}
                <RailRow
                  href="/"
                  icone={
                    <TraitSvg>
                      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
                      <path d="M10 8l-4 4 4 4" />
                      <path d="M6 12h10" />
                    </TraitSvg>
                  }
                  libelle={tSolo("railJeu.quitter")}
                />
                <div ref={setEmplacementJeu} aria-label={tSolo("railJeu.aria")} role="group" className="flex w-full flex-col gap-0.5" />
              </div>
            ) : (
              <>
                <div className="hidden w-full flex-col gap-0.5 md:flex">
                  {destinations.map((d) => (
                    <div key={d.href} className="flex flex-col gap-0.5">
                      <RailRow
                        href={d.href}
                        icone={<Icon name={d.icon} />}
                        libelle={d.label}
                        actif={d.match(pathname)}
                        badge={d.icon === "chat" ? unreadCount : d.icon === "card" && replie ? badgeEdition : undefined}
                      />
                      {/* V3.1-150, piste A : le devoir de journal, sous « Édition ». Replié, la pastille suffit. */}
                      {d.icon === "card" && devoir && !replie && <SousEntreeDevoir devoir={devoir} href={`${base}/fiche/${devoir.slug}`} actif={pathname === `${base}/fiche/${devoir.slug}`} />}
                    </div>
                  ))}
                </div>
                {/* Rail seulement : sous 768 px le badge vit en tete de la page Perso
                    (plus bas). V3.1-153 : replie, il reste, debout (`replie`). */}
                <div className="hidden w-full md:mt-2 md:block md:border-t md:border-edge md:pt-2">
                  <NextSessionBadge worldSlug={worldSlug} prochaineSession={prochaineSession} replie={replie} />
                </div>
              </>
            )}
          </div>

          <div className="hidden shrink-0 border-t border-edge p-2 md:block">
            {/* V3.1-58 : l'apparence (mode, fond, flou) au-dessus de « Mes mondes » ;
                au téléphone elle s'atteint par Accueil › Compte. */}
            <RailRow
              href={`${base}/apparence`}
              icone={
                <TraitSvg>
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
                </TraitSvg>
              }
              libelle={t("apparence")}
              actif={pathname === `${base}/apparence`}
            />
            {/* V3.1-222 : la porte vers l'atelier, pour qui administre ce monde —
                règles, fiches, outils du MJ. Sans elle, « Rejoindre » menant
                désormais au jeu, un monde solo n'aurait plus d'entrée côté MJ. */}
            {estAdminDuMonde && (
              <RailRow
                href={`/m/${worldSlug}`}
                icone={
                  <TraitSvg>
                    <path d="M12 3l7 3v5c0 4.2-2.8 7.6-7 10-4.2-2.4-7-5.8-7-10V6z" />
                  </TraitSvg>
                }
                libelle={t("atelier")}
              />
            )}
            {!railDeJeu && (
              <RailRow
                href="/"
                icone={
                  <TraitSvg>
                    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
                    <path d="M10 8l-4 4 4 4" />
                    <path d="M6 12h10" />
                  </TraitSvg>
                }
                libelle={t("mesMondes")}
              />
            )}
          </div>
        </RailPart>
        <OutilsDalle worldSlug={worldSlug} />
      </Rail>
      {/* Chaque page choisit sa propre largeur (retour utilisateur, suite) :
          Personnage/Fiche se centrent (confort de lecture du wiki public,
          `BookSkin.tsx`), Wiki/Regles/Notes gerent eux-memes leur propre
          disposition (respectivement sommaire etroit + fiche centrale, et
          arbre + page + compagnon pour le cahier, V2.1-2) et ont donc
          besoin de toute la largeur disponible ici. */}
      <div className={`min-h-0 flex-1 overflow-y-auto p-4 md:p-6 ${RESERVE_BARRE}`}>
        {/* Telephone : « Prochaine session » n'a plus sa place dans la barre ;
            il se range en tete de la page Perso, l'ecran d'accueil du joueur. */}
        {pathname === base && prochaineSession && !enCombat && (
          <div className="mb-3 flex md:hidden">
            <NextSessionBadge worldSlug={worldSlug} prochaineSession={prochaineSession} />
          </div>
        )}
        <FournisseurEmplacementRailJeu value={railDeJeu ? emplacementJeu : null}>{children}</FournisseurEmplacementRailJeu>
      </div>
      <BarreFlottante entrees={surSolo ? entreesSolo : entreesBarre} libelle={t("barreJoueur")} />
      {/* V4-163 : UNE seule fenêtre « C'est ton tour », ici, pour toute la coquille. */}
      <FenetreTonTour base={base} />
      {/* V4-191 : l'échange d'Initiative de Vigilant, avant le premier tour (rien d'affiché sinon). */}
      <DemandeDeVigilant />
    </div>
  );
}

/**
 * V3.2-205 (esquisse C) — La partie solo hors du jeu : un parcours, pas une
 * application. En haut, « Mes parties » à gauche ; au centre, les étapes
 * (Réglages de la partie, faits à la création, puis Personnage, puis
 * Ouverture) sur les écrans du départ, ou « Retour à la partie » sur une page
 * de consultation (wiki, règles, notes, fiche), qu'on atteint d'ordinaire
 * depuis le volet du jeu. Pas de barre flottante au téléphone non plus.
 */
function CoquilleSoloHorsJeu({ base, pathname, children }: { base: string; pathname: string; children: React.ReactNode }) {
  const t = useTranslations("shell");
  const etapeCourante = pathname === base || pathname.startsWith(`${base}/nouveau-personnage`) ? 1 : pathname.startsWith(`${base}/ouverture`) ? 2 : null;
  const etapes = [t("etapeReglages"), t("etapePersonnage"), t("etapeOuverture")];
  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-3 md:px-6 md:pt-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-2.5 py-1.5 font-chrome text-sm text-ink-soft transition-colors hover:bg-panel-raised hover:text-ink"
        >
          <span aria-hidden>‹</span>
          {t("mesParties")}
        </Link>
        {etapeCourante !== null ? (
          <ol aria-label={t("etapesPartie")} className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs md:text-sm">
            {etapes.map((libelle, i) => (
              <li key={libelle} className="flex items-center gap-2">
                {i > 0 && (
                  <span aria-hidden className="text-ink-muted">
                    ›
                  </span>
                )}
                <span
                  aria-current={i === etapeCourante ? "step" : undefined}
                  className={i === etapeCourante ? "font-semibold text-ink" : i < etapeCourante ? "text-ink-soft" : "text-ink-muted"}
                >
                  {i < etapeCourante && (
                    <span aria-hidden className="mr-1 text-accent">
                      ✓
                    </span>
                  )}
                  {libelle}
                  {i < etapeCourante && <span className="sr-only"> ({t("etapeFaite")})</span>}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <Link
            href={`${base}/solo`}
            className="rounded-full border border-edge bg-panel px-3 py-1.5 text-sm text-ink backdrop-blur-[var(--blur)] transition-colors hover:bg-panel-raised"
          >
            {t("retourPartie")}
          </Link>
        )}
        <span aria-hidden />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">{children}</div>
    </div>
  );
}

/**
 * Icones minimales en SVG (pas de dependance a une police d'icones cote app)
 * — cinq suffisent, jamais un jeu d'icones complet pour cette coquille.
 * `width`/`height` a 100% (jamais un nombre de pixels fixe) : la taille
 * reelle vient du conteneur `clamp(...)` pose par l'appelant
 * (`PlayerShell.tsx`), pour retrecir avec la hauteur d'ecran disponible.
 */
function Icon({ name }: { name: string }) {
  const common = { width: "100%", height: "100%", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 } as const;
  switch (name) {
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
        </svg>
      );
    case "notes":
      return (
        <svg {...common}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
      );
    case "map":
      return (
        <svg {...common}>
          <path d="M9 4 4 6v14l5-2 6 2 5-2V4l-5 2-6-2Z" />
          <path d="M9 4v14M15 6v14" />
        </svg>
      );
    case "books":
      return (
        <svg {...common}>
          <path d="M5 4h4a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5V4Z" />
          <path d="M13 4h4v16h-4a2 2 0 0 0-2 2V6a2 2 0 0 1 2-2Z" />
        </svg>
      );
    case "card":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="8.5" cy="11" r="2" />
          <path d="M5.5 16c.5-2 2-3 3-3s2.5 1 3 3M14 9.5h5M14 13h5" />
        </svg>
      );
    case "chat":
    case "remote":
      return (
        <svg {...common}>
          <path d="M4 5h16v11H8l-4 4V5Z" />
          <path d="M8 9h8M8 12.5h5" />
        </svg>
      );
    case "frise":
      return (
        <svg {...common}>
          <path d="M3 12h18" />
          <circle cx="7" cy="12" r="2" />
          <circle cx="16" cy="12" r="2" />
          <path d="M7 6v4M16 14v4" />
        </svg>
      );
    case "quest":
      return (
        <svg {...common}>
          <path d="M6 21V4" />
          <path d="M6 5h11l-2.5 4L17 13H6" />
        </svg>
      );
    case "dice":
      return (
        <svg {...common}>
          <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
          <path d="M4 7.5 12 12l8-4.5M12 12v9" />
        </svg>
      );
    default:
      return null;
  }
}
