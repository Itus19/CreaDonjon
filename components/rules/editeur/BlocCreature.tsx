"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { SPEED_MODES, type SpeedMode } from "@/src/core/rules/vitessesCreature";
import { ABILITIES, ABILITY_LABELS, SKILL_ABILITIES, SKILLS, type Ability } from "@/src/core/rules/sheet";
import { competenceDuNom } from "@/src/core/rules/druide";
import { CREATURE_TYPE_LABELS_FR, DAMAGE_TYPE_LABELS_FR, SIZE_LABELS_FR, SKILL_LABELS_FR } from "@/src/i18n/fr";
import {
  avecSens,
  basculerMot,
  FP_COURANTS,
  fpEcrit,
  maitriseDuFp,
  modificateur,
  nomDeCompetence,
  SENS,
  sensEnMetres,
  TAILLES_CREATURE,
  TYPES_CREATURE,
  typeEcrit,
  typeEtSousType,
} from "@/lib/ui/creatureEditeur";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille } from "@/components/rules/editeur/Pastilles";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const titre = "text-xs font-medium uppercase tracking-wide text-ink-muted";

/** Un entier, négatif et zéro compris (une valeur de caractéristique, un bonus) : `ChampNombre` ne prend que du positif. */
function ChampEntier({ libelle, valeur, onChange, largeur = "w-20" }: { libelle: string; valeur: number | undefined; onChange: (n: number | undefined) => void; largeur?: string }) {
  return (
    <label className={`flex ${largeur} flex-col gap-1 text-xs text-ink-soft`}>
      {libelle}
      <input
        type="number"
        inputMode="numeric"
        step={1}
        value={valeur ?? ""}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          onChange(Number.isFinite(n) ? Math.round(n) : undefined);
        }}
        className={`${champ} w-full font-mech`}
      />
    </label>
  );
}

/**
 * V4-63, PR 6 — le bloc de stats d'une créature (`stat_block`, ADR 0160) :
 * taille et type en pastilles et en liste (le sous-type entre parenthèses,
 * comme le SRD), alignement, CA, PV et dés de vie, FP (le bonus de maîtrise
 * suit, et se corrige), vitesses en mètres, les six caractéristiques, jets de
 * sauvegarde et compétences maîtrisés (le bonus proposé : modificateur +
 * maîtrise), défenses et immunités en pastilles, sens en mètres, langues.
 * Ce que la carte ne saisit pas (formules d'une créature convoquée, PX lus à
 * la source) se garde tel quel.
 */
