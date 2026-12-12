"use client";

import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { initiales } from "@/lib/ui/planCombat";

/**
 * V4-163 (maquette, téléphone) — l'ordre du tour d'une joueuse en bande : un
 * jeton et un nom par participant, le tour en cours en relief, « à toi »
 * sur le sien. Aucun chiffre : ni PV ni CA des autres (la vue filtrée n'en porte
 * pas pour un adversaire, règle 5). Défile à l'horizontale ; ne charge rien.
 */
export default function OrdreDuTourBande({ participants, moiId }: { participants: readonly PlayerCombatParticipant[]; moiId: string | null }) {
  const t = useTranslations("combatJoueur.ecran");
  return (
    <ol aria-label={t("ordreAria")} className="flex shrink-0 gap-1.5 overflow-x-auto rounded-[18px] border border-edge bg-panel p-1.5 backdrop-blur-[var(--blur)]">
      {participants.map((p) => {
        const moi = p.id === moiId;
        return (
          <li
            key={p.id}
            aria-current={p.isCurrent ? "step" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-xs ${
              p.isCurrent ? "border-accent bg-accent/10 font-semibold text-ink" : "border-transparent text-ink-soft"
            } ${p.wound === "down" ? "opacity-60" : ""}`}
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-accent-ink ${p.side === "ally" ? "bg-accent" : "bg-danger"}`}
              aria-hidden="true"
            >
              {initiales(p.label)}
            </span>
            <span className="max-w-[9rem] truncate">{moi ? `${p.label} · ${t("aToi")}` : p.label}</span>
            {p.isCurrent && <span className="sr-only">{t("tourDe", { nom: p.label })}</span>}
          </li>
        );
      })}
    </ol>
  );
}
