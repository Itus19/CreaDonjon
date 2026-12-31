"use client";

import Link from "@/components/shared/Lien";
import { useTranslations } from "next-intl";
import type { LanguageBlockData } from "@/src/core/schemas/blocks/language";
import type { LangueAuWiki, LangueDeLaVille } from "@/src/server/services/pagesDesLangues";
import { useReferenceChips } from "@/components/blocks/useReferenceChips";

const LIEN = "text-accent no-underline hover:underline";
const TITRE = "text-xs font-semibold uppercase tracking-wide text-ink-muted";
const LIGNE = "odd:bg-panel-sunken/60";

/**
 * V4-382 (esquisse A) — la page d'une langue : ce qu'elle devient, sa parenté, les villes où le personnage l'a
 * entendue (tableau soigné) et son histoire (une frise d'une ligne par ville gagnée ou perdue). Le serveur n'envoie
 * que ce qu'il en a entendu ; sans `vue` (l'éditeur du wiki), il reste ses souvenirs.
 */
export function LanguageView({ data, adresses, hrefBase, vue }: { data: LanguageBlockData; adresses: Readonly<Record<string, string>>; hrefBase: string; vue: LangueAuWiki | null }) {
  const t = useTranslations("solo.langue");
  return (
    <div className="flex flex-col gap-3 text-sm">
      {vue?.etat && (
        <p>
          <span className={`rounded-full border px-2 py-0.5 text-xs ${vue.morte ? "border-edge text-ink-muted" : "border-accent/60 text-accent"}`}>{vue.etat}</span>
        </p>
      )}
      {vue && vue.parente.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {vue.parente.map((p) => (
            <div key={p.slug} className="contents">
              <dt className="text-ink-muted">{t(p.lien)}</dt>
              <dd>
                <Link href={`${hrefBase}/${p.slug}`} prefetch={false} className={LIEN}>
                  {p.nom}
                </Link>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {data.heard.length > 0 && (
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-left text-xs text-ink-muted">
              <th className="px-2 py-1 font-medium">{t("ou")}</th>
              {vue && <th className="px-2 py-1 font-medium">{t("yEst")}</th>}
              <th className="px-2 py-1 font-medium">{t("premiereFois")}</th>
            </tr>
          </thead>
          <tbody>
            {data.heard.map((h) => {
              const id = h.place.kind === "entity" ? h.place.id : h.place.key;
              return (
                <tr key={id} className={LIGNE}>
                  <td className="px-2 py-1 align-top text-ink">
                    {adresses[id] ? (
                      <Link href={adresses[id]} prefetch={false} className={LIEN}>
                        {h.name}
                      </Link>
                    ) : (
                      h.name
                    )}
                  </td>
                  {vue && <td className="px-2 py-1 align-top text-ink-soft">{vue.villes[id] ?? ""}</td>}
                  <td className="px-2 py-1 align-top text-xs text-ink-muted">{h.date ?? t("jour", { jour: h.day })}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {vue && vue.vie.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h4 className={TITRE}>{t("histoire")}</h4>
          <ol className="flex flex-col gap-2 border-l border-edge pl-4">
            {vue.vie.map((v) => (
              <li key={`${v.annee}-${v.texte}`} className="relative">
                <span aria-hidden="true" className="absolute -left-[1.3125rem] top-1.5 h-2 w-2 rounded-full border border-accent bg-panel" />
                <span className="font-mech text-xs text-ink-muted">{t("an", { annee: v.annee })}</span>
                <p className="text-ink">{v.texte}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Dans l'éditeur du wiki : ses souvenirs seuls, avec les adresses du chargeur de puces commun. */
export function LanguageBlock({ data, worldSlug }: { data: LanguageBlockData; worldSlug: string }) {
  const puces = useReferenceChips(worldSlug, data.heard.map((h) => h.place));
  const adresses = Object.fromEntries([...puces.values()].flatMap((p) => (p.kind === "entity" && p.found ? [[p.key, p.href]] : [])));
  return <LanguageView data={data} adresses={adresses} hrefBase="" vue={null} />;
}

/** V4-382 — sur la page d'une ville : les langues que le personnage y a entendues, et la part de chacune. */
export function LanguesDeLaVille({ langues, hrefBase }: { langues: readonly LangueDeLaVille[]; hrefBase: string }) {
  const t = useTranslations("solo.langue");
  return (
    <div className="border-b border-edge/60 py-4 last:border-b-0">
      <h3 className="block-title mb-2">{t("langues")}</h3>
      <table className="w-full border-collapse text-sm">
        <tbody>
          {langues.map((l) => (
            <tr key={l.slug} className={LIGNE}>
              <td className="px-2 py-1 align-top">
                <Link href={`${hrefBase}/${l.slug}`} prefetch={false} className={LIEN}>
                  {l.nom}
                </Link>
              </td>
              <td className="px-2 py-1 align-top text-ink-soft">{l.ici}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
