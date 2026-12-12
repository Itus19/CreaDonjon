"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { lireApercuDegagement, tenterDegagement, type ApercuDegagementUi } from "@/lib/ui/degagementApi";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

const BOUTON = "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

const empoigne = (p: CombatParticipantRow) => Array.isArray(p.conditions) && p.conditions.some((c) => typeof c === "string" && c.toLowerCase() === "grappled");

/**
 * V4-156 (esquisse A, choix de l'auteur du 12 décembre 2026) — la rangée « Se dégager ▸ » parmi les
 * actions d'un monstre empoigné, à côté des « Lancer ▸ » : la compétence, le bonus et le DD déduits par
 * le serveur ; un clic lance le test (règle 8), et un test réussi ouvre la fenêtre de réaction des PJ
 * (Mots cinglants). Le résultat s'affiche sous la rangée, comme au journal.
 *
 * Coût (docs/QUOTAS.md) : une lecture de l'aperçu quand la rangée s'affiche, seulement pour un monstre
 * empoigné dont le MJ déplie les actions ; aucun sondage.
 */
export default function RangeeDegager({
  contexte,
}: {
  contexte: { acteur: CombatParticipantRow; campaignId: string; combatId: string; enCours: boolean; apresJet: () => void };
}) {
  const t = useTranslations("initiative");
  const visible = empoigne(contexte.acteur);
  const [apercu, setApercu] = useState<ApercuDegagementUi | null>(null);
  const [erreurApercu, setErreurApercu] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{ faits: string[]; erreur: boolean } | null>(null);
  const { campaignId, combatId } = contexte;
  const id = contexte.acteur.id;

  useEffect(() => {
    if (!visible) return;
    let vivant = true;
    lireApercuDegagement(campaignId, combatId, id, t("erreurDegager"))
      .then((a) => vivant && (setApercu(a), setErreurApercu(null)))
      .catch((e: unknown) => {
        console.error("Aperçu du dégagement en échec", e);
        if (vivant) setErreurApercu(e instanceof Error ? e.message : t("erreurDegager"));
      });
    return () => {
      vivant = false;
    };
  }, [visible, campaignId, combatId, id, t]);

  if (!visible) return null;

  async function tenter() {
    setBusy(true);
    try {
      const faits = await tenterDegagement(campaignId, combatId, id, t("erreurDegager"));
      setResultat({ faits, erreur: false });
      contexte.apresJet();
    } catch (e) {
      console.error("Dégagement en échec", e);
      setResultat({ faits: [e instanceof Error ? e.message : t("erreurDegager")], erreur: true });
    } finally {
      setBusy(false);
    }
  }

  const detail = apercu
    ? t("degagerDetail", { competence: t(apercu.competence === "athletics" ? "competenceAthletisme" : "competenceAcrobaties"), bonus: apercu.bonus >= 0 ? `+${apercu.bonus}` : String(apercu.bonus), dd: apercu.dd })
    : (erreurApercu ?? t("chargement"));
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex flex-wrap items-center gap-1.5">
            <b className="truncate text-sm font-semibold text-ink">{t("degager")}</b>
            {apercu && <span className="rounded-full border border-edge px-2 text-xs text-ink-muted">{t("empoignePar", { nom: apercu.agrippeur })}</span>}
          </span>
          <small className={`truncate text-xs ${erreurApercu ? "text-danger" : "text-ink-muted"}`}>{detail}</small>
        </span>
        <button type="button" disabled={!contexte.enCours || busy || !apercu} title={contexte.enCours ? undefined : t("jetsApresDebut")} onClick={() => void tenter()} className={BOUTON}>
          {t("tenter")} ▸
        </button>
      </div>
      {resultat && (
        <p role={resultat.erreur ? "alert" : "status"} className={`ml-3.5 text-xs ${resultat.erreur ? "text-danger" : "text-ink-muted"}`}>
          {resultat.faits.join(" ")}
        </p>
      )}
    </li>
  );
}
