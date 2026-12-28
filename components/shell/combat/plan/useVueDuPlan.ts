"use client";

import { useEffect, useRef, useState } from "react";
import { VUE_DEPART, deplacerVue, ecranVersMetres, vueQuiCadre, zoomerAutour, type Cadre, type JetonPlan, type Point, type VuePlan } from "@/lib/ui/planCombat";

/** V4-208 — où l'on regarde : le cadre mesuré, le zoom, la molette, et le passage de l'écran aux mètres. */
export function useVueDuPlan(jetons: readonly JetonPlan[]) {
  const conteneur = useRef<HTMLDivElement | null>(null);
  const cadreRef = useRef<Cadre>({ largeur: 320, hauteur: 320 });
  const cadrageFait = useRef(false);
  const [cadre, setCadre] = useState<Cadre>({ largeur: 320, hauteur: 320 });
  const [vue, setVue] = useState<VuePlan>(VUE_DEPART);

  // Les gestes lisent la vue et les jetons les plus récents sans se réabonner : copies tenues à jour après chaque rendu.
  const vueRef = useRef(vue);
  const jetonsRef = useRef<readonly JetonPlan[]>(jetons);
  useEffect(() => {
    vueRef.current = vue;
    jetonsRef.current = jetons;
  });

  // Le cadre : mesuré, jamais supposé.
  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const mesurer = () => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const mesure = { largeur: r.width, hauteur: r.height };
      cadreRef.current = mesure;
      setCadre(mesure);
      if (!cadrageFait.current) {
        cadrageFait.current = true;
        setVue(
          vueQuiCadre(
            jetonsRef.current.flatMap((j) => (j.pos ? [j.pos] : [])),
            mesure
          )
        );
      }
    };
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  // La molette : zoom autour du curseur (écouteur natif, non passif, pour retenir le défilement de la page).
  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const surMolette = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const facteur = Math.exp(-e.deltaY * 0.0015);
      setVue((v) => zoomerAutour(v, cadreRef.current, { x: e.clientX - r.left, y: e.clientY - r.top }, facteur));
    };
    el.addEventListener("wheel", surMolette, { passive: false });
    return () => el.removeEventListener("wheel", surMolette);
  }, []);

  return {
    conteneur,
    cadre,
    vue,
    pointEcran: (e: { clientX: number; clientY: number }): Point => {
      const r = conteneur.current?.getBoundingClientRect();
      return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
    },
    /** Un point de l'écran, en mètres, avec la vue la plus récente. */
    enMetres: (p: Point): Point => ecranVersMetres(p, vueRef.current, cadreRef.current),
    glisserVue: (dx: number, dy: number) => setVue((v) => deplacerVue(v, dx, dy)),
    /** Deux doigts : zoomer autour de `milieu`, puis suivre son déplacement. */
    pincer: (milieu: Point, facteur: number, dx: number, dy: number) => setVue((v) => deplacerVue(zoomerAutour(v, cadreRef.current, milieu, facteur), dx, dy)),
    zoomer: (facteur: number) => setVue((v) => zoomerAutour(v, cadre, { x: cadre.largeur / 2, y: cadre.hauteur / 2 }, facteur)),
    cadrerSur: (points: readonly Point[]) => setVue(vueQuiCadre(points, cadre)),
  };
}
