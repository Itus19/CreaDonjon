"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { maledictionsDuSrd, objetsMauditsATenir } from "@/src/core/rules/maledictions";

/**
 * V4-95 (esquisse D) — l'onglet « Malédiction » de « Exposer à… » : une
 * malédiction prête (SRD) ou écrite par le MJ — son nom, ses effets dans le
 * vocabulaire commun (Désavantage, Avantage, malus, Vulnérabilité), sa fin
 * (Délivrance des malédictions, une durée en jours, un JS après chaque Repos
 * long). Le moteur la pose sur les personnes choisies ; jamais l'IA.
 */
const CARACS = ["str", "dex", "con", "int", "wis", "cha"] as const;
type Carac = (typeof CARACS)[number];
const OPS = ["disadvantage", "advantage", "malus", "vulnerable"] as const;
type Op = (typeof OPS)[number];
const CIBLES = ["attack", "save", ...CARACS.map((c) => `save.${c}`), "ac", "damage"] as const;
const DEGATS = ["bludgeoning", "piercing", "slashing", "fire", "cold", "lightning", "thunder", "acid", "poison", "necrotic", "radiant", "psychic", "force"] as const;

interface Effet {
  op: Op;
  cible: string;
  valeur: number;
}

/** Préfixe de la valeur d'un objet maudit tenu dans la liste (un monstre sans fiche du wiki). */
const OBJET = "objet:";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const bouton = "rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const boutonSecondaire = "rounded-full border border-edge px-2 py-0.5 text-xs text-ink-soft hover:bg-panel-raised";

function enModificateur(e: Effet): Record<string, unknown> {
  if (e.op === "vulnerable") return { target: `vulnerable.${e.cible}`, op: "set", value: 1 };
  if (e.op === "malus") return { target: e.cible, op: "add", value: -Math.abs(e.valeur) };
  return { target: e.cible, op: e.op };
}

export default function OngletMalediction({ occupe, onJouer }: { occupe: boolean; onJouer: (geste: Record<string, unknown>) => void }) {
  const t = useTranslations("maledictions");
  const tc = useTranslations("afflictions.caracs");
  const pretes = Object.entries(maledictionsDuSrd());
  const tenus = objetsMauditsATenir();
  const [choix, setChoix] = useState<string>("ecrite");
  const [nom, setNom] = useState("");
  const [effets, setEffets] = useState<Effet[]>([{ op: "disadvantage", cible: "save.wis", valeur: 1 }]);
  const [delivrance, setDelivrance] = useState(true);
  const [jours, setJours] = useState("");
  const [reposLong, setReposLong] = useState(false);
  const [carac, setCarac] = useState<Carac>("cha");
  const [dd, setDd] = useState(15);

  function changer(i: number, patch: Partial<Effet>) {
    setEffets((l) => l.map((e, j) => (j === i ? { ...e, ...patch, ...(patch.op === "vulnerable" ? { cible: "fire" } : patch.op ? { cible: e.op === "vulnerable" ? "save.wis" : e.cible } : {}) } : e)));
  }

  function envoyer() {
    if (choix.startsWith(OBJET)) {
      onJouer({ kind: "objet_maudit", cle: choix.slice(OBJET.length) });
      return;
    }
    if (choix !== "ecrite") {
      onJouer({ kind: "malediction", cle: choix });
      return;
    }
    const n = Number.parseInt(jours, 10);
    onJouer({
      kind: "malediction",
      def: {
        nom: nom.trim() || t("sansNom"),
        modifiers: effets.map(enModificateur),
        fin: { delivrance, ...(Number.isFinite(n) && n > 0 ? { duree: { unit: "day", amount: n } } : {}), ...(reposLong ? { apres_repos_long: { ability: carac, dc: dd } } : {}) },
      },
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <select className={champ} value={choix} onChange={(e) => setChoix(e.target.value)} aria-label={t("choix")}>
        <option value="ecrite">{t("ecrite")}</option>
        {pretes.map(([cle, m]) => (
          <option key={cle} value={cle}>
            {m.nom}
          </option>
        ))}
        <optgroup label={t("objetsTenus")}>
          {tenus.map((o) => (
            <option key={o.cle} value={`${OBJET}${o.cle}`}>
              {o.nom}
            </option>
          ))}
        </optgroup>
      </select>
      {choix !== "ecrite" && <p className="text-xs text-ink-muted">{t(choix.startsWith(OBJET) ? "objetTenuAide" : "pretteAide")}</p>}
      {choix === "ecrite" && (
        <>
          <input className={champ} placeholder={t("nom")} maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} />
          <p className="text-xs text-ink-soft">{t("effet")}</p>
          {effets.map((e, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <select className={champ} value={e.op} onChange={(ev) => changer(i, { op: ev.target.value as Op })} aria-label={t("effet")}>
                {OPS.map((o) => (
                  <option key={o} value={o}>
                    {t(`ops.${o}`)}
                  </option>
                ))}
              </select>
              <select className={champ} value={e.cible} onChange={(ev) => changer(i, { cible: ev.target.value })} aria-label={t("cible")}>
                {(e.op === "vulnerable" ? DEGATS : CIBLES).map((c) => (
                  <option key={c} value={c}>
                    {t(`cibles.${c.replace(".", "_")}`)}
                  </option>
                ))}
              </select>
              {e.op === "malus" && <input className={`w-14 text-center ${champ}`} type="number" min={1} max={10} value={e.valeur} onChange={(ev) => changer(i, { valeur: Math.min(10, Math.max(1, Number(ev.target.value) || 1)) })} aria-label={t("valeur")} />}
              {effets.length > 1 && (
                <button type="button" className={boutonSecondaire} onClick={() => setEffets((l) => l.filter((_, j) => j !== i))}>
                  {t("retirer")}
                </button>
              )}
            </div>
          ))}
          {effets.length < 8 && (
            <button type="button" className={`${boutonSecondaire} self-start`} onClick={() => setEffets((l) => [...l, { op: "disadvantage", cible: "attack", valeur: 1 }])}>
              {t("ajouter")}
            </button>
          )}
          <p className="text-xs text-ink-soft">{t("fin")}</p>
          <label className="flex items-center gap-2 text-xs text-ink-soft">
            <input type="checkbox" checked={delivrance} onChange={(e) => setDelivrance(e.target.checked)} />
            {t("delivrance")}
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-soft">
            {t("duree")}
            <input className={`w-14 text-center ${champ}`} inputMode="numeric" placeholder="—" value={jours} onChange={(e) => setJours(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          </label>
          <label className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
            <input type="checkbox" checked={reposLong} onChange={(e) => setReposLong(e.target.checked)} />
            {t("reposLong")}
            <select className={champ} value={carac} onChange={(e) => setCarac(e.target.value as Carac)} disabled={!reposLong} aria-label={t("reposLong")}>
              {CARACS.map((c) => (
                <option key={c} value={c}>
                  {tc(c)}
                </option>
              ))}
            </select>
            <input className={`w-14 text-center ${champ}`} type="number" min={1} max={30} value={dd} disabled={!reposLong} onChange={(e) => setDd(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} aria-label="DD" />
          </label>
          {!delivrance && <p className="text-xs text-ink-muted">{t("recitAide")}</p>}
        </>
      )}
      <button type="button" className={`${bouton} self-start`} disabled={occupe} onClick={envoyer}>
        {t("maudire")}
      </button>
    </div>
  );
}
