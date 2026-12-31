"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/components/shared/Lien";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useDesktop } from "@/components/shell/DesktopContext";
import RelationsGraphNodeCard, { TEINTE_NATURE } from "./RelationsGraphNodeCard";
import { ENTITY_KIND_LABELS } from "@/components/shared/entityKindLabels";
import {
  filtresParNature,
  idsVisibles,
  lienVisible,
  liensDeCarte,
  nomsUtiles,
  toucher,
  trouver,
  voisinage,
} from "@/lib/ui/reseau";
import { ancres, placer, TICKS_REPRISE, type Position } from "@/lib/ui/reseauPlacement";
import type { RelationsGraph, RelationsGraphEdge, RelationsGraphNode } from "@/src/core/relationsGraph/buildRelationsGraph";
import { natureDuLien, naturesDesFiches, type NatureLien } from "@/src/core/relationsGraph/natureDuLien";

const ICON_SIZE = 46;
const FAR_ICON_SIZE = 36;
const ROOT_ICON_SIZE = 64;
/** Marge de securite autour de chaque nœud, pour que son etiquette de nom ne deborde jamais du cadre calcule. */
const NODE_MARGIN = 80;
const VIEWPORT_HEIGHT = 460;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.5;
/** En dessous de ce deplacement (px), un clic-relache reste un clic — pas un panoramique ni un glissement de sphere qui devrait avaler le clic suivant. */
const DRAG_THRESHOLD = 4;

/** Un écran sans survol (téléphone, tablette au doigt) : un toucher allume, un second ouvre. */
function surveillerSansSurvol(rappel: () => void): () => void {
  const requete = window.matchMedia("(hover: none)");
  requete.addEventListener("change", rappel);
  return () => requete.removeEventListener("change", rappel);
}
const sansSurvol = () => window.matchMedia("(hover: none)").matches;
const sansSurvolServeur = () => false;

/** `prefers-reduced-motion` : plus de pouls ni de points de lumière qui circulent. */
function surveillerMouvement(rappel: () => void): () => void {
  const requete = window.matchMedia("(prefers-reduced-motion: reduce)");
  requete.addEventListener("change", rappel);
  return () => requete.removeEventListener("change", rappel);
}
const mouvementReduit = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Graphe de relations en « constellation de verre » (V2-H1 phase 5, V3.1-72,
 * puis V3.2-181) — `d3-force` pour le placement (`lib/ui/reseauPlacement.ts` :
 * charge, liens, collision, plus une ancre par nature de lien), des sphères de
 * verre teintées par la nature du lien (`RelationsGraphNodeCard`), des liens
 * droits de la couleur de leur nature, un anneau de ressenti autour des
 * voisines pour qui la fiche du centre a une attitude. Pan (glisser le fond) +
 * zoom (ctrl+molette) + cadrage a l'ouverture : meme mecanique que
 * `FamilyTreeCanvas.tsx`, dupliquee plutot que partagee (deux mises en page
 * trop differentes, CLAUDE.md).
 *
 * Glisser une sphere (souris ou doigt, seuil de 4 px) la fixe ou on la pose,
 * ses liens suivent, puis une courte reprise de la simulation laisse ses
 * voisines se replacer ; « Replacer » rend le placement d'origine. Rien n'est
 * enregistre : les positions vivent dans l'etat du composant.
 *
 * Survol d'une sphere = surbrillance de ses liens de premier degre et de leurs
 * libelles ; survol d'un lien = ses deux bouts + son libelle, cliquer
 * l'epingle (et revele masquer/afficher si fourni). Les pastilles par nature
 * (avec leur nombre), « Trouver… » et « Tout montrer » filtrent ; la fiche du
 * centre ne se masque jamais. Sans survol (telephone) : un toucher allume, un
 * second ouvre. Tout le calcul est dans `lib/ui/reseau*.ts`.
 */
