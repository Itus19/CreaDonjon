"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import LienRegle from "@/components/rules/LienRegle";
import type { SubclassFeaturesBlockData } from "@/src/core/schemas/rule-blocks";
import { PREFIXE_NOUVELLE, type NouvelleAptitude } from "@/src/core/rules/editeurDeFiche";
import { localizedLabel } from "@/src/core/rules/choices";
import { cleDepuisLibelle } from "@/lib/ui/briquesRegle";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastilles } from "@/components/rules/editeur/Pastilles";

/** Le brouillon du bloc : la donnée stockée, plus les aptitudes nouvelles (jamais stockées : le serveur en fait des fiches). */
type Brouillon = SubclassFeaturesBlockData & { nouvelles?: NouvelleAptitude[] };
type Colonne = NonNullable<SubclassFeaturesBlockData["columns"]>[number];

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/** Une clé de colonne en snake_case, tirée du libellé (`Dés de supériorité` -> `des_de_superiorite`). */
function cleDeColonne(libelle: string, prises: ReadonlySet<string>): string {
  const base = cleDepuisLibelle(libelle).replace(/-/g, "_") || "colonne";
  const sure = /^[a-z]/.test(base) ? base : `c_${base}`;
  let cle = sure;
  for (let n = 2; prises.has(cle); n++) cle = `${sure}_${n}`;
  return cle;
}

/**
 * V4-63, PR 3 — les aptitudes d'une sous-classe par niveau de classe
 * (`subclass_features` v2, ADR 0155) : une ligne par aptitude. Une aptitude
 * déjà écrite est une fiche à part : on la cite (niveau, lien vers sa fiche,
 * où l'on saisit sa mécanique) ; une aptitude nouvelle s'écrit ici (nom et
 * texte) et devient sa propre fiche à l'enregistrement. Puis les colonnes
 * propres de la sous-classe (dés de supériorité…) et leurs valeurs par niveau.
 * L'aperçu lit les noms et textes posés dans `resolved` (jamais stocké).
 */
