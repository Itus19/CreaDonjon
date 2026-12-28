"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { PeupleDeCarte } from "@/src/core/worldgen/azgaar/peuples";
import type { EspeceDePeuple } from "@/src/core/worldgen/longevite";

const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised";

/**
 * V4-41 (esquisse A) — l'espèce de chaque peuple de la carte importée : une
 * ligne par peuple, sa liste d'espèces avec ce qu'elles vivent, et deux
 * gestes pour toutes à la fois.
 */
export default function PeuplesDeLaCarte({
  peuples,
  especes,
  choix,
  onChoix,
  onTirer,
  onTousHumains,
}: {
  peuples: readonly PeupleDeCarte[];
  especes: readonly EspeceDePeuple[];
  choix: Readonly<Record<string, string>>;
  onChoix: (peuple: string, espece: string) => void;
  onTirer: () => void;
  onTousHumains: () => void;
}) {
  const t = useTranslations("partie.monde.peuples");
  if (peuples.length === 0 || especes.length === 0) return null;
  const options = especes.map((e) => ({ value: e.key, label: t("option", { espece: e.name, ans: e.lifespan }), labelCourt: e.name }));
  return (
    <div className="flex flex-col gap-2 rounded-md border border-edge px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-ink">{t("titre")}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onTirer} className={BOUTON}>
            {t("tirer")}
          </button>
          <button type="button" onClick={onTousHumains} className={BOUTON}>
            {t("tousHumains")}
          </button>
        </div>
      </div>
      <span className="text-xs text-ink-muted">{t("aide")}</span>
      <ul className="grid max-h-72 grid-cols-1 gap-x-6 gap-y-1.5 overflow-y-auto sm:grid-cols-2">
        {peuples.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm text-ink">{p.name}</span>
              <span className="text-xs text-ink-muted">{t("villes", { n: p.villes })}</span>
            </span>
            <Dropdown value={choix[p.id] ?? ""} onChange={(v) => onChoix(p.id, v)} options={options} aria-label={t("choisir", { peuple: p.name })} />
          </li>
        ))}
      </ul>
    </div>
  );
}