export default function RelationsGraphCanvas({
  graph,
  hrefBase,
  ressentis,
  onToggleEdgeVisibility,
}: {
  graph: RelationsGraph;
  /** Base des liens vers une fiche — `/m/[worldSlug]/f` en edition, `/m/[worldSlug]/apercu` (ou `/partage/[token]`) sur le wiki public. Meme motif que `PublicGenealogyBlock`/`PublicQuestBlock`. */
  hrefBase: string;
  /** Edition seulement : couleur de l'anneau de ressenti, par id de voisine (relationshipColor). Absent : pas d'anneau. */
  ressentis?: Readonly<Record<string, string>>;
  onToggleEdgeVisibility?: (edge: RelationsGraphEdge) => void;
}) {
  const desktop = useDesktop();
  const router = useRouter();
  const t = useTranslations("fiche.reseau");
  const tactile = useSyncExternalStore(surveillerSansSurvol, sansSurvol, sansSurvolServeur);
  const reduit = useSyncExternalStore(surveillerMouvement, mouvementReduit, sansSurvolServeur);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // La sphere choisie : au téléphone le premier toucher, sur ordinateur le clic (la carte de la fiche s'ouvre).
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [masques, setMasques] = useState<ReadonlySet<NatureLien>>(new Set());
  const [recherche, setRecherche] = useState("");
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [pinnedEdgeId, setPinnedEdgeId] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; startPanX: number; startPanY: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const noeudRef = useRef<{ id: string; startX: number; startY: number; depart: Position; moved: boolean } | null>(null);
  const suppressNoeudClickRef = useRef(false);
  const fittedForRef = useRef<string | null>(null);

  const natures = useMemo(() => naturesDesFiches(graph), [graph]);
  const base = useMemo(() => placer(graph, natures), [graph, natures]);
  // Les positions courantes et les spheres deplacees : elles repartent du placement d'origine des que le graphe change.
  const [etat, setEtat] = useState<{ pour: ReadonlyMap<string, Position>; positions: ReadonlyMap<string, Position>; deplaces: ReadonlySet<string> }>({
    pour: base,
    positions: base,
    deplaces: new Set(),
  });
  const courant = etat.pour === base ? etat : { pour: base, positions: base, deplaces: new Set<string>() };
  const positions = courant.positions;
  const deplaces = courant.deplaces;
  const pos = (id: string): Position => positions.get(id) ?? { x: 0, y: 0 };

  // Cadre englobant du placement d'origine (jamais garanti dans une taille fixe) : chaque nœud a une marge fixe pour sa sphere + son etiquette.
  const bounds = useMemo(() => {
    const points = [...base.values()];
    if (points.length === 0) return { minX: 0, minY: 0, width: 0, height: 0 };
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const minX = Math.min(...xs) - NODE_MARGIN;
    const maxX = Math.max(...xs) + NODE_MARGIN;
    const minY = Math.min(...ys) - NODE_MARGIN;
    const maxY = Math.max(...ys) + NODE_MARGIN;
    return { minX, minY, width: maxX - minX, height: maxY - minY };
  }, [base]);

  // La sphere qui s'allume : celle qu'on survole, à défaut celle qu'on a choisie.
  const activeId = hoveredId ?? selectedId;
  const lumiere = useMemo(() => (activeId ? voisinage(graph, activeId) : null), [activeId, graph]);

  const highlightedNodeIds = useMemo(() => {
    if (lumiere) return lumiere.noeuds;
    if (hoveredEdgeId) {
      const edge = graph.edges.find((e) => e.id === hoveredEdgeId);
      if (edge) return new Set([edge.fromId, edge.toId]);
    }
    return null;
  }, [lumiere, hoveredEdgeId, graph.edges]);

  const visibles = useMemo(() => idsVisibles(graph.nodes, natures, masques), [graph.nodes, natures, masques]);
  const filtres = useMemo(() => filtresParNature(graph.nodes, natures), [graph.nodes, natures]);
  const trouves = useMemo(() => trouver(graph.nodes, recherche), [graph.nodes, recherche]);
  const noms = useMemo(() => nomsUtiles(graph, selectedId), [graph, selectedId]);
  const selectedNode = selectedId ? graph.nodes.find((n) => n.id === selectedId) : undefined;
  const quelqueChoseDeFiltre = masques.size > 0 || recherche.trim() !== "" || selectedId !== null;
  const nbDirects = graph.nodes.filter((n) => n.degree === 1).length;
  const nbGroupes = useMemo(() => ancres(graph, natures).size, [graph, natures]);
  const nbSecrets = graph.edges.filter((e) => e.visibilityLevel !== "public").length;

  // Une etiquette de verre par groupe visible : nom + nombre, au-dessus de ses spheres, qui la suit quand on les deplace.
  const etiquettes = useMemo(() => {
    const groupes = new Map<NatureLien, { xs: number[]; minY: number; n: number }>();
    for (const node of graph.nodes) {
      if (node.degree === 0 || !visibles.has(node.id)) continue;
      const nature = natures.get(node.id) ?? "autres";
      const p = positions.get(node.id) ?? { x: 0, y: 0 };
      const g = groupes.get(nature) ?? { xs: [], minY: Infinity, n: 0 };
      g.xs.push(p.x);
      g.minY = Math.min(g.minY, p.y);
      g.n += 1;
      groupes.set(nature, g);
    }
    return [...groupes.entries()].map(([nature, g]) => ({
      nature,
      n: g.n,
      x: g.xs.reduce((a, b) => a + b, 0) / g.xs.length,
      y: g.minY - 52,
    }));
  }, [graph.nodes, natures, visibles, positions]);

  // Etiquette(s) affichee(s) : un lien EPINGLE reste toujours visible, auquel s'ajoutent toutes les aretes
  // directes de la sphere survolee (pas une seule a la fois) ou, a defaut, la seule arete directement survolee.
  const edgesToLabel = (() => {
    const byEdgeId = new Map(graph.edges.map((e) => [e.id, e] as const));
    const result = new Map<string, RelationsGraphEdge>();
    const pinned = pinnedEdgeId ? byEdgeId.get(pinnedEdgeId) : undefined;
    if (pinned) result.set(pinned.id, pinned);
    if (lumiere) {
      for (const e of graph.edges) {
        if (lumiere.liens.has(e.id) && lienVisible(e, visibles)) result.set(e.id, e);
      }
    } else if (hoveredEdgeId) {
      const e = byEdgeId.get(hoveredEdgeId);
      if (e) result.set(e.id, e);
    }
    return [...result.values()];
  })();

  const nodesSignature = graph.nodes
    .map((n) => n.id)
    .sort()
    .join(",");

  // Centre et ajuste a la fenetre a l'ouverture et a chaque changement
  // structurel — jamais a chaque re-rendu, ce qui effacerait un panoramique/zoom manuel en cours.
  useLayoutEffect(() => {
    if (fittedForRef.current === nodesSignature) return;
    fittedForRef.current = nodesSignature;
    const container = containerRef.current;
    if (!container || bounds.width === 0 || bounds.height === 0) return;
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    const fitScale = clamp(Math.min(containerWidth / bounds.width, containerHeight / bounds.height, 1), MIN_ZOOM, MAX_ZOOM);
    setView({
      scale: fitScale,
      x: containerWidth / 2 - (bounds.minX + bounds.width / 2) * fitScale,
      y: containerHeight / 2 - (bounds.minY + bounds.height / 2) * fitScale,
    });
  }, [nodesSignature, bounds]);

  // Molette non-passive (React attache onWheel en passif par defaut) : ctrl+molette seulement, une simple molette laisse la page defiler.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const rect = container!.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      setView((current) => {
        const nextScale = clamp(current.scale * (1 - e.deltaY * 0.001), MIN_ZOOM, MAX_ZOOM);
        const worldX = (cursorX - current.x) / current.scale;
        const worldY = (cursorY - current.y) / current.scale;
        return { scale: nextScale, x: cursorX - worldX * nextScale, y: cursorY - worldY * nextScale };
      });
    }
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, []);

  function handleMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, startPanX: view.x, startPanY: view.y, moved: false };
    setIsDragging(true);
  }

  function handleMouseMove(e: React.MouseEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) drag.moved = true;
    if (drag.moved) setView((current) => ({ ...current, x: drag.startPanX + dx, y: drag.startPanY + dy }));
  }

  function endDrag() {
    if (dragRef.current?.moved) suppressClickRef.current = true;
    dragRef.current = null;
    setIsDragging(false);
  }

  function handleClickCapture(e: React.MouseEvent) {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  }

  // Glisser une sphere (pointer events : souris et doigt) — au-dela du seuil elle suit le pointeur, au relachement les voisines se replacent.
  function debutNoeud(e: React.PointerEvent, node: RelationsGraphNode) {
    if (e.button !== 0 || node.degree === 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    noeudRef.current = { id: node.id, startX: e.clientX, startY: e.clientY, depart: pos(node.id), moved: false };
  }

  function mouvementNoeud(e: React.PointerEvent) {
    const glisse = noeudRef.current;
    if (!glisse) return;
    const dx = e.clientX - glisse.startX;
    const dy = e.clientY - glisse.startY;
    if (!glisse.moved && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
    glisse.moved = true;
    const nouvelle = { x: glisse.depart.x + dx / view.scale, y: glisse.depart.y + dy / view.scale };
    setEtat({
      pour: base,
      positions: new Map(positions).set(glisse.id, nouvelle),
      deplaces: new Set(deplaces).add(glisse.id),
    });
  }

  function finNoeud(e: React.PointerEvent) {
    const glisse = noeudRef.current;
    noeudRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!glisse?.moved) return;
    // Le clic qui suit le relachement ne doit pas choisir la fiche.
    suppressNoeudClickRef.current = true;
    setTimeout(() => {
      suppressNoeudClickRef.current = false;
    }, 0);
    setEtat({ pour: base, positions: placer(graph, natures, { depart: positions, fixes: deplaces, ticks: TICKS_REPRISE }), deplaces });
  }

  function replacer() {
    setEtat({ pour: base, positions: base, deplaces: new Set() });
  }

  function openEntity(node: RelationsGraphNode, e: React.MouseEvent) {
    if (!desktop) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    desktop.openRef({ kind: "entity", key: node.slug });
  }

  /** Toucher/cliquer une sphere : téléphone, premier toucher = sélection et second = ouverture ; ordinateur, la carte de la fiche. */
  function choisir(node: RelationsGraphNode) {
    if (!tactile) {
      setSelectedId((precedent) => (precedent === node.id ? null : node.id));
      return;
    }
    const suite = toucher({ selection: selectedId }, node.id);
    setSelectedId(suite.etat.selection);
    if (suite.ouvrir) {
      if (desktop) desktop.openRef({ kind: "entity", key: node.slug });
      else router.push(`${hrefBase}/${node.slug}`);
    }
  }

  function toutMontrer() {
    setMasques(new Set());
    setRecherche("");
    setSelectedId(null);
    setHoveredId(null);
  }

  function basculerNature(nature: NatureLien) {
    setMasques((precedent) => {
      const suite = new Set(precedent);
      if (suite.has(nature)) suite.delete(nature);
      else suite.add(nature);
      return suite;
    });
  }

  if (graph.nodes.length === 0) {
    return <p className="text-sm text-ink-muted">{t("aucuneRelation")}</p>;
  }

  const verre = "border border-white/40 bg-panel-raised/70 backdrop-blur-md";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {/* Pastilles par nature de lien avec leur nombre ; « Tout » les rallume ; en bande qui défile sur téléphone. */}
        <div className="flex min-w-0 max-w-full gap-1 overflow-x-auto pb-0.5 @md/bloc:flex-wrap">
          <button
            type="button"
            aria-pressed={masques.size === 0}
            onClick={() => setMasques(new Set())}
            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
              masques.size === 0 ? "border-edge-strong text-ink" : "border-edge text-ink-muted hover:bg-panel-raised"
            }`}
          >
            {t("tout")}
          </button>
          {filtres.map(({ nature, n }) => {
            const masque = masques.has(nature);
            return (
              <button
                key={nature}
                type="button"
                aria-pressed={!masque}
                onClick={() => basculerNature(nature)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                  masque ? "border-edge text-ink-muted line-through opacity-60" : "border-edge-strong text-ink hover:bg-panel-raised"
                }`}
              >
                <i aria-hidden className="h-2 w-2 rounded-full" style={{ background: TEINTE_NATURE[nature] }} />
                {t("filtre", { groupe: t(`natures.${nature}`), n })}
              </button>
            );
          })}
        </div>
        <input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder={t("trouver")}
          aria-label={t("trouverLabel")}
          className="ml-auto w-40 rounded-md border border-edge bg-transparent px-2 py-1 text-xs text-ink outline-none focus:border-accent"
        />
        {deplaces.size > 0 && (
          <button
            type="button"
            onClick={replacer}
            className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised"
          >
            {t("replacer")}
          </button>
        )}
        {quelqueChoseDeFiltre && (
          <button
            type="button"
            onClick={toutMontrer}
            className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised"
          >
            {t("toutMontrer")}
          </button>
        )}
      </div>
      <div
        ref={containerRef}
        className={`relative overflow-hidden rounded-xl border border-edge/60 select-none ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
        style={{
          height: VIEWPORT_HEIGHT,
          backgroundColor: "color-mix(in oklch, var(--panel-sunken) 70%, transparent)",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onClickCapture={handleClickCapture}
        onClick={() => {
          setPinnedEdgeId(null);
          if (!tactile) setSelectedId(null);
        }}
      >
        {/* Fond aux teintes de l'app : des bulles floues, en clair comme en sombre. */}
        <i aria-hidden className="pointer-events-none absolute -left-16 -top-20 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <i aria-hidden className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-link-entity/20 blur-3xl" />
        <i aria-hidden className="pointer-events-none absolute left-1/2 top-1/3 h-56 w-56 rounded-full bg-gm/10 blur-3xl" />

        <div
          className="absolute left-0 top-0"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, transformOrigin: "0 0" }}
        >
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
            {graph.edges.map((edge, index) => {
              if (!lienVisible(edge, visibles)) return null;
              const from = pos(edge.fromId);
              const to = pos(edge.toId);
              const dimmed = highlightedNodeIds ? !(highlightedNodeIds.has(edge.fromId) && highlightedNodeIds.has(edge.toId)) : false;
              // Un lien masque au wiki public (tout sauf `public`) reste gris et en pointille, meme survole/epingle.
              const hiddenFromPublic = edge.visibilityLevel !== "public";
              const couleur = hiddenFromPublic ? "var(--ink-muted)" : TEINTE_NATURE[natureDuLien(edge)];
              const etiquete = edgesToLabel.some((e) => e.id === edge.id);
              return (
                <g
                  key={edge.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinnedEdgeId(edge.id === pinnedEdgeId ? null : edge.id);
                  }}
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() => setHoveredEdgeId((precedent) => (precedent === edge.id ? null : precedent))}
                  className="pointer-events-auto cursor-pointer"
                >
                  {/* Trait invisible mais large : le trait visible est trop fin pour cliquer/survoler de maniere fiable. */}
                  <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth={14} />
                  {/* Halo léger. */}
                  {!hiddenFromPublic && (
                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={couleur} strokeWidth={6} opacity={dimmed ? 0.03 : 0.12} />
                  )}
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={couleur}
                    strokeWidth={etiquete ? 2.5 : 1.4}
                    strokeDasharray={hiddenFromPublic ? "4 3" : undefined}
                    opacity={dimmed ? 0.2 : hiddenFromPublic ? 0.5 : 0.85}
                  />
                  {/* Point de lumière qui circule le long du lien (coupé sous prefers-reduced-motion). */}
                  {!reduit && !hiddenFromPublic && !dimmed && (
                    <circle r={2.4} fill={couleur}>
                      <animateMotion dur={`${4 + (index % 4)}s`} repeatCount="indefinite" path={`M${from.x},${from.y} L${to.x},${to.y}`} />
                    </circle>
                  )}
                </g>
              );
            })}
          </svg>

          {etiquettes.map((e) => (
            <div
              key={e.nature}
              className={`pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs text-ink ${verre}`}
              style={{ left: e.x, top: e.y }}
            >
              <i aria-hidden className="h-2 w-2 rounded-full" style={{ background: TEINTE_NATURE[e.nature] }} />
              {t("filtre", { groupe: t(`natures.${e.nature}`), n: e.n })}
            </div>
          ))}

          {graph.nodes.map((node) => {
            if (!visibles.has(node.id)) return null;
            const dimmed = highlightedNodeIds ? !highlightedNodeIds.has(node.id) : false;
            const isRoot = node.degree === 0;
            const size = isRoot ? ROOT_ICON_SIZE : node.degree >= 2 ? FAR_ICON_SIZE : ICON_SIZE;
            const p = pos(node.id);
            return (
              /* Un bouton, pas un lien : toucher choisit la sphere (la carte
                 de la fiche, ou au téléphone un premier toucher), et « Ouvrir
                 la fiche » est un vrai lien dans la carte (`prefetch={false}`,
                 V2.1-20 lot 6). Glisser la déplace (seuil de 4 px). */
              <button
                key={node.id}
                type="button"
                aria-pressed={selectedId === node.id}
                aria-label={node.name}
                onClick={(e) => {
                  // Sinon le clic remonte au fond, qui désélectionne : la carte ne paraîtrait jamais.
                  e.stopPropagation();
                  if (suppressNoeudClickRef.current) return;
                  choisir(node);
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 transition-opacity ${isRoot ? "" : "touch-none"}`}
                style={{ left: p.x, top: p.y, opacity: dimmed ? 0.2 : 1 }}
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => debutNoeud(e, node)}
                onPointerMove={mouvementNoeud}
                onPointerUp={finNoeud}
                onPointerCancel={finNoeud}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHoveredId(node.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") setHoveredId(null);
                }}
              >
                <RelationsGraphNodeCard
                  id={node.id}
                  name={node.name}
                  entityKind={node.entityKind}
                  hasPortrait={node.hasPortrait}
                  size={size}
                  isRoot={isRoot}
                  nature={isRoot ? undefined : natures.get(node.id)}
                  nom={!tactile || noms.has(node.id)}
                  brille={trouves.has(node.id)}
                  ressenti={node.degree === 1 ? ressentis?.[node.id] : undefined}
                  deplace={deplaces.has(node.id)}
                />
              </button>
            );
          })}

          {edgesToLabel.map((edge) => {
            if (!lienVisible(edge, visibles)) return null;
            const from = pos(edge.fromId);
            const to = pos(edge.toId);
            const isPinned = edge.id === pinnedEdgeId;
            return (
              <div
                key={edge.id}
                className={`pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full py-1 text-xs text-ink shadow-lg ${verre} ${isPinned ? "pointer-events-auto pl-2.5 pr-1" : "px-2.5"}`}
                style={{ left: (from.x + to.x) / 2, top: (from.y + to.y) / 2 }}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-ink-muted">{edge.label}</span>
                {isPinned && onToggleEdgeVisibility && (
                  <button
                    type="button"
                    onClick={() => onToggleEdgeVisibility(edge)}
                    className="rounded-full px-2 py-0.5 text-ink transition-colors hover:bg-panel"
                  >
                    {edge.visibilityLevel === "gm" ? t("rendreVisible") : t("masquerAuxJoueurs")}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Les chiffres du réseau, en verre, hors de la couche zoomée. « Secrets » : édition seulement (liens non publics). */}
        <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-wrap justify-end gap-1.5 text-xs text-ink">
          <span className={`rounded-full px-2.5 py-0.5 ${verre}`}>{t("liensDirects", { n: nbDirects })}</span>
          <span className={`rounded-full px-2.5 py-0.5 ${verre}`}>{t("groupes", { n: nbGroupes })}</span>
          {onToggleEdgeVisibility && <span className={`rounded-full px-2.5 py-0.5 ${verre}`}>{t("secrets", { n: nbSecrets })}</span>}
        </div>

        {/* La carte de la fiche choisie (ordinateur) : nom, genre, trois liens, « Ouvrir la fiche ». Hors de la couche zoomée : elle ne bouge ni ne grossit avec le graphe. */}
        {!tactile && selectedNode && (
          <div
            className={`absolute bottom-3 left-3 z-10 flex max-w-72 flex-col gap-1 rounded-xl p-2.5 text-xs shadow-2xl ${verre}`}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <b className="text-sm text-ink">{selectedNode.name}</b>
            <span className="text-ink-muted">
              {(ENTITY_KIND_LABELS as Record<string, string>)[selectedNode.entityKind] ?? selectedNode.entityKind}
            </span>
            <ul className="flex flex-col gap-0.5 text-ink-soft">
              {liensDeCarte(graph, selectedNode.id).map((l) => (
                <li key={l.id}>
                  <span aria-hidden>{l.sortant ? "→" : "←"}</span> {l.label} · {l.autre}
                </li>
              ))}
            </ul>
            <Link
              href={`${hrefBase}/${selectedNode.slug}`}
              prefetch={false}
              onClick={(e) => openEntity(selectedNode, e)}
              className="mt-1 self-start rounded-full border border-edge px-3 py-1 text-ink transition-colors hover:bg-panel"
            >
              {t("ouvrirFiche")}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
