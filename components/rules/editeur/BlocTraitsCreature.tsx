"use client";

import { useTranslations } from "next-intl";
import type { TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { idDEntree } from "@/lib/ui/creatureEditeur";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import UsageCreature from "@/components/rules/editeur/UsageCreature";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/**
 * V4-63, PR 6 — les traits d'une créature (`traits`, ADR 0160) : un nom, son
 * texte, son usage borné (« Résistance légendaire (3/jour) »). Ce qu'un trait
 * fait en jeu passe par les blocs communs (« Effets chiffrés », déclencheurs),
 * jamais par le trait. Un trait neuf reçoit un identifiant tiré de son nom.
 */
export default function BlocTraitsCreature({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.creature");
  const d = (data as TraitsBlockData | null) ?? { traits: [] };
  function maj(traits: TraitsBlockData["traits"]) {
    onErreurs(traits.some((x) => x.name.trim() === "") ? [t("traitSansNom")] : []);
    onChange({ ...d, traits });
  }
  const majTrait = (i: number, patch: Partial<TraitsBlockData["traits"][number]>) => maj(d.traits.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  return (
    <div className="flex flex-col gap-3">
      {d.traits.map((tr, i) => (
        <div key={tr.id ?? i} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
              {t("nomTrait")}
              <input value={tr.name} maxLength={120} onChange={(e) => majTrait(i, { name: e.target.value })} className={`${champ} w-full`} />
            </label>
            <button type="button" onClick={() => maj(d.traits.filter((_, k) => k !== i))} className="pb-1.5 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
          <label className="flex flex-col gap-1 text-xs text-ink-soft">
            {t("texte")}
            <textarea value={tr.description} rows={3} maxLength={4000} onChange={(e) => majTrait(i, { description: e.target.value })} className={`${champ} w-full`} />
          </label>
          <UsageCreature
            usage={tr.usage}
            onChange={(usage) => {
              const suivant = { ...tr, usage };
              if (!usage) delete suivant.usage;
              maj(d.traits.map((x, k) => (k === i ? suivant : x)));
            }}
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => maj([...d.traits, { id: idDEntree("trait", d.traits.map((x) => x.id ?? "")), name: "", description: "" }])}
        className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:border-edge-strong"
      >
        {t("ajouterTrait")}
      </button>
    </div>
  );
}
