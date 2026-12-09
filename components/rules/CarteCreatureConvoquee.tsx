"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { zActionsBlockData, zStatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { creatureProfile, slotLevelsOfProfile } from "@/src/core/rules/convocation";
import type { SummonedCreatureView } from "@/src/server/services/rules";
import { formuleAuNiveau, texteFormuleProfil, type MotsDuProfil } from "@/lib/ui/convocation";
import { metricizeFeet } from "@/components/rules/blockContentRenderer";
import LienRegle from "@/components/rules/LienRegle";
import { CREATURE_TYPE_LABELS_FR, SIZE_LABELS_FR, SPEED_LABELS_FR } from "@/src/i18n/fr";

/**
 * V4-117 — la carte compacte d'une créature convoquée dans la fiche du sort
 * (esquisse A choisie par l'auteur le 9 décembre) : CA, PV, vitesse,
 * attaques, recalculés pour l'emplacement choisi par le sélecteur, et un lien
 * vers la fiche entière. Le calcul est celui du moteur (`creatureProfile`) ;
 * ce qui dépend du lanceur reste écrit en mots (« votre bonus d'attaque des
 * sorts »), jamais inventé.
 */
export default function CarteCreatureConvoquee({ creature, worldSlug }: { creature: SummonedCreatureView; worldSlug: string }) {
  const t = useTranslations("regles.convocation");
  const stat = zStatBlockBlockData.safeParse(creature.blocks.find((b) => b.blockType === "stat_block")?.data);
  const actions = zActionsBlockData.safeParse(creature.blocks.find((b) => b.blockType === "actions")?.data);
  const niveaux = stat.success ? slotLevelsOfProfile(stat.data) : [];
  const [niveau, setNiveau] = useState<number | null>(niveaux[0] ?? null);
  if (!stat.success) return null;

  const s = stat.data;
  const pf = s.profile_formulas;
  const mots: MotsDuProfil = { niv: t("niv"), refs: { proficiency: t("refMaitrise"), spell_attack_bonus: t("refBonusAttaque"), spell_save_dc: t("refDd") } };
  const profil = niveau !== null ? creatureProfile(s, { "slot.level": niveau }) : null;
  const vitesse = Object.entries(s.speed)
    .map(([k, v]) => `${k === "walk" ? "" : `${SPEED_LABELS_FR[k] ?? k} `}${metricizeFeet(v)}`)
    .join(", ");
  const nature = [SIZE_LABELS_FR[s.size] ?? s.size, CREATURE_TYPE_LABELS_FR[s.creature_type] ?? s.creature_type].join(" · ");

  const lignes: { cle: string; libelle: string; valeur: string; formule?: string }[] = [
    { cle: "ca", libelle: t("ca"), valeur: String(profil?.armor_class ?? s.armor_class), ...(pf?.armor_class ? { formule: texteFormuleProfil(pf.armor_class, mots) } : {}) },
    { cle: "pv", libelle: t("pv"), valeur: String(profil?.hit_points ?? s.hit_points), ...(pf?.hit_points ? { formule: texteFormuleProfil(pf.hit_points, mots) } : {}) },
    { cle: "vitesse", libelle: t("vitesse"), valeur: vitesse },
    ...(pf?.multiattack_count
      ? [{ cle: "multi", libelle: t("attaquesMultiples"), valeur: profil?.multiattack_count != null ? t("attaques", { n: profil.multiattack_count }) : "", formule: texteFormuleProfil(pf.multiattack_count, mots) }]
      : []),
    ...(pf?.attack_bonus ? [{ cle: "attaque", libelle: t("bonusAttaque"), valeur: texteFormuleProfil(pf.attack_bonus, mots) }] : []),
    ...(pf?.save_dc ? [{ cle: "dd", libelle: t("dd"), valeur: texteFormuleProfil(pf.save_dc, mots) }] : []),
  ];

  return (
    <section className="mt-2 rounded-md border border-edge bg-panel-raised/40 p-3" aria-label={`${t("titre")} : ${creature.name}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("titre")}</p>
          <h4 className="font-display text-base text-ink">{creature.name}</h4>
          <p className="text-xs text-ink-muted">{nature}</p>
        </div>
        {niveaux.length > 1 && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("emplacement")}>
            <span className="mr-1 text-xs text-ink-muted">{t("emplacement")}</span>
            {niveaux.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={n === niveau}
                onClick={() => setNiveau(n)}
                className={`mech min-w-7 rounded border px-1.5 py-0.5 text-sm ${n === niveau ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-muted hover:bg-panel-raised"}`}
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </header>

      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
        {lignes.map((l, i) => (
          <div key={l.cle} className={`col-span-2 grid grid-cols-subgrid items-baseline px-1.5 py-1 ${i % 2 === 1 ? "bg-panel-raised/60" : ""}`}>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l.libelle}</dt>
            <dd className="text-ink">
              <span className="mech font-semibold">{l.valeur}</span>
              {l.formule && <span className="ml-2 text-xs text-ink-muted">{l.formule}</span>}
            </dd>
          </div>
        ))}
      </dl>

      {actions.success && (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {actions.data.actions.map((a) => (
            <li key={a.name} className="text-ink">
              <span className="font-semibold">{a.name}.</span>{" "}
              <span className="text-ink-muted">{a.description}</span>
              {niveau !== null && a.damage?.some((d) => JSON.stringify(d.dice).includes("slot.level")) && (
                <span className="mech ml-1 text-accent">
                  ({a.damage.map((d) => formuleAuNiveau(d.dice, niveau, mots)).join(" + ")})
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-2 text-sm">
        <LienRegle worldSlug={worldSlug} ruleKey={creature.entryKey}>
          {t("voirFiche", { nom: creature.name })} →
        </LienRegle>
      </p>
    </section>
  );
}

/**
 * V4-117 — sur la fiche de la créature elle-même : les nombres affichés valent
 * au niveau de base du sort ; cette ligne dit quelles valeurs suivent le niveau.
 */
export function ProfilEnFormules({ statBlock }: { statBlock: unknown }) {
  const t = useTranslations("regles.convocation");
  const stat = zStatBlockBlockData.safeParse(statBlock);
  const pf = stat.success ? stat.data.profile_formulas : undefined;
  if (!pf) return null;
  const mots: MotsDuProfil = { niv: t("niv"), refs: { proficiency: t("refMaitrise"), spell_attack_bonus: t("refBonusAttaque"), spell_save_dc: t("refDd") } };
  const morceaux = [
    pf.armor_class && `${t("ca")} ${texteFormuleProfil(pf.armor_class, mots)}`,
    pf.hit_points && `${t("pv")} ${texteFormuleProfil(pf.hit_points, mots)}`,
    pf.multiattack_count && `${t("attaquesMultiples")} ${texteFormuleProfil(pf.multiattack_count, mots)}`,
    pf.attack_bonus && `${t("bonusAttaque")} ${texteFormuleProfil(pf.attack_bonus, mots)}`,
    pf.save_dc && `${t("dd")} ${texteFormuleProfil(pf.save_dc, mots)}`,
  ].filter((m): m is string => typeof m === "string");
  return (
    <p className="mb-2 text-sm text-ink-muted">
      {t("auNiveau", { n: pf.base_level })} {morceaux.join(" · ")}
    </p>
  );
}
