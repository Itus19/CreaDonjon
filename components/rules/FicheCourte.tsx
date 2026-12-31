"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/shared/Lien";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { RuleEntryDetail } from "@/src/server/services/rules";
import FeuilleDuBas from "@/components/shared/FeuilleDuBas";
import { useModalKeyboard } from "@/components/shared/useModalKeyboard";
import { useDesktop } from "@/components/shell/DesktopContext";
import { useMatchMedia, WINDOWS_MOBILE_QUERY } from "@/components/shell/useMatchMedia";
import { windowHref } from "@/components/shell/windowRefs";
import { chargerFicheCourte } from "@/lib/ui/ficheCourteApi";
import { SEUIL_APPUI_LONG_MS, deplacementAnnuleAppui, lignesMonteeEnNiveau, paragraphesFiche, pastillesFiche } from "@/lib/ui/ficheCourte";

/**
 * V4-164 — la fiche courte d'une règle : lire un sort ou une action avant de
 * le jouer, sans quitter l'écran.
 *
 * - `cle` : la fiche de règle du ruleset de la table, lue UNE fois à
 *   l'ouverture par la route de fenêtre existante (jamais en avance) ;
 * - `texte` : pour une action de base sans fiche de règle propre (Esquiver…),
 *   la phrase déjà écrite dans `messages/` ; rien n'est lu, rien n'est inventé.
 */
export type ReglePourFiche = { worldSlug: string; nom: string } & ({ cle: string; texte?: never } | { texte: string; cle?: never });

/**
 * L'appui long du téléphone (500 ms) : ouvre la fiche, et le clic qui suit le
 * relâchement est avalé. Un appui court garde son effet normal ; un doigt qui
 * glisse (défilement) n'ouvre rien. Souris et stylet : seul le « i » sert.
 */
