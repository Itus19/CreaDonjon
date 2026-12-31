"use client";

import { useRef, useState } from "react";
import type { Point } from "@/lib/carte/outilCarte";

/** V5-14 — ce qu'un pinceau du MJ demande à une carte en SVG. */
export interface PinceauSurLaCarte {
  /** Ce que dit la carte à qui la touche au clavier. */
  consigne: string;
  marques: readonly Point[];
  /** Les marques se suivent : un mur. */
  relie?: boolean;
  /** Peindre en glissant. */
  glisse: boolean;
  onToucher: (p: Point) => void;
}

/**
 * V5-14 — par-dessus une carte en SVG, la surface qui reçoit le pinceau du MJ :
 * au toucher, en glissant, ou au clavier (les flèches déplacent un viseur,
 * Entrée pose). Elle couvre toute la carte : rien d'autre ne s'ouvre dessous.
 */
export default function CalqueDuPinceau({ x, y, w, h, pas, rayon, pinceau }: { x: number; y: number; w: number; h: number; pas: number; rayon: number; pinceau: PinceauSurLaCarte }) {
  const appuye = useRef(false);
  const [viseur, setViseur] = useState<Point | null>(null);
  const ou = (e: React.PointerEvent<SVGRectElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: x + ((e.clientX - r.left) / r.width) * w, y: y + ((e.clientY - r.top) / r.height) * h };
  };
  const auClavier = (e: React.KeyboardEvent) => {
    const la = viseur ?? { x: x + w / 2, y: y + h / 2 };
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
    if (e.key === "Enter" || e.key === " ") pinceau.onToucher(la);
    else if (dx === 0 && dy === 0) return;
    else setViseur({ x: Math.min(x + w - pas / 2, Math.max(x + pas / 2, la.x + dx! * pas)), y: Math.min(y + h - pas / 2, Math.max(y + pas / 2, la.y + dy! * pas)) });
    e.preventDefault();
  };
  return (
    <g>
      {pinceau.relie && pinceau.marques.length > 1 && <polyline points={pinceau.marques.map((m) => `${m.x},${m.y}`).join(" ")} className="fill-none stroke-accent" strokeWidth={rayon} strokeLinejoin="round" strokeLinecap="round" />}
      {pinceau.marques.map((m, k) => (
        <circle key={k} cx={m.x} cy={m.y} r={rayon} className="fill-accent/50 stroke-accent" strokeWidth={rayon / 3} />
      ))}
      {viseur && <path d={`M${viseur.x - rayon * 2} ${viseur.y}h${rayon * 4}M${viseur.x} ${viseur.y - rayon * 2}v${rayon * 4}`} className="stroke-accent" strokeWidth={rayon / 2} />}
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="transparent"
        role="application"
        tabIndex={0}
        aria-label={pinceau.consigne}
        className={`cursor-crosshair outline-none ${pinceau.glisse ? "touch-none" : ""}`}
        // Un contour en SVG prend l'échelle de la carte : au clavier, c'est le viseur qui dit qu'on y est.
        onFocus={(e) => viseur === null && e.currentTarget.matches(":focus-visible") && !appuye.current && setViseur({ x: x + (Math.floor(w / pas / 2) + 0.5) * pas, y: y + (Math.floor(h / pas / 2) + 0.5) * pas })}
        onBlur={() => setViseur(null)}
        onKeyDown={auClavier}
        onPointerDown={(e) => {
          appuye.current = true;
          setViseur(null);
          if (pinceau.glisse) {
            e.currentTarget.setPointerCapture(e.pointerId);
            pinceau.onToucher(ou(e));
          }
        }}
        onPointerMove={(e) => {
          if (appuye.current && pinceau.glisse) pinceau.onToucher(ou(e));
        }}
        onPointerUp={(e) => {
          if (appuye.current && !pinceau.glisse) pinceau.onToucher(ou(e));
          appuye.current = false;
        }}
        onPointerCancel={() => (appuye.current = false)}
      />
    </g>
  );
}
