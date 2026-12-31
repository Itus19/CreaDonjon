"use client";

import type { ReactNode } from "react";
import Link from "@/components/shared/Lien";
import { useTranslations } from "next-intl";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { PlaceFindsBlockData, PlaceFossils, PlaceMagic, SpeciesBlockData } from "@/src/core/schemas/blocks/nature";
import { refIdentity, useReferenceChips } from "@/components/blocks/useReferenceChips";

/** L'adresse des pages citées, par identifiant ; une page absente reste un nom en texte. Un objet, pas une fonction : la vue publique est rendue par le serveur. */
type Adresses = Readonly<Record<string, string>>;
const adresse = (adresses: Adresses, ref: BlockReference) => (ref.kind === "entity" ? (adresses[ref.id] ?? null) : null);

function NomLie({ nom, href }: { nom: string; href: string | null }): ReactNode {
  if (!href) return nom;
  return (
    <Link href={href} prefetch={false} className="text-accent no-underline hover:underline">
      {nom}
    </Link>
  );
}

const TETE = "py-1 pr-2 font-medium";
const LIGNE = "border-b border-edge/20 last:border-b-0";

/**
 * V4-76 (esquisse A) — le bloc « Espèce » d'une plante ou d'une bête : ce que le personnage en sait, le rappel de
 * l'espèce réelle, et les lieux où il en a trouvé. Le moteur l'écrit à la découverte ; il ne s'édite pas.
 */
