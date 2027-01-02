"use client";

import { useEffect, useState } from "react";
import Link from "@/components/shared/Lien";
import { useLocale, useTranslations } from "next-intl";
import type { JournalEntry } from "@/src/server/services/activityJournal";
import WorldCardActions from "@/app/WorldCardActions";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import StatsJoueur from "./StatsJoueur";
import InviteLinkPanel from "./InviteLinkPanel";
import FeuilleDuBas from "@/components/shared/FeuilleDuBas";
import AccueilHaut from "./AccueilHaut";
import { useSurLaMachine } from "./Cote";
import NouveauMonde from "./NouveauMonde";
import DescendreSurLaMachine from "./DescendreSurLaMachine";
import PartiesDivergentes from "./PartiesDivergentes";
import VersionsGardees from "./VersionsGardees";
import type { Divergence } from "@/src/core/saves/synchro";
import PanneauSauvegarde from "@/components/solo/PanneauSauvegarde";
import { colonnesMondes, formaterSeance, monPersonnage, ongletsMondes, premierOnglet, prochainesSeances, repartirMondes, type OngletMondes } from "@/lib/ui/accueil";
import { useZoneEtroite } from "./useZoneEtroite";
import { useDerniereVisite } from "./useRecents";
import { useMatchMedia, WINDOWS_MOBILE_QUERY } from "./useMatchMedia";

export interface HomeWorldCard {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  mode: "campaign" | "solo" | null;
  campaignId: string | null;
  campaignName: string | null;
  rulesetName: string | null;
  /** V5-74 : quand cette partie solo est descendue sur une machine ; `null` : jamais. */
  descendue: string | null;
  /** V5-5 : sur la machine, cette partie a avancé ici et en ligne, et la personne n'a pas encore tranché. */
  divergence?: Divergence;
  lastModified: string;
  myRole: "gm" | "player" | null;
  myCharacter: { entityId: string; entitySlug: string; name: string } | null;
  players: { entityId: string; name: string; speciesLabel: string | null; classesLabel: string | null; claimedByDisplayName: string | null }[];
  gmNames: string[];
  /** Prochaine séance planifiée de la campagne du monde (`null` : aucune ou pas de campagne). */
  nextSession: { startsAt: string; durationMinutes: number } | null;
}

/** Le rôle tenu dans CE monde : le solo passe avant le reste, comme dans `repartirMondes`. */
function cleRole(world: HomeWorldCard): "roleJoueur" | "roleSolo" | "roleMj" {
  return world.mode === "solo" ? "roleSolo" : world.myRole === "player" ? "roleJoueur" : "roleMj";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Sous cette largeur (px), deux colonnes ne tiennent plus : l'accueil passe aux onglets. */
const LARGEUR_ETROITE = 640;

type DetailTab = "personnage" | "sauvegarde" | "journal" | "joueurs" | "acces" | "reglages";

const DETAIL_TAB_LABELS: Record<Exclude<DetailTab, "personnage" | "sauvegarde">, string> = {
  journal: "Journal",
  joueurs: "Joueurs",
  acces: "Accès",
  reglages: "Réglages",
};

/**
 * Le volet de la personne qui joue : son personnage, ses dés et ses titres
 * (`StatsJoueur`). Un seul composant pour deux places — tout le panneau d'un
 * monde où l'on est Joueur·euse, et le premier onglet d'un monde solo, où le
 * propriétaire est aussi la personne qui joue (retour de l'auteur : « le même
 * encadré que le mode joueur à une table »). En solo, ni séance ni MJ humain :
 * ces deux lignes ne s'affichent qu'à une table.
 */
function VoletJoueur({ world, aUneTable }: { world: HomeWorldCard; aUneTable: boolean }) {
  const t = useTranslations("accueil");
  const locale = useLocale();
  const perso = monPersonnage(world);
  return (
    <>
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("monPersonnage")}</span>
        {perso ? (
          <p className="text-sm text-ink">
            {perso.nom}
            {perso.detail && <span className="text-ink-muted"> — {perso.detail}</span>}
          </p>
        ) : (
          <p className="text-sm text-ink-muted">{t("personnageIntrouvable")}</p>
        )}
      </div>
      {aUneTable && (
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("prochaineSeance")}</span>
          <p className="text-sm text-ink">
            {world.nextSession ? formaterSeance(world.nextSession.startsAt, locale) : <span className="text-ink-muted">{t("aucuneSeance")}</span>}
          </p>
        </div>
      )}
      {aUneTable && world.gmNames.length > 0 && <p className="text-sm text-ink-muted">{t("mjNoms", { noms: world.gmNames.join(", ") })}</p>}
      <StatsJoueur campaignId={world.campaignId} />
    </>
  );
}

