"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { lireApercuDegagement, tenterDegagement, type ApercuDegagementUi } from "@/lib/ui/degagementApi";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import RangeeDAction from "./RangeeDAction";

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
    <RangeeDAction
      nom={t("degager")}
      puce={apercu ? t("empoignePar", { nom: apercu.agrippeur }) : undefined}
      detail={detail}
      detailEnErreur={erreurApercu !== null}
      boutons={[{ libelle: <>{t("tenter")} ▸</>, onClick: () => void tenter(), inactif: !contexte.enCours || busy || !apercu, raison: contexte.enCours ? undefined : t("jetsApresDebut") }]}
      resultat={resultat}
    />
  );
}
