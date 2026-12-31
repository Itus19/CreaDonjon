"use client";

import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import { useLectureDuVolet } from "@/components/solo/useLectureDuVolet";
import { useModalKeyboard } from "@/components/shared/useModalKeyboard";
import type { LigneDuTableau, TableauMontre } from "@/src/server/services/tableauDuPouvoir";

const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised";
/** Ce qu'on montre d'abord : ce que des groupes demandent et ce qui a le plus d'appui. Le reste s'ouvre d'un geste. */
const D_ABORD = 8;
const estUneLoi = (l: LigneDuTableau): boolean => l.geste === null || l.geste.cle === "prendre" || l.geste.cle === "lever";
const SIGNE = { "-2": "− −", "-1": "−", "0": "·", "1": "+", "2": "+ +" } as const;

/**
 * V4-300 (`specs/societes.md` §12.10, §12.15, « le tableau ») — l'écran d'un
 * pouvoir, le même d'un atelier de six personnes à un État de huit groupes :
 * une ligne par décision, une colonne par groupe ou par personne, l'effet
 * attendu dans la case. Rien ne se calcule ici. Un geste s'écrit dans « Que
 * fais-tu ? » et ferme le tableau. Sans geste (le MJ), il se lit.
 */
export function TableauDuPouvoir({ tableau, choisir }: { tableau: TableauMontre; choisir?: (phrase: string) => void }) {
  const t = useTranslations("solo.tableau");
  const [tout, setTout] = useState(false);
  const { colonnes, enVigueur, aPrendre, crises, tresor } = tableau;
  const avecSolde = aPrendre.some((l) => l.solde);
  // Les réglages se voient toujours ; seules les lois sont trop nombreuses.
  const reglages = aPrendre.filter((l) => !estUneLoi(l));
  const lois = aPrendre.filter(estUneLoi);
  const vues = [...reglages, ...(tout ? lois : lois.slice(0, D_ABORD))];
  const largeur = 1 + colonnes.length + (avecSolde ? 1 : 0) + (choisir ? 1 : 0);
  const zone = (titre: string, vide: string, lignes: readonly LigneDuTableau[]) => (
    <tbody>
      <tr>
        <th colSpan={largeur} scope="colgroup" className="px-2 pb-1 pt-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">{titre}</th>
      </tr>
      {lignes.length === 0 && (
        <tr>
          <td colSpan={largeur} className="px-2 py-1 text-ink-muted">{vide}</td>
        </tr>
      )}
      {lignes.map((l) => (
        <Ligne key={l.cle} ligne={l} colonnes={colonnes} avecSolde={avecSolde} choisir={choisir} />
      ))}
    </tbody>
  );
  return (
    <div className="flex flex-col gap-3 text-sm text-ink-soft">
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        {tresor && <span>{t(`tresor.${tresor.ou}`, { signe: tresor.perte ? "−" : "+", montant: tresor.montant })}</span>}
        {tableau.decide && <span>{t(`decide.${tableau.decide}`, { n: tableau.ilFaut ?? 0 })}</span>}
        {tableau.dejaPrise && <span className="text-ink">{t("dejaPrise")}</span>}
      </p>
      {crises.length > 0 && (
        <section aria-label={t("crises")} className="flex flex-col gap-2 rounded-xl border border-accent p-3">
          <h3 className="text-sm font-semibold text-ink">{t("crises")}</h3>
          <ul className="flex flex-col gap-2">
            {crises.map((c) => (
              <li key={c.texte} className="flex flex-wrap items-center gap-2 text-ink">
                <span>{c.texte}</span>
                {choisir && c.gestes.map((g) => <Geste key={g.cle} espace="gouverne" cle={g.cle} agir={() => choisir(g.phrase)} />)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="overflow-x-auto rounded-xl border border-edge">
        <table className="w-full border-collapse">
          <thead className="text-xs text-ink">
            <tr className="border-b border-edge align-bottom">
              <th scope="col" className="min-w-52 px-2 py-2 text-left font-semibold">{t("decision")}</th>
              {colonnes.map((c) => (
                <th key={c.cle} scope="col" className="w-20 min-w-16 hyphens-auto break-words px-1 py-2 text-center font-medium">{c.nom ?? t("risque")}</th>
              ))}
              {avecSolde && <th scope="col" className="px-2 py-2 text-right font-medium">{t("solde")}</th>}
              {choisir && <th scope="col" className="px-2 py-2"><span className="sr-only">{t("agir")}</span></th>}
            </tr>
          </thead>
          {zone(t("enVigueur"), t("rienEnVigueur"), enVigueur)}
          {zone(t("aPrendre"), t("rienAPrendre"), vues)}
        </table>
      </div>
      {lois.length > D_ABORD && (
        <button type="button" onClick={() => setTout(!tout)} aria-expanded={tout} className={`self-start ${BOUTON}`}>{tout ? t("moins") : t("tout", { n: aPrendre.length })}</button>
      )}
      <p className="text-xs text-ink-muted">{t("legende")}</p>
    </div>
  );
}

function Geste({ espace, cle, court, agir }: { espace: "biens" | "commerce" | "gens" | "gouverne"; cle: string; /** Un mot suffit là où la ligne nomme déjà le geste. */ court?: string; agir: () => void }) {
  return (
    <button type="button" onClick={agir} className={BOUTON}>
      {court ?? <Libelle espace={espace} cle={cle} />}
    </button>
  );
}
/** Le libellé d'un geste, dans les mots de l'écran d'où il vient. */
function Libelle({ espace, cle }: { espace: "biens" | "commerce" | "gens" | "gouverne"; cle: string }) {
  const t = useTranslations();
  return <>{t(espace === "commerce" ? `fabrication.gestesDuCommerce.${cle}` : `solo.${espace}.gestes.${cle}`)}</>;
}

function Ligne({ ligne: l, colonnes, avecSolde, choisir }: { ligne: LigneDuTableau; colonnes: TableauMontre["colonnes"]; avecSolde: boolean; choisir?: (phrase: string) => void }) {
  const t = useTranslations("solo.tableau");
  const suite: ReactNode[] = [
    ...(l.demandee ? [t("demandee")] : []),
    ...(l.note ? [l.note] : []),
    ...(l.vote ? [t(l.vote.passe ? "passe" : "tombe", { pour: l.vote.pour, ilFaut: l.vote.ilFaut })] : []),
    ...(l.vote && !l.vote.passe && l.vote.bloquent.length > 0 ? [t("bloquent", { qui: l.vote.bloquent.join(", ") })] : []),
    ...(l.colere ? [t("colere", { degre: l.colere })] : []),
  ];
  // Une règle d'usage ne pèse sur personne : elle se dit, sans case.
  if (l.geste === null && l.texte !== null && Object.keys(l.cellules).length === 0 && suite.length === 0)
    return (
      <tr className="border-t border-edge">
        <th scope="row" colSpan={1 + colonnes.length + (avecSolde ? 1 : 0) + (choisir ? 1 : 0)} className="px-2 py-1.5 text-left font-normal text-ink">{l.texte}</th>
      </tr>
    );
  return (
    <tr className="border-t border-edge align-top">
      <th scope="row" className="px-2 py-1.5 text-left font-normal text-ink">
        {l.texte ?? (l.geste && <Libelle espace={l.geste.espace} cle={l.geste.cle} />)}
        {suite.length > 0 && <span className="block text-xs text-ink-muted">{suite.join(" · ")}</span>}
      </th>
      {colonnes.map((c) => {
        const cellule = l.cellules[c.cle];
        const signe = cellule ? SIGNE[String(cellule.sens) as keyof typeof SIGNE] : "·";
        const dit = cellule ? [t(`sens.${String(cellule.sens) as keyof typeof SIGNE}`), ...cellule.pourquoi.map((k) => t(`pourquoi.${k}`))].join(", ") : t("sens.0");
        return (
          <td key={c.cle} title={cellule ? dit : undefined} className={`px-1 py-1.5 text-center font-semibold tabular-nums ${!cellule || cellule.sens === 0 ? "text-ink-muted" : cellule.sens > 0 ? "text-success" : "text-danger"}`}>
            <span aria-hidden="true">{signe}</span>
            <span className="sr-only">{dit}</span>
          </td>
        );
      })}
      {avecSolde && <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-ink">{l.solde ? `${l.solde.perte ? "−" : "+"} ${l.solde.montant}` : ""}</td>}
      {choisir && <td className="whitespace-nowrap px-2 py-1 text-right">{l.geste && <Geste espace={l.geste.espace} cle={l.geste.cle} {...(estUneLoi(l) ? {} : { court: t("choisir") })} agir={() => choisir(l.geste!.phrase)} />}</td>}
    </tr>
  );
}

/** La fenêtre du tableau, large : même coque que `ConfirmDialog`. Il se lit à l'ouverture (docs/CABLAGE.md C1). */
export default function FenetreDuPouvoir({ url, lecture = false, onFermer }: { url: string; lecture?: boolean; onFermer: () => void }) {
  const t = useTranslations("solo.tableau");
  const panelRef = useRef<HTMLDivElement>(null);
  useModalKeyboard({ open: true, onClose: onFermer, panelRef });
  const etat = useLectureDuVolet<{ tableau: TableauMontre | null }>(url);
  const tableau = etat.statut === "pret" ? etat.donnees.tableau : null;
  const titre = tableau ? t("titre", { nom: tableau.nom, ville: tableau.ville }) : t("nom");
  const choisir = (phrase: string) => {
    proposerUnePhrase(phrase);
    onFermer();
  };
  return createPortal(
    <div className="voile-floute fixed inset-0 z-[1100] flex items-center justify-center bg-scrim p-4" onClick={onFermer} role="dialog" aria-modal="true" aria-label={titre}>
      <div ref={panelRef} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="flex max-h-full w-full max-w-[1240px] flex-col gap-3 overflow-y-auto rounded-[18px] border border-edge-strong bg-panel-raised p-4 shadow-2xl outline-none backdrop-blur-[var(--blur)]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">{titre}</h2>
          <button type="button" onClick={onFermer} className={BOUTON}>{t("fermer")}</button>
        </div>
        {tableau ? <TableauDuPouvoir tableau={tableau} {...(lecture ? {} : { choisir })} /> : <p className="text-sm text-ink-muted">{t(etat.statut === "pret" ? "rien" : etat.statut)}</p>}
      </div>
    </div>,
    document.body
  );
}
