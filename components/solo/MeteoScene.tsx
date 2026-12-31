"use client";

import { useTranslations } from "next-intl";
import type { SceneView, SceneWeatherView } from "@/lib/solo/types";
import { LIGHTING_LABELS } from "@/components/solo/ScenePanel";

/**
 * ME-5 (specs/meteo.md §9) — la météo de la scène en une ligne : la
 * condition la plus marquante (précipitation, sinon brouillard, sinon ciel),
 * le vent s'il compte, la température et la saison. Dedans ou à l'abri, la
 * ligne dit que c'est le temps du dehors : le personnage n'y est pas.
 *
 * Tout vient du moteur (règle absolue 8) ; ce composant ne fait que libeller.
 */
/** `lumiere` (V3.2-214) : la lumière de la scène, avant la saison ; elle vivait dans la carte « Scène », retirée du fil. */
export default function MeteoScene({ weather, lumiere, className }: { weather: SceneWeatherView; lumiere?: SceneView["lighting"]; className?: string }) {
  const t = useTranslations("solo.meteo");
  const principale =
    weather.precipitation !== "none" ? t(`precipitation.${weather.precipitation}`) : weather.fog ? t("brouillard") : t(`ciel.${weather.sky}`);
  const vent = weather.wind === "wind" || weather.wind === "gale" ? [t(`vent.${weather.wind}`), weather.windFrom ? t(`venu.${weather.windFrom}`) : null].filter(Boolean).join(" ") : null;
  const condition = [principale, vent].filter((p): p is string => p !== null).join(", ");
  const enMinuscule = condition.charAt(0).toLocaleLowerCase("fr") + condition.slice(1);
  const texte =
    weather.exposure === "outdoor"
      ? condition
      : weather.exposure === "indoor"
        ? t("dehors", { condition: enMinuscule })
        : t("abri", { condition: enMinuscule });
  const morceaux = [texte, t("temperature", { n: weather.temperatureC }), lumiere ? LIGHTING_LABELS[lumiere] : null, weather.season ? t(`saison.${weather.season}`) : null].filter(
    (p): p is string => p !== null
  );
  return (
    <span className={className} title={t("titre")}>
      {morceaux.join(" · ")}
    </span>
  );
}
