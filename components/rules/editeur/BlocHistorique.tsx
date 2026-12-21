"use client";

import { useTranslations } from "next-intl";
import RuleEntryAutocomplete from "@/components/blocks/RuleEntryAutocomplete";
import type { BackgroundBlockData } from "@/src/core/schemas/rule-blocks";
import { ABILITIES, ABILITY_LABELS, SKILLS } from "@/src/core/rules/sheet";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import { useOpenRuleToolLink } from "@/components/shell/useOpenRuleToolLink";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastille } from "@/components/rules/editeur/Pastilles";
import { OptionsDEquipement } from "@/components/rules/editeur/Equipement";

const DONS = ["feature"] as const;
const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/**
 * V4-63, PR 4 — un historique (`background`, ADR 0156) : trois
 * caractéristiques en pastilles, le don d'origine (une vraie fiche, cherchée
 * dans les règles du monde), les compétences, l'outil, puis l'équipement de
 * départ A / B, comme l'ancien formulaire (retiré). Un objet « au choix »
 * d'une catégorie du SRD se garde tel quel.
 */
export default function BlocHistorique({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.historique");
  const { regles, worldSlug } = useContexteEditeur();
  const creerDon = useOpenRuleToolLink(worldSlug, "nouveau-don");
  const d = data as BackgroundBlockData;
  const nomDe = (cle: string) => regles.find((r) => r.key === cle)?.name;

  function maj(suivant: BackgroundBlockData) {
    const erreurs: string[] = [];
    if (suivant.ability_scores.length !== 3) erreurs.push(t("troisCaracs"));
    if (!suivant.feat.key || !nomDe(suivant.feat.key)) erreurs.push(t("donInconnu"));
    if (suivant.equipment_options.length === 0) erreurs.push(t("uneOption"));
    onErreurs(erreurs);
    onChange(suivant);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("caracteristiques")}</span>
        <div className="flex flex-wrap gap-1.5">
          {ABILITIES.map((a) => {
            const active = d.ability_scores.includes(a);
            return (
              <Pastille key={a} active={active} onClick={() => maj({ ...d, ability_scores: active ? d.ability_scores.filter((x) => x !== a) : [...d.ability_scores, a].slice(-3) })}>
                {ABILITY_LABELS[a]}
              </Pastille>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("don")}</span>
        <RuleEntryAutocomplete worldSlug={worldSlug} entryTypes={DONS} value={d.feat.key} onChange={(key) => maj({ ...d, feat: { kind: "rule", key } })} placeholder={t("chercherDon")} className={`${champ} w-full`} />
        <p className="text-xs text-ink-muted">
          {t("donAbsent")}{" "}
          <a href={creerDon.href} onClick={creerDon.onClick} className="text-link-rule underline-offset-2 hover:underline">
            {t("creerDon")}
          </a>
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("competences")}</span>
        <div className="flex flex-wrap gap-1.5">
          {SKILLS.map((s) => {
            const active = d.skill_proficiencies.includes(s);
            return (
              <Pastille key={s} active={active} onClick={() => maj({ ...d, skill_proficiencies: active ? d.skill_proficiencies.filter((x) => x !== s) : [...d.skill_proficiencies, s] })}>
                {SKILL_LABELS_FR[s]}
              </Pastille>
            );
          })}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("outil")}
        <input
          value={d.tool_proficiency ?? ""}
          maxLength={120}
          onChange={(e) => {
            const suivant: BackgroundBlockData = { ...d, tool_proficiency: e.target.value };
            if (!e.target.value) delete suivant.tool_proficiency;
            maj(suivant);
          }}
          className={`${champ} w-full`}
        />
      </label>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">{t("equipement")}</span>
        <OptionsDEquipement options={d.equipment_options} onChange={(equipment_options) => maj({ ...d, equipment_options })} />
      </div>
    </div>
  );
}
