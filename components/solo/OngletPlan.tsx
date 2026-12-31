"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import EmptyState from "@/components/shell/EmptyState";
import PanneauDuDonjon from "@/components/solo/PanneauDuDonjon";
import PlanDeLaPiece from "@/components/plan/PlanDeLaPiece";
import { retenir, type SouvenirPlan, type VueDuPlanRecue } from "@/lib/plan/dessinPlan";
import { effetsMeteo, type Calques } from "@/lib/carte/calques";

/**
 * V3.2-140 (ADR 0133) — la pièce telle que le personnage la voit ; depuis V5-12,
 * le dernier cran de l'onglet Carte. Lue à l'ouverture du palier et quand la scène change
 * (un tour joué : `cleScene`), jamais sondée (docs/CABLAGE.md C1).
 *
 * Le souvenir des cases déjà vues vit ici, le temps de la partie ouverte : il
 * ne garde que ce que le serveur a déjà envoyé, sans personne dessus.
 * Toucher le plan propose un déplacement : une requête, et la vue d'après
 * revient dans la réponse.
 */

type Etat = { kind: "chargement" } | { kind: "plan"; vue: VueDuPlanRecue } | { kind: "vide"; message: string } | { kind: "erreur" };

function messageDe(corps: unknown): string | null {
  return corps && typeof corps === "object" && "error" in corps && typeof corps.error === "string" ? corps.error : null;
}

export default function OngletPlan({
  campaignId,
  ciel,
  cleScene,
  palier = "piece",
  onPiece,
  onRemonter,
}: {
  campaignId: string;
  ciel?: Calques;
  cleScene: string;
  /** V5-12 : le palier du lieu, dans un donjon, montre ses niveaux et ses gestes sans le plan. */
  palier?: "lieu" | "piece";
  /** V5-12 : le nom de la pièce lue, pour le dernier cran du fil. */
  onPiece?: (nom: string | null) => void;
  onRemonter?: () => void;
}) {
  const t = useTranslations("solo.plan");
  const [etat, setEtat] = useState<Etat>({ kind: "chargement" });
  const [souvenir, setSouvenir] = useState<SouvenirPlan | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const souvenirCourant = useRef<SouvenirPlan | null>(null);
  const direPiece = useRef(onPiece);
  useEffect(() => {
    direPiece.current = onPiece;
  });
  const cleMeteo = ciel ? JSON.stringify(ciel.weather) : "";
  const meteo = useMemo(() => (cleMeteo ? effetsMeteo(JSON.parse(cleMeteo) as Calques["weather"]) : null), [cleMeteo]);

  const recevoir = useCallback((vue: VueDuPlanRecue) => {
    const s = retenir(souvenirCourant.current, vue);
    souvenirCourant.current = s;
    setSouvenir(s);
    setEtat({ kind: "plan", vue });
    direPiece.current?.(vue.piece);
  }, []);
  // V4-359 : quelques pas dans la pièce ne changent rien au niveau, et la réponse ne le redit pas.
  const apresUnPas = useCallback((vue: VueDuPlanRecue, avant: Etat) => recevoir(avant.kind === "plan" && avant.vue.donjon ? { ...vue, donjon: avant.vue.donjon } : vue), [recevoir]);

  useEffect(() => {
    let annule = false;
    async function lire() {
      try {
        const res = await fetch(`/api/campaigns/${campaignId}/plan`);
        const corps: unknown = await res.json().catch(() => null);
        if (annule) return;
        if (res.ok) recevoir(corps as VueDuPlanRecue);
        else if (res.status === 404 || res.status === 409) setEtat({ kind: "vide", message: messageDe(corps) ?? t("sansPlan") });
        else setEtat({ kind: "erreur" });
      } catch (e) {
        console.error("Lecture du plan de la pièce en échec", e);
        if (!annule) setEtat({ kind: "erreur" });
      }
    }
    void lire();
    return () => {
      annule = true;
    };
  }, [campaignId, cleScene, recevoir, t]);

  const deplacer = useCallback(
    async (point: { x: number; y: number }) => {
      setOccupe(true);
      setRefus(null);
      try {
        const res = await fetch(`/api/campaigns/${campaignId}/plan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ x: Math.round(point.x * 100) / 100, y: Math.round(point.y * 100) / 100 }),
        });
        const corps: unknown = await res.json().catch(() => null);
        if (res.ok) apresUnPas(corps as VueDuPlanRecue, etat);
        else setRefus(messageDe(corps) ?? t("refus"));
      } catch (e) {
        console.error("Déplacement sur le plan en échec", e);
        setRefus(t("refus"));
      } finally {
        setOccupe(false);
      }
    },
    [campaignId, apresUnPas, etat, t]
  );

  if (etat.kind === "chargement") return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
  if (etat.kind === "erreur") return <p className="text-sm text-danger">{t("erreur")}</p>;
  if (etat.kind === "vide") return <EmptyState title={t("sansPlan")} description={etat.message} />;
  if (palier === "lieu" && etat.vue.donjon) return <PanneauDuDonjon donjon={etat.vue.donjon} />;
  return (
    <div className="flex h-full min-h-80 flex-col gap-2">
      {etat.vue.donjon && <PanneauDuDonjon donjon={etat.vue.donjon} />}
      <PlanDeLaPiece vue={etat.vue} souvenir={souvenir ?? retenir(null, etat.vue)} meteo={meteo} onDeplacer={deplacer} onRemonter={onRemonter} occupe={occupe} className="flex-1" />
      {refus ? (
        <p role="status" className="text-xs text-danger">
          {refus}
        </p>
      ) : (
        <p className="text-xs text-ink-muted">{t("legende")}</p>
      )}
    </div>
  );
}
