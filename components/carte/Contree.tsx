"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { dansLeCadre } from "@/src/core/worldgen/contree/cadre";
import { lireLesHabitats, type VueDeContree } from "@/src/core/worldgen/contree/vueDeContree";
import { COULEURS_CARTE } from "@/lib/carte/dessinCarte";
import { CARACTERE_DE_REPLI, dessinDeLaContree, etiquettesLisibles, type TraitDeContree } from "@/lib/carte/dessinContree";
import CalqueDuPinceau, { type PinceauSurLaCarte } from "@/components/carte/CalqueDuPinceau";
import { useMolettePalier } from "@/components/carte/useMolettePalier";

/**
 * V5-12 (ADR 0133, specs/generation-du-monde.md §12.7) — la contrée dessinée en
 * SVG : le sol, l'eau, les voies, puis les lieux. Composant pur : il reçoit une
 * vue déjà filtrée par le serveur, et une case inconnue y est vide.
 *
 * Ce qui s'ouvre (une ville ou un village dont on a la page) se touche, au
 * clavier aussi ; la molette y descend, et remonte vers le monde.
 */
const TRAIT: Record<TraitDeContree["genre"], { couleur: string; epaisseur: number; pointille?: string }> = {
  riviere: { couleur: COULEURS_CARTE.riviere, epaisseur: 0.5 },
  chemin: { couleur: COULEURS_CARTE.sentier, epaisseur: 0.14, pointille: "0.3 0.25" },
  sentier: { couleur: COULEURS_CARTE.sentier, epaisseur: 0.24, pointille: "0.5 0.2" },
  route: { couleur: COULEURS_CARTE.route, epaisseur: 0.36 },
};
const TEXTE = { fill: COULEURS_CARTE.encre, stroke: COULEURS_CARTE.halo, strokeWidth: 0.35, paintOrder: "stroke" as const, textAnchor: "middle" as const };