/**
 * Detail du monde selectionne. Cote MJ, ses sections vivent depuis V2.1-24
 * (lot 3) dans un classeur (`Tabs`, ADR 0034) — demande de l'auteur :
 * "des onglets comme des separateurs de classeur pour passer de la gestion
 * des permissions a l'historique des modifications". Le serveur adapte deja
 * le detail au role (`/journal/mine`), rien a filtrer ici.
 *
 * Cote joueur, PAS de classeur : il n'a qu'une seule vue — retour
 * utilisateur, "a la place d'avoir le journal... un petit ecran sur les
 * stats de lance de des". Un classeur a un onglet est un cadre, pas des
 * onglets.
 *
 * « Rejoindre » reste hors du classeur et toujours visible : c'est la
 * sortie de cet ecran, elle ne se range pas dans un onglet.
 */
function WorldDetail({ world, currentUserId, canUseSoloMode }: { world: HomeWorldCard; currentUserId: string; canUseSoloMode: boolean }) {
  const t = useTranslations("accueil");
  const surLaMachine = useSurLaMachine();
  const isPlayer = world.myRole === "player";
  // En solo, le rôle `owner` l'emporte (« MJ ») alors que le propriétaire est aussi
  // la personne qui joue : il garde son classeur, ouvert sur un onglet « Personnage ».
  const estSolo = world.mode === "solo";
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Un monde solo s'ouvre sur le volet joueur : c'est ce qu'on vient y chercher.
  const [tab, setTab] = useState<DetailTab>(estSolo ? "personnage" : "journal");
  // « Accès » disparaît quand le monde n'a pas de campagne : `InviteLinkPanel`
  // ne sait inviter que dans une campagne, et un onglet qui ne peut rien
  // montrer vaut moins qu'un onglet absent.
  const tabs: DetailTab[] = [
    ...(estSolo ? (["personnage"] as const) : []),
    "journal",
    "joueurs",
    ...(world.campaignId && !surLaMachine ? (["acces"] as const) : []),
    // V3.2-240 : enregistrer et reprendre une partie solo dans un fichier. Seul le propriétaire (le joueur, en solo) la possède.
    ...(estSolo && world.campaignId && world.ownerId === currentUserId ? (["sauvegarde"] as const) : []),
    "reglages",
  ];

  // Le journal ne se charge que lorsqu'on ouvre son onglet (docs/QUOTAS.md Q1) :
  // un monde solo s'ouvre sur « Personnage », inutile de lire un journal qu'on ne regarde pas.
  const journalVisible = !isPlayer && tab === "journal";
  useEffect(() => {
    if (!journalVisible || entries !== null) return;
    fetch(`/api/worlds/${world.slug}/journal/mine`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((body: { entries: JournalEntry[] }) => setEntries(body.entries))
      .catch(() => setLoadError("Impossible de charger le journal."));
  }, [world.slug, journalVisible, entries]);

  const roleLabel = t(cleRole(world));
  // V2-M7b (Lot M, coquille joueur) : un role Joueur mene desormais a la
  // coquille allegee (Fiche/Notes/Wiki/Regles), jamais directement a la
  // fiche brute — celle-ci gere elle-meme le cas "personnage pas encore
  // reclame".
  // V3.1-222 : en solo, le propriétaire EST le joueur. « Rejoindre » ouvrait
  // son atelier de MJ parce qu'un rôle `owner` l'emporte sur son rôle
  // `player` dans la campagne — on arrivait sur la liste des fiches au lieu
  // du jeu. L'atelier reste à une porte de là, dans le rail joueur.
  const href = world.mode === "solo" ? `/m/${world.slug}/joueur/solo` : isPlayer ? `/m/${world.slug}/joueur` : `/m/${world.slug}`;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-ink">{world.name}</p>
          <span className="shrink-0 rounded-full border border-edge px-2 py-0.5 text-xs uppercase tracking-wider text-ink-muted">
            {roleLabel}
          </span>
        </div>
        {/* AG-17 : deux tailles seulement, le titre et le texte. */}
        {world.campaignName && <p className="text-sm text-ink-muted">{t("campagne", { nom: world.campaignName })}</p>}
        {!isPlayer && (
          <p className="text-sm text-ink-muted">
            {world.rulesetName ?? "Aucun ruleset"} · Modifié le {formatDate(world.lastModified)}
          </p>
        )}
      </div>

      {/* Cote joueur, pas de classeur : il n'a qu'une seule vue. Un
          classeur a un onglet est un cadre, pas des onglets. */}
      {isPlayer ? (
        <div className="zone-defilante flex flex-1 flex-col gap-3">
          <VoletJoueur world={world} aUneTable />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <Tabs
            idPrefix="accueil"
            value={tab}
            onChange={setTab}
            aria-label="Sections du monde"
            items={tabs.map((v) => ({ value: v, label: v === "personnage" ? t("ongletPersonnage") : v === "sauvegarde" ? t("ongletSauvegarde") : DETAIL_TAB_LABELS[v] }))}
          />

          {/* Seul le panneau defile : Rejoindre reste toujours visible,
              jamais au fond d'une zone qui defile. */}
          <TabPanel idPrefix="accueil" value={tab} className="mt-2 flex min-h-0 flex-1 flex-col rounded-lg border border-edge bg-panel p-3">
            <div className="zone-defilante flex-1">
              {tab === "personnage" && (
                <div className="flex flex-col gap-3">
                  <VoletJoueur world={world} aUneTable={false} />
                </div>
              )}

              {tab === "journal" && (
                <>
                  {loadError && <p className="text-xs text-danger">{loadError}</p>}
                  {entries === null && !loadError && <p className="text-xs text-ink-muted">…</p>}
                  {entries && entries.length === 0 && <p className="text-xs text-ink-muted">Aucune activité pour l&apos;instant.</p>}
                  {entries && entries.length > 0 && (
                    <ul className="flex flex-col gap-1.5 text-xs">
                      {entries.slice(0, 30).map((entry, i) => (
                        <li key={i} className="border-b border-edge/30 pb-1">
                          <span className={entry.source === "wiki" ? "text-accent" : "text-ink"}>
                            {entry.source === "wiki" ? "wiki" : "jeu"}
                          </span>{" "}
                          <span className="text-ink-muted">
                            {entry.label}
                            {entry.entityName && <> — {entry.entityName}</>}
                            {entry.blockLabel && <> ({entry.blockLabel})</>}
                          </span>
                          <div className="text-ink-muted">
                            {entry.accountName} · {formatDateTime(entry.createdAt)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {/* Memes donnees que la carte de la colonne de gauche
                  (`HomeWorldCard.players`), au large. La carte les garde pour
                  l'instant : les alleger est une decision de l'auteur, pas une
                  traine de ce lot. */}
              {tab === "joueurs" && (
                <>
                  {world.gmNames.length > 0 && (
                    <p className="text-xs text-ink-muted">MJ : {world.gmNames.join(", ")}</p>
                  )}
                  {world.players.length === 0 ? (
                    <p className="mt-1 text-xs text-ink-muted">Aucun joueur.</p>
                  ) : (
                    <ul className="mt-1 flex flex-col gap-1 text-sm">
                      {world.players.map((pc) => (
                        <li key={pc.entityId} className="border-b border-edge/30 pb-1 text-ink-muted">
                          <span className="text-ink">{pc.name}</span>
                          {(pc.speciesLabel || pc.classesLabel) && (
                            <> — {[pc.speciesLabel, pc.classesLabel].filter(Boolean).join(" · ")}</>
                          )}
                          {pc.claimedByDisplayName && <> · jouée par {pc.claimedByDisplayName}</>}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {/* `InviteLinkPanel` existait deja (V2-M4) et ne prend qu'un
                  `campaignId` : aucune route serveur ajoutee pour cet onglet,
                  il tape le GET `/api/campaigns/[id]/invites` deja en place. */}
              {tab === "acces" && world.campaignId && <InviteLinkPanel campaignId={world.campaignId} />}

              {tab === "sauvegarde" && world.campaignId && (
                <div className="flex flex-col gap-4">
                  <DescendreSurLaMachine parties={[world.campaignId]} descendue={world.descendue} />
                  {surLaMachine && <VersionsGardees campaignId={world.campaignId} />}
                  <PanneauSauvegarde campaignId={world.campaignId} />
                </div>
              )}

              {tab === "reglages" && (
                <WorldCardActions
                  worldId={world.id}
                  worldSlug={world.slug}
                  worldName={world.name}
                  campaignId={world.campaignId}
                  campaignName={world.campaignName}
                  isOwner={world.ownerId === currentUserId}
                  canUseSoloMode={canUseSoloMode}
                />
              )}
            </div>
          </TabPanel>
        </div>
      )}

      {/* AG-17 : un seul bouton principal par monde (« Reprendre », en haut) ; celui-ci est en contour. */}
      <Link
        href={href}
        className="shrink-0 self-end rounded-full border border-accent px-4 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/10"
      >
        {t("ouvrir")}
      </Link>
    </div>
  );
}

/** Une carte de la liste : nom, rôle, campagne, méta. Toucher la carte sélectionne le monde. */
function CarteMonde({ world, selected, onSelect }: { world: HomeWorldCard; selected: boolean; onSelect: () => void }) {
  const t = useTranslations("accueil");
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={`w-full rounded-lg border p-4 text-left transition-colors hover:bg-panel-raised ${
          selected ? "border-accent bg-panel-raised" : "border-edge bg-panel"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-ink">{world.name}</p>
          <span className="shrink-0 rounded-full border border-edge px-2 py-0.5 text-xs uppercase tracking-wider text-ink-muted">
            {t(cleRole(world))}
          </span>
        </div>
        {world.campaignName && <p className="text-xs text-ink-muted">{t("campagne", { nom: world.campaignName })}</p>}
        {world.descendue && <p className="text-xs text-accent">{t("descendue", { date: formatDate(world.descendue) })}</p>}
        {world.myRole === "player" ? (
          <p className="text-sm text-ink-muted">{world.myCharacter ? world.myCharacter.name : t("personnageIntrouvable")}</p>
        ) : (
          <>
            <p className="text-sm text-ink-muted">
              {world.rulesetName ?? "Aucun ruleset"} · Modifié le {formatDate(world.lastModified)}
            </p>
            {world.gmNames.length > 0 && <p className="text-xs text-ink-muted">{t("mjNoms", { noms: world.gmNames.join(", ") })}</p>}
            {world.players.length > 0 ? (
              <ul className="mt-0.5 flex flex-col">
                {world.players.map((pc) => (
                  <li key={pc.entityId} className="text-sm text-ink-muted">
                    {pc.name}
                    {(pc.speciesLabel || pc.classesLabel) && <> — {[pc.speciesLabel, pc.classesLabel].filter(Boolean).join(" · ")}</>}
                    {pc.claimedByDisplayName && <> · jouée par {pc.claimedByDisplayName}</>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">Aucun joueur</p>
            )}
          </>
        )}
      </button>
    </li>
  );
}

function ListeMondes({ mondes, selectedId, onSelect }: { mondes: HomeWorldCard[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const t = useTranslations("accueil");
  if (mondes.length === 0) return <p className="text-sm text-ink-muted">{t("colonneVide")}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {mondes.map((w) => (
        <CarteMonde key={w.id} world={w} selected={selectedId === w.id} onSelect={() => onSelect(w.id)} />
      ))}
    </ul>
  );
}

function TitreColonne({ children }: { children: React.ReactNode }) {
  return <h2 className="shrink-0 text-xs font-bold uppercase tracking-widest text-ink-muted">{children}</h2>;
}

/**
 * Destination « Mondes » de l'accueil en tableau de bord (V3.1-35) : en haut,
 * « Nouveau monde » et les prochaines séances / « Reprendre » ; dessous, « Je
 * mène » (puis « En solo ») et « Je joue » sur une même ligne de titres, et le
 * panneau du monde choisi à droite. Le panneau montre les outils du RÔLE TENU
 * DANS CE MONDE (`WorldDetail`).
 *
 * Sous 768 px : une pilule Je mène / Je joue / Solo au-dessus d'une seule
 * liste, et le panneau du monde s'ouvre dans une feuille du bas. Entre 768 et
 * 1280 px, les trois pistes ne tiennent pas : le panneau passe sous les deux
 * listes et la page défile.
 *
 * La sélection reste locale, jamais dans l'URL (pas de navigation tant qu'on
 * n'a pas cliqué « Rejoindre »).
 */
export default function HomeScreen({
  worlds,
  currentUserId,
  canUseSoloMode,
  menerPartie,
  jouerSolo,
}: {
  worlds: HomeWorldCard[];
  currentUserId: string;
  /** Superadmin : la copie d'un monde peut naître en solo (ADR 0058). */
  canUseSoloMode: boolean;
  /** Chemin « Mener une partie » du panneau « Nouveau monde » : création en mode campagne et import. */
  menerPartie: React.ReactNode;
  /** Chemin « Jouer en solo » (V3.2-91 : il mène à l'écran « Nouvelle partie ») ; faux quand le compte ne peut pas créer de solo. */
  jouerSolo: boolean;
}) {
  const t = useTranslations("accueil");
  // V5-72 : sur la machine, on ne joue qu'en solo ; les deux autres groupes n'y existent pas.
  const surLaMachine = useSurLaMachine();
  const estTelephone = useMatchMedia(WINDOWS_MOBILE_QUERY);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = worlds.find((w) => w.id === selectedId) ?? null;
  const repartition = repartirMondes(worlds);
  const [onglet, setOnglet] = useState<OngletMondes>(() => (surLaMachine ? "solo" : premierOnglet(repartition)));
  const onglets: OngletMondes[] = surLaMachine ? ["solo"] : ongletsMondes(repartition, canUseSoloMode);
  const [zone, etroit] = useZoneEtroite(LARGEUR_ETROITE);
  const seances = prochainesSeances(worlds);
  const visite = useDerniereVisite();
  const mondeVisite = visite && worlds.find((m) => m.slug === visite.worldSlug);
  const reprise = visite && mondeVisite ? { visite, monde: mondeVisite } : null;

  const detail = selected && (
    // `key` force un remontage complet a chaque changement de monde
    // selectionne : sans lui, `WorldCardActions`/`RenameWorldSection`
    // gardent leur etat local (`revealed`, `name`) d'un monde a l'autre
    // (bug reel constate : renommage de Valdoria en "Faerûn" apres
    // avoir ouvert "Renommer" sur Faerûn puis change de selection sans
    // fermer le panneau — le nom tape restait celui de l'ancien monde
    // pendant que `worldId` (input cache) pointait deja sur le nouveau).
    <WorldDetail key={selected.id} world={selected} currentUserId={currentUserId} canUseSoloMode={canUseSoloMode} />
  );

  // V5-74 : ses propres parties solo ; celles d'une autre personne ne se descendent pas.
  const aDescendre = repartition.enSolo.filter((w) => w.ownerId === currentUserId).map((w) => w.campaignId).filter((id): id is string => id !== null);
  const toutDescendre = aDescendre.length > 1 ? <DescendreSurLaMachine parties={aDescendre} /> : null;
  const divergentes = worlds.flatMap((w) => (w.campaignId && w.divergence ? [{ id: w.campaignId, nom: w.name, divergence: w.divergence }] : []));
  const liste = (mondes: HomeWorldCard[]) => <ListeMondes mondes={mondes} selectedId={selectedId} onSelect={setSelectedId} />;

  // V4-249 : la place que l'accueil a vraiment (rail déduit), pas la largeur de l'écran.
  // Étroit : la version à onglets du téléphone, à n'importe quelle taille de fenêtre.
  if (estTelephone || etroit) {
    return (
      <div ref={zone} className="flex h-full min-h-0 flex-col">
        <div className="zone-defilante flex flex-1 flex-col gap-3">
          <NouveauMonde menerPartie={menerPartie} jouerSolo={jouerSolo} pleineLargeur />
          <AccueilHaut seances={seances} reprise={reprise} />
          <Tabs<OngletMondes>
            aria-label={t("mondesAria")}
            value={onglet}
            onChange={setOnglet}
            items={onglets.map((o) => ({ value: o, label: t(o === "mene" ? "colMene" : o === "joue" ? "colJoue" : "colSolo") }))}
          />
          {onglet === "solo" && <PartiesDivergentes parties={divergentes} />}
          {onglet === "solo" && toutDescendre}
          {liste(onglet === "mene" ? repartition.jeMene : onglet === "joue" ? repartition.jeJoue : repartition.enSolo)}
        </div>
        {selected && (
          <FeuilleDuBas titre={selected.name} titreVisible onFermer={() => setSelectedId(null)}>
            <div className="flex min-h-[55dvh] flex-col">{detail}</div>
          </FeuilleDuBas>
        )}
      </div>
    );
  }

  const colonnes: OngletMondes[][] = surLaMachine ? [["solo"]] : colonnesMondes(repartition);
  const nouveauMonde = <NouveauMonde menerPartie={menerPartie} jouerSolo={jouerSolo} enCase />;
  const avecBande = seances.length > 0 || reprise !== null;
  // Moyen : les listes l'une sous l'autre, le détail à côté. Large : une colonne par groupe.
  const deuxGroupes = colonnes.length === 2;
  const troisPistes = "@5xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]";
  const pistes = `grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] ${deuxGroupes ? troisPistes : ""}`;
  // Les cases du haut tombent sur les colonnes du dessous ; une case seule prend la place des deux.
  const pistesBande =
    seances.length > 0 && reprise
      ? `grid-cols-3 ${deuxGroupes ? troisPistes : ""}`
      : `${pistes} ${deuxGroupes ? "@5xl:[&>:last-child]:col-span-2" : ""}`;
  // Une fenêtre basse garde la place pour le contenu.
  const hauteurCase = "h-[88px] [@media(max-height:640px)]:h-16";

  return (
    <div ref={zone} className="@container flex h-full min-h-0 flex-col gap-4">
      {/* Les cases du haut n'existent que si elles ont quelque chose à dire ; sinon
          « Nouveau monde » coiffe la première colonne et le reste monte. */}
      {avecBande && (
        <div className={`grid shrink-0 gap-4 ${pistesBande} ${hauteurCase}`}>
          {nouveauMonde}
          <AccueilHaut seances={seances} reprise={reprise} enCases />
        </div>
      )}
      <div className={`grid min-h-0 flex-1 gap-4 ${pistes}`}>
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          {!avecBande && <div className={`shrink-0 ${hauteurCase}`}>{nouveauMonde}</div>}
          {/* Moyen : cette zone porte toutes les listes. Large : la première colonne seulement. */}
          <div className="zone-defilante flex flex-1 flex-col gap-4">
            {colonnes.map((groupes, i) => (
              <div key={i} className={`flex flex-col gap-4 ${i > 0 ? "@5xl:hidden" : ""}`}>
                {groupes.map(groupe)}
              </div>
            ))}
          </div>
        </div>
        {deuxGroupes && (
          <div className="zone-defilante hidden flex-col gap-4 @5xl:flex">{colonnes[1].map(groupe)}</div>
        )}
        <div className="min-h-0 min-w-0 rounded-lg border border-edge bg-panel-sunken p-4">
          {detail ?? <p className="text-sm text-ink-muted">{t("selectionner")}</p>}
        </div>
      </div>
    </div>
  );

  function groupe(cle: OngletMondes) {
    const mondes = cle === "mene" ? repartition.jeMene : cle === "joue" ? repartition.jeJoue : repartition.enSolo;
    return (
      <section key={cle} className="flex flex-col gap-2">
        <TitreColonne>{t(cle === "mene" ? "colMene" : cle === "joue" ? "colJoue" : "colSolo")}</TitreColonne>
        {cle === "solo" && <PartiesDivergentes parties={divergentes} />}
        {cle === "solo" && toutDescendre}
        {liste(mondes)}
      </section>
    );
  }
}
