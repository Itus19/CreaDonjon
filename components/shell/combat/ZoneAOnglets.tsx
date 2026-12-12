"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import PlayerRulesSidebar from "@/components/rules/PlayerRulesSidebar";
import type { LigneEffet, PartieDuree } from "@/lib/ui/ecranBataille";

/**
 * V4-158 — la zone à onglets sous le plan : Journal, Zones et effets, En
 * attente, Règles. Elle ne charge rien d'elle-même : le journal arrive du fil
 * lu par l'écran (seulement onglet ouvert), les zones du hook que le plan
 * partage, « En attente » du combat déjà lu ; seul l'onglet Règles monte l'outil
 * de recherche des règles, qui lit la liste du monde à sa première ouverture
 * (cache partagé), jamais avant.
 */

export type OngletBataille = "journal" | "zones" | "attente" | "regles";

const PREFIXE = "bataille-onglets";

export default function ZoneAOnglets({
  onglet,
  onChangerOnglet,
  journal,
  effets,
  enAttente,
  nombreEnAttente,
  worldSlug,
}: {
  onglet: OngletBataille;
  onChangerOnglet: (o: OngletBataille) => void;
  journal: ReactNode;
  effets: readonly LigneEffet[];
  enAttente: ReactNode;
  nombreEnAttente: number;
  worldSlug: string;
}) {
  const t = useTranslations("bataille");
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]">
      <Tabs
        value={onglet}
        onChange={onChangerOnglet}
        idPrefix={PREFIXE}
        aria-label={t("onglets.aria")}
        items={[
          { value: "journal", label: t("onglets.journal") },
          { value: "zones", label: `${t("onglets.zonesEtEffets")}${effets.length > 0 ? ` · ${effets.length}` : ""}` },
          { value: "attente", label: `${t("onglets.enAttente")}${nombreEnAttente > 0 ? ` · ${nombreEnAttente}` : ""}` },
          { value: "regles", label: t("onglets.regles") },
        ]}
      />
      <TabPanel idPrefix={PREFIXE} value={onglet} className="min-h-0 flex-1 overflow-y-auto">
        {onglet === "journal" && journal}
        {onglet === "zones" && <ZonesEtEffets lignes={effets} />}
        {onglet === "attente" && (nombreEnAttente === 0 ? <p className="px-1 py-2 text-xs italic text-ink-muted">{t("attente.vide")}</p> : enAttente)}
        {onglet === "regles" && <PlayerRulesSidebar worldSlug={worldSlug} sommaire />}
      </TabPanel>
    </div>
  );
}

function ZonesEtEffets({ lignes }: { lignes: readonly LigneEffet[] }) {
  const t = useTranslations("bataille.effets");
  if (lignes.length === 0) return <p className="px-1 py-2 text-xs italic text-ink-muted">{t("vide")}</p>;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1">
        {lignes.map((l) => (
          <li key={l.id} className="flex items-baseline gap-2 border-b border-edge/40 px-1 py-1 text-xs last:border-b-0">
            <span className="shrink-0 rounded-full border border-edge px-1.5 text-ink-muted">{t(l.genre)}</span>
            <b className="min-w-0 truncate text-ink">{l.titre}</b>
            <span className="min-w-0 flex-1 truncate text-ink-muted">{l.genre === "aura" ? t("auraPortee") : l.detail}</span>
            {l.duree.length > 0 && <span className="shrink-0 text-ink">{l.duree.map((d) => texteDeDuree(d, t)).join(" · ")}</span>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-muted">{t("note")}</p>
    </div>
  );
}

function texteDeDuree(d: PartieDuree, t: ReturnType<typeof useTranslations>): string {
  switch (d.cle) {
    case "tours":
      return t("duree.tours", { nombre: d.nombre });
    case "finDeTour":
      return t("duree.finDeTour", { nom: d.nom });
    case "concentration":
      return t("duree.concentration");
    case "repos":
      return t("duree.repos");
  }
}
