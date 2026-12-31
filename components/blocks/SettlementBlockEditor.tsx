"use client";

import { useTranslations } from "next-intl";
import { BoutonPetit, ChampListe, ChampTexte } from "@/components/rules/briques/ContexteBriques";
import { remplacerA, retirerA } from "@/lib/ui/briquesRegle";
import Checkbox from "@/components/shared/Checkbox";
import { BIOMES } from "@/src/core/worldgen/biomes";
import { NOM_DE_RESSOURCE, RESSOURCES } from "@/src/core/worldgen/milieu";
import { FAMILLES_DE_DENREES, nomDeLaFamille } from "@/src/core/economie/familles";
import { effetDeLaPolitique, NOM_DE_POLITIQUE, phraseDeLEdit, POLITIQUES, type PolitiqueDuLieu } from "@/src/core/economie/politiques";
import { BONDS, OWNERS, type Secteur } from "@/src/core/worldgen/travail";
import { travailDeLaPage } from "@/src/core/worldgen/travailEnVille";
import { CLES_DE_PRATIQUES, CRANS, type Cran, type Pratique } from "@/src/core/worldgen/coutumes";
import { FETES_ECRITES_MAX, type CoutumesEcrites, type FeteEcrite } from "@/src/core/worldgen/coutumesEcrites";
import { coutumesVivantes } from "@/src/core/worldgen/coutumesEnVille";
import { GESTES_DE_FETE } from "@/src/core/worldgen/culture/gestesDeFete";
import { jugementDeLaPratique } from "@/src/core/worldgen/jugementDesCoutumes";
import { PORTRAITS } from "@/src/core/worldgen/nomsDesPortraits";
import { CRAN_FR, PRATIQUE_FR } from "@/src/i18n/coutumesFr";
import { GESTE_DE_FETE_FR, PORTRAIT_FR } from "@/src/i18n/cultureFr";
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
 * et comment on y travaille, laissé à l'histoire ou réglé ici. V4-271 : les coutumes, un
 * portrait et des fêtes que le MJ écrit, là où les coutumes vivent.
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

  /** V4-271 — les coutumes, là où elles vivent : un jugement par pratique, un portrait, des fêtes. Écrit ici, cela l'emporte partout. */
  function coutumesEditables() {
    if (!coutumesVivantes(data)) return null;
    const ecrites = data.customs ?? {};
    const maj = (suite: CoutumesEcrites) => {
      const garde: CoutumesEcrites = {
        ...(suite.crans && Object.keys(suite.crans).length > 0 ? { crans: suite.crans } : {}),
        ...(suite.fetes && suite.fetes.length > 0 ? { fetes: suite.fetes } : {}),
        ...(suite.portrait ? { portrait: suite.portrait } : {}),
      };
      const bloc = { ...data, customs: garde };
      if (Object.keys(garde).length === 0) delete (bloc as SettlementBlockData).customs;
      onChange(bloc);
    };
    const crans = Object.entries(ecrites.crans ?? {}) as [Pratique, Cran][];
    const poserLesCrans = (liste: readonly [Pratique, Cran][]) => maj({ ...ecrites, crans: Object.fromEntries(liste) });
    const libres = CLES_DE_PRATIQUES.filter((p) => !ecrites.crans?.[p]);
    const fetes = ecrites.fetes ?? [];
    const poserLesFetes = (liste: FeteEcrite[]) => maj({ ...ecrites, fetes: liste });
    const nombre = (texte: string, max: number): number | null => {
      const n = Number(texte);
      return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
    };
    return (
      <div role="group" aria-label={t("coutumes")} className="flex flex-col gap-2">
        <span className="text-xs text-ink-soft">{t("coutumes")}</span>
        <p className="text-xs text-ink-muted">{t("coutumesAide")}</p>
        {crans.map(([pratique, cran], i) => (
          <div key={pratique} className="grid grid-cols-[2fr_1fr_auto] items-end gap-2">
            <ChampListe
              libelle={t("pratique")}
              valeur={pratique}
              options={CLES_DE_PRATIQUES.filter((p) => p === pratique || libres.includes(p)).map((p) => ({ value: p, label: PRATIQUE_FR[p] }))}
              onChange={(v) => poserLesCrans(remplacerA(crans, i, [CLES_DE_PRATIQUES.find((p) => p === v) ?? pratique, cran]))}
            />
            <ChampListe libelle={t("jugement")} valeur={cran} options={CRANS.map((c) => ({ value: c, label: CRAN_FR[c] }))} onChange={(v) => poserLesCrans(remplacerA(crans, i, [pratique, CRANS.find((c) => c === v) ?? cran]))} />
            <button type="button" onClick={() => poserLesCrans(retirerA(crans, i))} className="pb-2 text-xs text-danger hover:underline">
              {t("retirer")}
            </button>
          </div>
        ))}
        {libres[0] && (
          <div>
            <BoutonPetit onClick={() => poserLesCrans([...crans, [libres[0]!, jugementDeLaPratique(libres[0]!, data)]])}>{t("ajouterCoutume")}</BoutonPetit>
          </div>
        )}
        <ChampListe
          libelle={t("portrait")}
          valeur={ecrites.portrait ?? ""}
          options={[{ value: "", label: t("portraitSelonLHistoire") }, { value: "none", label: t("portraitAucun") }, ...PORTRAITS.map((p) => ({ value: p, label: PORTRAIT_FR[p] }))]}
          onChange={(v) => maj({ ...ecrites, portrait: v === "none" ? "none" : PORTRAITS.find((p) => p === v) })}
        />
        <span className="text-xs text-ink-soft">{t("fetes")}</span>
        {fetes.map((f, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-lg border border-edge bg-panel-sunken p-3">
            <div className="grid grid-cols-2 items-end gap-2 @md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
              <ChampTexte libelle={t("feteNom")} valeur={f.nom} onChange={(nom) => poserLesFetes(remplacerA(fetes, i, { ...f, nom: nom.slice(0, 80) }))} />
              <ChampTexte mecanique libelle={t("feteMois")} valeur={String(f.mois)} onChange={(v) => poserLesFetes(remplacerA(fetes, i, { ...f, mois: nombre(v, 40) ?? f.mois }))} />
              <ChampTexte mecanique libelle={t("feteJour")} valeur={String(f.jour)} onChange={(v) => poserLesFetes(remplacerA(fetes, i, { ...f, jour: nombre(v, 100) ?? f.jour }))} />
              <ChampTexte mecanique libelle={t("feteDuree")} valeur={String(f.duree)} onChange={(v) => poserLesFetes(remplacerA(fetes, i, { ...f, duree: nombre(v, 30) ?? f.duree }))} />
              <button type="button" onClick={() => poserLesFetes(retirerA(fetes, i))} className="pb-2 text-xs text-danger hover:underline">
                {t("retirer")}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink">
              {GESTES_DE_FETE.map((g) => {
                const coche = f.gestes.includes(g);
                return <Checkbox key={g} label={GESTE_DE_FETE_FR[g]} checked={coche} onChange={() => poserLesFetes(remplacerA(fetes, i, { ...f, gestes: GESTES_DE_FETE.filter((x) => (x === g ? !coche : f.gestes.includes(x))) }))} />;
              })}
            </div>
          </div>
        ))}
        {fetes.length < FETES_ECRITES_MAX && (
          <div>
            <BoutonPetit onClick={() => poserLesFetes([...fetes, { nom: t("feteSansNom"), mois: 1, jour: 1, duree: 1, gestes: [] }])}>{t("ajouterFete")}</BoutonPetit>
          </div>
        )}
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
      {coutumesEditables()}
      <div className="flex items-center gap-3 text-xs text-ink-soft">
        <span>
          {t("graine")} : <span className="font-mech text-ink">{data.seed}</span>
        </span>
        <BoutonPetit onClick={() => onChange({ ...data, seed: tirerUneGraine() })}>{t("tirerGraine")}</BoutonPetit>
      </div>
    </div>
  );
}
