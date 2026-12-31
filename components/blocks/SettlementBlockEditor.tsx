"use client";

import { useTranslations } from "next-intl";
import { BoutonPetit, ChampListe } from "@/components/rules/briques/ContexteBriques";
import { remplacerA, retirerA } from "@/lib/ui/briquesRegle";
import Checkbox from "@/components/shared/Checkbox";
import { BIOMES } from "@/src/core/worldgen/biomes";
import { NOM_DE_RESSOURCE, RESSOURCES } from "@/src/core/worldgen/milieu";
import { FAMILLES_DE_DENREES, nomDeLaFamille } from "@/src/core/economie/familles";
import { effetDeLaPolitique, NOM_DE_POLITIQUE, phraseDeLEdit, POLITIQUES, type PolitiqueDuLieu } from "@/src/core/economie/politiques";
import { BONDS, OWNERS, type Secteur } from "@/src/core/worldgen/travail";
import { travailDeLaPage } from "@/src/core/worldgen/travailEnVille";
import { NOM_DE_SECTEUR, NOM_DU_LIEN, OWNER_FR } from "@/src/i18n/travailFr";
import { politiquesDeLaVille, SETTLEMENT_WEALTH, SETTLEMENT_ZONES, type SettlementBlockData, type SettlementShare } from "@/src/core/schemas/blocks/settlement";

const CHAMP = "w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

