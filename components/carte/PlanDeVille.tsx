"use client";

import CalqueDuPinceau, { type PinceauSurLaCarte } from "@/components/carte/CalqueDuPinceau";
import { useMolettePalier } from "@/components/carte/useMolettePalier";
import type { VueDeVille } from "@/src/core/worldgen/ville/vueDeVille";
import type { PlanPoint } from "@/src/core/worldgen/ville/planDeVille";

/**
 * V3.2-132 — le plan de la ville, dessiné en SVG selon l'ADR 0133.
 * V3.2-163 : le tronçon (ou la place) où se tient le personnage est à l'accent.
 * V5-12 : le lieu où l'on est et la rue où l'on se tient s'ouvrent (au toucher, à la
 * molette), comme chaque lieu connu ; la molette arrière remonte à la contrée.
 * Composant pur : il reçoit une `VueDeVille` déjà filtrée par le serveur
 * (brouillard de guerre, ADR 0117) et ne dessine que ce qu'on lui envoie.
 * Coordonnées en mètres, centrées sur la ville ; couleurs = jetons de la charte.
 */

export interface LibellesPlanDeVille {
  readonly titre: string;
  readonly ici: string;
  readonly echelle: string;
  readonly aucunLieu: string;
  readonly legende: string;
}

const pts = (l: readonly PlanPoint[]) => l.map((p) => `${p.x},${p.y}`).join(" ");
const centre = (l: readonly PlanPoint[]): PlanPoint => ({
  x: l.reduce((s, p) => s + p.x, 0) / l.length,
  y: l.reduce((s, p) => s + p.y, 0) / l.length,
});

