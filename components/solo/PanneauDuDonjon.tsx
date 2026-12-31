"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import { phraseDeLEssai } from "@/src/i18n/gestesDEnigmeFr";
import type { VueDuDonjon } from "@/src/i18n/vueDuDonjonFr";

const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const CHOIX = "rounded-full border px-3 py-1 text-xs transition-colors";
const CHAMP = "w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

/**
 * V4-359 (esquisse A) — la réglette des niveaux au bord du plan : où l'on est
 * allé, où l'on est, ce qu'une descente promet, et ce qui s'use. Les gestes
 * écrivent leur phrase dans « Que fais-tu ? » : aucune règle n'est refaite ici.
 */
export default function PanneauDuDonjon({ donjon }: { donjon: VueDuDonjon }) {
  const t = useTranslations("solo.donjon");
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3" aria-label={donjon.lieu} data-testid="reglette-des-niveaux">
      <h3 className="text-sm font-semibold text-ink">{donjon.lieu}</h3>
      <ol className="flex flex-col gap-1">
        {donjon.niveaux.map((n) => (
          <li key={n.rang} aria-current={n.etat === "here" ? "step" : undefined} className={`flex items-baseline gap-2 rounded-md border-l-2 px-2 py-1 text-xs ${n.etat === "here" ? "border-accent bg-accent/10" : n.etat === "seen" ? "border-edge-strong" : "border-dashed border-edge"}`}>
            <span className={`shrink-0 ${n.etat === "here" ? "font-semibold text-accent" : n.etat === "seen" ? "text-ink" : "text-ink-muted"}`}>
              {n.nom}
              {n.etat === "here" && ` (${t("ici")})`}
            </span>
            <span className="min-w-0 text-ink-muted">{n.detail}</span>
          </li>
        ))}
      </ol>
      {donjon.gestes.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("aller")}>
          {donjon.gestes.map((g) => (
            <button key={g.phrase} type="button" onClick={() => proposerUnePhrase(g.phrase)} className={BOUTON}>
              {g.libelle}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs tabular-nums text-ink-muted">{donjon.usure.join(" · ")}</p>
      {donjon.enigme && <Mecanisme key={JSON.stringify(donjon.enigme.etat)} enigme={donjon.enigme} />}
    </section>
  );
}

/** Le mécanisme devant soi : on touche ses éléments, et l'essai entier devient une phrase, donc un tour. */
function Mecanisme({ enigme }: { enigme: NonNullable<VueDuDonjon["enigme"]> }) {
  const t = useTranslations("solo.donjon");
  const [rangees, setRangees] = useState<string[][]>(enigme.choix.map(() => []));
  const [texte, setTexte] = useState("");
  const { mecanisme, enonce, dementi } = enigme;
  // Une clé, un signe par roue, une figure : un seul choix. Des leviers, des feux, des vannes : plusieurs, dans l'ordre.
  const plusieurs = (k: number) => k === 0 && (mecanisme === "lever_order" || mecanisme === "light_beam" || mecanisme === "water_level");
  const toucher = (k: number, libelle: string) =>
    setRangees((avant) => avant.map((r, i) => (i !== k ? r : r.includes(libelle) ? r.filter((x) => x !== libelle) : plusieurs(k) ? [...r, libelle] : [libelle])));
  // Les marques de l'eau se lisent, elles ne se touchent pas.
  const touchees = mecanisme === "water_level" ? enigme.choix.slice(0, 1) : enigme.choix;
  const marques = mecanisme === "water_level" ? (enigme.choix[1] ?? []) : [];
  const phrase = phraseDeLEssai(mecanisme, { rangees, texte }, enigme.choix.length);
  const ecrit = mecanisme === "password" || mecanisme === "offering" || mecanisme === "weight_plate";

  return (
    <div className="flex flex-col gap-2 border-t border-edge pt-2 text-sm" data-testid="mecanisme">
      <h4 className="font-semibold text-ink">{enigme.nom}</h4>
      <p className="text-xs text-ink-soft">{enigme.vue}</p>
      {[enonce, dementi].map((x, k) => x && <Gravure key={k} inscription={x} illisible={(langue) => t("illisible", { langue })} />)}
      {marques.length > 0 && <p className="text-xs tabular-nums text-ink-muted">{t("marques", { liste: marques.map((m) => m.libelle).join(", ") })}</p>}
      {touchees.map((r, k) => (
        <div key={k} className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t(`rangee.${mecanisme === "symbol_match" ? "roue" : mecanisme === "light_beam" && k === 1 ? "figure" : "elements"}`, { n: k + 1 })}>
          {mecanisme === "symbol_match" && <span className="text-xs text-ink-muted">{t("rangee.roue", { n: k + 1 })}</span>}
          {r.map((c) => {
            const rang = rangees[k]!.indexOf(c.libelle);
            return (
              <button key={c.cle} type="button" aria-pressed={rang >= 0} onClick={() => toucher(k, c.libelle)} className={`${CHOIX} ${rang >= 0 ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}>
                {rang >= 0 && mecanisme === "lever_order" ? `${rang + 1}. ${c.libelle}` : c.libelle}
              </button>
            );
          })}
          {r.length === 0 && mecanisme === "key_lock" && <span className="text-xs text-ink-muted">{t("sansCle")}</span>}
        </div>
      ))}
      {ecrit && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t(`champ.${mecanisme}`)}</span>
          <input value={texte} maxLength={120} inputMode={mecanisme === "weight_plate" ? "numeric" : "text"} onChange={(e) => setTexte(e.target.value)} className={CHAMP} />
        </label>
      )}
      <div>
        <button type="button" disabled={phrase === null} onClick={() => phrase && proposerUnePhrase(phrase)} className={BOUTON}>
          {t("essayer")}
        </button>
      </div>
      {enigme.indices.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("indices")}</span>
          <ul className="list-disc pl-4 text-xs text-ink-soft">
            {enigme.indices.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-xs text-ink-muted transition-colors hover:text-ink">{t("autrement")}</summary>
        <ul className="list-disc pl-4 pt-1 text-xs text-ink-soft">
          {enigme.chemins.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Gravure({ inscription, illisible }: { inscription: NonNullable<VueDuDonjon["enigme"]>["enonce"]; illisible: (langue: string) => string }) {
  return inscription.lue ? <p className="border-l-2 border-edge-strong pl-2 italic text-ink">« {inscription.dit} »</p> : <p className="border-l-2 border-edge pl-2 text-xs text-ink-muted">{illisible(inscription.langue.name)}</p>;
}
