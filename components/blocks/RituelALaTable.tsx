"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import { aidesDuRituel, lancerEnRituel, type AideProposee } from "@/lib/ui/atelierDeMagieApi";
import { HEURES_PROPOSEES, rituelPrevu } from "@/lib/ui/rituelPrevu";
import type { SortEnPoints } from "@/lib/ui/grimoireAuJeu";

const CHOIX = "rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:opacity-50";

/**
 * V5-42 — lancer un sort en rituel depuis la fiche, à la table : des heures et
 * des personnes qui prêtent leurs points relèvent le plafond. Le serveur relit
 * les réserves et lance les dés ; ce qui s'est passé s'affiche ici.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture du volet et après chaque rituel, une écriture au lancer.
 */
export default function RituelALaTable({ entityId, campaignId, sort, reste, apres }: {
  entityId: string;
  campaignId: string;
  sort: { key: string; niveau: number; prix: SortEnPoints };
  /** Les points qui restent à qui mène le rituel. */
  reste: number;
  apres: () => void;
}) {
  const t = useTranslations("atelierMagie.rituel");
  const [ouvert, setOuvert] = useState(false);
  const [aides, setAides] = useState<AideProposee[] | null>(null);
  const [choisies, setChoisies] = useState<readonly string[]>([]);
  const [heures, setHeures] = useState<number>(1);
  /** Les réserves changent après un rituel : on les relit. */
  const [menes, setMenes] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const [dit, setDit] = useState<{ texte: string; erreur: boolean } | null>(null);

  useEffect(() => {
    if (!ouvert) return;
    let annule = false;
    aidesDuRituel(entityId, campaignId, t("illisible"))
      .then((l) => !annule && setAides(l))
      .catch((e: unknown) => {
        console.error("Aides du rituel non lues", e);
        if (!annule) setDit({ texte: e instanceof Error ? e.message : t("illisible"), erreur: true });
      });
    return () => {
      annule = true;
    };
  }, [ouvert, menes, entityId, campaignId, t]);

  const prevu = rituelPrevu({ prix: sort.prix, heures, reserves: [reste, ...(aides ?? []).filter((a) => choisies.includes(a.id)).map((a) => a.reste)] });

  async function lancer() {
    setOccupe(true);
    try {
      const r = await lancerEnRituel(entityId, campaignId, { spellKey: sort.key, slotLevel: sort.niveau, heures, aides: choisies }, t("echec"));
      setDit({ texte: [...(r.faits ?? []), ...(r.damage ? [t("degats", { n: r.damage.total })] : [])].join(" "), erreur: false });
      setChoisies([]);
      setMenes((n) => n + 1);
      apres();
    } catch (e) {
      console.error("Rituel en échec", e);
      setDit({ texte: e instanceof Error ? e.message : t("echec"), erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)} className={`${CHOIX} w-fit border-edge text-ink hover:border-accent hover:text-accent`}>
        {t("bouton")} {ouvert ? "▴" : "▾"}
      </button>
      {ouvert && (
        <div className="flex flex-col gap-2 border-l border-edge pl-3">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("heures")}>
            <span className="text-xs text-ink-muted">{t("heures")}</span>
            {HEURES_PROPOSEES.map((h) => (
              <button key={h} type="button" aria-pressed={h === heures} disabled={occupe} onClick={() => setHeures(h)} className={`${CHOIX} ${h === heures ? "border-accent text-accent" : "border-edge text-ink-soft"}`}>
                {h} h
              </button>
            ))}
          </div>
          {(aides ?? []).map((a) => (
            <Checkbox key={a.id} ecritAilleurs checked={choisies.includes(a.id)} onChange={() => setChoisies((c) => (c.includes(a.id) ? c.filter((x) => x !== a.id) : [...c, a.id]))} disabled={occupe} label={t("aide", { nom: a.nom, reste: a.reste })} className="text-sm text-ink" />
          ))}
          {aides?.length === 0 && <p className="text-xs text-ink-muted">{t("personne")}</p>}
          <p className={`text-xs ${prevu.bloque ? "text-danger" : "text-ink-soft"}`}>
            {t("plafond", { n: prevu.renfort })} {prevu.bloque ? t(prevu.bloque) : prevu.force !== undefined ? t("force", { dd: prevu.force }) : t("libre")}
          </p>
          <button type="button" disabled={occupe || prevu.bloque !== undefined} onClick={() => void lancer()} className="w-fit rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
            {t("lancer")}
          </button>
          {dit && (
            <p role="status" className={`text-xs ${dit.erreur ? "text-danger" : "text-ink"}`}>
              {dit.texte}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
