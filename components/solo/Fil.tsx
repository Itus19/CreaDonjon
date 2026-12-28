"use client";

import { Fragment, createContext, useContext, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import EmptyState from "@/components/shell/EmptyState";
import type { FilItem, SceneView } from "@/lib/solo/types";
import { factSansIssue } from "@/src/core/rules/rollFactDisplay";
import AnnulerTour from "@/components/solo/AnnulerTour";
import CarteQuete, { type ContexteReponseQuete } from "@/components/solo/CarteQuete";
import CarteOpportunite from "@/components/solo/CarteOpportunite";
import CarteReaction from "@/components/solo/CarteReaction";
import CartePret from "@/components/solo/CartePret";
import { lierRecit, type FicheConnue } from "@/src/core/linker/recit";

/**
 * V3-D4 — Le fil : `session_events` rendu, un gabarit par genre.
 *
 * Composant purement présentationnel — la lecture (et son sondage) vit
 * dans `SoloScreen.tsx`, qui possède aussi le conteneur défilant et le
 * défilement automatique : un fil qui gérait son propre scroll ne pourrait
 * pas partager cette logique avec ce qui s'affiche au-dessus de lui
 * (`ScenePanel`), dans la MÊME zone défilante.
 */

const CARD = "rounded-md border border-edge bg-panel-sunken px-3 py-2";

/**
 * V3.2-1 — qui parle, et comment on le voit.
 *
 * Trois voix, trois traitements, et surtout PAS trois bulles : la narration
 * est du texte long ; l'emballer la rendrait illisible au bout de six tours.
 * - le joueur : une bulle à droite, dans le bleu `players` (le jeton porte
 *   déjà ce sens, V3.1-63) ;
 * - la narration : pas de bulle, un liseré terracotta `gm` — la même marque
 *   que les passages du MJ dans le wiki ;
 * - un PNJ qui parle : une bulle à gauche, posée sur `panel-raised`, et son
 *   nom (petites capitales accent) suivi de son attitude dans un onglet
 *   accroché sous la bulle : coin bas gauche carré, même fond, la bordure du
 *   bas de la bulle sert de haut à l'onglet. Bulle et nom font un seul objet,
 *   on ne rattache jamais un nom à la mauvaise réplique.
 * Bulles : `py-1`, pas `py-2` : le fil gagne de la hauteur à chaque tour.
 * Le MJ hors du temps de jeu garde son liseré d'accent (`NoteRow`), qui ne
 * doit jamais se confondre avec le récit.
 */
const BULLE_JOUEUR = "max-w-[85%] self-end rounded-lg rounded-br-sm border border-players bg-panel-raised px-3 py-1";
const BULLE_PNJ = "rounded-lg border border-edge bg-panel-raised px-3 py-1";

function verdictColorClass(verdict: "success" | "fail" | null): string {
  if (verdict === "success") return "text-success";
  if (verdict === "fail") return "text-danger";
  return "text-ink";
}

function originLabel(origin: string | null): string | null {
  if (origin === "a_la_main") return "annoncé";
  if (origin === "volet") return "volet de dés";
  if (origin === "fiche") return "depuis la fiche";
  return null;
}

/**
 * V3.2-120 (ADR 0129) — de quoi lier le récit : les fiches de l'onglet Wiki
 * (découvertes dans la partie), jamais une de plus. Passé par un contexte
 * plutôt que de ligne en ligne : seules la narration et la réplique s'en servent.
 */
interface LiensDuRecit {
  worldSlug: string;
  fiches: readonly FicheConnue[];
}
const LiensContexte = createContext<LiensDuRecit | null>(null);

/** Le texte d'un paragraphe, ses noms connus liés. Calculé une fois par texte et par index, pas à chaque sondage du fil. */
function TexteLie({ texte }: { texte: string }) {
  const liens = useContext(LiensContexte);
  const morceaux = useMemo(() => (liens && liens.fiches.length > 0 ? lierRecit(texte, liens.fiches) : null), [texte, liens]);
  if (!liens || !morceaux) return <>{texte}</>;
  return (
    <>
      {morceaux.map((m, i) =>
        m.slug ? (
          // Sans préchargement (docs/QUOTAS.md Q1) ; sur ordinateur, la coquille ouvre la fiche dans le volet (V3.2-57).
          <Link key={i} href={`/m/${liens.worldSlug}/joueur/wiki/${m.slug}`} prefetch={false} className="text-link-entity hover:underline">
            {m.texte}
          </Link>
        ) : (
          m.texte
        )
      )}
    </>
  );
}

/** V3.2-120 : le nom de qui parle se lie par son identifiant, posé par le moteur, si sa fiche est dans l'onglet Wiki ; jamais deviné par le nom. */
function NomPnj({ npcId, nom }: { npcId: string; nom: string }) {
  const liens = useContext(LiensContexte);
  const fiche = liens?.fiches.find((f) => f.id === npcId);
  const texte = <span className="font-semibold uppercase tracking-wide text-accent">{nom}</span>;
  if (!liens || !fiche) return texte;
  return (
    <Link href={`/m/${liens.worldSlug}/joueur/wiki/${fiche.slug}`} prefetch={false} className="hover:underline">
      {texte}
    </Link>
  );
}

type Replique = NonNullable<Extract<FilItem, { kind: "narration" }>["npcReaction"]>;

function RepliquePnj({ reaction }: { reaction: Replique }) {
  const texte = <p className={`${BULLE_PNJ} text-sm italic leading-relaxed text-ink-soft ${reaction.npcName ? "rounded-bl-none" : "rounded-bl-sm"}`}>« {reaction.text} »</p>;
  // Une réplique écrite avant qu'on garde le nom : la bulle seule, comme avant.
  if (!reaction.npcName) return <div className="max-w-[85%] self-start">{texte}</div>;
  return (
    <figure className="m-0 flex max-w-[85%] flex-col self-start">
      {texte}
      <figcaption className="-mt-px flex flex-wrap items-baseline gap-x-1.5 self-start rounded-b-md border border-t-0 border-edge bg-panel-raised px-2.5 pb-0.5 text-xs">
        <NomPnj npcId={reaction.npcId} nom={reaction.npcName} />
        {reaction.attitude && (
          <>
            <span aria-hidden="true" className="text-ink-muted">
              ·
            </span>
            <span className="text-ink-muted">{reaction.attitude}</span>
          </>
        )}
      </figcaption>
    </figure>
  );
}

/** V4-18 — « Raconter ce tour » : redemande le récit d'un tour que l'IA n'a pas raconté, ou pas jusqu'au bout. */
function BoutonRaconter({ eventId, raconter }: { eventId: string; raconter: (eventId: string) => Promise<void> }) {
  const t = useTranslations("solo.recitCoupe");
  const [enCours, setEnCours] = useState(false);
  return (
    <button
      type="button"
      className="self-start rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
      disabled={enCours}
      onClick={async () => {
        setEnCours(true);
        await raconter(eventId);
        setEnCours(false);
      }}
    >
      {enCours ? t("enCours") : t("raconter")}
    </button>
  );
}

function NarrationRow({ item, raconter }: { item: Extract<FilItem, { kind: "narration" }>; raconter: ((eventId: string) => Promise<void>) | null }) {
  const t = useTranslations("solo.recitCoupe");
  return (
    <div className="flex flex-col gap-2">
      {/* `text-base` : la narration est ce qui se lit vraiment (docs/CHARTE-UI.md §4).
          V3.2-12 : le fil s'étale quand les volets se replient, mais le paragraphe garde un plafond de 110 caractères : au-delà, l'œil perd le début de la ligne suivante. Le plafond est sur le paragraphe, pas sur la colonne, pour que bulles et défilement prennent toute la largeur. */}
      <p className="max-w-[110ch] whitespace-pre-line border-l-2 border-gm pl-3 text-base leading-relaxed text-ink">
        <TexteLie texte={item.text} />
      </p>
      {item.coupe && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-ink-muted">{t(item.coupe.raison)}</p>
          {raconter && item.coupe.tourId && <BoutonRaconter eventId={item.coupe.tourId} raconter={raconter} />}
        </div>
      )}
      {item.npcReaction && <RepliquePnj reaction={item.npcReaction} />}
    </div>
  );
}

