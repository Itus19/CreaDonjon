"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { Section } from "@/components/solo/reglages/ReglagesPartie";
import { CALENDAR_PRESET_KEYS, CALENDAR_PRESETS, type CalendarPresetKey } from "@/src/core/calendar/presets";
import { seasonOfDate, type StartDateChoice } from "@/src/core/calendar/startDate";
import { formatGameDate } from "@/src/core/calendar/formatDate";
import { weekdayNameForDate } from "@/src/core/calendar/weekday";
import { SEASONS } from "@/src/core/weather/season";
import { calendrierDeLaPartie, type TempsDeLaPartie } from "@/lib/solo/nouvellePartie";

const CHAMP = "rounded-md border border-edge bg-transparent px-2.5 py-1.5 text-sm text-ink outline-none";
const MODES = ["random", "season", "exact"] as const;

function pastille(actif: boolean): string {
  return `rounded-full border px-3 py-1.5 text-sm transition-colors ${actif ? "border-accent bg-accent/10 text-ink" : "border-edge text-ink hover:bg-panel-raised"}`;
}

/**
 * V3.2-184 — La section « Le temps » de l'écran « Nouvelle partie »
 * (esquisse A choisie par l'auteur, 7 décembre 2026, avec un curseur pour
 * l'âge du monde) : le modèle de calendrier, la date de départ (au hasard,
 * dans une saison, ou précise), et pour une carte importée, l'âge du monde.
 * L'aperçu est calculé comme le serveur le fera (`calendrierDeLaPartie`) :
 * même graine, même date. Un monde copié garde son calendrier et son histoire.
 */
