"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { INTEREST_LABELS_FR, interestBandLabel, type InterestEntry, type InterestKey } from "@/src/core/psyche/interests";
import { INTIMACY_SITUATIONS, type PersonalityIntimacy } from "@/src/core/schemas/blocks/personality";
import { lignesAffichees, PAS_INTERET, poserInteret, resteReplie } from "@/lib/ui/centresInteret";
import { ATTRACTION_GENDERS, EMPTY_ORIENTATION, RELATIONAL_STYLES, type AttractionGender, type Orientation } from "@/src/core/psyche/orientation";
import { basculerGenre } from "@/lib/ui/orientation";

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
      <button type="button" onClick={() => onChange({ orientation: EMPTY_ORIENTATION, situation: null, modesty: 0, commitment: 0, nudity_self: 0, nudity_seen: 0 })} className="self-start text-xs text-accent transition-colors hover:text-accent-hover hover:underline">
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
      <OrientationChamps value={value.orientation} onChange={(orientation) => onChange({ ...value, orientation })} />
      <JaugeIntime label={t("pudeurLiberte")} gauche={t("pudeur")} droite={t("liberte")} value={value.modesty} onChange={(modesty) => onChange({ ...value, modesty })} />
      <JaugeIntime label={t("engagementLegerete")} gauche={t("engagement")} droite={t("legerete")} value={value.commitment} onChange={(commitment) => onChange({ ...value, commitment })} />
      <JaugeIntime label={t("nuditePerso")} gauche={t("gene")} droite={t("aisance")} value={value.nudity_self} onChange={(nudity_self) => onChange({ ...value, nudity_self })} />
      <JaugeIntime label={t("nuditeVue")} gauche={t("surprise")} droite={t("habitude")} value={value.nudity_seen} onChange={(nudity_seen) => onChange({ ...value, nudity_seen })} />
    </div>
  );
}

const PASTILLE = "rounded-full border px-2.5 py-0.5 text-xs transition-colors";
const PASTILLE_ON = "border-accent bg-accent/10 text-accent";
const PASTILLE_OFF = "border-edge text-ink-muted hover:bg-panel-raised hover:text-ink";

/**
 * V3.2-65 — une attirance (sexuelle ou romantique) : « Non précisée » (le
 * moteur la tire à graine fixe au besoin), « Personne », ou des genres en
 * pastilles, plus une nuance en texte libre.
 */
export function AttiranceChamps({ label, value, onChange }: { label: string; value: Orientation["sexual"]; onChange: (v: Orientation["sexual"]) => void }) {
  const t = useTranslations("fiche.psyche.intimite.orientation");
  const genres = value.genders;
  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-ink-soft">{label}</span>
        <button type="button" aria-pressed={genres === null} onClick={() => onChange({ ...value, genders: null })} className={`${PASTILLE} ${genres === null ? PASTILLE_ON : PASTILLE_OFF}`}>
          {t("nonPrecisee")}
        </button>
        <button type="button" aria-pressed={genres !== null && genres.length === 0} onClick={() => onChange({ ...value, genders: [] })} className={`${PASTILLE} ${genres !== null && genres.length === 0 ? PASTILLE_ON : PASTILLE_OFF}`}>
          {t("personne")}
        </button>
        {ATTRACTION_GENDERS.map((g: AttractionGender) => {
          const on = genres?.includes(g) ?? false;
          return (
            <button key={g} type="button" aria-pressed={on} onClick={() => onChange({ ...value, genders: basculerGenre(genres, g) })} className={`${PASTILLE} ${on ? PASTILLE_ON : PASTILLE_OFF}`}>
              {t(`genres.${g}`)}
            </button>
          );
        })}
      </div>
      <input
        value={value.note}
        onChange={(e) => onChange({ ...value, note: e.target.value })}
        placeholder={t("nuancePlaceholder")}
        aria-label={t("nuance", { champ: label })}
        maxLength={200}
        className="bg-transparent text-xs text-ink-soft outline-none"
      />
    </div>
  );
}

/** V3.2-65 — l'orientation : sexuelle, romantique, relationnelle (listes fermées plus texte libre). */
function OrientationChamps({ value, onChange }: { value: Orientation; onChange: (v: Orientation) => void }) {
  const t = useTranslations("fiche.psyche.intimite.orientation");
  return (
    <div className="flex flex-col gap-1.5 border-t border-edge pt-1.5">
      <span className="text-xs text-ink-muted">{t("aide")}</span>
      <AttiranceChamps label={t("sexuelle")} value={value.sexual} onChange={(sexual) => onChange({ ...value, sexual })} />
      <AttiranceChamps label={t("romantique")} value={value.romantic} onChange={(romantic) => onChange({ ...value, romantic })} />
      <label className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        {t("relationnelle")}
        <select
          value={value.relational.style ?? ""}
          onChange={(e) => onChange({ ...value, relational: { ...value.relational, style: e.target.value === "" ? null : (e.target.value as Orientation["relational"]["style"]) } })}
          className="rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink"
        >
          <option value="">{t("nonPrecisee")}</option>
          {RELATIONAL_STYLES.map((st) => (
            <option key={st} value={st}>
              {t(`styles.${st}`)}
            </option>
          ))}
        </select>
        <input
          value={value.relational.note}
          onChange={(e) => onChange({ ...value, relational: { ...value.relational, note: e.target.value } })}
          placeholder={t("nuancePlaceholder")}
          aria-label={t("nuance", { champ: t("relationnelle") })}
          maxLength={200}
          className="min-w-0 flex-1 bg-transparent text-xs text-ink-soft outline-none"
        />
      </label>
    </div>
  );
}
