"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { COORD_SCALE } from "@/src/core/schemas/blocks/mapGeometry";
import type { MapView } from "@/src/core/worldgen/mapView";
import { cameraAjustee, COULEURS_CARTE, dessinerCarte, preparerCarte, type Camera } from "@/lib/carte/dessinCarte";
import { dessinerCalques, dessinerGroupe, type Calques } from "@/lib/carte/calques";

/**
 * V3.2-142 (ADR 0133) — la carte du monde dessinée, avec zoom et
 * déplacement à la souris (molette, glisser) et au doigt (glisser, pincer).
 *
 * Reçoit une `MapView` déjà filtrée par le serveur : elle ne montre jamais
 * que ce qu'on lui a envoyé. Les tracés se construisent une fois
 * (`preparerCarte`) ; un geste ne fait que redessiner, à la prochaine image.
 */

const ZOOM_MIN = 0.15;
const ZOOM_MAX = 40;
/** Au plus fort grossissement, la molette ouvre le pays de la ville connue la plus proche, jusqu'à cette distance. */
const PAYS_KM = 60;
const BOUTON =
  "flex h-8 w-8 items-center justify-center rounded-md border border-edge bg-panel text-ink shadow-sm transition-colors hover:bg-panel-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";

/**
 * `calques` (V3.2-143) : le groupe, le brouillard, la météo, le jour et la
 * nuit, tirés de la scène déjà chargée. Les changer redessine seulement.
 */