/**
 * V3.2-213 — l'ouverture de la partie : la mise en contexte que le moteur
 * écrit (lieu, moment, accroche), sous le même liseré que la narration, pour
 * que le fil ne commence jamais vide. Tant que l'IA ne l'a pas racontée (un
 * modèle injoignable au départ), un bouton la redemande ; la raison d'un
 * nouvel échec s'affiche dans l'état de l'IA, sous la barre d'action.
 */
function OuvertureRow({ item, raconter }: { item: Extract<FilItem, { kind: "opening" }>; raconter: ((eventId: string) => Promise<void>) | null }) {
  const [enCours, setEnCours] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Début de l&apos;histoire</p>
      <p className="max-w-[110ch] border-l-2 border-gm pl-3 text-base leading-relaxed text-ink">
        <TexteLie texte={item.text} />
      </p>
      {item.others.length > 0 && (
        <div className="flex flex-col gap-1">
          {item.others.map((fait, i) => (
            <p key={i} className="text-sm text-ink-soft">
              {fait}
            </p>
          ))}
        </div>
      )}
      {!item.narrated && raconter && (
        <button
          type="button"
          className="self-start rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
          disabled={enCours}
          onClick={async () => {
            setEnCours(true);
            await raconter(item.id);
            setEnCours(false);
          }}
        >
          {enCours ? "L'IA raconte…" : "Raconter l'ouverture"}
        </button>
      )}
    </div>
  );
}

