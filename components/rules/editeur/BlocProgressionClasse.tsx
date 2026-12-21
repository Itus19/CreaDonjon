"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import LienRegle from "@/components/rules/LienRegle";
import type { ClassProgressionBlockData } from "@/src/core/schemas/rule-blocks";
import { PREFIXE_NOUVELLE, type NouvelleAptitude } from "@/src/core/rules/editeurDeFiche";
import { localizedLabel } from "@/src/core/rules/choices";
import {
  aptitudesDeLaClasse,
  avecAptitudes,
  avecCellule,
  avecColonne,
  avecNiveauMax,
  celluleEcrite,
  celluleLue,
  cleDeColonneDeClasse,
  colonneDeBase,
  colonneRenommee,
  colonnesDeValeur,
  COLONNES_DE_SORTS,
  lignesCompletes,
  niveauxEcrits,
  niveauxLus,
  sansColonne,
  type AptitudeDeClasse,
} from "@/lib/ui/classeEditeur";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre } from "@/components/rules/editeur/Pastilles";

/** Le brouillon du bloc : la donnée stockée, plus les aptitudes nouvelles (jamais stockées : le serveur en fait des fiches). */
type Brouillon = ClassProgressionBlockData & { nouvelles?: NouvelleAptitude[] };

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const bouton = "w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised";
const AUTRE = "autre";

/** Les niveaux d'une aptitude, écrits à la main (« 4, 8, 12 ») : gardés tels quels tant qu'ils ne se lisent pas. */
function ChampNiveaux({ niveaux, max, onChange, libelle }: { niveaux: number[]; max: number; onChange: (n: number[]) => void; libelle: string }) {
  const [texte, setTexte] = useState(niveauxEcrits(niveaux));
  const lus = niveauxLus(texte, max);
  return (
    <label className="flex w-28 flex-col gap-1 text-xs text-ink-soft">
      {libelle}
      <input
        value={texte}
        inputMode="numeric"
        onChange={(e) => {
          setTexte(e.target.value);
          const n = niveauxLus(e.target.value, max);
          if (n) onChange(n);
        }}
        onBlur={() => setTexte(niveauxEcrits(niveaux))}
        aria-invalid={lus === null}
        className={`${champ} font-mech ${lus === null ? "border-danger" : ""}`}
      />
    </label>
  );
}

/**
 * V4-63, PR 7 — la table de progression d'une classe (`class_progression`,
 * ADR 0155), en deux parts : les aptitudes, une ligne chacune avec ses
 * niveaux (une aptitude déjà écrite est citée, une nouvelle s'écrit ici et
 * devient sa fiche à l'enregistrement, comme pour une sous-classe) ; puis
 * les colonnes de valeurs par niveau (bonus de maîtrise, rages, dés,
 * emplacements de sorts sous les clés que lit le moteur).
 */
