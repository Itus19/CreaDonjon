"use client";

import { useTranslations } from "next-intl";
import type { ScalingBlockData } from "@/src/core/schemas/rule-blocks";
import { erreurFormule } from "@/lib/ui/briquesRegle";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { ChampNombre, Pastilles } from "@/components/rules/editeur/Pastilles";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

/**
 * V4-63 — la montée en puissance (bloc `scaling`) : l'axe, le palier de base
 * et une ligne par palier (niveau → formule). Une règle de pas constant
 * (`rule`) que l'import a posée se garde telle quelle : la table, si on en
 * écrit une, prime (specs/regles-blocs.md).
 */
export default function BlocMonteeEnPuissance({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.montee");
  const d = data as ScalingBlockData;
  const lignes = Object.entries(d.table ?? {}).sort(([a], [b]) => Number(a) - Number(b));
  const ecrire = (l: [string, string][]) => onChange({ ...d, table: l.length > 0 || !d.rule ? Object.fromEntries(l) : null });
  const max = d.axis === "slot_level" ? 9 : 20;

  return (
    <div className="flex flex-col gap-3">
      <Pastilles
        libelle={t("axe")}
        valeur={d.axis === "slot_level" || d.axis === "character_level" ? d.axis : null}
        options={[
          { value: "slot_level" as const, label: t("axes.slot_level") },
          { value: "character_level" as const, label: t("axes.character_level") },
        ]}
        onChange={(axis) => onChange({ ...d, axis })}
      />
      <ChampNombre libelle={t("base")} entier valeur={d.base} onChange={(n) => n !== undefined && onChange({ ...d, base: n })} />
      {d.rule && lignes.length === 0 && <p className="text-xs text-ink-muted">{t("regleGardee")}</p>}
      <div className="flex flex-col gap-1.5">
        {lignes.map(([niveau, formule], i) => {
          const erreur = erreurFormule(formule);
          return (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <ChampNombre
                libelle={t("palier")}
                entier
                valeur={Number(niveau)}
                onChange={(n) => n !== undefined && n <= max && ecrire(lignes.map((l, k) => (k === i ? [String(n), l[1]] : l)))}
              />
              <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-xs text-ink-soft">
                {t("formule")}
                <input
                  value={formule}
                  spellCheck={false}
                  aria-invalid={erreur !== null}
                  onChange={(e) => ecrire(lignes.map((l, k) => (k === i ? [l[0], e.target.value] : l)))}
                  className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 font-mech text-sm text-ink outline-none"
                />
                {erreur && <span className="text-danger">{erreur}</span>}
              </label>
              <BoutonPetit danger onClick={() => ecrire(lignes.filter((_, k) => k !== i))}>
                {t("retirer")}
              </BoutonPetit>
            </div>
          );
        })}
      </div>
      <div className="w-fit">
        <BoutonPetit
          onClick={() => {
            const dernier = lignes.length > 0 ? Number(lignes[lignes.length - 1][0]) : d.base;
            const suivant = Math.min(max, dernier + 1);
            if (lignes.some(([n]) => Number(n) === suivant)) return;
            ecrire([...lignes, [String(suivant), lignes[lignes.length - 1]?.[1] ?? ""]]);
          }}
        >
          {t("ajouterPalier")}
        </BoutonPetit>
      </div>
    </div>
  );
}
