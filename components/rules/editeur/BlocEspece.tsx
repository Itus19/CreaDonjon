"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import LienRegle from "@/components/rules/LienRegle";
import type { SpeciesTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { PREFIXE_NOUVELLE, type NouvelleAptitude } from "@/src/core/rules/editeurDeFiche";
import { TAILLES, TAILLES_FR, type Taille } from "@/src/core/rules/tailles";
import { FACONS_DE_NAITRE } from "@/src/core/worldgen/longevite";
import { CREATURE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { FACON_DE_NAITRE_FR } from "@/src/i18n/naissancesFr";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille } from "@/components/rules/editeur/Pastilles";

/** Le brouillon du bloc : la donnée stockée, plus les traits nouveaux (jamais stockés : le serveur en fait des fiches). */
type Brouillon = SpeciesTraitsBlockData & { nouvelles?: NouvelleAptitude[] };

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
/** Le libellé anglais que lit la page (`SIZE_LABELS_FR`) : « Medium ». */
const libelleDeTaille = (t: Taille) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * V4-63, PR 4 — l'identité d'une espèce ou d'un lignage (`species_traits`,
 * ADR 0156) : de quelle espèce c'est un lignage, type de créature, tailles au
 * choix, vitesse, longévité, puis ses traits. Comme les aptitudes d'une
 * sous-classe : un trait déjà écrit se cite (lien vers sa fiche, où l'on
 * saisit sa mécanique) ; un trait nouveau s'écrit ici (nom, texte) et
 * devient sa propre fiche à l'enregistrement.
 */
