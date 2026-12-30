"use client";

import { useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useModalKeyboard } from "./useModalKeyboard";

const sansAbonnement = () => () => {};

/**
 * Remplace `window.confirm` (V1-C4, bug de suppression de bloc) : la boite
 * de dialogue native du navigateur est facile a manquer — pas de couleur,
 * pas de coherence avec le reste de la coquille, et son affichage varie
 * selon le navigateur. Meme patron d'overlay que CommandPalette.tsx
 * (scrim + panneau centre, role="dialog"). z-[1100] : peut s'ouvrir
 * par-dessus un panneau deja modal (ex. EntityHistoryPanel, z-[1000]),
 * donc toujours au-dessus du plus haut z-index connu de la coquille.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  danger,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Des choix à faire avant de confirmer (V3-F3 : mode de la copie, règles), posés sous le message. */
  children?: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Avant tout `return` conditionnel : un hook ne peut pas etre appele
  // derriere une condition. `open` est passe au hook, qui ne fait rien
  // quand la boite est fermee.
  // V4-255 : « C'est ton tour » peut être ouverte dès la première page ; `document` n'existe pas au rendu serveur, et toute la page repartait alors de zéro.
  const dansLeNavigateur = useSyncExternalStore(sansAbonnement, () => true, () => false);
  const visible = open && dansLeNavigateur;
  useModalKeyboard({ open: visible, onClose: onCancel, panelRef });

  if (!visible) return null;

  return createPortal(
    <div
      className="voile-floute fixed inset-0 z-[1100] flex items-center justify-center bg-scrim"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[18px] border border-edge-strong bg-panel-raised p-4 shadow-2xl outline-none backdrop-blur-[var(--blur)]"
      >
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        <p className="mt-1.5 text-sm text-ink-muted">{message}</p>
        {children && <div className="mt-3 flex flex-col gap-2">{children}</div>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              danger
                ? "bg-danger text-accent-ink hover:opacity-90"
                : "bg-accent text-accent-ink hover:bg-accent-hover"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
