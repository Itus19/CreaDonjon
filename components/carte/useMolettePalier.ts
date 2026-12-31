"use client";

import { useEffect, useRef } from "react";

/** Une molette lancée ne traverse pas trois paliers d'un coup. */
const REPOS_MS = 450;

/**
 * V5-12 (specs/generation-du-monde.md §12.7) — la molette change de palier : vers
 * l'avant, elle ouvre ce qui est sous le curseur (l'élément qui porte
 * `data-ouvre`) ; vers l'arrière, elle remonte. Sans rien sous le curseur, la
 * page défile comme d'habitude.
 */
export function useMolettePalier<E extends Element>(p: { onDescendre?: (id: string) => void; onRemonter: () => void }) {
  const boite = useRef<E>(null);
  const gestes = useRef(p);
  useEffect(() => {
    gestes.current = p;
  });
  useEffect(() => {
    const el = boite.current;
    if (!el) return;
    // Au montage, l'élan de la molette qui vient d'ouvrir ce palier est encore là.
    let dernier = performance.now();
    const molette = (e: Event) => {
      const { deltaY, target } = e as WheelEvent;
      const id = deltaY < 0 && target instanceof Element ? target.closest("[data-ouvre]")?.getAttribute("data-ouvre") : null;
      if (deltaY === 0 || (deltaY < 0 && !id)) return;
      e.preventDefault();
      if (performance.now() - dernier < REPOS_MS) return;
      dernier = performance.now();
      if (id) gestes.current.onDescendre?.(id);
      else gestes.current.onRemonter();
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => el.removeEventListener("wheel", molette);
  }, []);
  return boite;
}