export default function SectionTemps({
  source,
  temps,
  onChange,
  graine,
  anneeCarte,
  ageMonde,
  onAgeMonde,
  ageMinimum,
  ageBornes,
}: {
  source: "vierge" | "monde" | "carte";
  temps: TempsDeLaPartie;
  onChange: (temps: TempsDeLaPartie) => void;
  /** La graine du monde si elle est valable, sinon `null` (l'aperçu attend). */
  graine: number | null;
  /** L'année présente de la carte lue, `null` tant qu'aucune carte n'est lue. */
  anneeCarte: number | null;
  ageMonde: number;
  onAgeMonde: (ans: number) => void;
  /** La durée qui couvre la plus vieille guerre de la carte lue. */
  ageMinimum: number | null;
  ageBornes: { min: number; max: number };
}) {
  const t = useTranslations("partie.temps");
  if (source === "monde") {
    return (
      <Section titre={t("titre")}>
        <p className="text-xs text-ink-muted">{t("copie")}</p>
      </Section>
    );
  }

  const forme = CALENDAR_PRESETS[temps.calendrier];
  const depart = temps.depart;
  const changerDepart = (d: StartDateChoice) => onChange({ ...temps, depart: d });
  // Changer de calendrier garde la date précise : `startDate` la ramène dans le mois s'il est plus court.
  const changerCalendrier = (calendrier: CalendarPresetKey) => onChange({ ...temps, calendrier });
  const apercu = graine !== null && (source === "vierge" || anneeCarte !== null) ? calendrierDeLaPartie(temps, graine) : null;
  const date = apercu?.currentDate ?? null;
  const jourSemaine = apercu && date ? weekdayNameForDate(date, apercu) : null;
  const dateTexte = apercu && date ? `${jourSemaine ? `${jourSemaine.toLowerCase()} ` : ""}${formatGameDate(date, apercu)}` : null;
  const moisExact = depart.mode === "exact" ? Math.min(depart.month, forme.months.length) : 1;
  const joursDuMois = forme.months[moisExact - 1]?.days ?? 30;
  const ageCouvreTout = ageMinimum !== null && ageMinimum > ageMonde;

  return (
    <Section titre={t("titre")}>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t("calendrier")}</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("calendrier")}>
          {CALENDAR_PRESET_KEYS.map((cle) => (
            <button
              key={cle}
              type="button"
              role="radio"
              aria-checked={temps.calendrier === cle}
              onClick={() => changerCalendrier(cle)}
              className={`flex flex-col rounded-md border px-3 py-2 text-left text-sm transition-colors ${temps.calendrier === cle ? "border-accent bg-accent/10" : "border-edge hover:bg-panel-raised"}`}
            >
              <span className="text-ink">
                {t(cle)}
                {cle === "gregorian" && <span className="text-ink-muted"> ({t("parDefaut")})</span>}
              </span>
              <span className="text-xs text-ink-muted">{t(`${cle}Exemple`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-muted">{t("depart")}</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("depart")}>
          {MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={depart.mode === mode}
              onClick={() => changerDepart(mode === "random" ? { mode } : mode === "season" ? { mode, season: "spring" } : { mode, month: 1, day: 1 })}
              className={pastille(depart.mode === mode)}
            >
              {t(`modes.${mode}`)}
            </button>
          ))}
        </div>
        {depart.mode === "season" && (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("modes.season")}>
            {SEASONS.map((season) => (
              <button key={season} type="button" role="radio" aria-checked={depart.season === season} onClick={() => changerDepart({ mode: "season", season })} className={pastille(depart.season === season)}>
                {t(`saisons.${season}`)}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-3">
          {depart.mode === "exact" && (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-ink-muted">{t("jour")}</span>
                <input
                  type="number"
                  min={1}
                  max={joursDuMois}
                  value={Math.min(depart.day, joursDuMois)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 1 && n <= joursDuMois) changerDepart({ ...depart, day: n });
                  }}
                  className={`${CHAMP} w-20`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-ink-muted">{t("mois")}</span>
                <Dropdown
                  value={String(moisExact)}
                  options={forme.months.map((m, i) => ({ value: String(i + 1), label: m.name }))}
                  onChange={(v) => changerDepart({ ...depart, month: Number(v) })}
                  aria-label={t("mois")}
                  size="md"
                />
              </label>
            </>
          )}
          {source === "vierge" && (
            <label className="flex flex-col gap-1">
              <span className="text-xs text-ink-muted">{t("annee")}</span>
              <input
                type="number"
                step={1}
                value={temps.annee}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isInteger(n) && Math.abs(n) <= 100_000) onChange({ ...temps, annee: n });
                }}
                className={`${CHAMP} w-24 tabular-nums`}
              />
            </label>
          )}
        </div>
        {source === "carte" && <p className="text-xs text-ink-muted">{anneeCarte !== null ? t("anneeCarte", { annee: anneeCarte }) : t("anneeCarteAttente")}</p>}
        {date && dateTexte && (
          <p className="text-sm text-ink-soft">
            {t("apercu", { date: dateTexte, saison: t(`saisonsApercu.${seasonOfDate(date, forme)}`) })}
            {depart.mode !== "exact" && <span className="text-xs text-ink-muted"> {t("apercuHasard")}</span>}
          </p>
        )}
      </div>

      {source === "carte" && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("age", { ans: ageMonde.toLocaleString("fr-CH") })}</span>
          <input type="range" min={ageBornes.min} max={ageBornes.max} step={10} value={ageMonde} onChange={(e) => onAgeMonde(Number(e.target.value))} className="w-full accent-accent" />
          <span className="flex justify-between text-xs text-ink-muted">
            <span>{t("ageMin", { ans: ageBornes.min.toLocaleString("fr-CH") })}</span>
            <span>{t("ageMax", { ans: ageBornes.max.toLocaleString("fr-CH") })}</span>
          </span>
          <span className="text-xs text-ink-muted">{t("ageAide")}</span>
          {ageCouvreTout && <span className="text-xs text-ink-muted">{t("ageCouvre", { ans: ageMinimum.toLocaleString("fr-CH") })}</span>}
        </label>
      )}
    </Section>
  );
}
