"use client";

import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { fractionsAnneauPv } from "@/lib/ui/voletDeCombat";
import AnneauPv from "@/components/shell/initiative/AnneauPv";

/**
 * V4-163 (maquette, téléphone « pas son tour ») — la ligne compacte de SON
 * personnage : bouclier de CA, anneau et chiffre de PV, et « Ma fiche », qui
 * ouvre le volet de combat dans une feuille du bas. Les PV sont ceux que la vue
 * filtrée rend pour son allié (les siens) ; la CA vient de la fiche calculée par la
 * page (`null` tant qu'elle n'est pas là : le bouclier reste creux, jamais « 0 »).
 */
export default function ResumeDeMonPerso({ moi, ca, onOuvrirFiche }: { moi: PlayerCombatParticipant; ca: number | null; onOuvrirFiche: () => void }) {
  const t = useTranslations("combatJoueur.ecran");
  const pv = moi.hp && moi.hp.current !== null && moi.hp.max !== null ? { current: moi.hp.current, max: moi.hp.max, temp: moi.hp.temp } : null;
  const anneau = pv ? fractionsAnneauPv(pv) : null;
  return (
    <div aria-label={t("resumeAria")} className="flex shrink-0 items-center gap-3 rounded-[14px] border border-edge bg-panel px-3 py-1.5">
      <div className="flex flex-col items-center" title={t("caTitre")}>
        <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("ca")}</span>
        <span
          className="flex h-9 w-8 items-center justify-center border-2 border-accent bg-panel-raised font-mech text-sm font-semibold text-ink"
          style={{ clipPath: "polygon(50% 0%, 100% 20%, 100% 55%, 50% 100%, 0% 55%, 0% 20%)" }}
        >
          {ca ?? ""}
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {anneau && <AnneauPv fractions={anneau} taille="h-11 w-11" />}
        <span className="font-mech text-sm text-ink">{pv ? t("pv", { courant: pv.current, max: pv.max }) : t("pvInconnus")}</span>
        {pv && pv.temp > 0 && <span className="text-xs text-hp-temp">+{pv.temp}</span>}
      </div>
      <button
        type="button"
        onClick={onOuvrirFiche}
        className="ml-auto min-h-11 shrink-0 rounded-full border border-edge px-4 py-1 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent"
      >
        {t("maFiche")}
      </button>
    </div>
  );
}
