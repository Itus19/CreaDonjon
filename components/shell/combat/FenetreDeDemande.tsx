"use client";

import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useModalKeyboard } from "@/components/shared/useModalKeyboard";

const PLUS_TARD = "min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:bg-panel-raised";

/**
 * V4-162 (maquette du 12 décembre 2026) — la fenêtre d'une demande faite à un PJ : une réaction à jouer ou
 * une sauvegarde. Même contenu chez la joueuse et chez le MJ ; seule la coque change.
 * - `modale` (MJ) : fenêtre au centre sur voile, Échap = « Plus tard » ; sur téléphone, elle monte du bas.
 * - `feuille` (joueuse) : feuille du bas sur téléphone, fenêtre centrée dès la largeur tablette, sans voile
 *   (la fiche reste utilisable), même forme que `BandeauSauvegarde`.
 * « Plus tard » ferme sans répondre. Si l'autre côté a répondu le premier, `refus` remplace le contenu par
 * le message, avec un seul bouton. Aucune lecture ici : tout vient de l'appelant (CABLAGE C1).
 */
export default function FenetreDeDemande({
  variante,
  titre,
  note,
  refus,
  termine = false,
  titreMasque = false,
  sansPied = false,
  onPlusTard,
  children,
}: {
  variante: "modale" | "feuille";
  titre: string;
  /** La phrase sous le contenu (« La même fenêtre est ouverte sur le téléphone de … »). */
  note?: string;
  /** Le message de refus « déjà répondu », ou `null`. */
  refus: string | null;
  /** La réponse est partie : le bouton devient « Fermer ». */
  termine?: boolean;
  /** V4-202 : le contenu porte déjà son titre à l'œil ; celui-ci ne reste que pour les lecteurs d'écran. */
  titreMasque?: boolean;
  /** V4-202 : le contenu porte déjà « Plus tard ». Sans effet sur un refus ou une réponse partie : il faut pouvoir fermer. */
  sansPied?: boolean;
  onPlusTard: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("fenetreDemande");
  const panelRef = useRef<HTMLDivElement>(null);
  useModalKeyboard({ open: variante === "modale", onClose: onPlusTard, panelRef });
  const idTitre = `fenetre-demande-${variante}`;
  const corps = (
    <>
      <h2 id={idTitre} className={titreMasque && refus === null ? "sr-only" : "font-chrome text-base font-semibold text-ink"}>
        {titre}
      </h2>
      {refus !== null ? (
        <p role="alert" className="text-sm text-ink">
          {refus}
        </p>
      ) : (
        children
      )}
      {note && refus === null && <p className="text-xs text-ink-muted">{note}</p>}
      {(!sansPied || refus !== null || termine) && (
        <div className="flex justify-end">
          <button type="button" onClick={onPlusTard} className={PLUS_TARD}>
            {refus !== null || termine ? t("fermer") : t("plusTard")}
          </button>
        </div>
      )}
    </>
  );

  if (variante === "feuille") {
    return (
      <div
        role="region"
        aria-labelledby={idTitre}
        className="@container fixed inset-x-3 bottom-[calc(96px+env(safe-area-inset-bottom))] z-[97] flex max-h-[70dvh] flex-col gap-3 overflow-y-auto rounded-[18px] border border-accent bg-panel p-4 shadow-2xl backdrop-blur-[var(--blur)] md:inset-x-auto md:bottom-4 md:left-1/2 md:w-[26rem] md:-translate-x-1/2 print:hidden"
        data-testid="fenetre-demande"
      >
        {corps}
      </div>
    );
  }
  return createPortal(
    <div className="voile-floute fixed inset-0 z-[1100] flex items-end justify-center bg-scrim md:items-center" onClick={onPlusTard} role="dialog" aria-modal="true" aria-labelledby={idTitre} data-testid="fenetre-demande">
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-[18px] border border-edge-strong bg-panel-raised p-4 shadow-2xl outline-none backdrop-blur-[var(--blur)] md:rounded-[18px]"
      >
        {corps}
      </div>
    </div>,
    document.body
  );
}
