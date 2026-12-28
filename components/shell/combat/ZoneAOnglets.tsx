"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import PlayerRulesSidebar from "@/components/rules/PlayerRulesSidebar";
import type { LigneEffet, PartieDuree } from "@/lib/ui/ecranBataille";
import { ongletsDeLaZone, ongletValide, type OngletBataille } from "@/lib/ui/ecranJoueuse";

/**
 * V4-158 — la zone à onglets sous le plan : Journal, Zones et effets, En
 * attente, Règles. Elle ne charge rien d'elle-même : le journal arrive du fil
 * lu par l'écran (seulement onglet ouvert), les zones du hook que le plan
 * partage, « En attente » du combat déjà lu ; seul l'onglet Règles monte l'outil
 * de recherche des règles, qui lit la liste du monde à sa première ouverture
 * (cache partagé), jamais avant.
 *
 * V4-163 — le même composant sert l'écran des joueuses (`mode="joueuse"`) : pas
 * d'onglet « En attente » ; le journal s'y appelle « Ce qui vient de se passer » ;
 * avec `combat` (téléphone, à son tour), l'onglet « Combat » porte le volet de sa
 * fiche, gardé monté quand on change d'onglet. La liste des onglets vient de
 * `ongletsDeLaZone`. V4-165 : avec `distance`, « Journal » devient « Fil » (le même emplacement
 * porte les messages de la table, les événements du combat et la saisie).
 */

export type { OngletBataille };

const PREFIXE = "bataille-onglets";

export default function ZoneAOnglets({
  onglet,
  onChangerOnglet,
  journal,
  effets,
  enAttente,
  nombreEnAttente = 0,
  worldSlug,
  mode = "mj",
  combat,
  distance = false,
  nonLus = 0,
}: {
  onglet: OngletBataille;
  onChangerOnglet: (o: OngletBataille) => void;
  journal: ReactNode;
  effets: readonly LigneEffet[];
  /** Le MJ seulement. */
  enAttente?: ReactNode;
  nombreEnAttente?: number;
  worldSlug: string;
  mode?: "mj" | "joueuse";
  /** V4-163 : le volet de sa fiche (téléphone, à son tour). Absent : pas d'onglet « Combat ». */
  combat?: ReactNode;
  /** V4-165 : le jeu à distance. « Journal » devient « Fil » (le contenu de `journal` : messages, événements, saisie). */
  distance?: boolean;
  /** V4-165 : les messages non lus, sur l'onglet « Fil » (téléphone). */
  nonLus?: number;
}) {
  const t = useTranslations("bataille");
  const liste = ongletsDeLaZone({ mode, avecCombat: combat !== undefined, distance });
  const actif = ongletValide(onglet, liste);
  const libelles: Record<OngletBataille, string> = {
    combat: t("onglets.combat"),
    fil: `${t("onglets.fil")}${nonLus > 0 ? ` · ${nonLus}` : ""}`,
    journal: mode === "joueuse" ? t("onglets.journalJoueuse") : t("onglets.journal"),
    zones: `${t("onglets.zonesEtEffets")}${effets.length > 0 ? ` · ${effets.length}` : ""}`,
    attente: `${t("onglets.enAttente")}${nombreEnAttente > 0 ? ` · ${nombreEnAttente}` : ""}`,
    regles: t("onglets.regles"),
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]">
      <Tabs
        value={actif}
        onChange={onChangerOnglet}
        idPrefix={PREFIXE}
        aria-label={t("onglets.aria")}
        items={liste.map((value) => ({ value, label: libelles[value] }))}
      />
      <TabPanel idPrefix={PREFIXE} value={actif} className="min-h-0 flex-1 overflow-y-auto">
        {/* Le volet reste monté sous un autre onglet : sa fiche ne se relit pas à chaque va-et-vient.
            V4-166 : `min-h-full`, pas `h-full` : la fiche garde sa hauteur et c'est cet onglet qui défile ; bornée à
            la hauteur de l'onglet, elle écrasait ses propres onglets (Actions, Sac…) à zéro sur téléphone. */}
        {combat !== undefined && (
          <div hidden={actif !== "combat"} className="min-h-full">
            {combat}
          </div>
        )}
        {(actif === "journal" || actif === "fil") && journal}
        {actif === "zones" && <ZonesEtEffets lignes={effets} />}
        {actif === "attente" && (nombreEnAttente === 0 ? <p className="px-1 py-2 text-xs italic text-ink-muted">{t("attente.vide")}</p> : enAttente)}
        {actif === "regles" && <PlayerRulesSidebar worldSlug={worldSlug} sommaire />}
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
            <span className="line-clamp-2 min-w-0 flex-1 text-ink-muted">{l.genre === "aura" ? (l.detail !== "" ? t("auraPorteeRayon", { rayon: l.detail }) : t("auraPortee")) : l.detail}</span>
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
