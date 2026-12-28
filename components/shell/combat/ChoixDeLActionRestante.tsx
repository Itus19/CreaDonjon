"use client";

import { useTranslations } from "next-intl";
import { PastilleDeChoix } from "@/components/shell/initiative/RangeeDAction";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import type { ActionRestanteCorps } from "@/lib/ui/initiativeApi";
import type { OptionsDesActions } from "@/src/server/services/combatActionsRestantes";

/**
 * V4-90 (esquisse A, choix de l'auteur), sur la rangée commune depuis V4-206 — le choix que « Influencer ▸ »,
 * « Étudier ▸ » ou « Utiliser ▸ » déplie : la créature et la compétence, la créature étudiée, l'outil et son usage
 * (ou l'interaction gratuite). Le serveur lance le dé et fixe le DD (règle 8).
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
  /** `null` : l'appelant est en train de les lire. */
  options: OptionsDesActions | null;
  onJouer: (action: ActionRestanteCorps) => void;
}) {
  const t = useTranslations("voletCombat.restantes");
  const note = (texte: string) => <p className="text-xs text-ink-muted">{texte}</p>;
  const pastille = (cle: string, libelle: string, action: ActionRestanteCorps) => (
    <PastilleDeChoix key={cle} inactif={occupe} onClick={() => onJouer(action)}>
      {libelle}
    </PastilleDeChoix>
  );
  if (options === null) return note(t("chargement"));

  if (branche === "influencer") {
    const cibles = options.cibles.filter((c) => c.influences.length > 0);
    if (cibles.length === 0) return note(t("aucuneCible"));
    return cibles.map((c) => (
      <div key={c.id} className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-ink">{c.label}</span>
        {c.influences.map((skill) => pastille(skill, SKILL_LABELS_FR[skill], { kind: "influence", cibleId: c.id, skill: skill as "persuasion" }))}
        {estMj && pastille("disposee", t("accepte"), { kind: "influence", cibleId: c.id, skill: "persuasion", disposition: "disposee" })}
        {estMj && pastille("reticente", t("refuse"), { kind: "influence", cibleId: c.id, skill: "persuasion", disposition: "reticente" })}
      </div>
    ));
  }

  if (branche === "etudier") {
    const cibles = options.cibles.filter((c) => c.etude !== null);
    if (cibles.length === 0) return note(t("aucuneCible"));
    return (
      <div className="flex flex-wrap gap-1.5">{cibles.map((c) => pastille(c.id, t("etudierQui", { nom: c.label, competence: c.etude ? SKILL_LABELS_FR[c.etude] : "" }), { kind: "study", cibleId: c.id }))}</div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap gap-1.5">{pastille("interaction", t("interactionGratuite"), { kind: "interaction" })}</div>
      {options.outils.length === 0 && note(t("aucunOutil"))}
      {options.outils.map((o) => (
        <div key={o.cle} className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-ink">
            {o.nom}
            {o.maitrise && <span className="text-ink-muted"> · {t("maitrise")}</span>}
          </span>
          {o.usages.map((u) => pastille(u.cle, t("usage", { nom: u.nom, dd: u.dd }), { kind: "utilize", outil: o.cle, usage: u.cle }))}
        </div>
      ))}
    </>
  );
}
