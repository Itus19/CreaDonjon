"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useWorldRuleEntries } from "./useWorldRuleEntries";
import { useRuleEntryBlocks } from "./useRuleEntryBlocks";
import SelecteurSorts from "./characterCreator/SelecteurSorts";
import { spellClassesAndLevel } from "./characterCreatorSteps/SpellSelectionStep";

/** V3.2-219 — le bandeau d'un repos long qui rouvre la préparation : les consignes et le compteur « Préparés m/N ». */
export function BandeauPreparation({ prepares, budget, erreur }: { prepares: number; budget: number; erreur: string | null }) {
  const t = useTranslations("creation.magie");
  return (
    <div role="status" className="flex flex-col gap-1 rounded-md border border-accent/50 bg-accent/10 px-3 py-2">
      <p className="text-sm text-ink">{t("bandeau", { budget })}</p>
      <p className="text-sm font-semibold text-accent">{t("compteur", { prepares, budget })}</p>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}

/**
 * V4-129 (esquisse A) — le bandeau de la Mémorisation de sort, après un repos court : un seul échange,
 * gardé en brouillon jusqu'à « Valider » ; « Garder tel quel » abandonne le brouillon.
 */
export function BandeauMemorisation({ change, occupe, erreur, onValider, onGarder }: { change: boolean; occupe: boolean; erreur: string | null; onValider: () => void; onGarder: () => void }) {
  const t = useTranslations("creation.magie");
  return (
    <div role="status" className="flex flex-col gap-2 rounded-md border border-accent/50 bg-accent/10 px-3 py-2">
      <p className="text-sm text-ink">{t("memorisation")}</p>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!change || occupe} onClick={onValider} className="rounded-full border border-accent bg-accent px-3 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
          {t("memorisationValider")}
        </button>
        <button type="button" disabled={!change || occupe} onClick={onGarder} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:border-edge-strong disabled:opacity-50">
          {t("memorisationGarder")}
        </button>
      </div>
    </div>
  );
}

/**
 * Le sort mineur remplacé à la fin d'un repos long : on choisit un sort mineur
 * connu, puis un sort mineur de la liste du magicien qu'on ne connaît pas
 * (même liste de pastilles qu'à la création). Le catalogue des sorts ne se
 * charge qu'à l'ouverture, jamais avec la fiche.
 */
export default function RemplacerSortMineur({
  worldSlug,
  spellList,
  mineursConnus,
  connus,
  occupe,
  onEchanger,
}: {
  worldSlug: string;
  /** La liste de sorts de la classe (clé de classe). */
  spellList: string;
  mineursConnus: readonly { cle: string; nom: string }[];
  connus: ReadonlySet<string>;
  occupe: boolean;
  /** Rend le message d'erreur, ou `null` si le remplacement est enregistré. */
  onEchanger: (de: string, vers: string) => Promise<string | null>;
}) {
  const t = useTranslations("creation.magie");
  const [ouvert, setOuvert] = useState(false);
  const [de, setDe] = useState<string | null>(null);
  const [vers, setVers] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState(false);

  if (fait) return <p className="text-sm text-ink-muted">{t("remplacerFait")}</p>;
  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)} className="self-start rounded-md border border-edge px-3 py-1.5 text-sm text-ink hover:bg-panel-raised">
        {t("remplacerTitre")}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-edge/60 p-3">
      <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("remplacerTitre")}</span>
      <p className="text-xs text-ink-muted">{t("remplacerUneFois")}</p>
      <div className="flex flex-wrap gap-2">
        {mineursConnus.map((m) => (
          <button
            key={m.cle}
            type="button"
            aria-pressed={de === m.cle}
            onClick={() => setDe(de === m.cle ? null : m.cle)}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${de === m.cle ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-muted hover:bg-panel-raised"}`}
          >
            {m.nom}
          </button>
        ))}
      </div>
      {de && <ChoixDuNouveau worldSlug={worldSlug} spellList={spellList} connus={connus} vers={vers} onVers={setVers} />}
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          aria-disabled={occupe || !de || !vers}
          onClick={async () => {
            if (occupe || !de || !vers) return;
            const err = await onEchanger(de, vers);
            if (err === null) setFait(true);
            else setErreur(err);
          }}
          className="rounded-md border border-accent bg-accent/10 px-3 py-1.5 text-sm font-semibold text-accent aria-disabled:cursor-not-allowed aria-disabled:opacity-45"
        >
          {t("remplacerAction")}
        </button>
        <button type="button" onClick={() => setOuvert(false)} className="rounded-md border border-edge px-3 py-1.5 text-sm text-ink-muted hover:bg-panel-raised">
          {t("remplacerAnnuler")}
        </button>
      </div>
    </div>
  );
}

/** Les sorts mineurs de la liste, pas encore connus : chargés seulement une fois le sort à remplacer choisi. */
function ChoixDuNouveau({ worldSlug, spellList, connus, vers, onVers }: { worldSlug: string; spellList: string; connus: ReadonlySet<string>; vers: string | null; onVers: (cle: string | null) => void }) {
  const entries = useWorldRuleEntries(worldSlug).filter((e) => e.entryType === "spell");
  const blocs = useRuleEntryBlocks(
    worldSlug,
    entries.map((e) => e.key)
  );
  const candidats = entries
    .filter((e) => {
      const { classes, level } = spellClassesAndLevel(blocs[e.key]);
      return level === 0 && classes.includes(spellList) && !connus.has(e.key);
    })
    .map((e) => ({ cle: e.key, nom: e.name, niveau: 0 as number | null }))
    .sort((a, b) => a.nom.localeCompare(b.nom));

  return <SelecteurSorts worldSlug={worldSlug} candidats={candidats} blocs={blocs} choisis={vers ? [vers] : []} max={1} onBasculer={(cle) => onVers(vers === cle ? null : cle)} />;
}