export default function CarteDuMonde({
  view,
  calques,
  etiquette,
  fixe = false,
  onVille,
  pinceau,
  garderLaVue = false,
  className = "",
}: {
  view: MapView;
  calques?: Calques;
  /** Ce que dit l'image, quand compter les villes n'a pas de sens. */
  etiquette?: string;
  /** Un simple aperçu : ni zoom ni déplacement, la page défile par-dessus (V4-245). */
  fixe?: boolean;
  /** V5-12 : ouvrir le pays d'une ville, touchée ou approchée à la molette au-delà du plus fort grossissement. */
  onVille?: (siteId: string, nom: string) => void;
  /** V5-14 : le MJ retouche. Un toucher dit son point (en dixièmes d'unité) et la ville dessous ; `glisse` peint au lieu de déplacer la carte (deux doigts la déplacent encore). */
  pinceau?: { marques: readonly { x: number; y: number }[]; glisse: boolean; onToucher: (p: { x: number; y: number }, ville: { id: string; nom: string } | null) => void };
  /** V5-14 : une carte changée se redessine là où l'on regardait. */
  garderLaVue?: boolean;
  className?: string;
}) {
  const boite = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const camera = useRef<Camera | null>(null);
  const image = useRef<number | null>(null);
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const appuye = useRef<{ x: number; y: number } | null>(null);
  const ouvrirVille = useRef(onVille);
  const garder = useRef(garderLaVue);
  useEffect(() => {
    garder.current = garderLaVue;
    ouvrirVille.current = onVille;
  });
  const carte = useMemo(() => preparerCarte(view), [view]);
  const calquesCourants = useRef(calques);
  const marques = useRef(pinceau?.marques);

  const dessiner = useCallback(() => {
    image.current = null;
    const canvas = toile.current;
    const conteneur = boite.current;
    const cam = camera.current;
    if (!canvas || !conteneur || !cam) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const [w, h, dpr] = [conteneur.clientWidth, conteneur.clientHeight, Math.min(2, window.devicePixelRatio || 1)];
    const c = calquesCourants.current;
    dessinerCarte(ctx, carte, cam, w, h, dpr, c ? () => dessinerCalques(ctx, carte, cam, w, h, dpr, c) : undefined);
    if (c) dessinerGroupe(ctx, carte, cam, w, h, dpr, c);
    if (!marques.current?.length) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COULEURS_CARTE.encre;
    ctx.strokeStyle = COULEURS_CARTE.halo;
    ctx.lineWidth = 2;
    for (const m of marques.current) {
      ctx.beginPath();
      ctx.arc((m.x / COORD_SCALE - cam.x) * cam.scale + w / 2, (m.y / COORD_SCALE - cam.y) * cam.scale + h / 2, 6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }, [carte]);

  const demander = useCallback(() => {
    if (image.current === null) image.current = requestAnimationFrame(dessiner);
  }, [dessiner]);

  const recentrer = useCallback(() => {
    const conteneur = boite.current;
    if (!conteneur) return;
    camera.current = cameraAjustee(carte, conteneur.clientWidth, conteneur.clientHeight);
    demander();
  }, [carte, demander]);

  // La taille du canvas suit celle de sa boîte ; la première fois, la caméra montre tout ce qui est connu.
  useEffect(() => {
    const conteneur = boite.current;
    const canvas = toile.current;
    if (!conteneur || !canvas) return;
    const ajuster = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(conteneur.clientWidth * dpr);
      canvas.height = Math.round(conteneur.clientHeight * dpr);
      if (!camera.current) camera.current = cameraAjustee(carte, conteneur.clientWidth, conteneur.clientHeight);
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
  }, [carte, demander]);

  useEffect(() => {
    // V5-14 : une retouche redessine la carte sans bouger ce que le MJ regardait.
    if (garder.current && camera.current) return demander();
    camera.current = null;
    recentrer();
  }, [recentrer, demander]);

  // Une autre heure, une autre météo, un autre lieu : on redessine, sans rien relire.
  useEffect(() => {
    calquesCourants.current = calques;
    demander();
  }, [calques, demander]);
  useEffect(() => {
    marques.current = pinceau?.marques;
    demander();
  }, [pinceau?.marques, demander]);

  /** Zoome d'un facteur en gardant fixe le point d'écran (sx, sy). */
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

  /** La ville la plus proche d'un point de la boîte, à `portee` pixels au plus. */
  const villeSous = useCallback(
    (sx: number, sy: number, portee: number) => {
      const cam = camera.current;
      const conteneur = boite.current;
      if (!cam || !conteneur) return null;
      const loin = (s: { x: number; y: number }) => Math.hypot((s.x / COORD_SCALE - cam.x) * cam.scale + conteneur.clientWidth / 2 - sx, (s.y / COORD_SCALE - cam.y) * cam.scale + conteneur.clientHeight / 2 - sy);
      const proche = view.sites.reduce<{ s: (typeof view.sites)[number]; d: number } | null>((m, s) => (m === null || loin(s) < m.d ? { s, d: loin(s) } : m), null);
      return proche && proche.d <= portee ? proche.s : null;
    },
    [view]
  );

  // La molette : passive: false pour que la page ne défile pas sous la carte.
  useEffect(() => {
    const canvas = toile.current;
    if (!canvas) return;
    const molette = (e: WheelEvent) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      if (e.deltaY < 0 && ouvrirVille.current && (camera.current?.scale ?? 0) >= ZOOM_MAX) {
        const ville = villeSous(e.clientX - r.left, e.clientY - r.top, (PAYS_KM / view.kmPerUnit) * ZOOM_MAX);
        if (ville) return ouvrirVille.current(ville.id, ville.name);
      }
      zoomer(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    canvas.addEventListener("wheel", molette, { passive: false });
    return () => canvas.removeEventListener("wheel", molette);
  }, [view, zoomer, villeSous]);

  /** Le point de la carte sous le pointeur, donné au pinceau du MJ. */
  const peindre = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cam = camera.current;
    const conteneur = boite.current;
    if (!pinceau || !cam || !conteneur) return;
    const r = e.currentTarget.getBoundingClientRect();
    const [sx, sy] = [e.clientX - r.left, e.clientY - r.top];
    const ville = villeSous(sx, sy, 18);
    pinceau.onToucher(
      { x: Math.round(((sx - conteneur.clientWidth / 2) / cam.scale + cam.x) * COORD_SCALE), y: Math.round(((sy - conteneur.clientHeight / 2) / cam.scale + cam.y) * COORD_SCALE) },
      ville && { id: ville.id, nom: ville.name }
    );
  };

  const appui = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    appuye.current = pointeurs.current.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  };

  const mouvement = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const avant = pointeurs.current.get(e.pointerId);
    const cam = camera.current;
    if (!avant || !cam) return;
    const tous = [...pointeurs.current.entries()];
    if (tous.length === 1 && pinceau?.glisse) {
      pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      peindre(e);
      return;
    }
    if (tous.length === 1) {
      camera.current = { ...cam, x: cam.x - (e.clientX - avant.x) / cam.scale, y: cam.y - (e.clientY - avant.y) / cam.scale };
      pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      demander();
      return;
    }
    // Deux doigts : l'écart entre eux donne le zoom, autour de leur milieu.
    const autre = tous.find(([id]) => id !== e.pointerId)?.[1];
    if (!autre) return;
    const ecartAvant = Math.hypot(avant.x - autre.x, avant.y - autre.y);
    const ecartApres = Math.hypot(e.clientX - autre.x, e.clientY - autre.y);
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ecartAvant < 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    zoomer(ecartApres / ecartAvant, (e.clientX + autre.x) / 2 - r.left, (e.clientY + autre.y) / 2 - r.top);
  };

  const relache = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointeurs.current.delete(e.pointerId);
    const depart = appuye.current;
    appuye.current = null;
    // Un toucher sans glisser, sur une ville : son pays s'ouvre.
    if (depart && pinceau && e.type !== "pointercancel" && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) <= 6) return peindre(e);
    if (!depart || !onVille || pinceau || e.type === "pointercancel" || Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 6) return;
    const r = e.currentTarget.getBoundingClientRect();
    const ville = villeSous(e.clientX - r.left, e.clientY - r.top, 18);
    if (ville) onVille(ville.id, ville.name);
  };

  const zoomCentre = (facteur: number) => {
    const conteneur = boite.current;
    if (conteneur) zoomer(facteur, conteneur.clientWidth / 2, conteneur.clientHeight / 2);
  };

  return (
    <div ref={boite} className={`relative h-full min-h-64 w-full overflow-hidden rounded-lg ${className}`}>
      <canvas
        ref={toile}
        className={`absolute inset-0 h-full w-full ${fixe ? "pointer-events-none" : `touch-none ${pinceau ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}`}
        role="img"
        aria-label={etiquette ?? `Carte du monde : ${view.sites.length} ville${view.sites.length > 1 ? "s" : ""} connue${view.sites.length > 1 ? "s" : ""}`}
        onPointerDown={appui}
        onPointerMove={mouvement}
        onPointerUp={relache}
        onPointerCancel={relache}
      />
      {!fixe && (
        <div className="absolute right-2 top-2 flex flex-col gap-1">
          <button type="button" className={BOUTON} onClick={() => zoomCentre(1.5)} aria-label="Rapprocher">
            +
          </button>
          <button type="button" className={BOUTON} onClick={() => zoomCentre(1 / 1.5)} aria-label="Éloigner">
            −
          </button>
          <button type="button" className={BOUTON} onClick={recentrer} aria-label="Recentrer sur ce qui est connu">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="8" cy="8" r="4.5" />
              <path d="M8 1v3M8 12v3M1 8h3M12 8h3" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
