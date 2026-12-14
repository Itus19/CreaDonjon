"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import type { ActionRestanteCorps } from "@/lib/ui/initiativeApi";
import type { OptionsDesActions } from "@/src/server/services/combatActionsRestantes";

/**
 * V4-90 (esquisse A, choix de l'auteur) — le bouton « Influencer… »,
 * « Étudier… » ou « Utiliser… » d'une ligne des actions de base, et le choix
 * qu'il déplie sous la ligne : la créature et la compétence, la créature
 * étudiée, l'outil et son usage (ou l'interaction gratuite). Les options sont
 * lues à la première ouverture seulement (une lecture, docs/QUOTAS.md) ; le
 * serveur lance le dé et fixe le DD (règle 8).
 */
export default function ChoixDeLActionRestante({
  branche,
  nom,
  estMj,
  occupe,
  classeBouton,
  options,
  onOuvrir,
  onJouer,
}: {
  branche: "influencer" | "etudier" | "utiliser";
  nom: string;
  estMj: boolean;
  occupe: boolean;
  classeBouton: string;
  /** `null` : pas encore lues ; l'ouverture les demande. */
  options: OptionsDesActions | null;
  onOuvrir: () => void;
  onJouer: (action: ActionRestanteCorps) => void;
}) {
  const t = useTranslations("voletCombat");
  const [ouvert, setOuvert] = useState(false);
  const puce = "rounded-full border border-edge px-2 py-0.5 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";

  function basculer() {
    if (!ouvert && options === null) onOuvrir();
    setOuvert((o) => !o);
  }

  function jouer(action: ActionRestanteCorps) {
    setOuvert(false);
    onJouer(action);
  }

  let contenu: React.ReactNode = null;
  if (ouvert && options === null) contenu = <p className="text-xs text-ink-muted">{t("restantes.chargement")}</p>;
  else if (ouvert && options) {
    if (branche === "influencer") {
      const cibles = options.cibles.filter((c) => c.influences.length > 0);
      contenu =
        cibles.length === 0 ? (
          <p className="text-xs text-ink-muted">{t("restantes.aucuneCible")}</p>
        ) : (
          cibles.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-1">
              <span className="text-xs font-medium text-ink">{c.label}</span>
              {c.influences.map((skill) => (
                <button key={skill} type="button" disabled={occupe} className={puce} onClick={() => jouer({ kind: "influence", cibleId: c.id, skill: skill as "persuasion" })}>
                  {SKILL_LABELS_FR[skill]}
                </button>
              ))}
              {estMj && (
                <>
                  <button type="button" disabled={occupe} className={puce} onClick={() => jouer({ kind: "influence", cibleId: c.id, skill: "persuasion", disposition: "disposee" })}>
                    {t("restantes.accepte")}
                  </button>
                  <button type="button" disabled={occupe} className={puce} onClick={() => jouer({ kind: "influence", cibleId: c.id, skill: "persuasion", disposition: "reticente" })}>
                    {t("restantes.refuse")}
                  </button>
                </>
              )}
            </div>
          ))
        );
    } else if (branche === "etudier") {
      const cibles = options.cibles.filter((c) => c.etude !== null);
      contenu =
        cibles.length === 0 ? (
          <p className="text-xs text-ink-muted">{t("restantes.aucuneCible")}</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {cibles.map((c) => (
              <button key={c.id} type="button" disabled={occupe} className={puce} onClick={() => jouer({ kind: "study", cibleId: c.id })}>
                {t("restantes.etudierQui", { nom: c.label, competence: c.etude ? SKILL_LABELS_FR[c.etude] : "" })}
              </button>
            ))}
          </div>
        );
    } else {
      contenu = (
        <>
          <div className="flex flex-wrap gap-1">
            <button type="button" disabled={occupe} className={puce} onClick={() => jouer({ kind: "interaction" })}>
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
                <button key={u.cle} type="button" disabled={occupe} className={puce} onClick={() => jouer({ kind: "utilize", outil: o.cle, usage: u.cle })}>
                  {t("restantes.usage", { nom: u.nom, dd: u.dd })}
                </button>
              ))}
            </div>
          ))}
        </>
      );
    }
  }

  return (
    <>
      <button type="button" disabled={occupe} aria-expanded={ouvert} onClick={basculer} className={classeBouton}>
        {t("restantes.ouvrir", { nom })}
      </button>
      {ouvert && <div className="order-last flex w-full basis-full flex-col gap-1.5 pt-1">{contenu}</div>}
    </>
  );
}
