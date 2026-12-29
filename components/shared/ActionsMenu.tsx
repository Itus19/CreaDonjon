"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { fermerAuRedimensionnement, placeDuMenu } from "@/lib/ui/placeDuMenu";

export interface ActionsMenuItem {
  label: string;
  onSelect: () => void;
  danger?: boolean;
}

/**
 * Menu compact « ⋮ » (actions type Dupliquer/Supprimer regroupees, plutot
 * qu'un bouton de suppression expose en permanence). Meme mecanique de
 * positionnement/portail/fermeture que `Dropdown.tsx`, mais semantique de
 * menu d'actions (pas de valeur courante a afficher).
 */
export default function ActionsMenu({
  items,
  label = "⋮",
  triggerClassName = "rounded-md px-1.5 py-1 text-ink-muted transition-colors hover:bg-panel-raised hover:text-ink",
  "aria-label": ariaLabel,
}: {
  items: ActionsMenuItem[];
  /** Contenu du declencheur — par defaut le "⋮" compact ; un libelle explicite ("Exporter") pour les usages ou l'action doit rester decouvrable. */
  label?: string;
  triggerClassName?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<CSSProperties | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(e: MouseEvent) {
      if (triggerRef.current?.contains(e.target as Node)) return;
      if (panelRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        // Le focus revient au déclencheur : le menu est en portail, ses entrées disparaissent à la fermeture.
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    const nePlusEcouter = fermerAuRedimensionnement(() => setOpen(false));
    return () => {
      nePlusEcouter();
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggle() {
    if (!open && triggerRef.current) {
      const hauteur = items.length * 32 + 8;
      setRect(placeDuMenu(triggerRef.current.getBoundingClientRect(), { largeur: window.innerWidth, hauteur: window.innerHeight }, { hauteur, largeur: 160, aligne: "fin" }));
    }
    setOpen((v) => !v);
  }

  function select(item: ActionsMenuItem) {
    setOpen(false);
    item.onSelect();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        className={triggerClassName}
      >
        {label}
      </button>
      {open &&
        rect &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            className="fixed z-[1000] overflow-y-auto overflow-x-hidden rounded-[14px] border border-edge-strong bg-panel-raised shadow-2xl backdrop-blur-[var(--blur)]"
            style={rect}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => select(item)}
                className={`block w-full whitespace-nowrap px-3 py-1.5 text-left text-xs transition-colors hover:bg-panel ${
                  item.danger ? "text-danger" : "text-ink"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