/** V4-225 — un chiffre d'un fait du moteur, en retrait : monospace, couleur d'accent. */
function FaitDuMoteur({ fait }: { fait: string }) {
  return (
    <p className="max-w-[110ch] text-sm leading-relaxed text-ink">
      {fait.split(/(\d+)/).map((morceau, i) =>
        i % 2 === 1 ? (
          <span key={i} className="font-mono text-accent">
            {morceau}
          </span>
        ) : (
          morceau
        ),
      )}
    </p>
  );
}

/** V4-226 — la scène dite par le moteur : le liseré de la narration, dont elle tient la place, au corps des faits. */
function SceneDite({ texte }: { texte: string }) {
  return (
    <p className="max-w-[110ch] border-l-2 border-accent pl-3 text-sm leading-relaxed text-ink">
      <TexteLie texte={texte} />
    </p>
  );
}

function PlayerActionRow({ item, sansRecit, montrerScene }: { item: Extract<FilItem, { kind: "player_action" }>; sansRecit: boolean; montrerScene: boolean }) {
  return (
    <>
      <p className={`${BULLE_JOUEUR} text-sm text-ink`}>{item.text}</p>
      {montrerScene && item.scene && <SceneDite texte={item.scene} />}
      {/* V4-225 : sans récit, ce sont les faits du moteur, dans l'ordre où il les a écrits, qui disent le tour. */}
      {sansRecit && item.facts.map((fait, i) => <FaitDuMoteur key={i} fait={fait} />)}
    </>
  );
}

/**
 * V3.2-20 — un jet du tour : la phrase du joueur en bulle (elle n'apparaît pas
 * ailleurs pour un tour à jet), puis la carte du jet. Réglage coupé
 * (`montrerIssue`), la carte tait le DD et l'issue : c'est le récit qui les dit.
 */
function RollRow({ item, montrerIssue, montrerScene }: { item: Extract<FilItem, { kind: "roll" }>; montrerIssue: boolean; montrerScene: boolean }) {
  const [open, setOpen] = useState(false);
  const label = originLabel(item.origin);
  const faits = montrerIssue ? item.facts : item.facts.map(factSansIssue);
  return (
    <>
      {item.actionText && <p className={`${BULLE_JOUEUR} text-sm text-ink`}>{item.actionText}</p>}
      <div className={CARD}>
        <button type="button" className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setOpen((v) => !v)} disabled={item.trace.length === 0}>
          <span className="text-sm text-ink">{faits.join(" ")}</span>
          {item.total !== null && <span className={`shrink-0 text-sm font-semibold ${montrerIssue ? verdictColorClass(item.verdict) : "text-ink"}`}>{item.total}</span>}
        </button>
        {label && <p className="mt-0.5 text-xs text-ink-muted">{label}</p>}
        {open && item.trace.length > 0 && (
          <ul className="mt-2 flex flex-col gap-0.5 border-t border-edge pt-2">
            {item.trace.map((step, i) => (
              <li key={i} className="text-xs text-ink-muted">
                {step.text} = {step.value}
              </li>
            ))}
          </ul>
        )}
      </div>
      {montrerScene && item.scene && <SceneDite texte={item.scene} />}
    </>
  );
}

