"use client";

import { useEffect, useMemo } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import PileDeDemandes from "@/components/shared/demande/PileDeDemandes";
import { useSauvegardes } from "@/components/shell/SauvegardesProvider";
import { suiteDeReprise, tableFenetre } from "@/lib/ui/demandesDeTable";
import { pileDeLaPage } from "@/lib/ui/pileDeLaTable";
import { agirSurFenetre } from "@/lib/ui/reactionsApi";
import type { DemandeSauvegarde } from "@/lib/ui/sauvegardes";
import { useDeposer } from "./useDeposer";
import { useSauvegardesDeTable } from "./useSauvegardesDeTable";

const AUCUNE: readonly DemandeSauvegarde[] = [];
const sansNom = () => null;
/** Une fenêtre se reprend UNE fois (la base le refuse de toute façon) : celles que cette page a déjà reprises. */
const reprises = new Set<string>();

/**
 * V4-203 — la fenêtre unique des demandes, montée une fois par la coquille de monde : elle s'ouvre d'elle-même et
 * ne voile rien. Elle dépose ici les jets en suspens (partout, section MJ et solo compris : le MJ y continue) et
 * les sauvegardes (hors section MJ, où elles ont leur liste) ; l'écran de combat dépose les siennes où il vit.
 * Tout arrive avec la page puis par le canal unique de `SauvegardesProvider` : aucune lecture ici (docs/CABLAGE.md).
 */
export default function DemandesDeLaPage({ campaignId, worldSlug, userId, isMj }: { campaignId: string | null; worldSlug: string; userId: string | null; isMj: boolean }) {
  const horsMj = !usePathname().startsWith(`/m/${worldSlug}/mj`);
  const t = useTranslations("demande");
  const { aRepondre, fenetres, aReprendre } = useSauvegardes();
  const sauvegardes = useSauvegardesDeTable({ campaignId, vue: "joueuse", liste: horsMj ? aRepondre : AUCUNE, qui: sansNom });
  useDeposer(pileDeLaPage, "sauvegarde", sauvegardes.demandes);

  const jets = useMemo(
    () => (campaignId && userId ? fenetres.flatMap((f) => tableFenetre({ campaignId, vue: isMj ? "mj" : "joueuse", t }, f, { userId, isMj }, (id) => void reprises.add(id))) : []),
    [campaignId, userId, isMj, fenetres, t]
  );
  useDeposer(pileDeLaPage, "fenetre", jets);

  // L'auteur d'un jet reprend sa fenêtre quand elle se ferme sans lui, et lit ce que la reprise a appliqué.
  useEffect(() => {
    if (!campaignId) return;
    for (const f of aReprendre) {
      if (reprises.has(f.id)) continue;
      reprises.add(f.id);
      void agirSurFenetre(campaignId, f.id, { action: "resume" }, t("erreurs.reprise")).then((res) => {
        if (!res.ok) pileDeLaPage.annoncer({ titre: res.erreur, ton: "echec" });
        else if (res.reponse.reprise) pileDeLaPage.annoncer(suiteDeReprise(f.label, res.reponse.reprise, t));
      });
    }
  }, [campaignId, aReprendre, t]);

  return (
    <>
      <PileDeDemandes variante="feuille" pile={pileDeLaPage} />
      {sauvegardes.fenetre}
    </>
  );
}
