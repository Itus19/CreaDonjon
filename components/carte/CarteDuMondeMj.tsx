"use client";

import { useMemo } from "react";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import { mapViewOf } from "@/src/core/worldgen/mapView";
import CarteDuMonde from "@/components/carte/CarteDuMonde";

/**
 * V3.2-142 — toute la carte, pour le MJ, sur la fiche de la frise. Les deux
 * blocs arrivent déjà avec la fiche, réservés au MJ par la RLS : aucune
 * requête de plus.
 */
export default function CarteDuMondeMj({ geometry, generated }: { geometry: MapGeometryBlockData; generated: GeneratedWorldBlockData }) {
  const view = useMemo(() => mapViewOf(geometry, generated.world, { kind: "all" }, new Map(generated.places.map((p) => [p.siteId, p.entity.id]))), [geometry, generated]);
  return (
    <div className="h-[28rem]">
      <CarteDuMonde view={view} />
    </div>
  );
}
