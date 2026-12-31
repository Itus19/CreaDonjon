"use client";

import { useTranslations } from "next-intl";
import { useMolettePalier } from "@/components/carte/useMolettePalier";

const PIECE = "flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-panel-sunken";

interface PieceConnue {
  nom: string;
  ici: boolean;
  etage?: number;
}

/** V5-13 — les pièces par étage, du rez-de-chaussée vers le haut, la cave ensuite, celles dont on l'ignore à la fin. Un seul groupe : pas de titre. */
function parEtage(pieces: readonly PieceConnue[]): { etage: number | null; pieces: PieceConnue[] }[] {
  const rang = (e: number | null) => (e === null ? 200 : e < 0 ? 100 - e : e);
  const etages = [...new Set(pieces.map((p) => p.etage ?? null))].sort((a, b) => rang(a) - rang(b));
  return etages.map((etage) => ({ etage, pieces: pieces.filter((p) => (p.etage ?? null) === etage) }));
}

/**
 * V5-12 — le palier d'un lieu : ses pièces connues. Celle où l'on est ouvre son
 * plan ; une autre écrit « Je vais dans … » dans « Que fais-tu ? », et le tour
 * décide. D'un lieu où l'on n'est pas, les noms seuls. V5-13 : rangées par étage.
 */
export default function PiecesDuLieu({ lieu, onPlan, onAller, onRemonter }: { lieu: { nom: string; pieces: readonly PieceConnue[] }; onPlan?: (() => void) | undefined; onAller?: ((nom: string) => void) | undefined; onRemonter: () => void }) {
  const t = useTranslations("solo.carte");
  const boite = useMolettePalier<HTMLDivElement>({ onDescendre: () => onPlan?.(), onRemonter });
  const etages = parEtage(lieu.pieces);
  const titreDe = (etage: number | null) => (etages.length < 2 ? null : etage === null ? t("lieu.sansEtage") : t("lieu.etage", { n: etage }));
  return (
    <div ref={boite} className="flex flex-col gap-2">
      {lieu.pieces.length === 0 ? (
        <p className="text-sm text-ink-soft">{t("lieu.aucunePiece")}</p>
      ) : (
        etages.map((g) => (
          <div key={g.etage ?? "inconnu"} className="flex flex-col gap-1.5">
            {titreDe(g.etage) && <h4 className="text-xs text-ink-muted">{titreDe(g.etage)}</h4>}
            <ul className="flex flex-col gap-1.5" aria-label={titreDe(g.etage) ?? t("lieu.pieces", { nom: lieu.nom })}>
              {g.pieces.map((p) => {
                const geste = p.ici ? onPlan : onAller && (() => onAller(p.nom));
                const libelle = (
                  <>
                    <span className="min-w-0 truncate text-ink">{p.nom}</span>
                    {p.ici && <span className="shrink-0 text-xs text-accent">{t("ici")}</span>}
                  </>
                );
                const cadre = p.ici ? "border-accent bg-accent/10" : "border-edge";
                return (
                  <li key={p.nom} aria-current={p.ici ? "location" : undefined}>
                    {geste ? (
                      <button type="button" onClick={geste} {...(p.ici ? { "data-ouvre": "ici" } : {})} className={`${PIECE} ${cadre}`}>
                        {libelle}
                      </button>
                    ) : (
                      <span className={`${PIECE} ${cadre}`}>{libelle}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
      {onPlan && !lieu.pieces.some((p) => p.ici) && (
        <button type="button" data-ouvre="ici" onClick={onPlan} className={`${PIECE} border-accent bg-accent/10 text-ink`}>
          {t("piece.principale")}
          <span className="shrink-0 text-xs text-accent">{t("ici")}</span>
        </button>
      )}
      <p className="text-xs text-ink-muted">{t(onAller ? "lieu.legende" : "lieu.legendeAilleurs")}</p>
    </div>
  );
}
