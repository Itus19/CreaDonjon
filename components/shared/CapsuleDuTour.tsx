"use client";

import { useLocale, useTranslations } from "next-intl";
import { libelleMetres, type CapsuleTour } from "@/lib/ui/voletDeCombat";

/**
 * V4-207 — la capsule du tour (`specs/grammaire-des-mecaniques.md` §2.4), la même à la table (en tête du
 * volet de combat) et en solo (au-dessus de la barre « Que fais-tu ? ») : Action, attaques restantes de
 * l'action Attaque ouverte, Bonus, Réaction, Interaction, puis le mouvement restant (barre et
 * « 7,5 / 10,5 m »). Une pastille dépensée reste visible, barrée. Le budget vient du serveur, déjà lu par
 * l'appelant : la capsule ne charge rien.
 */
export default function CapsuleDuTour({
  tour,
  reactionDepensee,
  mouvement = true,
}: {
  tour: CapsuleTour;
  /** `undefined` : on ne sait pas, le point est masqué plutôt que faussement « disponible ». */
  reactionDepensee: boolean | undefined;
  /** Faux quand la vitesse de la créature n'est pas connue. */
  mouvement?: boolean;
}) {
  const t = useTranslations("voletCombat");
  const locale = useLocale();
  const point = (libelle: string, disponible: boolean) => (
    <span className={`inline-flex items-center gap-1 ${disponible ? "text-ink" : "text-ink-muted line-through"}`}>
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full border ${disponible ? "border-accent bg-accent" : "border-edge"}`} />
      {libelle}
      {!disponible && <span className="sr-only"> ({t("depensee")})</span>}
    </span>
  );
  return (
    <section aria-label={t("tourAria")} className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-edge bg-panel-sunken px-3 py-1.5 text-xs">
      {point(t("action"), tour.action)}
      {tour.attaques > 0 && <span className="rounded-full border border-accent px-2 text-accent">{t("attaques", { n: tour.attaques })}</span>}
      {point(t("bonus"), tour.bonus)}
      {reactionDepensee !== undefined && point(t("reaction"), !reactionDepensee)}
      {point(t("interaction"), tour.interaction)}
      <span className="flex-1" />
      {mouvement && (
        <>
          <span role="img" aria-label={t("mouvement")} className="h-1.5 w-12 overflow-hidden rounded-full bg-panel">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${tour.fraction}%` }} />
          </span>
          <b className="font-medium tabular-nums text-ink">{libelleMetres(tour.metresRestants, tour.metresTotal, locale)}</b>
        </>
      )}
    </section>
  );
}
