"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import EmptyState from "@/components/shell/EmptyState";
import CarteDuMonde from "@/components/carte/CarteDuMonde";
import type { MapView } from "@/src/core/worldgen/mapView";
import type { Calques } from "@/lib/carte/calques";

/**
 * V3.2-142 (ADR 0133) — l'onglet Carte du volet Monde : la carte du monde
 * telle que la connaît le personnage. Lue une fois, à l'ouverture de
 * l'onglet (un geste : docs/CABLAGE.md C1), jamais sondée : elle change au
 * rythme des découvertes, et rouvrir l'onglet la relit.
 */

type Etat = { kind: "chargement" } | { kind: "carte"; view: MapView } | { kind: "vide"; message: string } | { kind: "erreur" };

/** `ciel` (V3.2-143) : le lieu, l'heure et la météo de la scène, déjà chargés avec la page. */
export default function OngletCarte({ campaignId, ciel }: { campaignId: string; ciel?: Calques }) {
  const t = useTranslations("solo.carte");
  // Un objet neuf à chaque rendu de la page ne doit pas redessiner pour rien : on suit ses valeurs, par leur texte.
  const cle = ciel ? JSON.stringify(ciel) : "";
  const calques = useMemo(() => (cle ? (JSON.parse(cle) as Calques) : undefined), [cle]);
  const [etat, setEtat] = useState<Etat>({ kind: "chargement" });

  useEffect(() => {
    let annule = false;
    async function lire() {
      try {
        const res = await fetch(`/api/campaigns/${campaignId}/carte`);
        const corps: unknown = await res.json().catch(() => null);
        if (annule) return;
        if (res.ok) setEtat({ kind: "carte", view: corps as MapView });
        else if (res.status === 404 || res.status === 409) {
          const message = corps && typeof corps === "object" && "error" in corps && typeof corps.error === "string" ? corps.error : t("sansCarte");
          setEtat({ kind: "vide", message });
        } else setEtat({ kind: "erreur" });
      } catch (e) {
        console.error("Lecture de la carte du monde en échec", e);
        if (!annule) setEtat({ kind: "erreur" });
      }
    }
    void lire();
    return () => {
      annule = true;
    };
  }, [campaignId, t]);

  if (etat.kind === "chargement") return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
  if (etat.kind === "erreur") return <p className="text-sm text-danger">{t("erreur")}</p>;
  if (etat.kind === "vide") return <EmptyState title={t("sansCarte")} description={etat.message} />;
  if (etat.view.sites.length === 0) return <EmptyState title={t("rienDeConnu")} description={t("rienDeConnuDetail")} />;
  return (
    <div className="flex h-full min-h-80 flex-col gap-2">
      <CarteDuMonde view={etat.view} calques={calques} className="flex-1" />
      <p className="text-xs text-ink-muted">{t("legende")}</p>
    </div>
  );
}
