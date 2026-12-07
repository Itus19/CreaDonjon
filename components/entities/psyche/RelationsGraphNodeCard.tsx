"use client";

import { useCallback, useState } from "react";
import { IconeFiche } from "@/components/entities/psyche/PortraitRelation";
import type { NatureLien } from "@/src/core/relationsGraph/natureDuLien";

/** Teinte de chaque nature de lien (OKLCH, lisible en clair comme en sombre) : sphères, liens, pastilles et étiquettes de groupe. */
export const TEINTE_NATURE: Record<NatureLien, string> = {
  famille: "oklch(0.72 0.13 60)",
  amours: "oklch(0.72 0.15 355)",
  amities: "oklch(0.72 0.11 195)",
  allegeances: "oklch(0.68 0.14 290)",
  lieux: "oklch(0.72 0.13 140)",
  hostilites: "oklch(0.66 0.18 25)",
  autres: "oklch(0.7 0.02 260)",
};

/** La fiche du centre : dorée. */
const OR = "oklch(0.82 0.14 85)";

/**
 * Sphère d'une fiche du graphe de relations (V3.2-181, « verre minéral ») :
 * un disque de verre dépoli teinté par la nature du lien (reflet en haut à
 * gauche, cœur coloré, liseré clair), le portrait de la fiche — sinon l'icône
 * de son genre —, le nom dessous (`nom` à `false` : le téléphone n'écrit que
 * les noms utiles). Un anneau de ressenti l'entoure quand la fiche du centre
 * a une attitude envers elle ; un point la marque quand on l'a déplacée. La
 * fiche du centre est plus grande, dorée, avec un pouls (coupé sous
 * `prefers-reduced-motion`). Même repli que `FamilyTreeCard` : l'image reste
 * cachée tant qu'elle n'a pas chargé avec succès.
 */
export default function RelationsGraphNodeCard({
  id,
  name,
  entityKind,
  hasPortrait,
  size,
  isRoot,
  nature,
  nom,
  brille,
  ressenti,
  deplace,
}: {
  id: string;
  name: string;
  entityKind: string;
  hasPortrait: boolean;
  size: number;
  isRoot: boolean;
  /** Nature du lien vers le centre ; absente pour la fiche du centre. */
  nature?: NatureLien;
  /** Écrire le nom sous la sphère. */
  nom: boolean;
  /** « Trouver… » : la sphère brille. */
  brille: boolean;
  /** Couleur de l'anneau de ressenti (édition seulement) ; absente : pas d'anneau. */
  ressenti?: string;
  /** La sphère a été glissée ailleurs que son placement d'origine. */
  deplace: boolean;
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const checkAlreadyLoaded = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setStatus(img.naturalWidth > 0 ? "loaded" : "error");
  }, []);
  const teinte = isRoot ? OR : TEINTE_NATURE[nature ?? "autres"];

  return (
    <div className="flex flex-col items-center gap-1" style={{ width: size + 50 }}>
      <div className="relative" style={{ width: size, height: size }}>
        {isRoot && (
          <i
            aria-hidden
            className="absolute -inset-3 rounded-full motion-safe:animate-pulse"
            style={{ background: `radial-gradient(circle, color-mix(in oklch, ${OR} 45%, transparent), transparent 70%)` }}
          />
        )}
        <div
          className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-full backdrop-blur-md ${brille ? "ring-4 ring-accent" : ""}`}
          style={{
            backgroundImage: "radial-gradient(circle at 30% 24%, rgb(255 255 255 / 0.6), transparent 46%)",
            backgroundColor: `color-mix(in oklch, ${teinte} 38%, var(--panel-raised))`,
            border: `1px solid color-mix(in oklch, ${teinte} 55%, white)`,
            boxShadow: `0 4px 14px color-mix(in oklch, ${teinte} 35%, transparent), inset 0 -6px 12px color-mix(in oklch, ${teinte} 30%, transparent)${
              ressenti ? `, 0 0 0 3px ${ressenti}` : ""
            }`,
          }}
          data-ressenti={ressenti ? "oui" : undefined}
        >
          {(!hasPortrait || status !== "loaded") && <IconeFiche genre={entityKind} />}
          {hasPortrait && status !== "error" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={checkAlreadyLoaded}
              src={`/api/entities/${id}/portrait`}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={() => setStatus("loaded")}
              onError={() => setStatus("error")}
              className={`h-full w-full object-cover ${status === "loaded" ? "" : "hidden"}`}
            />
          )}
        </div>
        {deplace && <i aria-hidden data-deplace className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border border-panel bg-accent" />}
      </div>
      {nom && (
        <span className={`max-w-full truncate text-center text-xs ${isRoot ? "font-semibold text-ink" : "text-ink-soft"}`} title={name}>
          {name}
        </span>
      )}
    </div>
  );
}