/** Un entier aléatoire de 0 à 2^32-1, tiré par le navigateur (la graine ne vient jamais de l'IA). */
function tirerUneGraine(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

/**
 * G-3 (ADR 0109) — le bloc « Ville » : les agrégats d'une ville. Peuples et
 * métiers sont des lignes « nom + poids » ; la graine fixe le tirage des
 * habitants, elle se tire d'un geste mais ne se saisit pas. V4-40 : les
 * ressources de la terre se cochent. V4-87 : le commerce suit l'État, ou ce que
 * le MJ règle ici, une politique par denrée. V4-334 : à qui est chaque secteur
 * et comment on y travaille, laissé à l'histoire ou réglé ici.
 */
export default function SettlementBlockEditor({ data, onChange }: { data: SettlementBlockData; onChange: (d: SettlementBlockData) => void }) {
  const t = useTranslations("fiche.ville");
  const optionsRang = SETTLEMENT_ZONES.map((z) => ({ value: z, label: t(`zones.${z}`) }));
  const optionsRichesse = SETTLEMENT_WEALTH.map((w) => ({ value: w, label: t(`richesses.${w}`) }));
  const optionsBiome = BIOMES.map((b) => ({ value: b, label: t(`biomes.${b}`) }));

  function listeEditable(champ: "peoples" | "trades", titre: string, libelleAjout: string) {
    const lignes = data[champ];
    const maj = (liste: SettlementShare[]) => onChange({ ...data, [champ]: liste });
    return (
      <div className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">{titre}</span>
        {lignes.map((ligne, i) => (
          <div key={i} className="grid grid-cols-[1fr_5rem_auto] items-end gap-2">
            <input aria-label={t("cle")} value={ligne.key} onChange={(e) => maj(remplacerA(lignes, i, { ...ligne, key: e.target.value }))} className={CHAMP} />
            <input
              aria-label={t("poids")}
              type="number"
              min={1}
              max={1000}
              step={1}
              value={ligne.share}
              onChange={(e) => {
                const poids = Number(e.target.value);
                if (Number.isInteger(poids) && poids >= 1 && poids <= 1000) maj(remplacerA(lignes, i, { ...ligne, share: poids }));
              }}
              className={`${CHAMP} font-mech`}
            />
            <button type="button" onClick={() => maj(retirerA(lignes, i))} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        <div>
          <BoutonPetit onClick={() => maj([...lignes, { key: "", share: 1 }])}>{libelleAjout}</BoutonPetit>
        </div>
      </div>
    );
  }

  /** Le commerce : ce que l'État règle, en lecture ; ou, une fois pris en main, une ligne « politique + denrée » modifiable. */
  function commerceEditable() {
    const posees = data.policies;
    const maj = (liste: PolitiqueDuLieu[]) => onChange({ ...data, policies: liste });
    const libres = FAMILLES_DE_DENREES.filter((f) => !posees?.some((p) => p.family === f));
    const optionsPolitique = POLITIQUES.map((p) => ({ value: p, label: NOM_DE_POLITIQUE[p] }));
    return (
      <div role="group" aria-label={t("commerce")} className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">{t("commerce")}</span>
        {!posees && <p className="text-xs text-ink-muted">{politiquesDeLaVille(data).map(phraseDeLEdit).join(" ") || t("commerceLibre")}</p>}
        {posees?.length === 0 && <p className="text-xs text-ink-muted">{t("commerceLibreMj")}</p>}
        {posees?.map((p, i) => (
          <div key={p.family} className="flex flex-col gap-1">
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <ChampListe libelle={t("politique")} valeur={p.policy} options={optionsPolitique} onChange={(v) => maj(remplacerA(posees, i, { family: p.family, policy: POLITIQUES.find((x) => x === v) ?? p.policy }))} />
              <ChampListe
                libelle={t("denree")}
                valeur={p.family}
                options={FAMILLES_DE_DENREES.filter((f) => f === p.family || libres.includes(f)).map((f) => ({ value: f, label: nomDeLaFamille(f) }))}
                onChange={(v) => maj(remplacerA(posees, i, { policy: p.policy, family: FAMILLES_DE_DENREES.find((x) => x === v) ?? p.family }))}
              />
              <button type="button" onClick={() => maj(retirerA(posees, i))} className="pb-2 text-xs text-danger hover:underline">
                {t("retirer")}
              </button>
            </div>
            <p className="text-xs text-ink-muted">{effetDeLaPolitique(p.policy)}</p>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {posees ? (
            <>
              {libres[0] && <BoutonPetit onClick={() => maj([...posees, { policy: "tax", family: libres[0]! }])}>{t("ajouterPolitique")}</BoutonPetit>}
              <BoutonPetit onClick={suivreLEtat}>{t("suivreLEtat")}</BoutonPetit>
            </>
          ) : (
            <BoutonPetit onClick={() => maj([...politiquesDeLaVille(data)])}>{t("reglerIci")}</BoutonPetit>
          )}
        </div>
      </div>
    );
  }

  /** V4-334 — le travail, là où l'histoire le dit : un propriétaire et un lien par secteur, « selon l'histoire » par défaut. */
  function travailEditable() {
    const lu = travailDeLaPage(data);
    if (!lu) return null;
    const maj = (secteur: Secteur, champ: "owner" | "bond", valeur: string) => {
      const ecrits = { ...data.labour?.[secteur] } as Record<string, string | undefined>;
      if (valeur === "") delete ecrits[champ];
      else ecrits[champ] = valeur;
      const labour = { ...data.labour, [secteur]: ecrits } as NonNullable<SettlementBlockData["labour"]>;
      if (Object.keys(ecrits).length === 0) delete labour[secteur];
      const suite = { ...data, labour };
      if (Object.keys(labour).length === 0) delete (suite as SettlementBlockData).labour;
      onChange(suite);
    };
    return (
      <div role="group" aria-label={t("travail")} className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">{t("travail")}</span>
        {lu.regimes.map(({ secteur, regime }) => (
          <div key={secteur} className="grid grid-cols-2 gap-2">
            <ChampListe
              libelle={t("travailAQui", { secteur: NOM_DE_SECTEUR[secteur] })}
              valeur={data.labour?.[secteur]?.owner ?? ""}
              options={[{ value: "", label: t("selonLHistoire", { valeur: OWNER_FR[regime.owner] }) }, ...OWNERS.map((o) => ({ value: o, label: OWNER_FR[o] }))]}
              onChange={(v) => maj(secteur, "owner", v)}
            />
            <ChampListe
              libelle={t("travailComment")}
              valeur={data.labour?.[secteur]?.bond ?? ""}
              options={[{ value: "", label: t("selonLHistoire", { valeur: NOM_DU_LIEN[regime.bond] }) }, ...BONDS.map((b) => ({ value: b, label: NOM_DU_LIEN[b] }))]}
              onChange={(v) => maj(secteur, "bond", v)}
            />
          </div>
        ))}
      </div>
    );
  }

  function suivreLEtat() {
    const suite = { ...data };
    delete suite.policies;
    onChange(suite);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-ink-soft">
          {t("population")}
          <input
            type="number"
            min={0}
            step={1}
            value={data.population}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isInteger(n) && n >= 0 && n <= 10_000_000) onChange({ ...data, population: n });
            }}
            className={`${CHAMP} font-mech`}
          />
        </label>
        <ChampListe libelle={t("rang")} valeur={data.zone} options={optionsRang} onChange={(z) => onChange({ ...data, zone: SETTLEMENT_ZONES.find((x) => x === z) ?? data.zone })} />
        <ChampListe libelle={t("richesse")} valeur={data.wealth} options={optionsRichesse} onChange={(w) => onChange({ ...data, wealth: SETTLEMENT_WEALTH.find((x) => x === w) ?? data.wealth })} />
        <ChampListe libelle={t("biome")} valeur={data.biome} options={optionsBiome} onChange={(b) => onChange({ ...data, biome: BIOMES.find((x) => x === b) ?? data.biome })} />
      </div>
      <div role="group" aria-label={t("ressources")} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink">
        <span className="text-xs text-ink-soft">{t("ressources")}</span>
        {RESSOURCES.map((r) => {
          const coche = data.resources?.includes(r) === true;
          return <Checkbox key={r} label={NOM_DE_RESSOURCE[r]} checked={coche} onChange={() => onChange({ ...data, resources: RESSOURCES.filter((x) => (x === r ? !coche : data.resources?.includes(x) === true)) })} />;
        })}
      </div>
      {listeEditable("peoples", t("peuples"), t("ajouterPeuple"))}
      {listeEditable("trades", t("metiers"), t("ajouterMetier"))}
      {travailEditable()}
      {commerceEditable()}
      <div className="flex items-center gap-3 text-xs text-ink-soft">
        <span>
          {t("graine")} : <span className="font-mech text-ink">{data.seed}</span>
        </span>
        <BoutonPetit onClick={() => onChange({ ...data, seed: tirerUneGraine() })}>{t("tirerGraine")}</BoutonPetit>
      </div>
    </div>
  );
}
