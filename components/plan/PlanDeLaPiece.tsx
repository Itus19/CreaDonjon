"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { cameraDuPlan, dessinerPlan, ecranVersPlan, type CameraPlan, type SouvenirPlan, type VueDuPlanRecue } from "@/lib/plan/dessinPlan";
import BarreDeVue from "@/components/shell/combat/plan/BarreDeVue";
import type { EffetsMeteo } from "@/lib/carte/calques";

/**
 * V3.2-140 (ADR 0133) — le plan de la pièce dessiné en canvas 2D.
 *
 * Reçoit une vue déjà filtrée par le serveur et le souvenir de la pièce : il
 * ne montre que ce qu'on lui a envoyé. Toucher le plan, ou une flèche du
 * clavier, PROPOSE un déplacement (`onDeplacer`) ; la place vient de la
 * réponse du moteur, jamais du composant. Glisser déplace la vue, pincer ou
 * la molette zoome ; la barre au-dessus est celle du plan de combat (V4-210).
 *
 * L'animation (le personnage qui glisse vers sa place, la pluie dehors) ne
 * tourne que quand il y a quelque chose à animer, et s'arrête avec « réduire
 * les animations ». Le reste ne se redessine qu'à un geste ou une vue neuve.
 */

const ZOOM_MIN = 4;
const ZOOM_MAX = 120;
/** En dessous de ce déplacement (pixels), un appui est un toucher, pas un glissé. */
const SEUIL_GLISSE = 6;
const GLISSE_MS = 260;
/** Une flèche du clavier : une case de 1,5 m. */
const PAS = 1.5;

export interface PlanDeLaPieceProps {
  vue: VueDuPlanRecue;
  souvenir: SouvenirPlan;
  /** Dehors : la météo de la scène (V3.2-143), déjà chargée avec la page. */
  meteo?: EffetsMeteo | null;
  /** Propose un point en mètres ; sans cette fonction, le plan se regarde seulement. */
  onDeplacer?: (point: { x: number; y: number }) => void;
  /** V5-12 : la molette arrière, une fois tout le plan en vue, remonte au palier du dessus. */
  onRemonter?: () => void;
  occupe?: boolean;
  className?: string;
}

const REDUIRE = "(prefers-reduced-motion: reduce)";
function suivreReduire(rappel: () => void): () => void {
  const mq = window.matchMedia(REDUIRE);
  mq.addEventListener("change", rappel);
  return () => mq.removeEventListener("change", rappel);
}
const reduireMaintenant = () => window.matchMedia(REDUIRE).matches;
const reduireCoteServeur = () => false;

