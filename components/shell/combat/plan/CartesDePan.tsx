"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import type { PanDeMurTouche } from "@/lib/ui/planCombat";
import { abonnerAuPanVise, panVise, viserUnPan } from "@/lib/ui/panDeMurVise";
import { BOUTON_PETIT } from "./dessin";

/**
 * V4-179 (esquisse A) — la carte du pan de mur touché (CA, PV, « Attaquer ce pan »), celle d'une brèche dont le MJ
 * peut faire tomber les voisins, celle d'un mur en couches ; et le pan que l'outil de dés propose en tête des cibles.
 */
export default function CartesDePan({ pan, combatId, onFaireTomber }: { pan: PanDeMurTouche | null; combatId: string; /** V4-181 : le MJ seul ; `rang`, le pan ou la couche qui tombe. */ onFaireTomber: ((objetId: string, rang: number) => void) | null }) {
  const t = useTranslations("planCombat");
  const vise = useSyncExternalStore(abonnerAuPanVise, panVise, () => null);
  return (
    <>
      {pan?.tombe && (
        <div className="flex flex-wrap items-center gap-2" data-testid="plan-pan-tombe">
          <span className="text-ink">{t("panTombeCarte", { nom: pan.label })}</span>
          {onFaireTomber && pan.tombe.voisins.length > 0 && (
            <>
              <span className="text-ink-soft">{t("panVoisinsQuestion")}</span>
              {pan.tombe.voisins.map((r) => (
                <button key={r} type="button" className={BOUTON_PETIT} onClick={() => onFaireTomber(pan.objetId, r)}>
                  {t("panFaireTomber", { n: r + 1 })}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {pan?.couches && (
        <CarteDeCouches
          pan={pan}
          couches={pan.couches}
          onViser={() => viserUnPan({ ...pan, combatId })}
          onDefaire={onFaireTomber && (() => onFaireTomber(pan.objetId, pan.rang))}
        />
      )}
      {pan && !pan.tombe && !pan.couches && (
        <div className="flex flex-wrap items-center gap-2" data-testid="plan-pan">
          <span className="text-ink">
            {pan.ca === null ? t("panTombe", { nom: pan.label }) : t("panCarte", { nom: pan.label, ca: pan.ca, restants: pan.restants, pv: pan.pv })}
          </span>
          <button type="button" className={BOUTON_PETIT} onClick={() => viserUnPan({ ...pan, combatId })}>
            {t(pan.ca === null ? "viserLeMur" : "attaquerCePan")}
          </button>
        </div>
      )}
      {vise && vise.combatId === combatId && (
        <p className="flex flex-wrap items-center gap-2 text-accent" data-testid="plan-pan-vise">
          {t("panVise", { nom: vise.label })}
          <button type="button" className={BOUTON_PETIT} onClick={() => viserUnPan(null)}>
            {t("panOublier")}
          </button>
        </p>
      )}
    </>
  );
}

/**
 * V4-181 (esquisse A) — la carte d'un mur en couches (Mur prismatique) : chaque couche en pastille, les tombées
 * barrées, celle du dessus en tête avec ce qui la défait ; « Attaquer la couche » la met en tête des cibles de
 * l'outil de dés. Le MJ peut la défaire à la main (le sort qui la défait n'a pas de jet ciblé : Passe-muraille,
 * Lumière du jour, Dissipation de la magie).
 */
function CarteDeCouches({ pan, couches, onViser, onDefaire }: { pan: PanDeMurTouche; couches: NonNullable<PanDeMurTouche["couches"]>; onViser: () => void; onDefaire: (() => void) | null }) {
  const t = useTranslations("planCombat");
  const dessus = couches[pan.rang];
  if (!dessus) return null;
  const nomDuMur = pan.label.replace(/, couche [^,]+$/, "");
  const type = (k: string) => (t.has(`coucheType.${k}`) ? t(`coucheType.${k}`) : k);
  const sort = (k: string) => (t.has(`coucheSort.${k}`) ? t(`coucheSort.${k}`) : k);
  const comment = dessus.typeDeDegats ? t("coucheDegats", { restants: pan.restants, type: type(dessus.typeDeDegats) }) : dessus.sorts.map(sort).join(", ");
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="plan-couches">
      <span className="text-ink">{t("coucheCarte", { nom: nomDuMur, ca: pan.ca ?? 0 })}</span>
      <span className="flex flex-wrap items-center gap-1">
        {couches.map((c, i) => (
          <span
            key={c.id}
            className={c.tombee ? "text-ink-soft line-through" : i === pan.rang ? "rounded border border-accent px-1 font-semibold text-ink" : "text-ink-soft"}
            data-testid={`plan-couche-${c.id}`}
          >
            {c.tombee ? `✕ ${c.label}` : i === pan.rang ? `${c.label} (${comment})` : c.label}
          </span>
        ))}
      </span>
      <button type="button" className={BOUTON_PETIT} onClick={onViser}>
        {t(dessus.typeDeDegats ? "attaquerLaCouche" : "viserLaCouche", { c: dessus.label })}
      </button>
      {onDefaire && (
        <button type="button" className={BOUTON_PETIT} onClick={onDefaire}>
          {t("defaireLaCouche", { c: dessus.label })}
        </button>
      )}
    </div>
  );
}
