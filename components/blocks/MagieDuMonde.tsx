"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import { lireAtelierDeMagie } from "@/lib/ui/atelierDeMagieApi";
import type { AtelierDeMagieVu, SortDuGrimoire } from "@/src/server/services/atelierDeMagie";
import ComposerUnSort from "./ComposerUnSort";
import FoiDuPersonnage from "./FoiDuPersonnage";
import NomDeRegle from "./NomDeRegle";
import PacteDuPersonnage from "./PacteDuPersonnage";

const PUCE = "rounded-full border border-edge px-2 py-0.5 text-xs text-ink-muted";
const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/** Un sort du grimoire : son prix du jour, ce qu'il engage, qui l'a trouvé. */
function CarteDeSort({ worldSlug, sort, etudier }: { worldSlug: string; sort: SortDuGrimoire; etudier: boolean }) {
  const t = useTranslations("atelierMagie");
  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2">
      <div className="flex items-baseline gap-2">
        <NomDeRegle worldSlug={worldSlug} ruleKey={sort.key} className="min-w-0 flex-1 truncate text-sm font-semibold">
          {sort.nom}
        </NomDeRegle>
        <span className="mech shrink-0 text-xs text-ink">{t("points", { n: sort.points })}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {sort.competences.map((c) => (
          <span key={c.nom} className={PUCE}>
            {c.nom} {c.niveau}
          </span>
        ))}
        {sort.affine > 0 && <span className={PUCE}>{t("affine", { n: sort.affine })}</span>}
      </div>
      {sort.effort.geste !== "libre" && (
        <p className={`text-xs ${sort.effort.geste === "refus" ? "text-danger" : "text-accent"}`}>{sort.effort.geste === "forcer" ? t("forcerCourt", { de: sort.effort.de, dd: sort.effort.dd }) : t("tropHautCourt", { de: sort.effort.de })}</p>
      )}
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-ink-muted">{sort.trouvePar && t("trouvePar", { nom: sort.trouvePar })}</p>
        {etudier && sort.affine < 2 && (
          <button type="button" className={BOUTON} onClick={() => proposerUnePhrase(t("phraseEtude", { sort: sort.nom }))}>
            {t("etudier")}
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * V5-33 (esquisse A) — l'onglet Magie quand la magie vient du monde : le
 * grimoire et l'atelier, l'un derrière l'autre. Les sorts s'y paient en
 * points, sans emplacement ni préparation ; on les lance depuis Actions.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture de l'onglet, une à chaque
 * tour solo tant qu'il est ouvert, une après une recherche ; aucun sondage.
 */
export default function MagieDuMonde({ worldSlug, entityId, campaignId, relireQuand, enSolo = false, noms, apres }: {
  worldSlug: string;
  entityId: string;
  campaignId: string | null;
  /** Change à chaque tour : l'atelier se relit. */
  relireQuand?: unknown;
  /** Le champ « Que fais-tu ? » est à côté : on peut y proposer une étude. */
  enSolo?: boolean;
  /** Le nom français des sorts que la fiche a déjà lus. */
  noms: ReadonlyMap<string, string>;
  /** Un sort cherché : la fiche se relit (points, sorts connus), et l'atelier avec elle (`relireQuand`). */
  apres: () => void;
}) {
  const t = useTranslations("atelierMagie");
  const [onglet, setOnglet] = useState<"grimoire" | "composer" | "foi" | "pacte">("grimoire");
  const [vu, setVu] = useState<AtelierDeMagieVu | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const relire = useCallback(async () => {
    try {
      setVu(await lireAtelierDeMagie(entityId, campaignId, t("illisible")));
      setErreur(null);
    } catch (e) {
      console.error("Atelier de magie non lu", e);
      setErreur(e instanceof Error ? e.message : t("illisible"));
    }
  }, [entityId, campaignId, t]);
  useEffect(() => {
    // Différé : la lecture ne pose l'état qu'à son retour.
    const attente = setTimeout(() => void relire(), 0);
    return () => clearTimeout(attente);
  }, [relire, relireQuand]);

  if (!vu) return <p className={`text-sm ${erreur ? "text-danger" : "text-ink-muted"}`}>{erreur ?? t("lecture")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs idPrefix="magie-monde" aria-label={t("sections")} value={onglet} onChange={setOnglet} items={[{ value: "grimoire", label: t("grimoire") }, { value: "composer", label: t("composer") }, ...(vu.foi ? [{ value: "foi" as const, label: t("foi") }] : []), ...(vu.pacte ? [{ value: "pacte" as const, label: t("pacte") }] : [])]} />
        <p className="text-xs text-ink-muted">{vu.reserve ? t("reserve", { reste: vu.reserve.reste, max: vu.reserve.max }) : t("sansReserve")}</p>
      </div>
      {vu.renfort > 0 && <p className="text-xs text-accent">{t("source", { n: vu.renfort })}</p>}
      {erreur && <p className="text-xs text-danger">{erreur}</p>}
      <TabPanel idPrefix="magie-monde" value={onglet}>
        {onglet === "foi" ? (
          <FoiDuPersonnage worldSlug={worldSlug} entityId={entityId} campaignId={campaignId} relireQuand={relireQuand} enSolo={enSolo} apres={apres} />
        ) : onglet === "pacte" ? (
          <PacteDuPersonnage worldSlug={worldSlug} entityId={entityId} campaignId={campaignId} relireQuand={relireQuand} apres={apres} />
        ) : onglet === "composer" ? (
          <ComposerUnSort
            entityId={entityId}
            campaignId={campaignId}
            vu={vu}
            apres={apres}
          />
        ) : vu.grimoire.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-ink-muted">{t("grimoireVide")}</p>
            <button type="button" className={BOUTON} onClick={() => setOnglet("composer")}>
              {t("composerUnSort")}
            </button>
          </div>
        ) : (
          <ul className="@container flex flex-col gap-2">
            {vu.grimoire.map((s) => (
              <CarteDeSort key={s.key} worldSlug={worldSlug} sort={{ ...s, nom: noms.get(s.key) ?? s.nom }} etudier={enSolo} />
            ))}
          </ul>
        )}
      </TabPanel>
    </div>
  );
}