export default function PlanDeLaPiece({ vue, souvenir, meteo = null, onDeplacer, onRemonter, occupe = false, className = "" }: PlanDeLaPieceProps) {
  const t = useTranslations("solo.plan");
  const boite = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const camera = useRef<CameraPlan | null>(null);
  const image = useRef<number | null>(null);
  const pointeurs = useRef(new Map<number, { x: number; y: number; depart: { x: number; y: number } }>());
  const glisse = useRef<{ de: { x: number; y: number }; vers: { x: number; y: number }; debut: number } | null>(null);
  const courant = useRef({ vue, souvenir, meteo });
  const remonter = useRef(onRemonter);
  useEffect(() => {
    remonter.current = onRemonter;
  });
  const reduit = useSyncExternalStore(suivreReduire, reduireMaintenant, reduireCoteServeur);
  /** La fonction de dessin du moment, pour que l'image suivante la rappelle sans s'appeler elle-même. */
  const dessinCourant = useRef<(maintenant: number) => void>(() => {});

  const pc = vue.people.find((p) => p.kind === "pc") ?? null;
  const pjAffiche = useRef<{ x: number; y: number } | null>(pc ? { x: pc.x, y: pc.y } : null);

  const dessiner = useCallback(
    (maintenant: number) => {
      image.current = null;
      const canvas = toile.current;
      const conteneur = boite.current;
      const cam = camera.current;
      if (!canvas || !conteneur || !cam) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const { vue: v, souvenir: s, meteo: m } = courant.current;
      let encore = false;
      const g = glisse.current;
      if (g) {
        const k = Math.min(1, (maintenant - g.debut) / GLISSE_MS);
        const doux = 1 - (1 - k) * (1 - k);
        pjAffiche.current = { x: g.de.x + (g.vers.x - g.de.x) * doux, y: g.de.y + (g.vers.y - g.de.y) * doux };
        if (k < 1) encore = true;
        else glisse.current = null;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      dessinerPlan(ctx, {
        vue: v,
        souvenir: s,
        camera: cam,
        w: conteneur.clientWidth,
        h: conteneur.clientHeight,
        dpr,
        pj: pjAffiche.current,
        meteo: m,
        temps: reduit ? 0 : maintenant / 1000,
      });
      const anime = !reduit && Boolean(m && v.exposure === "outdoor" && (m.pluie > 0 || m.neige > 0));
      if (encore || anime) image.current = requestAnimationFrame((t) => dessinCourant.current(t));
    },
    [reduit]
  );
  useEffect(() => {
    dessinCourant.current = dessiner;
  }, [dessiner]);

  const demander = useCallback(() => {
    if (image.current === null) image.current = requestAnimationFrame((t) => dessinCourant.current(t));
  }, []);

  // Une vue neuve : le personnage glisse de sa place affichée à la nouvelle (sauf « réduire les animations »).
  useEffect(() => {
    courant.current = { vue, souvenir, meteo };
    const nouveau = vue.people.find((p) => p.kind === "pc");
    const avant = pjAffiche.current;
    if (nouveau && avant && !reduit && (avant.x !== nouveau.x || avant.y !== nouveau.y)) {
      glisse.current = { de: avant, vers: { x: nouveau.x, y: nouveau.y }, debut: performance.now() };
    } else {
      glisse.current = null;
      pjAffiche.current = nouveau ? { x: nouveau.x, y: nouveau.y } : null;
    }
    demander();
  }, [vue, souvenir, meteo, reduit, demander]);

  // La taille du canvas suit celle de sa boîte ; la caméra cadre la pièce à la première vue et à chaque autre pièce.
  const cleCadre = `${vue.cle}|${vue.width}x${vue.depth}`;
  useEffect(() => {
    camera.current = null;
  }, [cleCadre]);
  useEffect(() => {
    const conteneur = boite.current;
    const canvas = toile.current;
    if (!conteneur || !canvas) return;
    const ajuster = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(conteneur.clientWidth * dpr);
      canvas.height = Math.round(conteneur.clientHeight * dpr);
      if (!camera.current) camera.current = cameraDuPlan(courant.current.vue, conteneur.clientWidth, conteneur.clientHeight);
      demander();
    };
    ajuster();
    const obs = new ResizeObserver(ajuster);
    obs.observe(conteneur);
    return () => {
      obs.disconnect();
      if (image.current !== null) cancelAnimationFrame(image.current);
      image.current = null;
    };
  }, [cleCadre, demander]);

  const recentrer = useCallback(() => {
    const conteneur = boite.current;
    if (!conteneur) return;
    camera.current = cameraDuPlan(courant.current.vue, conteneur.clientWidth, conteneur.clientHeight);
    demander();
  }, [demander]);

  const zoomer = useCallback(
    (facteur: number, sx: number, sy: number) => {
      const cam = camera.current;
      const conteneur = boite.current;
      if (!cam || !conteneur) return;
      const scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cam.scale * facteur));
      const dx = sx - conteneur.clientWidth / 2;
      const dy = sy - conteneur.clientHeight / 2;
      camera.current = { x: cam.x + dx / cam.scale - dx / scale, y: cam.y + dy / cam.scale - dy / scale, scale };
      demander();
    },
    [demander]
  );

  useEffect(() => {
    const canvas = toile.current;
    if (!canvas) return;
    const montage = performance.now();
    const molette = (e: WheelEvent) => {
      e.preventDefault();
      // V5-12 : plus loin que tout le plan, c'est le palier du dessus. Au montage, l'élan de la molette est encore là.
      const { vue: v } = courant.current;
      const toutEnVue = Math.min(canvas.clientWidth / v.width, canvas.clientHeight / v.depth);
      if (e.deltaY > 0 && remonter.current && (camera.current?.scale ?? Infinity) <= Math.max(ZOOM_MIN, 0.7 * toutEnVue)) {
        if (performance.now() - montage > 450) remonter.current();
        return;
      }
      const r = canvas.getBoundingClientRect();
      zoomer(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    canvas.addEventListener("wheel", molette, { passive: false });
    return () => canvas.removeEventListener("wheel", molette);
  }, [zoomer]);

  const proposer = (point: { x: number; y: number }) => {
    if (!onDeplacer || occupe) return;
    if (point.x < 0 || point.y < 0 || point.x > vue.width || point.y > vue.depth) return;
    onDeplacer(point);
  };

  const appui = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY, depart: { x: e.clientX, y: e.clientY } });
  };

  const mouvement = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const avant = pointeurs.current.get(e.pointerId);
    const cam = camera.current;
    if (!avant || !cam) return;
    const tous = [...pointeurs.current.entries()];
    if (tous.length === 1) {
      camera.current = { ...cam, x: cam.x - (e.clientX - avant.x) / cam.scale, y: cam.y - (e.clientY - avant.y) / cam.scale };
      pointeurs.current.set(e.pointerId, { ...avant, x: e.clientX, y: e.clientY });
      demander();
      return;
    }
    const autre = tous.find(([id]) => id !== e.pointerId)?.[1];
    if (!autre) return;
    const ecartAvant = Math.hypot(avant.x - autre.x, avant.y - autre.y);
    const ecartApres = Math.hypot(e.clientX - autre.x, e.clientY - autre.y);
    // Un pincement n'est jamais un toucher : le départ est oublié.
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY, depart: { x: Infinity, y: Infinity } });
    if (ecartAvant < 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    zoomer(ecartApres / ecartAvant, (e.clientX + autre.x) / 2 - r.left, (e.clientY + autre.y) / 2 - r.top);
  };

  const relache = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = pointeurs.current.get(e.pointerId);
    pointeurs.current.delete(e.pointerId);
    const cam = camera.current;
    const conteneur = boite.current;
    if (!p || !cam || !conteneur || e.type === "pointercancel" || pointeurs.current.size > 0) return;
    if (Math.hypot(e.clientX - p.depart.x, e.clientY - p.depart.y) > SEUIL_GLISSE) return;
    const r = e.currentTarget.getBoundingClientRect();
    proposer(ecranVersPlan(cam, conteneur.clientWidth, conteneur.clientHeight, e.clientX - r.left, e.clientY - r.top));
  };

  const clavier = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const d = dir[e.key];
    if (!d || !pc) return;
    e.preventDefault();
    proposer({ x: Math.min(vue.width, Math.max(0, pc.x + d[0] * PAS)), y: Math.min(vue.depth, Math.max(0, pc.y + d[1] * PAS)) });
  };

  const zoomCentre = (facteur: number) => {
    const conteneur = boite.current;
    if (conteneur) zoomer(facteur, conteneur.clientWidth / 2, conteneur.clientHeight / 2);
  };

  const autres = vue.people.filter((p) => p.kind !== "pc");
  const sol = vue.ground ?? [];
  const description = `${autres.length === 0 ? t("descriptionSeul") : t("description", { noms: autres.map((p) => p.name).join(", ") })}${sol.length > 0 ? ` ${t("descriptionAuSol", { objets: sol.map((o) => o.label).join(", ") })}` : ""}`;

  return (
    <div className={`flex h-full min-h-64 w-full flex-col gap-2 ${className}`}>
      {/* V4-210 : la barre du plan de combat, en lecture (rien à poser ici). */}
      <BarreDeVue onZoom={zoomCentre} onRecentrer={recentrer} />
      <div ref={boite} className="relative min-h-0 w-full flex-1 overflow-hidden rounded-lg">
        <canvas
          ref={toile}
          tabIndex={0}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          role="img"
          aria-label={`${t("titre")}. ${description}${onDeplacer ? ` ${t("aideClavier")}` : ""}`}
          aria-busy={occupe}
          onPointerDown={appui}
          onPointerMove={mouvement}
          onPointerUp={relache}
          onPointerCancel={relache}
          onKeyDown={clavier}
        />
      </div>
    </div>
  );
}
