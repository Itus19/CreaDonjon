"use client";

import { useTranslations } from "next-intl";
import type { AdresseDeRetouche } from "@/src/core/schemas/retoucheDemandee";
import type { Retouche } from "@/src/core/schemas/blocks/mapEdits";
import { pourReposer } from "@/lib/carte/outilCarte";

const GESTE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * V5-14 (esquisse R1) — les retouches du palier ouvert, une ligne chacune, la
 * dernière en tête. Une orpheline (l'endroit n'est plus là) se repose ailleurs
 * ou se retire ; le moteur n'en efface jamais.
 */
export default function ListeDesRetouches({ retouches, orphelines, nomDe, occupe, onRetirer, onReposer }: { retouches: readonly { siteId: string | null; retouche: Retouche }[]; orphelines: ReadonlySet<string>; /** Le nom d'une ville, d'un lieu ou d'une page. */ nomDe: (id: string) => string | null; occupe: boolean; onRetirer: (a: AdresseDeRetouche) => void; onReposer: (a: AdresseDeRetouche, r: Retouche) => void }) {
  const t = useTranslations("retouches");
  const nom = (id: string) => nomDe(id) ?? t("inconnu");
  const detail = (r: Retouche): string | null => {
    switch (r.op) {
      case "ville-ajouter":
        return t("detail.ajoutee", { nom: r.valeur.site.name, population: r.valeur.site.settlement.population });
      case "ville-renommer":
        return r.valeur.avant ? t("detail.renommee", { avant: r.valeur.avant, nom: r.valeur.nom }) : r.valeur.nom;
      case "ville-retirer":
      case "ville-deplacer":
        return nom(r.cible.siteId);
      case "lien-ajouter":
        return t("detail.lien", { a: nom(r.cible.a), b: nom(r.cible.b), km: Math.round(r.valeur.distanceKm) });
      case "lien-retirer":
        return t("detail.entre", { a: nom(r.cible.a), b: nom(r.cible.b) });
      case "lieu-ajouter":
        return r.valeur.nom;
      case "lieu-renommer":
        return r.valeur.nom;
      case "lieu-retirer":
      case "lieu-deplacer":
        return nom(r.cible.lieuId);
      case "lieu-epingler":
        return nom(r.valeur.entity.id);
      case "biome-peindre":
      case "hauteur-peindre":
        return t("detail.cellules", { n: r.cible.cellules.length });
      case "habitat-ajouter":
        return t(`habitat.${r.valeur.genre}`);
      case "sol-peindre":
        return t("detail.sol", { sol: t(`sol.${r.valeur.sol}`), n: r.cible.cases.length });
      case "chemin-ajouter":
      case "chemin-retirer":
        return t("detail.cases", { n: r.cible.cases.length });
      case "passage-ajouter":
        return t(`passage.${r.valeur.genre}`);
      default:
        return null;
    }
  };
  if (retouches.length === 0) return <p className="text-sm text-ink-soft">{t("aucune")}</p>;
  return (
    <ul className="zone-defilante flex max-h-[28rem] flex-col gap-2 overflow-y-auto" data-testid="liste-des-retouches">
      {[...retouches].reverse().map(({ siteId, retouche: r }) => {
        const perdue = orphelines.has(r.id);
        const adresse = { id: r.id, siteId };
        const quoi = detail(r);
        return (
          <li key={`${siteId ?? ""}:${r.id}`} className={`flex flex-col gap-1.5 rounded-lg border px-2.5 py-2 ${perdue ? "border-amber-600/50 bg-amber-600/10" : "border-edge"}`}>
            <p className="text-sm text-ink">{t(`op.${r.op}`)}</p>
            {quoi && <p className="text-xs text-ink-soft">{quoi}</p>}
            {perdue && <p className="text-xs text-amber-500">{t("orpheline")}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-xs text-ink-muted">{t("jour", { jour: r.jour })}</span>
              {perdue && pourReposer(r) && (
                <button type="button" className={GESTE} disabled={occupe} onClick={() => onReposer(adresse, r)}>
                  {t("reposer")}
                </button>
              )}
              <button type="button" className={GESTE} disabled={occupe} aria-label={t("retirerCela", { quoi: quoi ? `${t(`op.${r.op}`)}, ${quoi}` : t(`op.${r.op}`) })} onClick={() => onRetirer(adresse)}>
                {t("retirer")}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
