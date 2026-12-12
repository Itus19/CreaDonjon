"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { fractionDepuisPointeur, pasDeClavier } from "@/lib/ui/poignee";

/**
 * V4-158 — la poignée entre deux zones empilées : on la glisse (souris, doigt)
 * ou on la bouge aux flèches. Elle ne tient pas la position : elle la rend à
 * `onChange` (une fraction de la hauteur du conteneur, bornée par `min` et
 * `max`) ; `usePositionPoignee` la retient sur l'appareil. Réutilisée par le
 * téléphone des joueuses (V4-163).
 */
export default function PoigneeVerticale({
  conteneur,
  fraction,
  min,
  max,
  onChange,
  etiquette,
}: {
  /** Le conteneur des deux zones : sa hauteur est la référence du glissé. */
  conteneur: RefObject<HTMLElement | null>;
  fraction: number;
  min: number;
  max: number;
  onChange: (fraction: number) => void;
  etiquette: string;
}) {
  const actif = useRef(false);

  function deplacer(e: PointerEvent<HTMLDivElement>) {
    const zone = conteneur.current?.getBoundingClientRect();
    if (!zone) return;
    onChange(fractionDepuisPointeur({ y: e.clientY, haut: zone.top, hauteur: zone.height }, min, max));
  }

  function auClavier(e: KeyboardEvent<HTMLDivElement>) {
    const suite = pasDeClavier(fraction, e.key, min, max);
    if (suite === null) return;
    e.preventDefault();
    onChange(suite);
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={etiquette}
      aria-valuemin={Math.round(min * 100)}
      aria-valuemax={Math.round(max * 100)}
      aria-valuenow={Math.round(fraction * 100)}
      tabIndex={0}
      onPointerDown={(e) => {
        actif.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (actif.current) deplacer(e);
      }}
      onPointerUp={(e) => {
        actif.current = false;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => {
        actif.current = false;
      }}
      onKeyDown={auClavier}
      className="group flex h-3 shrink-0 [@media(pointer:coarse)]:h-9 cursor-row-resize touch-none items-center justify-center focus-visible:outline-none"
    >
      <span className="h-1 w-12 rounded-full bg-edge-strong transition-colors group-hover:bg-accent group-focus-visible:bg-accent" />
    </div>
  );
}