export function useAppuiLong(actif: boolean, onLong: () => void) {
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);
  const depart = useRef<{ x: number; y: number } | null>(null);
  const declenche = useRef(false);

  const annuler = useCallback(() => {
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = null;
    depart.current = null;
  }, []);
  useEffect(() => annuler, [annuler]);

  return {
    onPointerDown: (e: PointerEvent) => {
      if (!actif || e.pointerType !== "touch") return;
      declenche.current = false;
      depart.current = { x: e.clientX, y: e.clientY };
      minuteur.current = setTimeout(() => {
        minuteur.current = null;
        declenche.current = true;
        onLong();
      }, SEUIL_APPUI_LONG_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      const d = depart.current;
      if (d && deplacementAnnuleAppui(e.clientX - d.x, e.clientY - d.y)) annuler();
    },
    onPointerUp: annuler,
    onPointerCancel: annuler,
    onClickCapture: (e: MouseEvent) => {
      if (!declenche.current) return;
      declenche.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    // Le menu contextuel du navigateur (appui long) ne doit pas couvrir la fiche.
    onContextMenu: (e: MouseEvent) => {
      if (actif && (depart.current !== null || declenche.current)) e.preventDefault();
    },
  };
}

/** Le petit « i » : un vrai bouton, zone de 44 px, posé en haut à droite de son conteneur relatif. */
export function BoutonInfo({ nom, onOuvrir }: { nom: string; onOuvrir: () => void }) {
  const t = useTranslations("ficheCourte");
  return (
    <button
      type="button"
      onClick={onOuvrir}
      aria-haspopup="dialog"
      aria-label={t("info", { nom })}
      title={t("info", { nom })}
      className="group absolute right-0 top-0 flex h-11 w-11 items-start justify-end pr-2 pt-1 text-ink-muted"
    >
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded-full border border-edge bg-panel text-xs font-semibold italic leading-none transition-colors group-hover:border-accent group-hover:text-accent"
      >
        {t("glyphe")}
      </span>
    </button>
  );
}

function Pastilles({ entry }: { entry: Pick<RuleEntryDetail, "blocks"> }) {
  const t = useTranslations("ficheCourte.pastille");
  const pastilles = pastillesFiche(entry.blocks);
  if (pastilles.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {pastilles.map((p) => (
        <li
          key={p.cle}
          title={t(p.cle)}
          className={`rounded-full border px-2 py-0.5 text-xs ${p.cle === "concentration" ? "border-accent/50 bg-accent/10 text-accent" : "border-edge text-ink-muted"}`}
        >
          {p.valeur ?? t(p.cle)}
        </li>
      ))}
    </ul>
  );
}

function Montee({ entry }: { entry: Pick<RuleEntryDetail, "blocks"> }) {
  const t = useTranslations("ficheCourte");
  const montee = lignesMonteeEnNiveau(entry.blocks);
  if (!montee) return null;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-xs font-bold uppercase tracking-wide text-accent">{t("titreMontee")}</h3>
      <ul className="flex flex-col gap-0.5 text-xs text-ink-muted">
        {montee.lignes.map((l) => (
          <li key={l.niveau}>
            {t(`montee.${montee.axe}`, { n: l.niveau })}
            {" : "}
            <span className="mech text-ink">{l.valeur}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Le texte, les pastilles et la montée : lus à l'ouverture seulement (ce composant n'existe que fiche ouverte). */
function Corps({ regle }: { regle: ReglePourFiche }) {
  const t = useTranslations("ficheCourte");
  const cle = regle.cle;
  const [lue, setLue] = useState<RuleEntryDetail | null>(null);
  const [introuvable, setIntrouvable] = useState(false);

  useEffect(() => {
    if (cle === undefined) return;
    let annule = false;
    chargerFicheCourte(regle.worldSlug, cle)
      .then((entry) => {
        if (!annule) setLue(entry);
      })
      .catch((erreur: unknown) => {
        console.error("Fiche courte non chargée", erreur);
        if (!annule) setIntrouvable(true);
      });
    return () => {
      annule = true;
    };
  }, [regle.worldSlug, cle]);

  if (cle === undefined) return <p className="text-sm leading-relaxed text-ink-muted">{regle.texte}</p>;
  if (introuvable) return <p className="text-sm text-danger">{t("introuvable")}</p>;
  if (!lue) return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
  const paragraphes = paragraphesFiche(lue.blocks);
  return (
    <div className="flex flex-col gap-3">
      <Pastilles entry={lue} />
      {paragraphes.length > 0 ? (
        <div className="flex flex-col gap-2 text-sm leading-relaxed text-ink-muted">
          {paragraphes.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-muted">{t("sansTexte")}</p>
      )}
      <Montee entry={lue} />
    </div>
  );
}

const BOUTON = "rounded-full border border-edge px-4 py-2 text-center text-sm font-medium text-ink transition-colors hover:bg-panel disabled:opacity-50";
const BOUTON_PRINCIPAL = "flex-1 rounded-full border border-accent bg-accent/10 px-4 py-2 text-center text-sm font-medium text-ink transition-colors hover:bg-accent/20 disabled:opacity-50";

function Gestes({ regle, onLancer, lancerDesactive, onFermer }: { regle: ReglePourFiche; onLancer?: () => void; lancerDesactive?: boolean; onFermer: () => void }) {
  const t = useTranslations("ficheCourte");
  const pathname = usePathname();
  const bureau = useDesktop();
  const cle = regle.cle;
  // Côté joueur, la page de la règle est la sienne (comme `NomDeRegle`).
  const hrefWiki =
    cle === undefined
      ? null
      : pathname.startsWith(`/m/${regle.worldSlug}/joueur`)
        ? `/m/${regle.worldSlug}/joueur/regles/${encodeURIComponent(cle)}`
        : windowHref(regle.worldSlug, { kind: "rule", key: cle });
  return (
    <div className="flex flex-wrap gap-2">
      {onLancer && (
        <button
          type="button"
          disabled={lancerDesactive}
          onClick={() => {
            onFermer();
            onLancer();
          }}
          className={BOUTON_PRINCIPAL}
        >
          {t("lancer")}
        </button>
      )}
      {hrefWiki && (
        <Link href={hrefWiki} className={`${BOUTON} no-underline`}>
          {t("ficheDuWiki")}
        </Link>
      )}
      {bureau && cle !== undefined && (
        <button
          type="button"
          onClick={() => {
            onFermer();
            bureau.openRef({ kind: "rule", key: cle });
          }}
          className={BOUTON}
        >
          {t("fenetreFlottante")}
        </button>
      )}
    </div>
  );
}

/** Fenêtre centrée pour l'écran large (le MJ) ; Échap, le voile et « Fermer » la ferment. */
function FenetreCentree({ regle, onFermer, children }: { regle: ReglePourFiche; onFermer: () => void; children: React.ReactNode }) {
  const t = useTranslations("ficheCourte");
  const panneau = useRef<HTMLDivElement>(null);
  useModalKeyboard({ open: true, onClose: onFermer, panelRef: panneau });
  return createPortal(
    <div className="voile-floute fixed inset-0 z-[1100] flex items-center justify-center bg-scrim p-4" onClick={onFermer}>
      <div
        ref={panneau}
        role="dialog"
        aria-modal="true"
        aria-label={regle.nom}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-2xl border border-edge bg-panel-raised p-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">{regle.nom}</h2>
          <button type="button" onClick={onFermer} className="rounded-full px-2 py-0.5 text-xs text-ink-muted hover:text-ink">
            {t("fermer")}
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

/**
 * La fiche courte elle-même, à rendre CONDITIONNELLEMENT (`{ouverte && …}`) :
 * feuille du bas sous 768 px, fenêtre au-dessus. « Lancer » joue le même geste
 * que le bouton d'où elle vient (`onLancer`).
 */
export default function FicheCourte({
  regle,
  onLancer,
  lancerDesactive,
  onFermer,
}: {
  regle: ReglePourFiche;
  onLancer?: () => void;
  lancerDesactive?: boolean;
  onFermer: () => void;
}) {
  const telephone = useMatchMedia(WINDOWS_MOBILE_QUERY);
  const contenu = (
    <>
      <Corps regle={regle} />
      <Gestes regle={regle} {...(onLancer ? { onLancer } : {})} {...(lancerDesactive !== undefined ? { lancerDesactive } : {})} onFermer={onFermer} />
    </>
  );
  if (telephone) {
    return (
      <FeuilleDuBas titre={regle.nom} titreVisible onFermer={onFermer}>
        <div className="flex flex-col gap-3">{contenu}</div>
      </FeuilleDuBas>
    );
  }
  return (
    <FenetreCentree regle={regle} onFermer={onFermer}>
      {contenu}
    </FenetreCentree>
  );
}
