"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRuleEntryBlocks } from "@/components/blocks/useRuleEntryBlocks";
import { useWorldRuleEntries } from "@/components/blocks/useWorldRuleEntries";
import { ciblesCocheesDOffice, classerSort, zoneDuSort, type Lancable } from "@/lib/ui/initiative";
import { lancerPourMonstre } from "@/lib/ui/monstreLancerApi";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

const BOUTON = "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

/**
 * V4-127 (esquisse A, choix de l'auteur du 10 décembre 2026) — les sorts de l'incantation d'un monstre
 * et ses actions à sauvegarde, une rangée chacun avec « Lancer ▸ ». Le clic déplie sous la rangée la
 * liste des cibles à cocher, puis « Lancer sur N » : le serveur lance tout (règle 8) et l'écran se relit
 * par son canal habituel. Le résultat s'affiche sous la rangée, comme au journal.
 */
export default function RangeesLancer({
  lancables,
  contexte,
}: {
  lancables: Lancable[];
  contexte: {
    acteur: CombatParticipantRow;
    participants: CombatParticipantRow[];
    worldSlug: string;
    campaignId: string;
    combatId: string;
    enCours: boolean;
    apresJet: () => void;
    /** V4-115 : c'est son tour ; ses actions légendaires attendent la fin du tour d'une autre créature. */
    sonTour?: boolean;
  };
}) {
  const t = useTranslations("initiative");
  const blocs = useRuleEntryBlocks(
    contexte.worldSlug,
    lancables.filter((l) => l.kind === "sort").map((l) => l.cle),
  );
  // V4-166 : le nom du sort tel que le monde l'écrit (« Boule de feu »), pas sa clé (« fireball ») ; liste en cache par monde.
  const entrees = useWorldRuleEntries(contexte.worldSlug);
  const nomDe = (l: Lancable) => (l.kind === "sort" ? (entrees.find((e) => e.entryType === "spell" && e.key === l.cle)?.name ?? l.nom) : l.nom);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [cochees, setCochees] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{
    cle: string;
    faits: string[];
    erreur: boolean;
  } | null>(null);
  const cibles = contexte.participants.filter((p) => p.id !== contexte.acteur.id);

  const ouvrir = (cle: string) => {
    setOuvert((o) => (o === cle ? null : cle));
    setCochees(new Set());
    setResultat(null);
  };

  async function lancer(l: Lancable) {
    setBusy(true);
    try {
      const faits = await lancerPourMonstre(
        contexte.campaignId,
        contexte.combatId,
        {
          acteurId: contexte.acteur.id,
          quoi: l.kind === "sort" ? { kind: "sort", cle: l.cle } : { kind: "sauvegarde", nom: l.cle },
          cibleIds: [...cochees],
          ...(l.legendaire ? { legendaire: l.legendaire.nom } : {}),
        },
        t("erreurLancer"),
      );
      setResultat({ cle: l.cle, faits, erreur: false });
      setOuvert(null);
      contexte.apresJet();
    } catch (e) {
      console.error("Lancer pour un monstre en échec", e);
      setResultat({
        cle: l.cle,
        faits: [e instanceof Error ? e.message : t("erreurLancer")],
        erreur: true,
      });
    } finally {
      setBusy(false);
    }
  }

  if (lancables.length === 0) return null;
  return (
    <>
      {lancables.map((l) => {
        const cle = `${l.legendaire ? "legendaire:" : ""}${l.kind}:${l.cle}${l.cout ? `:${l.cout}` : ""}`;
        const { niveau } = l.kind === "sort" ? classerSort(blocs[l.cle]) : { niveau: null };
        const morceaux = [
          // V4-115 (esquisse A) : « Légendaire · 1 », et le verrou d'une action déjà jouée depuis son tour.
          l.legendaire ? t("legendaireCout", { cout: l.legendaire.cout }) : null,
          l.legendaire?.verrouillee ? t("legendaireVerrouillee") : null,
          l.kind === "sort" ? (blocs[l.cle] ? (niveau === 0 ? t("sortMineur") : t("sortNiveau", { niveau: niveau ?? 0 })) : t("incantation")) : null,
          l.recharge ? (l.reste === 0 ? t("rechargeVide") : t("recharge")) : l.usages === null ? (l.kind === "sort" ? t("aVolonte") : null) : t("usagesJour", { reste: l.reste ?? 0, max: l.usages }),
          l.dd !== null ? t("sauvegardeDd", { dd: l.dd }) : null,
          l.cout === "bonus" ? t("coutBonus") : l.cout === "reaction" ? t("coutReaction") : null,
        ].filter((m): m is string => m !== null);
        const epuise = l.reste === 0 || (l.legendaire !== undefined && !l.legendaire.possible);
        const horsTour = l.legendaire !== undefined && contexte.sonTour === true;
        return (
          <li key={cle} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="truncate text-sm font-semibold text-ink">{nomDe(l)}</b>
                <small className="truncate text-xs text-ink-muted">{morceaux.join(" · ")}</small>
              </span>
              <button
                type="button"
                disabled={!contexte.enCours || epuise || horsTour || busy}
                title={!contexte.enCours ? t("jetsApresDebut") : horsTour ? t("legendaireSonTour") : undefined}
                onClick={() => ouvrir(cle)}
                className={BOUTON}
                aria-expanded={ouvert === cle}
              >
                {t("lancer")} ▸
              </button>
            </div>
            {ouvert === cle && (
              <div role="group" aria-label={t("ciblesDe", { nom: nomDe(l) })} className="ml-3.5 flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2 text-sm">
                <p className="text-xs text-ink-muted">{t("ciblesDe", { nom: nomDe(l) })}</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {cibles.map((c) => (
                    <label key={c.id} className="inline-flex items-center gap-1 text-ink">
                      <input
                        type="checkbox"
                        checked={cochees.has(c.id)}
                        onChange={(e) =>
                          setCochees((prev) => {
                            // La première cochée entraîne celles que la zone prend sur le plan (V4-127) ; ensuite, à la main.
                            if (e.target.checked && prev.size === 0) {
                              const zone = l.kind === "sort" ? zoneDuSort(blocs[l.cle]) : l.zone;
                              return new Set(ciblesCocheesDOffice({ zone, acteur: contexte.acteur, participants: contexte.participants, premiere: c.id }));
                            }
                            const n = new Set(prev);
                            if (e.target.checked) n.add(c.id);
                            else n.delete(c.id);
                            return n;
                          })
                        }
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy || cochees.size === 0}
                    onClick={() => void lancer(l)}
                    className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    {t("lancerSur", { n: cochees.size })}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setOuvert(null)} className={BOUTON}>
                    {t("annulerLancer")}
                  </button>
                </div>
              </div>
            )}
            {resultat?.cle === l.cle && (
              <p role={resultat.erreur ? "alert" : "status"} className={`ml-3.5 text-xs ${resultat.erreur ? "text-danger" : "text-ink-muted"}`}>
                {resultat.faits.join(" ")}
              </p>
            )}
          </li>
        );
      })}
    </>
  );
}
