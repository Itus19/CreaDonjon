"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { cleDeMonTour } from "@/lib/ui/ecranJoueuse";
import { VUE_AUCUN_COMBAT } from "@/lib/ui/combatJoueur";
import { useCombatJoueuse } from "./FournisseurCombatJoueuse";

/**
 * V4-163 — « C'est ton tour » : quand son tour arrive alors qu'elle est ailleurs
 * dans l'app (le wiki, les règles, les notes), une fenêtre la ramène au combat.
 * Montée UNE fois, par la coquille joueuse. Elle ne charge rien et ne sonde
 * rien : elle lit la vue partagée, que le signal temps réel existant met à jour
 * (`useCombatJoueur`). Une fois acquittée (« Dans un instant », ou arrivée sur
 * la page du combat), elle ne revient pas pour le même tour.
 *
 * Aucun effet : « le tour qu'elle a vu » se dérive au rendu (clé du tour).
 * Branchement de V4-162 : une fenêtre de réaction d'un adversaire (la sienne à
 * jouer, hors de son tour) pourra passer par la même clé et le même lien.
 */
export default function FenetreTonTour({ base }: { base: string }) {
  const t = useTranslations("combatJoueur.tonTour");
  const combat = useCombatJoueuse();
  const pathname = usePathname();
  const router = useRouter();
  const cle = cleDeMonTour(combat?.vue ?? VUE_AUCUN_COMBAT, combat?.entityId ?? null);
  const [vue, setVue] = useState<string | null>(null);
  // Sur la page du combat, son tour est vu d'office : en repartant ailleurs, la fenêtre ne le réclame pas.
  if (pathname === base && cle !== null && cle !== vue) setVue(cle);

  return (
    <ConfirmDialog
      open={cle !== null && cle !== vue}
      title={t("titre")}
      message={t("message")}
      confirmLabel={t("aller")}
      cancelLabel={t("plusTard")}
      onConfirm={() => {
        setVue(cle);
        router.push(base);
      }}
      onCancel={() => setVue(cle)}
    />
  );
}
