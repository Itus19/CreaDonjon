import { useTranslations } from "next-intl";
import type { DoctrineDite } from "@/src/i18n/doctrineFr";

/**
 * V4-384 — ce qu'une foi implique : ses dieux, ses dogmes, ses valeurs, ses
 * rites, ce qu'elle condamne et ce qu'elle admet. Tout est déduit de l'histoire
 * du monde (`doctrineFr.ts`) ; ce composant ne fait que ranger les lignes.
 */
export default function DoctrineDeLaFoi({ doctrine: d }: { doctrine: DoctrineDite }) {
  const t = useTranslations("doctrine");
  const liste = (textes: readonly string[]) => (
    <ul className="flex flex-col gap-0.5">
      {textes.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
  const suite = (textes: readonly string[]) => textes.join(" · ");
  const lignes: [string, React.ReactNode][] = [
    [t("nature"), [d.forme + ".", d.origine, d.signe && t("signe", { signe: d.signe })].filter(Boolean).join(" ")],
    ...(d.dieux.length > 0
      ? ([
          [
            d.qui,
            <ul key="dieux" className="flex flex-col gap-0.5">
              {d.dieux.map((x) => (
                <li key={x.nom}>
                  <span className="font-semibold text-ink">{x.nom}</span> · {x.domaine}
                </li>
              ))}
            </ul>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    [t("dogmes"), liste(d.dogmes)],
    ...(d.valeurs.length > 0 ? ([[t("valeurs"), suite(d.valeurs)]] as [string, React.ReactNode][]) : []),
    [t("rites"), liste(d.rites)],
    ...(d.condamne.length > 0 ? ([[t("condamne"), suite(d.condamne)]] as [string, React.ReactNode][]) : []),
    ...(d.admet.length > 0 ? ([[t("admet"), suite(d.admet)]] as [string, React.ReactNode][]) : []),
  ];
  return (
    <dl className="grid max-w-3xl gap-x-4 gap-y-2 rounded-md border border-edge/60 bg-panel-sunken p-3 text-sm text-ink-soft sm:grid-cols-[8rem_1fr]">
      {lignes.map(([nom, contenu]) => (
        <div key={nom} className="contents">
          <dt className="text-xs font-semibold uppercase leading-5 tracking-wide text-ink-muted">{nom}</dt>
          <dd>{contenu}</dd>
        </div>
      ))}
    </dl>
  );
}