export default function BlocAptitudesSousClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.aptitudesSousClasse");
  const { regles, worldSlug } = useContexteEditeur();
  const d = (data as Brouillon | null) ?? { features: [] };
  const nouvelles = d.nouvelles ?? [];
  const [clesInitiales] = useState(() => new Set((d.columns ?? []).map((c) => c.key)));
  const aptitudes = useMemo(() => regles.filter((r) => r.entryType === "feature"), [regles]);
  const nomDe = (cle: string) => nouvelles.find((n) => n.ref === cle)?.name || aptitudes.find((a) => a.key === cle)?.name || cle;

  function maj(suivant: Brouillon) {
    const erreurs: string[] = [];
    if (suivant.features.length === 0) erreurs.push(t("aucune"));
    if ((suivant.nouvelles ?? []).some((n) => n.name.trim() === "")) erreurs.push(t("sansNom"));
    if ((suivant.columns ?? []).some((c) => localizedLabel(c.label, "").trim() === "")) erreurs.push(t("colonneSansNom"));
    onErreurs(erreurs);
    const resolved = suivant.features.map((f) => {
      const n = (suivant.nouvelles ?? []).find((x) => x.ref === f.feature);
      return { key: f.feature, level: f.level, name: n?.name || aptitudes.find((a) => a.key === f.feature)?.name || f.feature, description: n?.text ?? "" };
    });
    onChange({ ...suivant, resolved, granted_spells: [], parent_class: null, resource_columns: [] });
  }

  const majNiveau = (i: number, level: number) => maj({ ...d, features: d.features.map((f, k) => (k === i ? { ...f, level } : f)) });
  const majNouvelle = (ref: string, patch: Partial<NouvelleAptitude>) => maj({ ...d, nouvelles: nouvelles.map((n) => (n.ref === ref ? { ...n, ...patch } : n)) });
  function retirer(i: number) {
    const cle = d.features[i]?.feature;
    maj({ ...d, features: d.features.filter((_, k) => k !== i), nouvelles: nouvelles.filter((n) => n.ref !== cle) });
  }
  function ajouterNouvelle() {
    let n = nouvelles.length + 1;
    while (nouvelles.some((x) => x.ref === `${PREFIXE_NOUVELLE}${n}`)) n++;
    const ref = `${PREFIXE_NOUVELLE}${n}`;
    const niveau = Math.max(3, ...d.features.map((f) => f.level));
    maj({ ...d, features: [...d.features, { feature: ref, level: niveau }], nouvelles: [...nouvelles, { ref, name: "", text: "" }] });
  }

  const colonnes = d.columns ?? [];
  const lignes = [...(d.rows ?? [])].sort((a, b) => a.level - b.level);
  function majColonnes(cols: Colonne[], rows = lignes) {
    const cles = new Set(cols.map((c) => c.key));
    const propres = rows.map((r) => ({ ...r, values: Object.fromEntries(Object.entries(r.values).filter(([k]) => cles.has(k))) }));
    const suivant: Brouillon = { ...d, columns: cols.length > 0 ? cols : undefined, rows: cols.length > 0 && propres.length > 0 ? propres : undefined };
    if (!suivant.columns) delete suivant.columns;
    if (!suivant.rows) delete suivant.rows;
    maj(suivant);
  }
  function renommer(i: number, libelle: string) {
    const c = colonnes[i]!;
    // Une colonne déjà écrite garde sa clé (une ressource la lit, `column.<clé>`) ; une neuve la tire de son libellé.
    const key = clesInitiales.has(c.key) ? c.key : cleDeColonne(libelle, new Set(colonnes.filter((_, k) => k !== i).map((x) => x.key)));
    const rows = key === c.key ? lignes : lignes.map((r) => ({ ...r, values: Object.fromEntries(Object.entries(r.values).map(([k, v]) => [k === c.key ? key : k, v])) }));
    majColonnes(colonnes.map((x, k) => (k === i ? { ...x, key, label: { ...x.label, fr: libelle } } : x)), rows);
  }
  function valeur(level: number, cle: string, texte: string) {
    const n = Number(texte);
    const rows = lignes.map((r) => {
      if (r.level !== level) return r;
      const values = { ...r.values };
      if (texte.trim() === "" || !Number.isFinite(n)) delete values[cle];
      else values[cle] = n;
      return { ...r, values };
    });
    majColonnes(colonnes, rows);
  }

  const existantes = aptitudes.filter((a) => !d.features.some((f) => f.feature === a.key)).map((a) => ({ value: a.key, label: a.name }));

  return (
    <div className="flex flex-col gap-3">
      {d.features.map((f, i) => {
        const nouvelle = nouvelles.find((n) => n.ref === f.feature);
        return (
          <div key={`${f.feature}:${i}`} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex w-20 flex-col gap-1 text-xs text-ink-soft">
                {t("niveau")}
                <input type="number" min={1} max={20} value={f.level} onChange={(e) => majNiveau(i, Math.min(20, Math.max(1, Math.round(e.target.valueAsNumber || 1))))} className={`${champ} font-mech`} />
              </label>
              {nouvelle ? (
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
                  {t("nom")}
                  <input value={nouvelle.name} maxLength={200} onChange={(e) => majNouvelle(nouvelle.ref, { name: e.target.value })} className={`${champ} w-full`} />
                </label>
              ) : (
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 pb-1">
                  <LienRegle worldSlug={worldSlug} ruleKey={f.feature} className="text-sm text-ink hover:underline">
                    {nomDe(f.feature)}
                  </LienRegle>
                  <span className="text-xs text-ink-muted">{t("surSaFiche")}</span>
                </div>
              )}
              <button type="button" onClick={() => retirer(i)} className="pb-1.5 text-xs text-ink-muted hover:text-danger">
                {t("retirer")}
              </button>
            </div>
            {nouvelle && (
              <textarea
                value={nouvelle.text}
                rows={3}
                aria-label={t("texte")}
                placeholder={t("texteAide")}
                onChange={(e) => majNouvelle(nouvelle.ref, { text: e.target.value })}
                className={`${champ} w-full`}
              />
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={ajouterNouvelle} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
          {t("ajouterNouvelle")}
        </button>
        {existantes.length > 0 && (
          <Dropdown
            value=""
            options={[{ value: "", label: t("ajouterExistante") }, ...existantes]}
            onChange={(cle) => cle && maj({ ...d, features: [...d.features, { feature: cle, level: Math.max(3, ...d.features.map((x) => x.level)) }] })}
            aria-label={t("ajouterExistante")}
          />
        )}
      </div>
      {nouvelles.length > 0 && <p className="text-xs text-ink-muted">{t("nouvellesAide")}</p>}

      <div className="flex flex-col gap-2 border-t border-edge/60 pt-3">
        <span className="text-xs font-medium text-ink-soft">{t("colonnes")}</span>
        {colonnes.map((c, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-ink-soft">
              {t("nomColonne")}
              <input value={localizedLabel(c.label, "")} maxLength={60} onChange={(e) => renommer(i, e.target.value)} className={`${champ} w-56`} />
            </label>
            <Pastilles
              libelle={t("genreColonne")}
              valeur={c.kind}
              options={[
                { value: "value", label: t("genres.value") },
                { value: "die", label: t("genres.die") },
              ]}
              onChange={(kind) => majColonnes(colonnes.map((x, k) => (k === i ? { ...x, kind } : x)))}
            />
            <button type="button" onClick={() => majColonnes(colonnes.filter((_, k) => k !== i))} className="pb-1 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
        ))}
        {colonnes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="text-sm text-ink">
              <thead>
                <tr className="text-xs text-ink-muted">
                  <th className="px-1 py-1 text-left font-medium">{t("niveau")}</th>
                  {colonnes.map((c) => (
                    <th key={c.key} className="px-1 py-1 font-medium">
                      {localizedLabel(c.label, c.key)}
                      {c.kind === "die" ? ` (${t("faces")})` : ""}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {lignes.map((r) => (
                  <tr key={r.level}>
                    <td className="px-1 py-0.5 font-mech">{r.level}</td>
                    {colonnes.map((c) => (
                      <td key={c.key} className="px-1 py-0.5">
                        <input
                          type="number"
                          min={0}
                          value={r.values[c.key] ?? ""}
                          placeholder="—"
                          onChange={(e) => valeur(r.level, c.key, e.target.value)}
                          aria-label={`${localizedLabel(c.label, c.key)}, ${t("niveau")} ${r.level}`}
                          className={`${champ} w-16 text-center`}
                        />
                      </td>
                    ))}
                    <td className="px-1 py-0.5">
                      <button type="button" onClick={() => majColonnes(colonnes, lignes.filter((x) => x.level !== r.level))} className="text-xs text-ink-muted hover:text-danger">
                        {t("retirer")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => majColonnes([...colonnes, { key: cleDeColonne("colonne", new Set(colonnes.map((c) => c.key))), label: { fr: "" }, kind: "value" }])}
            className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised"
          >
            {t("ajouterColonne")}
          </button>
          {colonnes.length > 0 && (
            <Dropdown
              value=""
              options={[
                { value: "", label: t("ajouterNiveau") },
                ...Array.from({ length: 20 }, (_, k) => k + 1)
                  .filter((n) => !lignes.some((r) => r.level === n))
                  .map((n) => ({ value: String(n), label: String(n) })),
              ]}
              onChange={(v) => v && majColonnes(colonnes, [...lignes, { level: Number(v), values: {} }])}
              aria-label={t("ajouterNiveau")}
            />
          )}
        </div>
      </div>
    </div>
  );
}
