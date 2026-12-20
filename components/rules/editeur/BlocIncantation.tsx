"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { SPELL_SCHOOLS } from "@/src/core/schemas/rule-blocks/spellBlocks";
import type { SpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { MAGIC_SCHOOL_LABELS_FR } from "@/src/i18n/fr";
import { UNITES_INCANTATION } from "@/lib/ui/editeurDeFiche";
import ChampPortee from "@/components/rules/editeur/ChampPortee";
import ChampZone from "@/components/rules/editeur/ChampZone";
import ChampDuree from "@/components/rules/editeur/ChampDuree";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

const NIVEAUX = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * V4-63 — l'éditeur du bloc `spell_casting` (V4-55) : la carte d'identité du
 * sort. Tout est en listes fermées ou en nombres : plus rien du texte libre
 * que relisait l'ancien formulaire (« 36 mètres »).
 */
export default function BlocIncantation({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.incantation");
  const { regles } = useContexteEditeur();
  const sc = data as SpellCastingBlockData;
  const maj = (c: Partial<SpellCastingBlockData>) => onChange({ ...sc, ...c });
  const classes = regles.filter((r) => r.entryType === "class");
  const avecMateriel = sc.components.includes("M");

  return (
    <div className="flex flex-col gap-3">
      <Pastilles libelle={t("niveau")} valeur={sc.level} options={NIVEAUX.map((n) => ({ value: n, label: n === 0 ? t("tourDeMagie") : String(n) }))} onChange={(level) => maj({ level })} />
      <label className="flex w-60 flex-col gap-1 text-xs text-ink-soft">
        {t("ecole")}
        <Dropdown
          value={sc.school}
          options={SPELL_SCHOOLS.map((s) => ({ value: s, label: MAGIC_SCHOOL_LABELS_FR[s] ?? s }))}
          onChange={(school) => maj({ school })}
          size="md"
          aria-label={t("ecole")}
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-ink-soft">{t("classes")}</span>
        <div className="flex flex-wrap gap-1.5">
          {classes.map((c) => (
            <Pastille
              key={c.key}
              active={sc.classes.includes(c.key)}
              onClick={() => maj({ classes: sc.classes.includes(c.key) ? sc.classes.filter((k) => k !== c.key) : [...sc.classes, c.key] })}
            >
              {c.name}
            </Pastille>
          ))}
          {/* Une classe citée par la fiche mais absente du monde reste visible, pour qu'on puisse la retirer. */}
          {sc.classes
            .filter((k) => !classes.some((c) => c.key === k))
            .map((k) => (
              <Pastille key={k} active onClick={() => maj({ classes: sc.classes.filter((x) => x !== k) })}>
                {k}
              </Pastille>
            ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Pastilles
          libelle={t("temps")}
          valeur={sc.casting_time.unit}
          options={UNITES_INCANTATION.map((u) => ({ value: u, label: t(`unites.${u}`) }))}
          onChange={(unit) => maj({ casting_time: { ...sc.casting_time, unit, amount: unit === "minute" || unit === "hour" ? sc.casting_time.amount : 1 } })}
        />
        {(sc.casting_time.unit === "minute" || sc.casting_time.unit === "hour") && (
          <ChampNombre libelle={t("combien")} entier valeur={sc.casting_time.amount} onChange={(n) => n !== undefined && maj({ casting_time: { ...sc.casting_time, amount: n } })} />
        )}
      </div>
      <ChampPortee valeur={sc.range} onChange={(range) => maj({ range })} />
      <ChampZone valeur={sc.area} onChange={(area) => onChange(area ? { ...sc, area } : sansZone(sc))} />
      <ChampDuree valeur={sc.duration} concentration={sc.concentration} onChange={(duration, concentration) => maj({ duration, concentration })} />
      <div className="flex flex-col gap-1">
        <span className="text-xs text-ink-soft">{t("composantes")}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["V", "S", "M"] as const).map((c) => (
            <Pastille
              key={c}
              active={sc.components.includes(c)}
              onClick={() => {
                const components = sc.components.includes(c) ? sc.components.filter((x) => x !== c) : (["V", "S", "M"] as const).filter((x) => x === c || sc.components.includes(x));
                onChange(c === "M" && !components.includes("M") ? { ...sansMateriel(sc), components } : { ...sc, components });
              }}
            >
              {t(`composante.${c}`)}
            </Pastille>
          ))}
          <Pastille active={sc.ritual} onClick={() => maj({ ritual: !sc.ritual })}>
            {t("rituel")}
          </Pastille>
        </div>
      </div>
      {avecMateriel && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-xs text-ink-soft">
            {t("materiel")}
            <input
              value={sc.material?.text ?? ""}
              maxLength={300}
              onChange={(e) => maj({ material: { consumed: false, ...sc.material, text: e.target.value } })}
              className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            />
          </label>
          <ChampNombre libelle={t("prix")} suffixe="po" valeur={sc.material?.cost_gp} onChange={(n) => sc.material && maj({ material: { ...sc.material, cost_gp: n } })} />
          <Pastille active={sc.material?.consumed === true} onClick={() => sc.material && maj({ material: { ...sc.material, consumed: !sc.material.consumed } })}>
            {t("consume")}
          </Pastille>
        </div>
      )}
    </div>
  );
}

function sansZone(sc: SpellCastingBlockData): SpellCastingBlockData {
  const { area: _zone, ...reste } = sc;
  void _zone;
  return reste;
}

function sansMateriel(sc: SpellCastingBlockData): SpellCastingBlockData {
  const { material: _m, ...reste } = sc;
  void _m;
  return reste;
}