export default function BlocProgressionClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.classe.progression");
  const { regles, worldSlug } = useContexteEditeur();
  const d = data as Brouillon;
  const nouvelles = useMemo(() => d.nouvelles ?? [], [d.nouvelles]);
  const aptitudes = useMemo(() => aptitudesDeLaClasse(d), [d]);
  const [clesInitiales] = useState(() => new Set(d.columns.map((c) => c.key)));
  const [recherche, setRecherche] = useState("");
  const nomDe = (cle: string) => nouvelles.find((n) => n.ref === cle)?.name || regles.find((r) => r.key === cle)?.name || cle;

  function maj(suivant: Brouillon) {
    const erreurs: string[] = [];
    if ((suivant.nouvelles ?? []).some((n) => n.name.trim() === "")) erreurs.push(t("sansNom"));
    if (colonnesDeValeur(suivant).some((c) => localizedLabel(c.label, "").trim() === "")) erreurs.push(t("colonneSansNom"));
    onErreurs(erreurs);
    onChange(suivant);
  }
  const majAptitudes = (liste: AptitudeDeClasse[], n = nouvelles) => {
    const gardees = n.filter((x) => liste.some((a) => a.feature === x.ref));
    maj({ ...avecAptitudes(d, liste), nouvelles: gardees.length > 0 ? gardees : undefined });
  };
  const majNouvelle = (ref: string, patch: Partial<NouvelleAptitude>) => maj({ ...d, nouvelles: nouvelles.map((n) => (n.ref === ref ? { ...n, ...patch } : n)) });
  const dernierNiveau = Math.max(1, ...aptitudes.flatMap((a) => a.niveaux));

  function ajouterNouvelle() {
    let n = nouvelles.length + 1;
    while (nouvelles.some((x) => x.ref === `${PREFIXE_NOUVELLE}${n}`)) n++;
    const ref = `${PREFIXE_NOUVELLE}${n}`;
    majAptitudes([...aptitudes, { feature: ref, niveaux: [dernierNiveau] }], [...nouvelles, { ref, name: "", text: "" }]);
  }

  const trouvees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (q === "") return [];
    return regles.filter((r) => r.entryType === "feature" && !aptitudes.some((a) => a.feature === r.key) && (r.name.toLowerCase().includes(q) || r.key.includes(q))).slice(0, 8);
  }, [recherche, regles, aptitudes]);

  const lignes = lignesCompletes(d);
  const colonnes = colonnesDeValeur(d);
  const sortsLibres = COLONNES_DE_SORTS.filter((c) => !d.columns.some((x) => x.key === c.key));
  function ajouterColonne(cle: string) {
    if (cle === AUTRE) {
      const key = cleDeColonneDeClasse("colonne", new Set(d.columns.map((c) => c.key)));
      maj(avecColonne(d, { key, label: { fr: "" }, kind: "value" }));
      return;
    }
    const sort = COLONNES_DE_SORTS.find((c) => c.key === cle);
    if (sort) maj(avecColonne(d, { key: sort.key, label: { fr: sort.fr, en: sort.key.replace(/^spellcasting_/, "") }, kind: "value" }));
  }
  function renommer(cle: string, libelle: string) {
    // Une colonne déjà écrite garde sa clé (une ressource la lit, `column.<clé>`) ; une neuve la tire de son libellé.
    const nouvelle = clesInitiales.has(cle) || !cle.startsWith("class_specific_") ? cle : cleDeColonneDeClasse(libelle, new Set(d.columns.filter((c) => c.key !== cle).map((c) => c.key)));
    maj(colonneRenommee(d, cle, libelle, nouvelle));
  }

  return (
    <div className="flex flex-col gap-4">
      <ChampNombre libelle={t("niveauMax")} valeur={d.max_level} entier onChange={(n) => n && maj(avecNiveauMax(d, n))} />

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-ink-soft">{t("aptitudes")}</span>
        {aptitudes.length === 0 && <p className="text-xs text-ink-muted">{t("aucune")}</p>}
        {aptitudes.map((a, i) => {
          const nouvelle = nouvelles.find((n) => n.ref === a.feature);
          return (
            <div key={a.feature} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
              <div className="flex flex-wrap items-end gap-2">
                <ChampNiveaux libelle={t("niveaux")} niveaux={a.niveaux} max={d.max_level} onChange={(niveaux) => majAptitudes(aptitudes.map((x, k) => (k === i ? { ...x, niveaux } : x)))} />
                {nouvelle ? (
                  <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
                    {t("nom")}
                    <input value={nouvelle.name} maxLength={200} onChange={(e) => majNouvelle(nouvelle.ref, { name: e.target.value })} className={`${champ} w-full`} />
                  </label>
                ) : (
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 pb-1">
                    <LienRegle worldSlug={worldSlug} ruleKey={a.feature} className="text-sm text-ink hover:underline">
                      {nomDe(a.feature)}
                    </LienRegle>
                    <span className="text-xs text-ink-muted">{t("surSaFiche")}</span>
                  </div>
                )}
                <button type="button" onClick={() => majAptitudes(aptitudes.filter((_, k) => k !== i))} className="pb-1.5 text-xs text-ink-muted hover:text-danger">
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
        <div className="flex flex-wrap items-start gap-2">
          <button type="button" onClick={ajouterNouvelle} className={bouton}>
            {t("ajouterNouvelle")}
          </button>
          <div className="flex min-w-48 flex-1 flex-col gap-1">
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={t("chercherExistante")} aria-label={t("chercherExistante")} className={`${champ} w-full`} />
            {trouvees.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {trouvees.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => {
                      setRecherche("");
                      majAptitudes([...aptitudes, { feature: r.key, niveaux: [dernierNiveau] }]);
                    }}
                    className="rounded-full border border-edge px-2.5 py-0.5 text-xs text-ink hover:border-accent"
                  >
                    + {r.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {nouvelles.length > 0 && <p className="text-xs text-ink-muted">{t("nouvellesAide")}</p>}
      </div>

      <div className="flex flex-col gap-2 border-t border-edge/60 pt-3">
        <span className="text-xs font-medium text-ink-soft">{t("valeurs")}</span>
        <div className="overflow-x-auto">
          <table className="text-sm text-ink">
            <thead>
              <tr className="align-bottom text-xs text-ink-muted">
                <th className="px-1 py-1 text-left font-medium">{t("niveau")}</th>
                {colonnes.map((c) => (
                  <th key={c.key} className="px-1 py-1 font-medium">
                    {colonneDeBase(c.key) || c.key.startsWith("spellcasting_") ? (
                      <span className="block min-w-14">{localizedLabel(c.label, c.key)}</span>
                    ) : (
                      <input
                        value={localizedLabel(c.label, "")}
                        maxLength={60}
                        placeholder={t("nomColonne")}
                        aria-label={t("nomColonne")}
                        onChange={(e) => renommer(c.key, e.target.value)}
                        className={`${champ} w-28 text-xs`}
                      />
                    )}
                    {!colonneDeBase(c.key) && (
                      <button type="button" onClick={() => maj(sansColonne(d, c.key))} className="block w-full text-xs text-ink-muted hover:text-danger">
                        {t("retirer")}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map((r) => {
                const niveau = Number(r.level);
                return (
                  <tr key={niveau} className="odd:bg-panel-raised/40">
                    <td className="px-1 py-0.5 font-mech">{niveau}</td>
                    {colonnes.map((c) => {
                      const v = r[c.key];
                      const libelle = `${localizedLabel(c.label, c.key)}, ${t("niveau")} ${niveau}`;
                      return (
                        <td key={c.key} className="px-1 py-0.5 text-center">
                          {typeof v === "boolean" ? (
                            <input type="checkbox" checked={v} aria-label={libelle} onChange={(e) => maj(avecCellule(d, niveau, c.key, e.target.checked))} />
                          ) : (
                            <input
                              defaultValue={celluleEcrite(v)}
                              placeholder="—"
                              aria-label={libelle}
                              onBlur={(e) => {
                                const lue = celluleLue(e.target.value);
                                if (celluleEcrite(lue) !== celluleEcrite(v)) maj(avecCellule(d, niveau, c.key, lue));
                              }}
                              className={`${champ} w-16 text-center font-mech`}
                            />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Dropdown
          value=""
          options={[
            { value: "", label: t("ajouterColonne") },
            { value: AUTRE, label: t("colonneDeClasse") },
            ...sortsLibres.map((c) => ({ value: c.key, label: c.fr })),
          ]}
          onChange={(v) => v && ajouterColonne(v)}
          aria-label={t("ajouterColonne")}
        />
        <p className="text-xs text-ink-muted">{t("valeursAide")}</p>
      </div>
    </div>
  );
}
