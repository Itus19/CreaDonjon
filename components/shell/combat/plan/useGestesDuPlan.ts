"use client";

import { useRef } from "react";
import type { JetonPlan, Point } from "@/lib/ui/planCombat";
import { caseDe } from "@/src/core/rules/obstaclesDuCombat";
import type { useVueDuPlan } from "./useVueDuPlan";

/** En dessous de ce déplacement (pixels), un appui est un toucher, pas un glissé. */
const SEUIL_GLISSE = 6;

type Geste =
  | { type: "aucun" }
  | { type: "jeton"; id: string; pointeur: number; decalage: Point; depart: Point; bouge: boolean; pos: Point | null }
  | { type: "pan"; pointeur: number; dernier: Point; depart: Point; bouge: boolean; jetonTouche: string | null }
  | { type: "pincer"; dist: number; milieu: Point }
  | { type: "peindre"; pointeur: number; derniere: string };

const ecart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const entre = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export interface GestesDuPlan {
  vue: Pick<ReturnType<typeof useVueDuPlan>, "pointEcran" | "enMetres" | "glisserVue" | "pincer">;
  jetons: readonly JetonPlan[];
  /** Ce jeton se glisse maintenant (ni lecture seule, ni pose en cours). */
  deplacable: (id: string) => boolean;
  /** En peinture : une case touchée ou traversée. Sinon `null`. */
  peindre: ((c: number, r: number) => void) | null;
  /** Le jeton glissé suit le doigt (mètres) ; rend la case où il se poserait. */
  onGlisser: (id: string, cible: Point) => Point;
  /** Le glissé s'arrête : lâché (`pos`), ou abandonné (`null` : le jeton revient). */
  onLacher: (id: string, pos: Point | null) => void;
  /** Un jeton touché, et où (mètres). */
  onToucherJeton: (id: string, p: Point) => void;
  /** Le fond touché, en mètres. */
  onToucherFond: (p: Point) => void;
  /** Le doigt ou la souris passe sur le plan, en mètres (l'aperçu d'une direction). */
  onSurvoler: ((p: Point) => void) | null;
}

/** V4-208 — les doigts sur le plan : glisser un jeton ou le plan, pincer pour zoomer, peindre des cases, toucher. */
export function useGestesDuPlan({ vue, jetons, deplacable, peindre, onGlisser, onLacher, onToucherJeton, onToucherFond, onSurvoler }: GestesDuPlan) {
  const geste = useRef<Geste>({ type: "aucun" });
  const pointeurs = useRef(new Map<number, Point>());

  function surAppui(e: React.PointerEvent<HTMLDivElement>) {
    const p = vue.pointEcran(e);
    pointeurs.current.set(e.pointerId, p);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (pointeurs.current.size >= 2) {
      // Deux doigts : on pince. Un glissé de jeton en cours est abandonné (le jeton revient).
      if (geste.current.type === "jeton") onLacher(geste.current.id, null);
      const [a, b] = [...pointeurs.current.values()];
      geste.current = { type: "pincer", dist: ecart(a, b), milieu: entre(a, b) };
      return;
    }

    if (peindre) {
      // En peinture, un doigt pose des cases : ni jeton déplacé, ni plan glissé (deux doigts zooment toujours).
      const sous = caseDe(vue.enMetres(p));
      peindre(sous.c, sous.r);
      geste.current = { type: "peindre", pointeur: e.pointerId, derniere: `${sous.c}:${sous.r}` };
      return;
    }

    const cible = e.target instanceof Element ? e.target.closest("[data-jeton]") : null;
    const id = cible?.getAttribute("data-jeton") ?? null;
    const jeton = id ? jetons.find((j) => j.id === id) : undefined;
    if (id && jeton?.pos && deplacable(id)) {
      const sous = vue.enMetres(p);
      geste.current = { type: "jeton", id, pointeur: e.pointerId, decalage: { x: jeton.pos.x - sous.x, y: jeton.pos.y - sous.y }, depart: p, bouge: false, pos: null };
      return;
    }
    geste.current = { type: "pan", pointeur: e.pointerId, dernier: p, depart: p, bouge: false, jetonTouche: id };
  }

  function surMouvement(e: React.PointerEvent<HTMLDivElement>) {
    if (onSurvoler) onSurvoler(vue.enMetres(vue.pointEcran(e)));
    if (!pointeurs.current.has(e.pointerId)) return;
    const p = vue.pointEcran(e);
    pointeurs.current.set(e.pointerId, p);
    const g = geste.current;

    if (g.type === "pincer" && pointeurs.current.size >= 2) {
      const [a, b] = [...pointeurs.current.values()];
      const dist = ecart(a, b);
      const milieu = entre(a, b);
      vue.pincer(milieu, g.dist > 0 ? dist / g.dist : 1, milieu.x - g.milieu.x, milieu.y - g.milieu.y);
      geste.current = { type: "pincer", dist, milieu };
    } else if (g.type === "peindre" && g.pointeur === e.pointerId && peindre) {
      const sous = caseDe(vue.enMetres(p));
      const cle = `${sous.c}:${sous.r}`;
      if (cle !== g.derniere) {
        peindre(sous.c, sous.r);
        geste.current = { ...g, derniere: cle };
      }
    } else if (g.type === "jeton" && g.pointeur === e.pointerId) {
      if (g.bouge || ecart(p, g.depart) > SEUIL_GLISSE) {
        const sous = vue.enMetres(p);
        geste.current = { ...g, bouge: true, pos: onGlisser(g.id, { x: sous.x + g.decalage.x, y: sous.y + g.decalage.y }) };
      }
    } else if (g.type === "pan" && g.pointeur === e.pointerId) {
      const bouge = g.bouge || ecart(p, g.depart) > SEUIL_GLISSE;
      if (bouge) vue.glisserVue(p.x - g.dernier.x, p.y - g.dernier.y);
      geste.current = { ...g, dernier: p, bouge };
    }
  }

  function surLever(e: React.PointerEvent<HTMLDivElement>, annule: boolean) {
    const p = vue.pointEcran(e);
    pointeurs.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const g = geste.current;

    if (g.type === "pincer") {
      // Un doigt reste : le plan continue de suivre ce doigt, sans que ce soit un toucher.
      const [reste] = [...pointeurs.current.entries()];
      geste.current = reste ? { type: "pan", pointeur: reste[0], dernier: reste[1], depart: reste[1], bouge: true, jetonTouche: null } : { type: "aucun" };
      return;
    }
    geste.current = { type: "aucun" };

    if (g.type === "jeton" && g.pointeur === e.pointerId) {
      if (annule) onLacher(g.id, null);
      else if (g.bouge) onLacher(g.id, g.pos);
      else onToucherJeton(g.id, vue.enMetres(p));
    } else if (g.type === "pan" && g.pointeur === e.pointerId && !g.bouge && !annule) {
      if (g.jetonTouche) onToucherJeton(g.jetonTouche, vue.enMetres(p));
      else onToucherFond(vue.enMetres(p));
    }
  }

  return {
    onPointerDown: surAppui,
    onPointerMove: surMouvement,
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => surLever(e, false),
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => surLever(e, true),
  };
}
