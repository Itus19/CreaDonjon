"use client";

import { useTranslations } from "next-intl";

/**
 * V4-95 (esquisse A) — sur la ligne du sac : la pastille pointillée « non
 * identifié », les gestes « Étudier » (un Repos court passé dessus) et
 * « Goûter » (une potion), et la pastille rouge « maudit » quand la
 * malédiction est connue. Côté MJ d'une table (esquisse D) : la case
 * « inconnu de… », qui dit si la personne connaît l'objet.
 */
export type GesteDIdentification = "short_rest" | "taste";

export default function PastilleObjetInconnu({
  inconnu,
  maudit,
  peutGouter,
  occupe,
  onGeste,
  mj,
}: {
  inconnu: boolean;
  maudit: boolean;
  peutGouter: boolean;
  occupe?: boolean;
  /** Absent : pas de geste (aperçu, MJ qui voit déjà l'objet). */
  onGeste?: (geste: GesteDIdentification) => void;
  /** Le MJ d'une table : la case « inconnu de {nom} ». */
  mj?: { nom: string; onBasculer: () => void };
}) {
  const t = useTranslations("identification");
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {inconnu && !mj && <span className="whitespace-nowrap rounded-full border border-dashed border-accent/70 px-2 py-0.5 text-xs text-accent">{t("nonIdentifie")}</span>}
      {maudit && <span className="whitespace-nowrap rounded-full border border-danger/60 px-2 py-0.5 text-xs text-danger">{t("maudit")}</span>}
      {inconnu && onGeste && !mj && (
        <button type="button" disabled={occupe} onClick={() => onGeste(peutGouter ? "taste" : "short_rest")} title={peutGouter ? t("gouterAide") : t("etudierAide")} className="rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-xs text-accent transition-colors hover:bg-accent/20 disabled:opacity-50">
          {peutGouter ? t("gouter") : t("etudier")}
        </button>
      )}
      {mj && (
        <label className="flex items-center gap-1 whitespace-nowrap text-xs text-gm" title={t("inconnuDeAide")}>
          <input type="checkbox" checked={inconnu} onChange={mj.onBasculer} />
          {t("inconnuDe", { nom: mj.nom })}
        </label>
      )}
    </span>
  );
}