function RuleApplicationRow({ item }: { item: Extract<FilItem, { kind: "rule_application" }> }) {
  const [open, setOpen] = useState(false);
  if (item.changes.length === 0 && item.hints.length === 0 && item.ignored.length === 0) return null;
  return (
    <div className={CARD}>
      <button type="button" className="text-xs font-medium text-ink-muted" onClick={() => setOpen((v) => !v)}>
        {open ? "▾" : "▸"} {item.changes.length} changement{item.changes.length > 1 ? "s" : ""}
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-1 border-t border-edge pt-2">
          {item.changes.map((line, i) => (
            <p key={i} className="text-sm text-ink-soft">
              {line}
            </p>
          ))}
          {item.hints.map((hint, i) => (
            <p key={i} className="text-sm italic text-ink-soft">
              {hint}
            </p>
          ))}
          {/* Ce que le moteur n'a PAS pu appliquer se voit, toujours : une
              regle qui ne s'applique pas en silence est pire qu'une regle
              absente (meme raison que l'ancien rendu de IntentBar.tsx). */}
          {item.ignored.map((reason, i) => (
            <p key={i} className="text-xs text-ink-muted">
              Non appliqué — {reason}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function WorldUpdateRow({ item }: { item: Extract<FilItem, { kind: "world_update" }> }) {
  if (!item.note) return null;
  return <p className="text-xs text-ink-muted">{item.note}</p>;
}

const PUCE = "rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs text-ink-soft";

/**
 * V3.2-27 (option A, ADR 0114) — la ligne du tour : l'heure, toujours en
 * tête (« +8 h · 06:08, jour 2 », « Round · 6 s » en combat), puis une puce
 * par chose que le tour a changé. Les conseils et ce que le moteur n'a pas pu
 * appliquer restent derrière « détails », jamais tus. Le dernier tour porte
 * « Annuler ce tour » : on voit ce qu'on annule.
 */
function TurnSummaryRow({
  item,
  annulation,
  onAnnule,
  onVoirChangements,
}: {
  item: Extract<FilItem, { kind: "turn_summary" }>;
  annulation: { campaignId: string } | null;
  onAnnule: () => void;
  onVoirChangements: () => void;
}) {
  const t = useTranslations("solo.changements");
  const [details, setDetails] = useState(false);
  const aDetails = item.hints.length > 0 || item.ignored.length > 0;
  const annulable = item.last && annulation !== null;
  if (!item.time && item.changes.length === 0 && !aDetails && !annulable) return null;
  return (
    <div className="flex flex-col gap-1.5" aria-label={t("ligneAria")} role="group">
      <div className="flex flex-wrap items-center gap-1.5">
        {item.time && <span className={`${PUCE} font-medium tabular-nums text-ink`}>{item.time}</span>}
        {item.changes.map((change, i) => (
          <span key={i} className={PUCE}>
            {change}
          </span>
        ))}
        {item.worldNotes > 0 && (
          <button type="button" onClick={onVoirChangements} className="rounded-full px-2 py-0.5 text-xs text-accent underline-offset-2 hover:underline">
            {t("voirChangements")}
          </button>
        )}
        {aDetails && (
          <button type="button" onClick={() => setDetails((v) => !v)} aria-expanded={details} className="rounded-full px-2 py-0.5 text-xs text-ink-muted hover:text-ink">
            {details ? "▾" : "▸"} {t("details")}
          </button>
        )}
      </div>
      {details && (
        <div className="flex flex-col gap-0.5 pl-1">
          {item.hints.map((hint, i) => (
            <p key={i} className="text-xs italic text-ink-soft">
              {hint}
            </p>
          ))}
          {item.ignored.map((raison, i) => (
            <p key={i} className="text-xs text-ink-muted">
              {t("nonApplique", { raison })}
            </p>
          ))}
        </div>
      )}
      {annulable && <AnnulerTour campaignId={annulation.campaignId} onDone={onAnnule} />}
    </div>
  );
}

/** V3-D4 — la réponse du MJ à une question posée hors du temps de jeu : un liseré d'accent qui le dit en toutes lettres, jamais confondu avec un fait de tour. */
function NoteRow({ item }: { item: Extract<FilItem, { kind: "note" }> }) {
  return (
    <div className="flex flex-col gap-1 border-l-2 border-accent pl-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">MJ — hors du temps de jeu</p>
      <p className="text-sm text-ink-soft">{item.question}</p>
      <p className="text-sm text-ink">{item.answer}</p>
    </div>
  );
}

/**
 * V3.2-68 (ADR 0120 §3) — la carte « Ordre d'initiative », sous le jet
 * d'initiative du personnage : chaque rang, le sien souligné, l'autre camp en
 * rouge ; « Round 1 · 6 s ». Les créatures cachées n'y sont jamais (serveur).
 */
function OrdreInitiativeRow({ item }: { item: Extract<FilItem, { kind: "initiative_order" }> }) {
  return (
    <section aria-label="Ordre d'initiative" className="rounded-md border border-danger/60 bg-panel-sunken px-3 py-2">
      <h3 className="flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-danger">
        Ordre d&apos;initiative <span className="font-normal normal-case tracking-normal text-ink-soft">Round {item.round} · 6 s</span>
      </h3>
      <ol className="mt-1.5 flex flex-col gap-0.5">
        {item.rangs.map((r, i) => (
          <li key={i} className={`flex items-center justify-between gap-2 rounded px-1.5 py-0.5 text-sm ${r.soi ? "bg-panel-raised font-medium text-ink" : "text-ink-soft"}`}>
            <span className="truncate">
              <span className="mr-1.5 text-xs text-ink-muted">{i + 1}.</span>
              {r.label}
              {r.soi ? " (toi)" : ""}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className={`text-xs ${r.camp === "allie" ? "text-ink-muted" : "text-danger"}`}>{r.camp === "allie" ? "ton camp" : "en face"}</span>
              <span className="w-6 text-right font-semibold tabular-nums text-ink">{r.initiative ?? "?"}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function filRowKey(item: FilItem): string {
  return item.id;
}

export default function Fil({
  items,
  montrerIssue,
  liens = null,
  annulation = null,
  onAnnule = () => {},
  onVoirChangements = () => {},
  reponseQuete = null,
  onQueteRepondue = () => {},
  redemanderRecit = null,
  tourMuet = false,
  recitAttendu = false,
  sansRecit = false,
}: {
  items: FilItem[] | null;
  /** V3.2-20 : réglage de partie, DD et issue des jets visibles. */
  montrerIssue: boolean;
  /** V3.2-120 (ADR 0129) : le monde et les fiches de l'onglet Wiki, pour lier le récit ; `null` : texte nu. */
  liens?: LiensDuRecit | null;
  /** V3.2-27 : la campagne solo, pour « Annuler ce tour » au bout du dernier tour ; `null` : pas de geste. */
  annulation?: { campaignId: string } | null;
  onAnnule?: () => void;
  /** V3.2-27 : ouvre l'onglet « Changements » (colonne Monde, ou feuille du bas sur téléphone). */
  onVoirChangements?: () => void;
  /** V3.2-94 : de quoi répondre à une offre de quête par ses boutons ; `null` : la carte se lit seulement. */
  reponseQuete?: ContexteReponseQuete | null;
  /** V3.2-94 : après une réponse à l'offre, l'écran relit le fil ; la scène rendue (quête acceptée) fait relire la colonne Quêtes. */
  onQueteRepondue?: (scene: SceneView | null) => void;
  /** V3.2-213, V4-18 : redemande le récit de l'ouverture ou d'un tour, manqué ou coupé ; `null` : pas de bouton. */
  redemanderRecit?: ((eventId: string) => Promise<void>) | null;
  /** V4-18 : l'appel du dernier tour a échoué : « Raconter ce tour » s'offre sous lui. */
  tourMuet?: boolean;
  /** V4-226 : un récit du dernier tour s'écrit ; la scène du moteur attend de savoir s'il aboutit. */
  recitAttendu?: boolean;
  /** V4-225 : le cran « sans récit » — les faits du moteur remplacent le récit, et l'ouverture ne se redemande pas. */
  sansRecit?: boolean;
}) {
  const t = useTranslations("solo");
  if (items === null) {
    return <p className="text-sm text-ink-muted">Chargement…</p>;
  }
  if (items.length === 0) {
    return (
      <EmptyState
        title="Aucun tour joué"
        description="Les faits établis s'écriront ici, au fur et à mesure. Ils sont journalisés avant toute narration — la prose viendra plus tard, les faits sont acquis."
      />
    );
  }
  const raconter = sansRecit ? null : redemanderRecit;
  // V4-18 : un récit coupé ne se redemande que pour le dernier tour ; plus haut, il viendrait après la suite de l'histoire.
  const dernierGeste = items.findLastIndex((i) => i.kind === "player_action" || i.kind === "roll");
  return (
    // V3.2-1 : `wrap-anywhere` (hérité par tout le fil) coupe un mot sans espace, une adresse
    // collée par exemple, au lieu de pousser l'écran de côté à 390 px. `break-words` ne suffit
    // pas : il ne réduit pas la largeur minimale d'une bulle, qui déborderait quand même.
    <LiensContexte.Provider value={liens}>
      <div className="flex flex-col items-stretch gap-2 wrap-anywhere">
        {sansRecit && <p className="self-start rounded-md border border-accent/40 bg-accent/10 px-2 py-1 text-xs text-accent">{t("sansRecit.bandeau")}</p>}
        {items.map((item, rang) => {
          switch (item.kind) {
            case "narration":
              return <NarrationRow key={filRowKey(item)} item={item} raconter={rang > dernierGeste ? raconter : null} />;
            case "player_action":
              return <PlayerActionRow key={filRowKey(item)} item={item} sansRecit={sansRecit} montrerScene={!recitAttendu || rang < dernierGeste} />;
            case "roll":
              return <RollRow key={filRowKey(item)} item={item} montrerIssue={montrerIssue} montrerScene={!recitAttendu || rang < dernierGeste} />;
            case "rule_application":
              return <RuleApplicationRow key={filRowKey(item)} item={item} />;
            case "opening":
              return <OuvertureRow key={filRowKey(item)} item={item} raconter={raconter} />;
            case "world_update":
              return <WorldUpdateRow key={filRowKey(item)} item={item} />;
            case "note":
              return <NoteRow key={filRowKey(item)} item={item} />;
            case "turn_summary":
              return (
                <Fragment key={filRowKey(item)}>
                  {tourMuet && raconter && item.aRaconter && <BoutonRaconter eventId={item.aRaconter} raconter={raconter} />}
                  <TurnSummaryRow item={item} annulation={annulation} onAnnule={onAnnule} onVoirChangements={onVoirChangements} />
                </Fragment>
              );
            case "quest_offer":
              return <CarteQuete key={filRowKey(item)} item={item} reponse={reponseQuete} onRepondu={onQueteRepondue} />;
            case "initiative_order":
              return <OrdreInitiativeRow key={filRowKey(item)} item={item} />;
            case "opportunity_offer":
              return <CarteOpportunite key={filRowKey(item)} item={item} campaignId={reponseQuete?.campaignId ?? null} onRepondu={() => onQueteRepondue(null)} />;
            case "event_reaction_offer":
              return <CarteReaction key={filRowKey(item)} item={item} campaignId={reponseQuete?.campaignId ?? null} onRepondu={() => onQueteRepondue(null)} />;
            case "ready_offer":
              return <CartePret key={filRowKey(item)} item={item} campaignId={reponseQuete?.campaignId ?? null} onRepondu={() => onQueteRepondue(null)} />;
            // V4-166 : la note d'un combat ne vit que dans le journal de l'écran de bataille.
            case "combat_note":
            case "other":
              return null;
          }
        })}
      </div>
    </LiensContexte.Provider>
  );
}
