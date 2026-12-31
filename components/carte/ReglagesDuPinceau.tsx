"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { A_DEUX_SENS, type Pinceau, type Reglages } from "@/lib/carte/outilCarte";
import { SOLS_A_PEINDRE, type PalierRetouche } from "@/src/core/schemas/blocks/mapEdits";
import { BIOMES } from "@/src/core/worldgen/biomes";
import { METIERS_DE_CAMPAGNE } from "@/src/core/worldgen/contree/codes";
import { GENRES_DE_LIEU } from "@/src/core/worldgen/history/lieuxAventure";

/** La pastille d'un outil ou d'un pinceau, comme dans la barre du plan de combat (`BarreDuPlan`). */
export const pastille = (allumee: boolean) =>
  `min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${allumee ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`;
const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

function Champ({ nom, children }: { nom: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-ink-soft">
      {nom}
      {children}
    </label>
  );
}

/** V5-14 — ce qu'un pinceau de la carte demande avant de poser, dans le bandeau. */
export default function ReglagesDuPinceau({ palier, pinceau, reglages: r, pages, occupe, onChanger }: { palier: PalierRetouche; pinceau: Pinceau; reglages: Reglages; pages: readonly { id: string; nom: string }[]; occupe: boolean; onChanger: (r: Partial<Reglages>) => void }) {
  const t = useTranslations("retouches");
  const tb = useTranslations("fiche.ville.biomes");
  const tm = useTranslations("solo.carte.contree.metier");
  const nombre = (cle: "population" | "hauteur" | "largeur" | "profondeur" | "angle", min: number, max: number, largeur: string) => (
    <Champ nom={t(`reglage.${cle}`)}>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={r[cle]}
        disabled={occupe}
        onChange={(e) => Number.isFinite(e.target.valueAsNumber) && onChanger({ [cle]: Math.round(Math.min(max, Math.max(0, e.target.valueAsNumber))) })}
        onBlur={() => r[cle] < min && onChanger({ [cle]: min })}
        className={`${CHAMP} ${largeur}`}
      />
    </Champ>
  );
  const liste = <V extends string>(cle: string, valeur: V, options: { value: V; label: string }[], changer: (v: V) => void) => (
    <span className="flex items-center gap-1.5 text-xs text-ink-soft">
      {cle}
      <Dropdown aria-label={cle} value={valeur} options={options} onChange={(v) => changer(v as V)} size="md" disabled={occupe} />
    </span>
  );
  const nom = (
    <Champ nom={t("reglage.nom")}>
      <input type="text" maxLength={120} value={r.nom} disabled={occupe} onChange={(e) => onChanger({ nom: e.target.value })} className={`${CHAMP} w-44`} />
    </Champ>
  );
  const poser = !r.retirer || !A_DEUX_SENS.has(pinceau);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="reglages-du-pinceau">
      {A_DEUX_SENS.has(pinceau) && (
        <span role="group" aria-label={t("sens.titre")} className="flex gap-1">
          {[false, true].map((retirer) => (
            <button key={String(retirer)} type="button" aria-pressed={r.retirer === retirer} disabled={occupe} onClick={() => onChanger({ retirer })} className={pastille(r.retirer === retirer)}>
              {t(retirer ? "sens.retirer" : "sens.poser")}
            </button>
          ))}
        </span>
      )}
      {(pinceau === "ville" || pinceau === "lieu" || pinceau === "renommer") && nom}
      {pinceau === "ville" && nombre("population", 20, 500_000, "w-24")}
      {pinceau === "lien" && poser && liste(t("reglage.lien"), r.lien, (["road", "trail", "sea"] as const).map((v) => ({ value: v, label: t(`lien.${v}`) })), (lien) => onChanger({ lien }))}
      {pinceau === "lieu" && liste(t("reglage.genre"), String(r.genreDeLieu), GENRES_DE_LIEU.map((g, k) => ({ value: String(k), label: t(`lieu.${g}`) })), (v) => onChanger({ genreDeLieu: Number(v) }))}
      {pinceau === "biome" && liste(t("reglage.biome"), r.biome, BIOMES.filter((b) => b !== "marine").map((b) => ({ value: b, label: tb(b) })), (biome) => onChanger({ biome }))}
      {pinceau === "hauteur" && nombre("hauteur", 20, 100, "w-20")}
      {pinceau === "habitat" && liste(t("reglage.genre"), r.habitat, (["village", "hameau"] as const).map((v) => ({ value: v, label: t(`habitat.${v}`) })), (habitat) => onChanger({ habitat }))}
      {pinceau === "habitat" && liste(t("reglage.metier"), r.metier, METIERS_DE_CAMPAGNE.map((m) => ({ value: m, label: tm(m) })), (metier) => onChanger({ metier }))}
      {pinceau === "sol" && liste(t("reglage.sol"), r.sol, SOLS_A_PEINDRE.map((s) => ({ value: s, label: t(`sol.${s}`) })), (sol) => onChanger({ sol }))}
      {pinceau === "pont" && poser && liste(t("reglage.genre"), r.passage, (["pont", "gue"] as const).map((v) => ({ value: v, label: t(`passage.${v}`) })), (passage) => onChanger({ passage }))}
      {pinceau === "epingler" &&
        (pages.length === 0 ? (
          <p className="text-xs text-ink-muted">{t(palier === "ville" ? "sansLieuEnVille" : "sansLieu")}</p>
        ) : (
          liste(t("reglage.page"), r.page, [{ value: "", label: t("reglage.choisir") }, ...pages.map((p) => ({ value: p.id, label: p.nom }))], (page) => onChanger({ page }))
        ))}
      {pinceau === "batiment" && (
        <>
          {nombre("largeur", 3, 80, "w-16")}
          {nombre("profondeur", 3, 80, "w-16")}
          {nombre("angle", 0, 180, "w-16")}
        </>
      )}
    </div>
  );
}
