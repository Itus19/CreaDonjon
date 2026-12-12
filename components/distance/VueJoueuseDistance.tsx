"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Tabs from "@/components/shared/Tabs";
import EcranDeCombatJoueuse from "@/components/shell/combat/EcranDeCombatJoueuse";
import { useCombatJoueuse } from "@/components/shell/combat/FournisseurCombatJoueuse";
import { modeCombat, monParticipant } from "@/lib/ui/combatJoueur";
import { quiOnAttend } from "@/lib/ui/filMele";
import FilMele from "./FilMele";
import SaisieJoueuseDistance from "./SaisieJoueuseDistance";
import { useTableADistanceContexte } from "./TableADistanceContexte";

/**
 * V4-165 — l'écran des joueuses à distance a deux vues : « Récit » (l'écran
 * d'avant, inchangé) et « Bataille » (l'écran de combat de V4-163, dont le
 * journal est devenu le fil de la partie, avec la saisie). La bascule n'existe
 * que pendant un combat en cours et pour qui a réclamé sa fiche ; sinon, l'écran
 * est exactement l'ancien.
 *
 * La vue du combat vient de la coquille joueuse (`FournisseurCombatJoueuse`),
 * les messages du contexte du jeu à distance : ni canal ni lecture de plus.
 * L'écran de bataille n'est monté que dans la vue « Bataille » (sa vue du combat
 * est déjà tenue à jour plus haut).
 *
 * « Montrer le plan » (AD-E8) : le réglage n'existe pas encore ; la joueuse voit
 * le plan comme elle le voit déjà à la table (V4-163), jetons cachés exclus par le serveur.
 */
export default function VueJoueuseDistance({ worldSlug, entityId, entityName, recit }: { worldSlug: string; entityId: string | null; entityName: string; recit: ReactNode }) {
  const t = useTranslations("distance");
  const partage = useCombatJoueuse();
  const { view } = useTableADistanceContexte();
  const [choisie, choisir] = useState<"recit" | "bataille">("recit");
  const vueCombat = partage?.vue;
  const enCombat = vueCombat !== undefined && entityId !== null && modeCombat(vueCombat);
  const vue = enCombat ? choisie : "recit";
  const attendus = quiOnAttend(view.waiting);

  return (
    <>
      {enCombat && (
        <div className="mb-2 flex shrink-0 flex-wrap items-center gap-3">
          <Tabs
            aria-label={t("vuesBataille.aria")}
            value={vue}
            onChange={choisir}
            items={[
              { value: "recit", label: t("vuesBataille.recit") },
              { value: "bataille", label: t("vuesBataille.bataille") },
            ]}
          />
          {vue === "bataille" && attendus.length > 0 && (
            <span className="rounded-full border border-accent bg-accent/10 px-3 py-1 text-xs text-accent" role="status">
              {t("attendNoms", { noms: attendus.join(", ") })}
            </span>
          )}
        </div>
      )}
      <div className={vue === "recit" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>{recit}</div>
      {vue === "bataille" && partage && vueCombat?.kind === "ok" && entityId !== null && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <EcranDeCombatJoueuse
            worldSlug={worldSlug}
            campaignId={partage.campaignId}
            entityId={entityId}
            entityName={entityName}
            combat={vueCombat.combat}
            participants={vueCombat.participants}
            moi={monParticipant(vueCombat.participants, entityId)}
            reperes={null}
            onRelire={() => void partage.relire()}
            aDistance={{
              feed: view.feed,
              rendreLeFil: ({ entrees, erreur }) => <FilMele estMj={false} entrees={entrees} erreur={erreur} saisie={<SaisieJoueuseDistance />} />,
            }}
          />
        </div>
      )}
    </>
  );
}