export default function Contree({
  nom,
  view,
  ici,
  ouvrables,
  onOuvrir,
  onIci,
  onRemonter,
  pinceau,
  legende,
}: {
  nom: string;
  view: VueDeContree;
  ici: { i: number; j: number } | null;
  /** Les identifiants des villes et des villages qui s'ouvrent. */
  ouvrables: ReadonlySet<string>;
  onOuvrir: (id: string, nom: string) => void;
  onIci: () => void;
  onRemonter: () => void;
  /** V5-14 : le MJ retouche ; les points sont des cases du monde. Plus rien ne s'ouvre tant qu'un pinceau est pris. */
  pinceau?: PinceauSurLaCarte;
  legende?: string;
}) {
  const t = useTranslations("solo.carte.contree");
  const dessin = useMemo(() => dessinDeLaContree(view), [view]);
  const habitats = useMemo(() => lireLesHabitats(view), [view]);
  const { cadre } = view;
  const place = (o: { i: number; j: number }) => ({ x: o.i - cadre.i0 + 0.5, y: o.j - cadre.j0 + 0.5 });
  const noms = etiquettesLisibles([
    ...view.villes.map((v) => ({ cle: v.id, texte: v.nom, x: place(v).x, y: place(v).y - 1.3, taille: 1.7 })),
    ...view.lieux.map((l) => ({ cle: l.id, texte: l.nom, x: place(l).x, y: place(l).y - 0.9, taille: 1.15 })),
    ...habitats
      .filter((h) => h.genre === "village" || ouvrables.has(h.id))
      .sort((a, b) => Number(ouvrables.has(b.id)) - Number(ouvrables.has(a.id)))
      .map((h) => ({ cle: h.id, texte: h.nom, x: place(h).x, y: place(h).y - 0.8, taille: 1.15 })),
  ]);
  const ouvrir = (id: string) => {
    if (id === "ici") return onIci();
    const chose = view.villes.find((v) => v.id === id) ?? habitats.find((h) => h.id === id);
    if (chose) onOuvrir(id, chose.nom);
  };
  const boite = useMolettePalier<SVGSVGElement>({ onDescendre: ouvrir, onRemonter: pinceau ? () => {} : onRemonter });

  /** Un groupe qui s'ouvre porte `data-ouvre` : la molette le retrouve sous le curseur. */
  const touche = (id: string, libelle: string) =>
    ouvrables.has(id) || id === "ici"
      ? {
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
          className: "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
        }
      : {};

  return (
    <figure className="flex flex-col gap-2">
      <svg ref={boite} viewBox={`0 0 ${cadre.l} ${cadre.h}`} width="100%" role="group" aria-label={t("titre", { nom })} className="rounded-lg border border-edge" style={{ background: COULEURS_CARTE.inconnu }}>
        <g shapeRendering="crispEdges">
          {dessin.sols.map((s) => (
            <path key={s.couleur} d={s.d} fill={s.couleur} />
          ))}
          <path d={dessin.eaux} fill={COULEURS_CARTE.lac} />
          <path d={dessin.mer} fill={COULEURS_CARTE.mer} />
        </g>
        {dessin.replis.map((p) => (
          <text key={`${p.x},${p.y}`} x={p.x} y={p.y + 0.35} fontSize={1} {...TEXTE}>
            {CARACTERE_DE_REPLI}
          </text>
        ))}
        {dessin.traits.map((l) => (
          <path key={l.genre} d={l.d} fill="none" stroke={TRAIT[l.genre].couleur} strokeWidth={TRAIT[l.genre].epaisseur} strokeDasharray={TRAIT[l.genre].pointille} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {dessin.ponts.map((p) => (
          <rect key={`p${p.x},${p.y}`} x={p.x - 0.4} y={p.y - 0.4} width={0.8} height={0.8} fill={COULEURS_CARTE.ville} stroke={COULEURS_CARTE.encre} strokeWidth={0.15} />
        ))}
        {dessin.gues.map((p) => (
          <circle key={`g${p.x},${p.y}`} cx={p.x} cy={p.y} r={0.3} fill={COULEURS_CARTE.ville} stroke={COULEURS_CARTE.riviere} strokeWidth={0.12} />
        ))}
        {habitats.map((h) => {
          const p = place(h);
          const village = h.genre === "village";
          return (
            <g key={h.id} {...touche(h.id, t("ouvrir", { nom: h.nom }))}>
              <title>{t(`habitat.${h.genre}`, { nom: h.nom, metier: t(`metier.${h.metier}`) })}</title>
              {/* Une cible large : un hameau ne fait qu'un point. */}
              <circle cx={p.x} cy={p.y} r={1.1} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={village ? 0.5 : 0.28} fill={COULEURS_CARTE.ville} stroke={COULEURS_CARTE.encre} strokeWidth={village ? 0.18 : 0.12} />
            </g>
          );
        })}
        {/* Les noms par-dessus tous les points, sans prendre le toucher. */}
        <g className="pointer-events-none" aria-hidden="true">
          {habitats.filter((h) => noms.has(h.id)).map((h) => (
            <text key={h.id} x={place(h).x} y={place(h).y - 0.8} fontSize={1.15} {...TEXTE}>
              {h.nom}
            </text>
          ))}
        </g>
        {view.lieux.map((l) => {
          const p = place(l);
          return (
            <g key={l.id}>
              <title>{t("lieu", { nom: l.nom, genre: t(`genre.${l.genre}`) })}</title>
              <path d={`M${p.x} ${p.y - 0.6}l0.6 0.6l-0.6 0.6l-0.6 -0.6z`} fill={COULEURS_CARTE.ville} stroke={COULEURS_CARTE.encre} strokeWidth={0.15} />
              {noms.has(l.id) && (
                <text x={p.x} y={p.y - 0.9} fontSize={1.15} fontStyle="italic" {...TEXTE}>
                  {l.nom}
                </text>
              )}
            </g>
          );
        })}
        {view.villes.map((v) => {
          const p = place(v);
          return (
            <g key={v.id} {...touche(v.id, t("ouvrir", { nom: v.nom }))}>
              <circle cx={p.x} cy={p.y} r={1.8} fill="transparent" />
              <rect x={p.x - 0.8} y={p.y - 0.8} width={1.6} height={1.6} rx={0.2} fill={COULEURS_CARTE.ville} stroke={COULEURS_CARTE.encre} strokeWidth={0.25} />
              {noms.has(v.id) && (
                <text x={p.x} y={p.y - 1.3} fontSize={1.7} fontWeight={600} {...TEXTE}>
                  {v.nom}
                </text>
              )}
            </g>
          );
        })}
        {ici && dansLeCadre(cadre, ici) && (
          <g data-testid="ici" {...touche("ici", t("ici"))}>
            <title>{t("ici")}</title>
            <circle cx={place(ici).x} cy={place(ici).y} r={1.4} fill="transparent" />
            <circle cx={place(ici).x} cy={place(ici).y} r={0.95} className="fill-none stroke-accent" strokeWidth={0.4} />
          </g>
        )}
        {/* L'échelle : dix cases, dix kilomètres. */}
        <path d={`M1.5 ${cadre.h - 1.5}h10`} stroke={COULEURS_CARTE.halo} strokeWidth={0.35} strokeLinecap="round" />
        <text x={6.5} y={cadre.h - 2.2} fontSize={1.2} {...TEXTE}>
          {t("echelle")}
        </text>
        {pinceau && (
          <CalqueDuPinceau
            x={0}
            y={0}
            w={cadre.l}
            h={cadre.h}
            pas={1}
            rayon={0.45}
            pinceau={{ ...pinceau, marques: pinceau.marques.map((m) => ({ x: m.x - cadre.i0 + 0.5, y: m.y - cadre.j0 + 0.5 })), onToucher: (p) => pinceau.onToucher({ x: cadre.i0 + Math.floor(p.x), y: cadre.j0 + Math.floor(p.y) }) }}
          />
        )}
      </svg>
      {dessin.vide && <p className="text-sm text-ink-soft">{t("rienDeConnu")}</p>}
      <figcaption className="text-xs text-ink-muted">{legende ?? t("legende")}</figcaption>
    </figure>
  );
}
