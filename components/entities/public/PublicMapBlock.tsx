"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import MapCanvas, { type CommandesCarte, type MapPinMarkerData, type MapRegionShapeData } from "@/components/entities/map/MapCanvas";
import CarteListe, { DispositionCarte } from "@/components/entities/map/CarteListe";
import { useAgrandissement } from "@/components/shared/useAgrandissement";
import { elementsDepuis, rangerParCouches, type ElementCarte } from "@/lib/ui/carte";
import type { MapBlockData } from "@/src/core/schemas/blocks/map";
import type { AssetRow } from "@/src/server/repos/assets";
import type { MapSourceInfo } from "@/src/server/services/mapSource";
import type { VisibleMapPin } from "@/src/server/services/mapPins";
import type { VisibleMapRegion } from "@/src/server/services/mapRegions";

// Meme hauteur que RelationsGraphCanvas/FamilyTreeCanvas (retour
// utilisateur : "le bloc carte a une forme bizarre") — voir MapBlockEditor.tsx.
const COLLAPSED_HEIGHT = 420;

/**
 * Rendu public/joueur du bloc `map` (Lot I, phases B et F₁) — lecture
 * seule, meme composant `MapCanvas` que l'editeur MJ (`MapBlockEditor.tsx`),
 * juste sans les commandes de televersement. Mode "ref" : l'image vient de
 * `mapSource`, deja resolue et revalidee cote serveur pour CE viewer
 * (`resolveMapSource`, `publicShare.ts`/`playerEntityDetail.ts`) — jamais
 * un fetch client sur le `sourceBlockId` brut, qui exigerait de re-decider
 * la visibilite ici, cote client.
 */
