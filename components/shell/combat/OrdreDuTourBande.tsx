"use client";

import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import type { InfosCombatJoueur } from "@/lib/ui/combatJoueur";
import { initiales } from "@/lib/ui/planCombat";
import { ordreAvecSecondsTours, secondsToursDeLaVue } from "@/lib/ui/secondTour";

/**
 * V4-163 (maquette, téléphone) — l'ordre du tour d'une joueuse en bande : un
 * jeton et un nom par participant, le tour en cours en relief, « à toi »
 * sur le sien. Aucun chiffre : ni PV ni CA des autres (la vue filtrée n'en porte
 * pas pour un adversaire, règle 5). Défile à l'horizontale ; ne charge rien.
 */
export default function OrdreDuTourBande({ participants, moiId, combat }: { participants: readonly PlayerCombatParticipant[]; moiId: string | null; combat: Pick<InfosCombatJoueur, "status" | "turnIndex"> }) {
  const t = useTranslations("combatJoueur.ecran");
  return (
    <ol aria-label={t("ordreAria")} className="flex shrink-0 gap-1.5 overflow-x-auto rounded-[18px] border border-edge bg-panel p-1.5 backdrop-blur-[var(--blur)]">
      {ordreAvecSecondsTours(participants, secondsToursDeLaVue(participants), { turnIndex: combat.turnIndex, enCours: combat.status === "running" }).map((entree) => {
        const p = entree.participant;
        const moi = p.id === moiId;
        return (
          <li
            key={entree.cle}
            aria-current={entree.actif ? "step" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-xs ${
              entree.actif ? `border-accent bg-accent/10 font-semibold text-ink ${entree.second ? "border-dashed" : ""}` : entree.second ? "border-dashed border-accent text-ink-soft" : "border-transparent text-ink-soft"
            } ${p.wound === "down" ? "opacity-60" : ""}`}
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-accent-ink ${p.side === "ally" ? "bg-accent" : "bg-danger"}`}
              aria-hidden="true"
            >
              {initiales(p.label)}
            </span>
            <span className="max-w-[9rem] truncate">{entree.second ? t("secondTourLigne", { nom: p.label }) : moi ? `${p.label} · ${t("aToi")}` : p.label}</span>
            {entree.actif && <span className="sr-only">{t("tourDe", { nom: p.label })}</span>}
          </li>
        );
      })}
    </ol>
  );
}
