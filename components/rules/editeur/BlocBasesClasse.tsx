"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { ClassBasicsBlockData } from "@/src/core/schemas/rule-blocks";
import { ABILITIES, ABILITY_LABELS, SKILLS, type Ability } from "@/src/core/rules/sheet";
import { CLASS_PROFICIENCY_LABELS_FR, SKILL_LABELS_FR } from "@/src/i18n/fr";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

const DES_DE_VIE = [6, 8, 10, 12] as const;
const ARMURES = ["Light Armor", "Medium Armor", "Heavy Armor", "Shields"] as const;
const ARMES = ["Simple Weapons", "Martial Weapons"] as const;
type Lanceur = "aucun" | "full" | "half" | "third" | "pact";
type Prerequis = { ability: Ability; min: number };

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const bouton = "w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised";

/** « Dagues, Rapières » : une liste écrite à la main, séparée par des virgules. */
function listeLue(texte: string): string[] {
  return texte
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * V4-63, PR 7 — l'identité d'une classe (`class_basics`, ADR 0155) : dé de
 * vie et sauvegardes en pastilles, maîtrises (pastilles pour les catégories
 * du livre, le reste écrit à la main), caractéristiques à privilégier dans
 * l'ordre, prérequis de multiclassage, et le genre de lanceur de sorts.
 */
export default function BlocBasesClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.classe.bases");
  const d = data as ClassBasicsBlockData;

  function maj(suivant: ClassBasicsBlockData) {
    const erreurs: string[] = [];
    if (suivant.saving_throw_proficiencies.length === 0) erreurs.push(t("uneSauvegarde"));
    if (suivant.skill_choices && suivant.skill_choices.count > suivant.skill_choices.options.length) erreurs.push(t("tropDeCompetences"));
    onErreurs(erreurs);
    onChange(suivant);
  }
  /** Un champ optionnel : vide, il tombe. */
  function champOptionnel<K extends keyof ClassBasicsBlockData>(cle: K, valeur: ClassBasicsBlockData[K] | undefined, vide: boolean) {
    const suivant = { ...d, [cle]: valeur };
    if (vide) delete suivant[cle];
    maj(suivant);
  }

  const basculer = <T extends string>(liste: readonly T[] | undefined, v: T) => ((liste ?? []).includes(v) ? (liste ?? []).filter((x) => x !== v) : [...(liste ?? []), v]);

  function maitrises(cle: "armor_proficiencies" | "weapon_proficiencies", pastilles: readonly string[]) {
    const liste = d[cle] ?? [];
    const autres = liste.filter((x) => !pastilles.includes(x));
    const ecrire = (suivante: string[]) => champOptionnel(cle, suivante, suivante.length === 0);
    return (
      <div key={cle} className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t(cle === "armor_proficiencies" ? "armures" : "armes")}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {pastilles.map((p) => (
            <Pastille key={p} active={liste.includes(p)} onClick={() => ecrire(basculer(liste, p))}>
              {CLASS_PROFICIENCY_LABELS_FR[p] ?? p}
            </Pastille>
          ))}
          <input
            defaultValue={autres.map((x) => CLASS_PROFICIENCY_LABELS_FR[x] ?? x).join(", ")}
            placeholder={t("autres")}
            aria-label={t("autres")}
            onBlur={(e) => {
              const versAnglais = new Map(Object.entries(CLASS_PROFICIENCY_LABELS_FR).map(([en, fr]) => [fr, en]));
              const lues = listeLue(e.target.value).map((x) => versAnglais.get(x) ?? x);
              ecrire([...liste.filter((x) => pastilles.includes(x)), ...lues]);
            }}
            className={`${champ} min-w-40 flex-1`}
          />
        </div>
      </div>
    );
  }

  const lanceur: Lanceur = d.spellcasting_kind === "pact" ? "pact" : (d.caster_weight?.fraction ?? "aucun");
  function majLanceur(l: Lanceur) {
    const suivant: ClassBasicsBlockData = { ...d };
    delete suivant.spellcasting_kind;
    delete suivant.caster_weight;
    if (l === "pact") suivant.spellcasting_kind = "pact";
    else if (l !== "aucun") suivant.caster_weight = { fraction: l, rounding: d.caster_weight?.rounding ?? "up" };
    maj(suivant);
  }

  // Les prérequis : toutes requises (`all`) ou une au choix (`any`), comme le livre les écrit.
  const prerequis = d.multiclass_prerequisites;
  const mode: "all" | "any" = (prerequis?.any?.length ?? 0) > 0 && (prerequis?.all?.length ?? 0) === 0 ? "any" : "all";
  const conditions: Prerequis[] = [...(prerequis?.all ?? []), ...(prerequis?.any ?? [])] as Prerequis[];
  function majPrerequis(liste: Prerequis[], m = mode) {
    champOptionnel("multiclass_prerequisites", { [m]: liste }, liste.length === 0);
  }

  return (
    <div className="flex flex-col gap-4">
      <Pastilles libelle={t("deDeVie")} valeur={d.hit_die} options={DES_DE_VIE.map((n) => ({ value: n, label: `d${n}` }))} onChange={(hit_die) => maj({ ...d, hit_die })} />

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("sauvegardes")}</span>
        <div className="flex flex-wrap gap-1.5">
          {ABILITIES.map((a) => (
            <Pastille key={a} active={d.saving_throw_proficiencies.includes(a)} onClick={() => maj({ ...d, saving_throw_proficiencies: basculer(d.saving_throw_proficiencies, a) })}>
              {ABILITY_LABELS[a]}
            </Pastille>
          ))}
        </div>
      </div>

      {maitrises("armor_proficiencies", ARMURES)}
      {maitrises("weapon_proficiencies", ARMES)}
      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("outils")}
        <input
          defaultValue={(d.tool_proficiencies ?? []).join(", ")}
          placeholder={t("outilsAide")}
          onBlur={(e) => {
            const lues = listeLue(e.target.value);
            champOptionnel("tool_proficiencies", lues, lues.length === 0);
          }}
          className={`${champ} w-full`}
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-end gap-3">
          <span className="pb-1 text-xs text-ink-soft">{t("competences")}</span>
          <ChampNombre
            libelle={t("combien")}
            valeur={d.skill_choices?.count}
            entier
            onChange={(n) => champOptionnel("skill_choices", n ? { count: n, options: d.skill_choices?.options ?? [] } : undefined, !n)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SKILLS.map((c) => {
            const options = d.skill_choices?.options ?? [];
            return (
              <Pastille
                key={c}
                active={options.includes(c)}
                onClick={() => {
                  const suivantes = basculer(options, c);
                  champOptionnel("skill_choices", { count: d.skill_choices?.count ?? 2, options: suivantes }, suivantes.length === 0);
                }}
              >
                {SKILL_LABELS_FR[c]}
              </Pastille>
            );
          })}
        </div>
        <span className="text-xs text-ink-muted">{t(d.skill_choices ? "competencesAide" : "competencesVide")}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("aPrivilegier")}</span>
        <div className="flex flex-wrap gap-1.5">
          {ABILITIES.map((a) => {
            const rang = (d.suggested_abilities ?? []).indexOf(a);
            return (
              <Pastille
                key={a}
                active={rang !== -1}
                onClick={() => {
                  const suivante = basculer(d.suggested_abilities, a);
                  champOptionnel("suggested_abilities", suivante, suivante.length === 0);
                }}
              >
                {rang !== -1 ? `${rang + 1}. ` : ""}
                {ABILITY_LABELS[a]}
              </Pastille>
            );
          })}
        </div>
        <span className="text-xs text-ink-muted">{t("aPrivilegierAide")}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("multiclassage")}</span>
        {conditions.length > 1 && (
          <Pastilles
            libelle={t("conditions")}
            valeur={mode}
            options={[
              { value: "all", label: t("toutes") },
              { value: "any", label: t("uneAuChoix") },
            ]}
            onChange={(m) => majPrerequis(conditions, m)}
          />
        )}
        {conditions.map((c, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <Dropdown
              value={c.ability}
              options={ABILITIES.map((a) => ({ value: a, label: ABILITY_LABELS[a] }))}
              onChange={(ability) => majPrerequis(conditions.map((x, k) => (k === i ? { ...x, ability: ability as Ability } : x)))}
              aria-label={t("caracteristique")}
            />
            <input
              type="number"
              min={1}
              max={30}
              value={c.min}
              aria-label={t("minimum")}
              onChange={(e) => majPrerequis(conditions.map((x, k) => (k === i ? { ...x, min: Math.min(30, Math.max(1, Math.round(e.target.valueAsNumber || 13))) } : x)))}
              className={`${champ} w-16 font-mech`}
            />
            <button type="button" onClick={() => majPrerequis(conditions.filter((_, k) => k !== i))} className="text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
        ))}
        <button type="button" onClick={() => majPrerequis([...conditions, { ability: "str", min: 13 }])} className={bouton}>
          {t("ajouterCondition")}
        </button>
      </div>

      <Pastilles
        libelle={t("lanceur")}
        valeur={lanceur}
        options={(["aucun", "full", "half", "third", "pact"] as const).map((l) => ({ value: l, label: t(`lanceurs.${l}`) }))}
        onChange={majLanceur}
      />
      {d.caster_weight && d.caster_weight.fraction !== "full" && (
        <Pastilles
          libelle={t("arrondi")}
          valeur={d.caster_weight.rounding}
          options={[
            { value: "up", label: t("arrondis.up") },
            { value: "down", label: t("arrondis.down") },
          ]}
          onChange={(rounding) => maj({ ...d, caster_weight: { ...d.caster_weight!, rounding } })}
        />
      )}
    </div>
  );
}
