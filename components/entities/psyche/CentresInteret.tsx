"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { INTEREST_LABELS_FR, interestBandLabel, type InterestEntry, type InterestKey } from "@/src/core/psyche/interests";
import { INTIMACY_SITUATIONS, type PersonalityIntimacy } from "@/src/core/schemas/blocks/personality";
import { lignesAffichees, PAS_INTERET, poserInteret, resteReplie } from "@/lib/ui/centresInteret";

/**
 * V3.2-40 — les centres d'intérêt d'une fiche (specs/vie-du-monde.md §10.2).
 * Replié : les cinq plus marqués ; « Tout voir » déroule la liste entière,
 * indifférences comprises. Chaque ligne : le nom, la bande nommée (jamais le
 * nombre), et une jauge quand la fiche se modifie. Pour le MJ, la façade
 * calculée par le moteur (« montre : Dégoût · cache ») sous la ligne.
 *
 * Sans `onChange`, la liste se lit seulement (vue publique, vue joueur).
 */
export function CentresInteret({
  entries,
  onChange,
  voirFacades = false,
  exclure = [],
}: {
  entries: InterestEntry[];
  onChange?: (entries: InterestEntry[]) => void;
  voirFacades?: boolean;
  exclure?: InterestKey[];
}) {
  const t = useTranslations("fiche.psyche.interets");
  const [deplie, setDeplie] = useState(false);
  const lignes = lignesAffichees(entries, deplie, exclure);
  const reste = resteReplie(entries, exclure);
  if (!onChange && entries.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("titre")}</span>
      {lignes.length === 0 && <p className="text-xs text-ink-muted">{t("aucun")}</p>}
      <ul className="flex flex-col gap-1">
        {lignes.map((e) => (
          <li key={e.key} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-ink-soft">{INTEREST_LABELS_FR[e.key]}</span>
              {onChange && (
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={PAS_INTERET}
                  value={e.value}
                  onChange={(ev) => onChange(poserInteret(entries, e.key, Number(ev.target.value)))}
                  aria-label={t("regler", { interet: INTEREST_LABELS_FR[e.key] })}
                  aria-valuetext={interestBandLabel(e.value)}
                  className="w-32 accent-[var(--accent)]"
                />
              )}
              <span className={`w-24 text-right text-xs ${e.value === 0 ? "text-ink-muted" : e.value > 0 ? "text-ink" : "text-danger"}`}>{interestBandLabel(e.value)}</span>
            </div>
            {voirFacades && (e.shown != null || e.posture) && (
              <span className="pl-2 text-xs text-ink-muted">
                {e.shown != null && t("montre", { bande: interestBandLabel(e.shown) })}
                {e.shown != null && e.posture && " · "}
                {e.posture && t(`postures.${e.posture}`)}
              </span>
            )}
          </li>
        ))}
      </ul>
      {reste > 0 && (onChange || entries.length > lignes.length || deplie) && (
        <button type="button" onClick={() => setDeplie((d) => !d)} aria-expanded={deplie} className="self-start text-xs text-accent transition-colors hover:text-accent-hover hover:underline">
          {deplie ? t("replier") : t("toutVoir", { n: reste })}
        </button>
      )}
    </div>
  );
}

/** Une jauge bipolaire nommée à ses deux bouts (pudeur ↔ liberté, engagement ↔ légèreté). */
function JaugeIntime({ label, gauche, droite, value, onChange }: { label: string; gauche: string; droite: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink-soft">
      <span className="w-20 text-right">{gauche}</span>
      <input type="range" min={-100} max={100} step={PAS_INTERET} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="w-32 accent-[var(--accent)]" />
      <span className="w-20">{droite}</span>
    </label>
  );
}

/**
 * V3.2-40 — la facette facultative `intimacy` (§10.1) : la situation, et deux
 * jauges. Absente, un bouton l'ajoute ; « Retirer » la vide. Réservée à
 * l'éditeur : elle ne part jamais à un lecteur qui n'est pas MJ.
 */
export function IntimiteChamps({ value, onChange }: { value: PersonalityIntimacy | null; onChange: (v: PersonalityIntimacy | null) => void }) {
  const t = useTranslations("fiche.psyche.intimite");
  if (!value) {
    return (
      <button type="button" onClick={() => onChange({ situation: null, modesty: 0, commitment: 0 })} className="self-start text-xs text-accent transition-colors hover:text-accent-hover hover:underline">
        {t("ajouter")}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-edge bg-panel-sunken p-2.5">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-xs uppercase tracking-wider text-ink-muted">{t("titre")}</span>
        <button type="button" onClick={() => onChange(null)} className="text-xs text-ink-muted transition-colors hover:text-danger">
          {t("retirer")}
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs text-ink-soft">
        {t("situation")}
        <select
          value={value.situation ?? ""}
          onChange={(e) => onChange({ ...value, situation: e.target.value === "" ? null : (e.target.value as PersonalityIntimacy["situation"]) })}
          className="rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink"
        >
          <option value="">{t("situationInconnue")}</option>
          {INTIMACY_SITUATIONS.map((s) => (
            <option key={s} value={s}>
              {t(`situations.${s}`)}
            </option>
          ))}
        </select>
      </label>
      <JaugeIntime label={t("pudeurLiberte")} gauche={t("pudeur")} droite={t("liberte")} value={value.modesty} onChange={(modesty) => onChange({ ...value, modesty })} />
      <JaugeIntime label={t("engagementLegerete")} gauche={t("engagement")} droite={t("legerete")} value={value.commitment} onChange={(commitment) => onChange({ ...value, commitment })} />
    </div>
  );
}