export function SpeciesView({ data, adresses }: { data: SpeciesBlockData; adresses: Adresses }) {
  const t = useTranslations("solo.nature");
  // Les noms du catalogue sont fermés côté donnée ; une clé retirée depuis ne casse pas une vieille page.
  const liste = (groupe: "usages" | "saisons", cles: readonly string[]) => cles.flatMap((c) => (t.has(`${groupe}.${c}`) ? [t(`${groupe}.${c}`)] : [])).join(", ");
  const lignes = [
    [t("signes"), data.signs],
    [t("parties"), data.parts.join(", ")],
    [t("sertA"), liste("usages", data.uses)],
    [t("saison"), liste("saisons", data.periods)],
  ].filter(([, valeur]) => valeur !== "");
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-xs text-ink-muted">{t(data.kind === "plant" ? "plante" : "bete", { famille: t(`familles.${data.family}`) })}</p>
      <p className="border-l-2 border-accent/60 pl-2 text-xs text-ink-soft">{t("dansNotreMonde", { nom: data.real_name })}</p>
      {lignes.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {lignes.map(([libelle, valeur]) => (
            <div key={libelle} className="contents">
              <dt className="text-ink-muted">{libelle}</dt>
              <dd className="text-ink">{valeur}</dd>
            </div>
          ))}
        </dl>
      )}
      {data.altered && (
        <div className="flex flex-col gap-0.5 border-l-2 border-accent/60 pl-2">
          <p className="font-medium text-ink">
            {t("varianteAlteree")} : {data.altered.name}
          </p>
          <p className="text-ink">{t(`alterations.${data.altered.property}`)}</p>
          <p className="text-ink-soft">{`${data.altered.sign.charAt(0).toUpperCase()}${data.altered.sign.slice(1)}.`}</p>
          <p className="text-xs text-ink-muted">{t("apprisLe", { date: data.altered.date ?? t("jour", { jour: data.altered.day }) })}</p>
        </div>
      )}
      {data.finds.length > 0 && (
        <table className="w-full">
          <thead>
            <tr className="text-left text-xs text-ink-muted">
              <th className={TETE}>{t("ou")}</th>
              <th className="py-1 font-medium">{t("derniereFois")}</th>
            </tr>
          </thead>
          <tbody>
            {data.finds.map((f) => (
              <tr key={refIdentity(f.place)} className={LIGNE}>
                <td className="py-0.5 pr-2 text-ink">
                  <NomLie nom={f.name} href={adresse(adresses, f.place)} />
                </td>
                <td className="py-0.5 text-xs text-ink-muted">{f.date ?? t("jour", { jour: f.day })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** V4-98 — ce que le personnage sait de la magie du pays : des signes, ou l'empreinte entière une fois lue. */
function MagieDuLieu({ magie }: { magie: PlaceMagic }) {
  const t = useTranslations("solo.nature.magie");
  const jour = useTranslations("solo.nature");
  const su = magie.level && magie.tint && magie.origin ? t(magie.nearby ? "empreinteVoisine" : "empreinte", { niveau: t(`niveaux.${magie.level}`), teinte: t(`teintes.${magie.tint}`), origine: t(`origines.${magie.origin}`) }) : null;
  const signe = magie.sign ? `${magie.sign.charAt(0).toUpperCase()}${magie.sign.slice(1)}.` : null;
  return (
    <div className="flex flex-col gap-0.5 border-l-2 border-accent/60 pl-2 text-sm">
      <p className="font-medium text-ink">{t(su ? "terreMarquee" : "signesDeMagie")}</p>
      {su && <p className="text-ink">{su}</p>}
      {signe && <p className="text-ink-soft">{signe}</p>}
      <p className="text-xs text-ink-muted">
        {magie.date ?? jour("jour", { jour: magie.day })}, {t(`appris.${magie.how}`, { qui: magie.from ?? "" })}
      </p>
    </div>
  );
}

/** V4-101 — les os de pierre d'un pays, ou une terre perdue : l'endroit, ce qu'on en raconte, puis la bête une fois comprise. */
function OsDuLieu({ os }: { os: PlaceFossils }) {
  const t = useTranslations("solo.nature.os");
  const jour = useTranslations("solo.nature");
  const majuscule = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
  return (
    <div className="flex flex-col gap-0.5 border-l-2 border-accent/60 pl-2 text-sm">
      <p className="font-medium text-ink">{os.place ? majuscule(os.place) : t(os.spot === "lost_land" ? "terrePerdue" : "titre")}</p>
      <p className="text-ink">{t(`endroits.${os.spot}`, { pays: os.country })}</p>
      {os.legend && <p className="text-ink-soft">{t("legende", { qui: os.from ?? "", legende: os.legend })}</p>}
      {os.species && <p className="text-ink">{t("compris", { bete: os.species })}</p>}
      <p className="text-xs text-ink-muted">{os.date ?? jour("jour", { jour: os.day })}</p>
    </div>
  );
}

/** V4-76 (esquisse A) — le bloc « Trouvailles » d'un lieu : ce que le personnage y a pris, et quand pour la dernière fois. */
export function PlaceFindsView({ data, adresses }: { data: PlaceFindsBlockData; adresses: Adresses }) {
  const t = useTranslations("solo.nature");
  const os = data.fossils ?? [];
  // Ce qu'on sait du pays lui-même passe avant la liste de ce qu'on y a pris.
  const magie =
    data.magic || os.length > 0 ? (
      <div className="flex flex-col gap-2">
        {data.magic && <MagieDuLieu magie={data.magic} />}
        {os.map((o) => (
          <OsDuLieu key={`${o.country}:${o.spot}`} os={o} />
        ))}
      </div>
    ) : null;
  if (data.entries.length === 0) return magie ?? <p className="text-sm text-ink-muted">{t("vide")}</p>;
  const trouvailles = (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-ink-muted">
          <th className={TETE}>{t("trouve")}</th>
          <th className={TETE}>{t("famille")}</th>
          <th className="py-1 font-medium">{t("derniereFois")}</th>
        </tr>
      </thead>
      <tbody>
        {data.entries.map((e) => (
          <tr key={e.page ? refIdentity(e.page) : `${e.family}:${e.name}`} className={LIGNE}>
            <td className="py-0.5 pr-2 text-ink">
              {e.page ? <NomLie nom={e.name} href={adresse(adresses, e.page)} /> : e.name}
              {!e.page && <span className="ml-1.5 text-xs text-ink-muted">{t("inconnu")}</span>}
            </td>
            <td className="py-0.5 pr-2 text-ink-soft">{t(`familles.${e.family}`)}</td>
            <td className="py-0.5 text-xs text-ink-muted">{e.date ?? t("jour", { jour: e.day })}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  if (!magie) return trouvailles;
  return (
    <div className="flex flex-col gap-3">
      {magie}
      {trouvailles}
    </div>
  );
}

/** Dans l'éditeur du wiki : les adresses viennent du chargeur de puces commun, en une requête pour tout l'écran. */
export function SpeciesBlock({ data, worldSlug }: { data: SpeciesBlockData; worldSlug: string }) {
  return <SpeciesView data={data} adresses={useAdresses(worldSlug, data.finds.map((f) => f.place))} />;
}
export function PlaceFindsBlock({ data, worldSlug }: { data: PlaceFindsBlockData; worldSlug: string }) {
  return <PlaceFindsView data={data} adresses={useAdresses(worldSlug, data.entries.flatMap((e) => (e.page ? [e.page] : [])))} />;
}
function useAdresses(worldSlug: string, refs: BlockReference[]): Adresses {
  const puces = useReferenceChips(worldSlug, refs);
  return Object.fromEntries([...puces.values()].flatMap((p) => (p.kind === "entity" && p.found ? [[p.key, p.href]] : [])));
}