export default function PlanDeVille({ nom, view, libelles, onOuvrir, onIci, onRemonter, pinceau }: { nom: string; view: VueDeVille; libelles: LibellesPlanDeVille; onOuvrir: (placeId: string, nom: string) => void; onIci: () => void; onRemonter: () => void; /** V5-14 : le MJ retouche, en mètres depuis le centre. */ pinceau?: PinceauSurLaCarte }) {
  const demi = view.radius * 1.15;
  const u = view.radius / 100; // unité de dessin : l'épaisseur des traits suit la taille de la ville
  const police = Math.max(u * 3.2, 4);

  const ouvrir = (id: string) => {
    const b = view.buildings.find((x) => x.placeId === id);
    if (id === "ici" || b?.here) onIci();
    else if (b) onOuvrir(id, b.name);
  };
  const boite = useMolettePalier<SVGSVGElement>({ onDescendre: ouvrir, onRemonter: pinceau ? () => {} : onRemonter });
  const touche = (id: string, libelle: string) => ({
    "data-ouvre": id,
    role: "button",
    tabIndex: 0,
    "aria-label": libelle,
    onClick: () => ouvrir(id),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      ouvrir(id);
    },
  });
  const OUVRABLE = "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";

  const porte = (p: PlanPoint, i: number) => <rect key={`g${i}`} x={p.x - u * 2.2} y={p.y - u * 2.2} width={u * 4.4} height={u * 4.4} className="fill-panel stroke-ink-soft" strokeWidth={u * 0.8} />;
  const enceinte = (w: NonNullable<VueDeVille["wall"]>, cle: string) => (
    <g key={cle}>
      <polygon points={pts(w.shape)} className="fill-none stroke-ink-soft" strokeWidth={u * 1.6} strokeLinejoin="round" />
      {w.towers.map((p, i) => (
        <circle key={`t${i}`} cx={p.x} cy={p.y} r={u * 2.2} className="fill-ink-soft" />
      ))}
      {w.gates.map((p, i) => porte(p, i))}
    </g>
  );

  // Barre d'échelle de 100 m, en bas à gauche.
  const x0 = -demi + demi * 0.08;
  const y0 = demi - demi * 0.08;

  return (
    <figure className="flex flex-col gap-2">
      <svg ref={boite} viewBox={`${-demi} ${-demi} ${demi * 2} ${demi * 2}`} width="100%" role="group" aria-label={libelles.titre} className="rounded-lg border border-edge bg-panel-sunken">
        {view.water.map((w, i) => (
          <polygon key={`e${i}`} points={pts(w)} className="fill-ink-muted/25 stroke-ink-muted/40" strokeWidth={u * 0.6} />
        ))}
        {view.plaza && (
          <polygon
            points={pts(view.plaza)}
            data-here={view.plazaHere ? "true" : undefined}
            {...(view.plazaHere ? touche("ici", libelles.ici) : {})}
            className={view.plazaHere ? `fill-accent/30 stroke-accent ${OUVRABLE}` : "fill-panel-raised stroke-edge"}
            strokeWidth={view.plazaHere ? u * 1.2 : u * 0.6}
          />
        )}
        {/* V3.2-163 : le tronçon où se tient le personnage, à l'accent, par-dessus les autres. */}
        {[...view.streets].sort((a, b) => Number(a.here) - Number(b.here)).map((s) => (
          <polyline
            key={s.id}
            points={pts(s.line)}
            data-here={s.here ? "true" : undefined}
            {...(s.here ? touche("ici", libelles.ici) : {})}
            className={s.here ? `fill-none stroke-accent ${OUVRABLE}` : "fill-none stroke-edge-strong"}
            strokeWidth={u * 2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {/* V5-13 : les quais longent l'eau, les ponts la passent ; ils se voient de loin, comme la muraille. */}
        {view.quays.map((q, i) => (
          <polyline key={`q${i}`} points={pts(q)} className="fill-none stroke-ink-muted" strokeWidth={u * 1.6} strokeLinejoin="round" />
        ))}
        {view.bridges.map(([a, b], i) => (
          <line key={`p${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-edge-strong" strokeWidth={u * 3.6} />
        ))}
        {/* V5-14 : les bâtiments sans lieu, que seul le MJ reçoit ; puis les murs qu'il a ajoutés. */}
        {view.others?.map((forme, i) => (
          <polygon key={`o${i}`} points={pts(forme)} className="fill-ink-muted/20 stroke-ink-muted/60" strokeWidth={u * 0.3} />
        ))}
        {view.walls?.map((m, i) => (
          <g key={`m${i}`}>
            <polyline points={pts(m.line)} className="fill-none stroke-ink-soft" strokeWidth={u * 1.6} strokeLinejoin="round" />
            {m.gates.map((p, k) => porte(p, k))}
          </g>
        ))}
        {view.wall && enceinte(view.wall, "muraille")}
        {view.citadel && enceinte(view.citadel, "citadelle")}
        {view.buildings.map((b) => (
          <polygon
            key={b.placeId}
            points={pts(b.shape)}
            data-here={b.here ? "true" : undefined}
            {...touche(b.placeId, b.name)}
            className={`${b.here ? "fill-accent/40 stroke-accent" : "fill-panel-raised stroke-ink-muted"} ${OUVRABLE}`}
            strokeWidth={b.here ? u * 1.2 : u * 0.6}
            strokeLinejoin="round"
          />
        ))}
        {view.buildings.map((b) => {
          const c = centre(b.shape);
          return (
            <text key={`n${b.placeId}`} x={c.x} y={c.y} fontSize={police} textAnchor="middle" dominantBaseline="middle" className="pointer-events-none fill-ink stroke-panel" paintOrder="stroke" strokeWidth={u * 0.9}>
              {b.name}
              {b.here ? ` (${libelles.ici})` : ""}
            </text>
          );
        })}
        <line x1={x0} y1={y0} x2={x0 + 100} y2={y0} className="stroke-ink" strokeWidth={u * 1.2} />
        <text x={x0} y={y0 - u * 2} fontSize={police} className="fill-ink-soft">
          {libelles.echelle}
        </text>
        <text x={0} y={-demi + police * 1.8} fontSize={police * 1.8} textAnchor="middle" className="fill-ink font-display">
          {nom}
        </text>
        {pinceau && <CalqueDuPinceau x={-demi} y={-demi} w={demi * 2} h={demi * 2} pas={5} rayon={u * 1.4} pinceau={pinceau} />}
      </svg>
      {view.buildings.length === 0 && <p className="text-sm text-ink-soft">{libelles.aucunLieu}</p>}
      <figcaption className="text-xs text-ink-muted">{libelles.legende}</figcaption>
    </figure>
  );
}