export default function PublicMapBlock({
  data,
  mapSource,
  mapPins,
  mapRegions,
  hrefBase,
}: {
  data: MapBlockData;
  mapSource?: MapSourceInfo | null;
  /** Deja filtrees par visibilite cote serveur (Lot I, phase C) — jamais un fetch client, ce composant sert aussi bien un viewer anonyme qu'un joueur authentifie. */
  mapPins?: VisibleMapPin[];
  /** Meme discipline que `mapPins` (Lot I, phase D). */
  mapRegions?: VisibleMapRegion[];
  hrefBase: string;
}) {
  const router = useRouter();
  const commandesRef = useRef<CommandesCarte>(null);
  const [allumeId, setAllumeId] = useState<string | null>(null);
  const assetId = data.mode === "own" ? data.assetId : mapSource?.assetId ?? null;
  const thumbnailAssetId = data.mode === "own" ? data.thumbnailAssetId : mapSource?.thumbnailAssetId ?? null;
  // Aperçu replié ET vue agrandie affichent tous les deux le plein format
  // (retour utilisateur : "si on peut avoir plus net fait le") — la
  // vignette ne sert plus que de `placeholderUrl` pendant son chargement
  // (fondu, `MapCanvas`) — donc une seule metadonnee necessaire ici, celle
  // du plein format (`assetId`), jamais celle de la vignette.
  const [asset, setAsset] = useState<AssetRow | null>(null);
  // V3.2-177 : la carte grandit depuis sa place, et y revient.
  const { ouvert: expanded, ouvrir, fermer, styleBloc, styleVue } = useAgrandissement();

  // Ajuste pendant le rendu plutot que dans un effet (react.dev,
  // "Adjusting state when a prop changes").
  const [trackedAssetId, setTrackedAssetId] = useState(assetId);
  if (assetId !== trackedAssetId) {
    setTrackedAssetId(assetId);
    setAsset(null);
  }

  useEffect(() => {
    if (!assetId) return;
    let cancelled = false;
    fetch(`/api/assets/${assetId}/meta`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: AssetRow | null) => {
        if (!cancelled) setAsset(body);
      })
      .catch((erreur) => {
        console.error("Chargement du fond de carte impossible", erreur);
        if (!cancelled) setAsset(null);
      });
    return () => {
      cancelled = true;
    };
  }, [assetId]);

  /** Même liste et même centrage que l'éditeur, en lecture seule : le serveur n'envoie ni couches ni niveaux, donc une liste plate sans pastilles. */
  function choisir(element: ElementCarte) {
    setAllumeId(element.id);
    commandesRef.current?.centrerSur(element.centre);
  }

  function handlePinClick(pin: MapPinMarkerData) {
    const full = mapPins?.find((p) => p.id === pin.id);
    if (full?.refEntity) router.push(`${hrefBase}/${full.refEntity.slug}`);
  }

  function handleRegionClick(region: MapRegionShapeData) {
    const full = mapRegions?.find((r) => r.id === region.id);
    if (full?.refEntity) router.push(`${hrefBase}/${full.refEntity.slug}`);
  }

  if (data.mode === "ref" && !mapSource) {
    return <p className="text-sm italic text-ink-muted">Carte référencée non disponible pour l&apos;instant.</p>;
  }
  if (!assetId || !thumbnailAssetId) {
    return <p className="text-sm italic text-ink-muted">Aucune carte pour l&apos;instant.</p>;
  }
  if (!asset) {
    return <p className="text-sm text-ink-muted">Chargement…</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={ouvrir} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel">
        Agrandir
      </button>
      <div className="@container/bloc" style={styleBloc}>
        <DispositionCarte
          carte={
            <MapCanvas
              imageUrl={`/api/assets/${assetId}`}
              placeholderUrl={`/api/assets/${thumbnailAssetId}`}
              imageWidth={asset.width ?? 1}
              imageHeight={asset.height ?? 1}
              initialView={data.defaultView}
              height={COLLAPSED_HEIGHT}
              commandes
              commandesRef={commandesRef}
              allumeId={allumeId}
              pins={mapPins?.map((p) => ({ id: p.id, x: p.x, y: p.y, label: p.label, size: p.size as MapPinMarkerData["size"], refEntityId: p.ref?.id ?? null }))}
              onPinClick={(p) => setAllumeId(p.id)}
              regions={mapRegions?.map((r) => ({ id: r.id, name: r.name, shape: r.shape, fillColor: r.fillColor, borderColor: r.borderColor }))}
              onRegionClick={(r) => setAllumeId(r.id)}
            />
          }
          liste={
            <CarteListe
              groupes={rangerParCouches([], elementsDepuis(mapPins ?? [], mapRegions ?? []))}
              allumeId={allumeId}
              onChoisir={choisir}
              afficherNiveaux={false}
              titreSource={data.mode === "ref" ? mapSource?.entityName : undefined}
            />
          }
        />
      </div>
      {expanded && (
        <div className="voile-floute fixed inset-0 z-50 flex flex-col bg-scrim p-6" onClick={fermer}>
          <div className="flex min-h-0 flex-1 flex-col gap-2 rounded-lg border border-edge-strong bg-panel p-3" style={styleVue} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-end">
              <button type="button" onClick={fermer} className="rounded-full border border-edge px-2 py-1 text-xs text-ink-muted hover:text-ink">
                ✕
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <MapCanvas
                imageUrl={`/api/assets/${assetId}`}
                placeholderUrl={`/api/assets/${thumbnailAssetId}`}
                imageWidth={asset.width ?? 1}
                imageHeight={asset.height ?? 1}
                initialView={data.defaultView}
                height="100%"
                pins={mapPins?.map((p) => ({ id: p.id, x: p.x, y: p.y, label: p.label, size: p.size as MapPinMarkerData["size"], refEntityId: p.ref?.id ?? null }))}
                onPinClick={handlePinClick}
                regions={mapRegions?.map((r) => ({ id: r.id, name: r.name, shape: r.shape, fillColor: r.fillColor, borderColor: r.borderColor }))}
                onRegionClick={handleRegionClick}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