export default function BlocEspece({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.espece");
  const { regles, worldSlug } = useContexteEditeur();
  const d = (data as Brouillon | null) ?? { traits: [] };
  const nouvelles = d.nouvelles ?? [];
  const especes = useMemo(() => regles.filter((r) => r.entryType === "species").map((r) => ({ value: r.key, label: r.name })), [regles]);
  const existants = useMemo(() => regles.filter((r) => r.entryType === "feature" && !d.traits.some((x) => x.key === r.key)).map((r) => ({ value: r.key, label: r.name })), [regles, d.traits]);

  function maj(suivant: Brouillon) {
    onErreurs((suivant.nouvelles ?? []).some((n) => n.name.trim() === "") ? [t("sansNom")] : []);
    onChange(suivant);
  }
  function sans<K extends keyof Brouillon>(cle: K, valeur: Brouillon[K] | undefined): Brouillon {
    const suivant: Brouillon = { ...d, [cle]: valeur };
    if (valeur === undefined || valeur === "") delete suivant[cle];
    return suivant;
  }
  const majNouvelle = (ref: string, patch: Partial<NouvelleAptitude>) => maj({ ...d, nouvelles: nouvelles.map((n) => (n.ref === ref ? { ...n, ...patch } : n)) });
  function ajouterNouveau() {
    let n = nouvelles.length + 1;
    while (nouvelles.some((x) => x.ref === `${PREFIXE_NOUVELLE}${n}`)) n++;
    const ref = `${PREFIXE_NOUVELLE}${n}`;
    maj({ ...d, traits: [...d.traits, { kind: "rule", key: ref }], nouvelles: [...nouvelles, { ref, name: "", text: "" }] });
  }
  const tailles = d.sizes ?? [];
  const basculerTaille = (taille: Taille) => {
    const deja = tailles.some((s) => s.size === taille);
    const suivantes = deja ? tailles.filter((s) => s.size !== taille) : [...tailles, { label: libelleDeTaille(taille), size: taille }];
    maj(sans("sizes", suivantes.length > 0 ? suivantes : undefined));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("lignageDe")}
          <Dropdown
            value={d.lineage_of?.key ?? ""}
            options={[{ value: "", label: t("aucune") }, ...especes]}
            onChange={(cle) => maj(sans("lineage_of", cle ? { kind: "rule", key: cle } : undefined))}
            aria-label={t("lignageDe")}
            triggerClassName="w-48 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("type")}
          <Dropdown
            value={d.creature_type ?? ""}
            options={[{ value: "", label: t("aucun") }, ...Object.entries(CREATURE_TYPE_LABELS_FR).map(([value, label]) => ({ value, label }))]}
            onChange={(v) => maj(sans("creature_type", v || undefined))}
            aria-label={t("type")}
            triggerClassName="w-40 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </label>
        <ChampNombre
          libelle={t("vitesse")}
          entier
          suffixe={d.speed?.unit === "m" ? "m" : t("pieds")}
          valeur={d.speed?.value}
          onChange={(n) => maj(sans("speed", n === undefined ? undefined : { value: n, unit: d.speed?.unit ?? "ft" }))}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("tailles")}</span>
        <div className="flex flex-wrap gap-1.5">
          {TAILLES.map((taille) => (
            <Pastille key={taille} active={tailles.some((s) => s.size === taille)} onClick={() => basculerTaille(taille)}>
              {TAILLES_FR[taille]}
            </Pastille>
          ))}
        </div>
        {tailles.map((s, i) => (
          <label key={i} className="flex items-center gap-2 text-xs text-ink-soft">
            <span className="w-28">{s.size ? TAILLES_FR[s.size] : s.label}</span>
            <input
              value={s.range ?? ""}
              placeholder={t("fourchetteAide")}
              onChange={(e) => maj({ ...d, sizes: tailles.map((x, k) => (k === i ? (e.target.value ? { ...x, range: e.target.value } : { label: x.label, ...(x.size ? { size: x.size } : {}) }) : x)) })}
              className={`${champ} w-64`}
            />
          </label>
        ))}
      </div>

      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("longevite")}
        <input value={d.lifespan ?? ""} maxLength={200} onChange={(e) => maj(sans("lifespan", e.target.value || undefined))} className={`${champ} w-full`} />
      </label>

      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("ageAdulte")}
        <input
          type="number"
          min={1}
          max={5000}
          value={d.adult_age ?? ""}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (e.target.value === "") maj(sans("adult_age", undefined));
            else if (Number.isInteger(n) && n >= 1 && n <= 5000) maj({ ...d, adult_age: n });
          }}
          className={`${champ} w-28`}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("naissances")}
        <Dropdown
          value={d.births ?? ""}
          options={[{ value: "", label: t("naissancesOrdinaires") }, ...FACONS_DE_NAITRE.map((f) => ({ value: f, label: FACON_DE_NAITRE_FR[f] }))]}
          onChange={(v) => maj(sans("births", FACONS_DE_NAITRE.find((f) => f === v)))}
          aria-label={t("naissances")}
          triggerClassName="w-56 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
        />
      </label>

      <div className="flex flex-col gap-2 border-t border-edge/60 pt-3">
        <span className="text-xs font-medium text-ink-soft">{t("traits")}</span>
        {d.traits.map((tr, i) => {
          const nouveau = nouvelles.find((n) => n.ref === tr.key);
          return (
            <div key={`${tr.key}:${i}`} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
              <div className="flex flex-wrap items-end gap-2">
                {nouveau ? (
                  <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
                    {t("nomTrait")}
                    <input value={nouveau.name} maxLength={200} onChange={(e) => majNouvelle(nouveau.ref, { name: e.target.value })} className={`${champ} w-full`} />
                  </label>
                ) : (
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <LienRegle worldSlug={worldSlug} ruleKey={tr.key} className="text-sm text-ink hover:underline">
                      {regles.find((r) => r.key === tr.key)?.name ?? tr.key}
                    </LienRegle>
                    <span className="text-xs text-ink-muted">{t("surSaFiche")}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => maj({ ...d, traits: d.traits.filter((_, k) => k !== i), nouvelles: nouvelles.filter((n) => n.ref !== tr.key) })}
                  className="pb-1 text-xs text-ink-muted hover:text-danger"
                >
                  {t("retirer")}
                </button>
              </div>
              {nouveau && (
                <textarea value={nouveau.text} rows={3} aria-label={t("texteTrait")} placeholder={t("texteAide")} onChange={(e) => majNouvelle(nouveau.ref, { text: e.target.value })} className={`${champ} w-full`} />
              )}
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={ajouterNouveau} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
            {t("ajouterNouveau")}
          </button>
          {existants.length > 0 && (
            <Dropdown value="" options={[{ value: "", label: t("ajouterExistant") }, ...existants]} onChange={(cle) => cle && maj({ ...d, traits: [...d.traits, { kind: "rule", key: cle }] })} aria-label={t("ajouterExistant")} />
          )}
        </div>
        {nouvelles.length > 0 && <p className="text-xs text-ink-muted">{t("nouveauxAide")}</p>}
      </div>
    </div>
  );
}
