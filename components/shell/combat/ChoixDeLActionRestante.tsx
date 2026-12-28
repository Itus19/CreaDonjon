"use client";

import { useTranslations } from "next-intl";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import type { ActionRestanteCorps } from "@/lib/ui/initiativeApi";
import { PASTILLE_DE_CHOIX } from "@/components/shell/initiative/RangeeDAction";
import type { OptionsDesActions } from "@/src/server/services/combatActionsRestantes";

/**
 * V4-90 (esquisse A, choix de l'auteur) — le choix que déplie « Influencer ▸ »,
 * « Étudier ▸ » ou « Utiliser ▸ » sous sa rangée : la créature et la compétence,
 * la créature étudiée, l'outil et son usage (ou l'interaction gratuite). Les
 * options sont lues à la première ouverture seulement, par l'appelant
 * (une lecture, docs/QUOTAS.md) ; le serveur lance le dé et fixe le DD (règle 8).
 */
export default function ChoixDeLActionRestante({
  branche,
  estMj,
  occupe,
  options,
  onJouer,
}: {
  branche: "influencer" | "etudier" | "utiliser";
  estMj: boolean;
  occupe: boolean;
  /** `null` : pas encore lues. */
  options: OptionsDesActions | null;
  onJouer: (action: ActionRestanteCorps) => void;
}) {
  const t = useTranslations("voletCombat");
  if (options === null) return <p className="text-xs text-ink-muted">{t("restantes.chargement")}</p>;
    if (branche === "influencer") {
      const cibles = options.cibles.filter((c) => c.influences.length > 0);
      return cibles.length === 0 ? (
          <p className="text-xs text-ink-muted">{t("restantes.aucuneCible")}</p>
        ) : (
          cibles.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-1">
              <span className="text-xs font-medium text-ink">{c.label}</span>
              {c.influences.map((skill) => (
                <button key={skill} type="button" disabled={occupe} className={PASTILLE_DE_CHOIX} onClick={() => onJouer({ kind: "influence", cibleId: c.id, skill: skill as "persuasion" })}>
                  {SKILL_LABELS_FR[skill]}
                </button>
              ))}
              {estMj && (
                <>
                  <button type="button" disabled={occupe} className={PASTILLE_DE_CHOIX} onClick={() => onJouer({ kind: "influence", cibleId: c.id, skill: "persuasion", disposition: "disposee" })}>
                    {t("restantes.accepte")}
                  </button>
                  <button type="button" disabled={occupe} className={PASTILLE_DE_CHOIX} onClick={() => onJouer({ kind: "influence", cibleId: c.id, skill: "persuasion", disposition: "reticente" })}>
                    {t("restantes.refuse")}
                  </button>
                </>
              )}
            </div>
          ))
        );
    } else if (branche === "etudier") {
      const cibles = options.cibles.filter((c) => c.etude !== null);
      return cibles.length === 0 ? (
          <p className="text-xs text-ink-muted">{t("restantes.aucuneCible")}</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {cibles.map((c) => (
              <button key={c.id} type="button" disabled={occupe} className={PASTILLE_DE_CHOIX} onClick={() => onJouer({ kind: "study", cibleId: c.id })}>
                {t("restantes.etudierQui", { nom: c.label, competence: c.etude ? SKILL_LABELS_FR[c.etude] : "" })}
              </button>
            ))}
          </div>
        );
    } else {
      return (
        <>
          <div className="flex flex-wrap gap-1">
            <button type="button" disabled={occupe} className={PASTILLE_DE_CHOIX} onClick={() => onJouer({ kind: "interaction" })}>
              {t("restantes.interactionGratuite")}
            </button>
          </div>
          {options.outils.length === 0 && <p className="text-xs text-ink-muted">{t("restantes.aucunOutil")}</p>}
          {options.outils.map((o) => (
            <div key={o.cle} className="flex flex-wrap items-center gap-1">
              <span className="text-xs font-medium text-ink">
                {o.nom}
                {o.maitrise && <span className="text-ink-muted"> · {t("restantes.maitrise")}</span>}
              </span>
              {o.usages.map((u) => (
                <button key={u.cle} type="button" disabled={occupe} className={PASTILLE_DE_CHOIX} onClick={() => onJouer({ kind: "utilize", outil: o.cle, usage: u.cle })}>
                  {t("restantes.usage", { nom: u.nom, dd: u.dd })}
                </button>
              ))}
            </div>
          ))}
        </>
      );
    }
}
