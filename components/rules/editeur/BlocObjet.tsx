"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { ItemPropertiesBlockData } from "@/src/core/schemas/rule-blocks";
import { ITEM_RECEIVES } from "@/src/core/schemas/rule-blocks/blocks";
import { ITEM_RARITY_LABELS_FR } from "@/src/i18n/fr";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import { ChampPoids, ChampPrix } from "@/components/rules/editeur/ChampsObjet";

/** Les raretés du livre, dans l'ordre ; une rareté composée du SRD (« Rare (+2)… ») se garde telle quelle. */
const RARETES = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact"] as const;
const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/**
 * V4-63, PR 5 — le bloc unique des objets (`item_properties`, V1-D7) :
 * catégorie, poids et prix (par lot), puis pour un objet magique sa rareté,
 * l'harmonisation (le libellé, et ce que le moteur sait juger : des classes,
 * un lanceur de sorts — ADR 0157 point 5) et ce que la fiche reçoit à
 * l'obtention (l'arme de base d'une Arme +1, le sort d'un parchemin). La
 * capacité ne se montre que sur une monture. Le contenu d'un paquetage et la
 * liste d'artisanat d'un outil se gardent tels quels.
 */
export default function BlocObjet({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.objet");
  const { entryType, regles } = useContexteEditeur();
  const d = (data as ItemPropertiesBlockData | null) ?? {};
  const magique = entryType === "magic_item" || d.rarity !== undefined || d.requires_attunement === true;
  const classes = useMemo(() => regles.filter((r) => r.entryType === "class").map((r) => ({ key: r.key, name: r.name })), [regles]);

  function sans<K extends keyof ItemPropertiesBlockData>(cle: K, valeur: ItemPropertiesBlockData[K] | undefined): ItemPropertiesBlockData {
    const suivant: ItemPropertiesBlockData = { ...d, [cle]: valeur };
    if (valeur === undefined || valeur === "") delete suivant[cle];
    return suivant;
  }
  const par = d.attunement_by;
  function majPar(classesPrises: string[], lanceur: boolean) {
    onChange(sans("attunement_by", classesPrises.length > 0 || lanceur ? { ...(classesPrises.length > 0 ? { classes: classesPrises } : {}), ...(lanceur ? { spellcaster: true as const } : {}) } : undefined));
  }
  const rareteAutre = d.rarity && !(RARETES as readonly string[]).includes(d.rarity) ? d.rarity : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("categorie")}
          <input value={d.category ?? ""} maxLength={120} placeholder={t("categorieAide")} onChange={(e) => onChange(sans("category", e.target.value || undefined))} className={`${champ} w-56`} />
        </label>
        <ChampPoids valeur={d.weight} onChange={(q) => onChange(sans("weight", q))} />
        <ChampPrix valeur={d.cost} onChange={(q) => onChange(sans("cost", q))} />
        <ChampNombre libelle={t("lot")} entier valeur={d.bundle_size} onChange={(n) => onChange(sans("bundle_size", n !== undefined && n >= 2 ? n : undefined))} />
      </div>
      {entryType === "mount" && (
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("capacite")}
          <input value={d.capacity ?? ""} maxLength={120} onChange={(e) => onChange(sans("capacity", e.target.value || undefined))} className={`${champ} w-56`} />
        </label>
      )}

      {magique && (
        <div className="flex flex-col gap-3 border-t border-edge/60 pt-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-ink-soft">{t("rarete")}</span>
            <div className="flex flex-wrap gap-1.5">
              {RARETES.map((r) => (
                <Pastille key={r} role="radio" active={d.rarity === r} onClick={() => onChange(sans("rarity", d.rarity === r ? undefined : r))}>
                  {ITEM_RARITY_LABELS_FR[r] ?? t("artefact")}
                </Pastille>
              ))}
              {rareteAutre && (
                <Pastille role="radio" active onClick={() => onChange(sans("rarity", undefined))}>
                  {rareteAutre}
                </Pastille>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div>
              <Pastille active={d.requires_attunement === true} onClick={() => onChange(d.requires_attunement ? { ...sans("requires_attunement", undefined), attunement_restriction: undefined, attunement_by: undefined } : { ...d, requires_attunement: true })}>
                {t("harmonisation")}
              </Pastille>
            </div>
            {d.requires_attunement && (
              <>
                <label className="flex flex-col gap-1 text-xs text-ink-soft">
                  {t("restriction")}
                  <input value={d.attunement_restriction ?? ""} maxLength={200} placeholder={t("restrictionAide")} onChange={(e) => onChange(sans("attunement_restriction", e.target.value || undefined))} className={`${champ} w-full`} />
                </label>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-ink-soft">{t("restrictionJugee")}</span>
                  <div className="flex flex-wrap gap-1.5">
                    <Pastille active={par?.spellcaster === true} onClick={() => majPar(par?.classes ?? [], !par?.spellcaster)}>
                      {t("lanceur")}
                    </Pastille>
                    {classes.map((c) => {
                      const prise = par?.classes?.includes(c.key) === true;
                      return (
                        <Pastille key={c.key} active={prise} onClick={() => majPar(prise ? (par?.classes ?? []).filter((k) => k !== c.key) : [...(par?.classes ?? []), c.key], par?.spellcaster === true)}>
                          {c.name}
                        </Pastille>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <Pastilles
            libelle={t("recoit")}
            valeur={d.receives ?? ""}
            options={[{ value: "", label: t("rien") }, ...ITEM_RECEIVES.map((r) => ({ value: r, label: t(`recoitDe.${r}`) }))]}
            onChange={(v) => onChange(sans("receives", v === "" ? undefined : v))}
          />
        </div>
      )}
    </div>
  );
}