export default function BlocCreature({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.creature");
  const { regles } = useContexteEditeur();
  const d = data as StatBlockBlockData;
  const etats = useMemo(() => regles.filter((r) => r.entryType === "condition").map((r) => ({ key: r.key, name: r.name })), [regles]);

  function sans<K extends keyof StatBlockBlockData>(cle: K, valeur: StatBlockBlockData[K] | undefined): StatBlockBlockData {
    const suivant: StatBlockBlockData = { ...d, [cle]: valeur };
    if (valeur === undefined || valeur === "") delete suivant[cle];
    return suivant;
  }
  const { type, sousType } = typeEtSousType(d.creature_type);
  const taillesAutres = d.size && !(TAILLES_CREATURE as readonly string[]).includes(d.size) ? [d.size] : [];
  const sens = sensEnMetres(d.senses);
  const vitesse = (mode: SpeedMode, n: number | undefined) => {
    const speed = { ...d.speed, [mode]: n === undefined ? undefined : { value: n, unit: "m" as const } };
    if (n === undefined) delete speed[mode];
    onChange({ ...d, speed });
  };
  function basculerStationnaire() {
    const speed = { ...d.speed };
    if (speed.hover) delete speed.hover;
    else speed.hover = true;
    onChange({ ...d, speed });
  }
  const sauvegarde = (a: Ability) => d.saving_throws?.find((s) => s.ability.toLowerCase().startsWith(a));
  const bonusPropose = (a: Ability) => modificateur(d.abilities[a]) + d.proficiency_bonus;
  const competence = (cle: string) => d.skills?.find((s) => competenceDuNom(s.name) === cle);
  const autresDefenses = (liste: readonly string[] | undefined) => (liste ?? []).filter((x) => !DAMAGE_TYPE_LABELS_FR[x.toLowerCase()]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("taille")}</span>
        <div className="flex flex-wrap gap-1.5">
          {[...TAILLES_CREATURE, ...taillesAutres].map((s) => (
            <Pastille key={s} role="radio" active={d.size === s} onClick={() => onChange({ ...d, size: s })}>
              {SIZE_LABELS_FR[s] ?? s}
            </Pastille>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("type")}
          <Dropdown
            value={type}
            options={[...TYPES_CREATURE.map((v) => ({ value: v, label: CREATURE_TYPE_LABELS_FR[v.toLowerCase()] ?? v })), ...((TYPES_CREATURE as readonly string[]).includes(type) ? [] : [{ value: type, label: type }])]}
            onChange={(v) => onChange({ ...d, creature_type: typeEcrit(v, sousType) })}
            aria-label={t("type")}
            triggerClassName="w-44 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("sousType")}
          <input value={sousType} maxLength={60} placeholder={t("sousTypeAide")} onChange={(e) => onChange({ ...d, creature_type: typeEcrit(type, e.target.value) })} className={`${champ} w-40`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("alignement")}
          <input value={d.alignment ?? ""} maxLength={60} onChange={(e) => onChange(sans("alignment", e.target.value || undefined))} className={`${champ} w-44`} />
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <ChampEntier libelle={t("ca")} valeur={d.armor_class} onChange={(n) => n !== undefined && onChange({ ...d, armor_class: n })} />
        <ChampEntier libelle={t("pv")} valeur={d.hit_points} onChange={(n) => n !== undefined && onChange({ ...d, hit_points: n })} />
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("desDeVie")}
          <input value={d.hit_dice} maxLength={30} placeholder="8d10 + 16" onChange={(e) => onChange({ ...d, hit_dice: e.target.value })} className={`${champ} w-32 font-mech`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("fp")}
          <Dropdown
            value={String(d.challenge_rating)}
            options={FP_COURANTS.map((f) => ({ value: String(f), label: fpEcrit(f) }))}
            onChange={(v) => {
              const fp = Number(v);
              onChange({ ...d, challenge_rating: fp, proficiency_bonus: maitriseDuFp(fp) });
            }}
            aria-label={t("fp")}
            triggerClassName="w-24 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </label>
        <ChampEntier libelle={t("maitrise")} valeur={d.proficiency_bonus} onChange={(n) => n !== undefined && onChange({ ...d, proficiency_bonus: n })} />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={titre}>{t("vitesses")}</span>
        <div className="flex flex-wrap items-end gap-3">
          {SPEED_MODES.map((mode) => (
            <ChampNombre key={mode} libelle={t(`modes.${mode}`)} suffixe="m" valeur={d.speed[mode]?.value} onChange={(n) => vitesse(mode, n)} />
          ))}
          {d.speed.fly && (
            <div className="pb-1">
              <Pastille active={d.speed.hover === true} onClick={basculerStationnaire}>
                {t("stationnaire")}
              </Pastille>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={titre}>{t("caracteristiques")}</span>
        <div className="flex flex-wrap gap-3">
          {ABILITIES.map((a) => (
            <ChampEntier key={a} largeur="w-16" libelle={ABILITY_LABELS[a]} valeur={d.abilities[a]} onChange={(n) => n !== undefined && onChange({ ...d, abilities: { ...d.abilities, [a]: Math.max(1, Math.min(30, n)) } })} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("sauvegardes")}</span>
        <div className="flex flex-wrap items-end gap-3">
          {ABILITIES.map((a) => {
            const s = sauvegarde(a);
            return (
              <div key={a} className="flex items-end gap-1">
                <Pastille
                  active={!!s}
                  onClick={() => {
                    const autres = (d.saving_throws ?? []).filter((x) => x !== s);
                    const liste = s ? autres : [...autres, { ability: a, bonus: bonusPropose(a) }];
                    onChange(sans("saving_throws", liste.length > 0 ? liste : undefined));
                  }}
                >
                  {ABILITY_LABELS[a]}
                </Pastille>
                {s && (
                  <ChampEntier
                    largeur="w-16"
                    libelle={t("bonus")}
                    valeur={s.bonus}
                    onChange={(n) => n !== undefined && onChange({ ...d, saving_throws: (d.saving_throws ?? []).map((x) => (x === s ? { ...x, bonus: n } : x)) })}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("competences")}</span>
        <div className="flex flex-wrap gap-1.5">
          {SKILLS.map((cle) => {
            const s = competence(cle);
            return (
              <Pastille
                key={cle}
                active={!!s}
                onClick={() => {
                  const autres = (d.skills ?? []).filter((x) => x !== s);
                  const liste = s ? autres : [...autres, { name: nomDeCompetence(cle), bonus: bonusPropose(SKILL_ABILITIES[cle]) }];
                  onChange(sans("skills", liste.length > 0 ? liste : undefined));
                }}
              >
                {SKILL_LABELS_FR[cle]}
              </Pastille>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3">
          {(d.skills ?? []).map((s, i) => (
            <ChampEntier
              key={`${s.name}:${i}`}
              largeur="w-28"
              libelle={(() => {
                const cle = competenceDuNom(s.name);
                return cle ? SKILL_LABELS_FR[cle] : s.name;
              })()}
              valeur={s.bonus}
              onChange={(n) => n !== undefined && onChange({ ...d, skills: (d.skills ?? []).map((x, k) => (k === i ? { ...x, bonus: n } : x)) })}
            />
          ))}
        </div>
      </div>

      {(["damage_vulnerabilities", "damage_resistances", "damage_immunities"] as const).map((cle) => (
        <div key={cle} className="flex flex-col gap-1.5">
          <span className="text-xs text-ink-soft">{t(`defenses.${cle}`)}</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(DAMAGE_TYPE_LABELS_FR).map(([k, libelle]) => (
              <Pastille key={k} active={(d[cle] ?? []).some((x) => x.toLowerCase() === k)} onClick={() => onChange(sans(cle, basculerMot(d[cle], k)))}>
                {libelle}
              </Pastille>
            ))}
            {autresDefenses(d[cle]).map((x) => (
              <Pastille key={x} active onClick={() => onChange(sans(cle, basculerMot(d[cle], x)))}>
                {x}
              </Pastille>
            ))}
          </div>
        </div>
      ))}

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("immunitesEtats")}</span>
        <div className="flex flex-wrap gap-1.5">
          {etats.map((e) => {
            const pris = (d.condition_immunities ?? []).find((x) => x.toLowerCase() === e.key || x.toLowerCase() === e.name.toLowerCase());
            return (
              <Pastille key={e.key} active={!!pris} onClick={() => onChange(sans("condition_immunities", basculerMot(d.condition_immunities, pris ?? e.key)))}>
                {e.name}
              </Pastille>
            );
          })}
          {(d.condition_immunities ?? [])
            .filter((x) => !etats.some((e) => x.toLowerCase() === e.key || x.toLowerCase() === e.name.toLowerCase()))
            .map((x) => (
              <Pastille key={x} active onClick={() => onChange(sans("condition_immunities", basculerMot(d.condition_immunities, x)))}>
                {x}
              </Pastille>
            ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={titre}>{t("sens")}</span>
        <div className="flex flex-wrap items-end gap-3">
          {SENS.map((s) => (
            <ChampNombre key={s} libelle={t(`lesSens.${s}`)} suffixe="m" valeur={sens.metres[s]} onChange={(n) => onChange(sans("senses", avecSens(d.senses, s, n)))} />
          ))}
          <ChampEntier libelle={t("perceptionPassive")} largeur="w-28" valeur={sens.passive ?? undefined} onChange={(n) => onChange(sans("senses", avecSens(d.senses, "passive_perception", n)))} />
        </div>
      </div>

      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("langues")}
        <input value={d.languages ?? ""} maxLength={300} onChange={(e) => onChange(sans("languages", e.target.value || undefined))} className={`${champ} w-full`} />
      </label>
    </div>
  );
}
