"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { SpellCastingBlockData } from "@/src/core/schemas/rule-blocks";
import type { RuleEntryBlockData } from "../useRuleEntryBlocks";
import { ecoleDuSort } from "./FicheSort";
import type { CandidatSort } from "./SelecteurSorts";

/** Insensible à la casse et aux accents. */
function correspond(nom: string, requete: string): boolean {
  if (requete.trim() === "") return true;
  const norme = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return norme(nom).includes(norme(requete));
}

function porteRituel(blocs: RuleEntryBlockData[] | undefined): boolean {
  const incantation = blocs?.find((b) => b.blockType === "spell_casting");
  return incantation ? (incantation.data as SpellCastingBlockData).ritual === true : false;
}

/**
 * V3.2-219 — le sélecteur de sorts d'une classe à grimoire (magicien) : une
 * liste, deux marques par sort. ▤ inscrit le sort au grimoire ; ★ le prépare
 * (seulement s'il est inscrit). Le grimoire a une taille fixée par le niveau,
 * les préparés un budget fixé par la classe. Il ne décide de rien : l'appelant
 * dit ce qui est inscrit, ce qui est préparé, et ce qu'un clic change.
 */
export default function SelecteurGrimoire({
  titre,
  candidats,
  blocs,
  grimoire,
  prepares,
  tailleGrimoire,
  budgetPrepares,
  onGrimoire,
  onPrepare,
  touche,
  onToucher,
  dejaPris,
}: {
  titre: string;
  candidats: readonly CandidatSort[];
  blocs: Record<string, RuleEntryBlockData[]>;
  grimoire: readonly string[];
  prepares: readonly string[];
  tailleGrimoire: number;
  budgetPrepares: number;
  onGrimoire: (cle: string) => void;
  onPrepare: (cle: string) => void;
  touche?: string | null;
  onToucher?: (cle: string) => void;
  dejaPris?: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("creation.sorts");
  const [recherche, setRecherche] = useState("");
  const [niveau, setNiveau] = useState<number | "tous">("tous");

  const niveaux = useMemo(() => [...new Set(candidats.map((c) => c.niveau).filter((n): n is number => n !== null))].sort((a, b) => a - b), [candidats]);
  const visibles = useMemo(() => candidats.filter((c) => (niveau === "tous" || c.niveau === niveau) && correspond(c.nom, recherche)), [candidats, niveau, recherche]);
  const grimoirePlein = grimoire.length >= tailleGrimoire;
  const preparesPleins = prepares.length >= budgetPrepares;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{titre}</span>
        <span className="text-sm font-semibold text-accent">{t("grimoireCompteurs", { grimoire: grimoire.length, tailleGrimoire, prepares: prepares.length, budgetPrepares })}</span>
      </div>
      <p className="text-xs text-ink-muted">{t("grimoireAide")}</p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder={t("rechercher")}
          aria-label={t("rechercher")}
          className="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2.5 py-1.5 text-sm text-ink outline-none"
        />
        {niveaux.length > 1 &&
          (["tous", ...niveaux] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={niveau === n}
              onClick={() => setNiveau(n)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                niveau === n ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-muted hover:bg-panel-raised"
              }`}
            >
              {n === "tous" ? t("tous") : t("niveau", { n })}
            </button>
          ))}
      </div>

      {visibles.length === 0 ? (
        <p className="rounded-md border border-dashed border-edge px-3 py-2 text-sm text-ink-muted">{t("aucunSort")}</p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto pr-1">
          {visibles.map((c) => {
            const auGrimoire = grimoire.includes(c.cle);
            const prepare = prepares.includes(c.cle);
            const ecole = ecoleDuSort(blocs[c.cle]);
            const prisPar = dejaPris?.get(c.cle);
            const grimoireBloque = !auGrimoire && (grimoirePlein || prisPar !== undefined);
            const prepareBloque = !prepare && (!auGrimoire || preparesPleins);
            return (
              <li key={c.cle} className="flex items-center gap-2 rounded-lg border border-edge bg-panel-sunken px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => onToucher?.(c.cle)}
                  className={`flex min-w-0 flex-1 flex-col text-left text-sm ${touche === c.cle ? "font-semibold text-ink" : "text-ink"}`}
                >
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className="truncate">{c.nom}</span>
                    {porteRituel(blocs[c.cle]) && <span className="rounded-full border border-edge px-1.5 text-xs text-ink-muted">{t("rituel")}</span>}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs font-normal text-ink-muted">
                    {ecole && <span style={{ color: `var(${ecole.couleur})` }}>{ecole.libelle}</span>}
                    {c.niveau !== null && <span>{t("niveau", { n: c.niveau })}</span>}
                    {prisPar !== undefined && <span className="italic">{t("dejaPrisPar", { source: prisPar })}</span>}
                    {grimoireBloque && prisPar === undefined && <span className="italic">{t("grimoirePlein")}</span>}
                  </span>
                </button>
                <button
                  type="button"
                  aria-pressed={auGrimoire}
                  disabled={grimoireBloque}
                  title={t("marqueGrimoire")}
                  aria-label={`${t("marqueGrimoire")} : ${c.nom}`}
                  onClick={() => onGrimoire(c.cle)}
                  className={`h-8 w-8 shrink-0 rounded-md border text-base transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    auGrimoire ? "border-link-rule bg-link-rule/15 text-link-rule" : "border-edge text-ink-muted hover:bg-panel-raised"
                  }`}
                >
                  ▤
                </button>
                <button
                  type="button"
                  aria-pressed={prepare}
                  disabled={prepareBloque}
                  title={auGrimoire ? t("marquePrepare") : t("prepareSeulementInscrit")}
                  aria-label={`${t("marquePrepare")} : ${c.nom}`}
                  onClick={() => onPrepare(c.cle)}
                  className={`h-8 w-8 shrink-0 rounded-md border text-base transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    prepare ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink-muted hover:bg-panel-raised"
                  }`}
                >
                  ★
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
