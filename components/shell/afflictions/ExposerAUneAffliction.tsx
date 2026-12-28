"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import OngletMalediction from "@/components/shell/afflictions/OngletMalediction";
import SUBSTANCES from "@/data/nature/substances.json";
import { AFFLICTIONS_SRD, CARACS, EFFETS_DE_PEUR_EN_PLUS, REMEDES, type Carac, type EffetDePeurEnPlus, type Remede } from "@/src/core/rules/afflictions";

/**
 * V4-94 (option C de Gab) — le formulaire « Exposer à… », le même dans les
 * Gestes du MJ d'une créature en combat et dans la page Afflictions des
 * Outils du MJ. Les listes viennent des données du SRD (noyau) ; le geste part
 * à la route du MJ, qui lance les dés (règle 8). `cibles` : les clés des
 * porteurs (l'entité d'un PJ, `participant:<id>` sinon).
 */
type Onglet = "poison" | "contagion" | "substance" | "peur" | "stress" | "malediction" | "soigner";
// V4-95 (esquisse D) : l'onglet « Malédiction », juste avant « Soigner ».
const ONGLETS: Onglet[] = ["poison", "contagion", "substance", "peur", "stress", "malediction", "soigner"];

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const bouton = "rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const boutonSecondaire = "rounded-full border border-gm px-2 py-0.5 text-xs text-gm hover:bg-panel-raised disabled:opacity-50";

export default function ExposerAUneAffliction({ campaignId, cibles, onJoue }: { campaignId: string; cibles: readonly string[]; onJoue: (faits: string[]) => void }) {
  const t = useTranslations("afflictions");
  const tables = AFFLICTIONS_SRD;
  const [onglet, setOnglet] = useState<Onglet>("poison");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const [poison, setPoison] = useState(tables.poisons.find((p) => p.sauvegarde)?.cle ?? tables.poisons[0]!.cle);
  const [ddPoison, setDdPoison] = useState<string>("");
  const [insu, setInsu] = useState(false);
  const [partielle, setPartielle] = useState(false);
  const [contagion, setContagion] = useState(tables.contagions.exemples[0]!.cle);
  const [propagation, setPropagation] = useState(false);
  const [substance, setSubstance] = useState(SUBSTANCES.find((s) => s.key === "opium")?.key ?? SUBSTANCES[0]!.key);
  const [ddPeur, setDdPeur] = useState(tables.peur.exemples[0]!.dd);
  const [source, setSource] = useState("");
  const [enPlus, setEnPlus] = useState<EffetDePeurEnPlus[]>([]);
  const [ddStress, setDdStress] = useState(tables.tension.exemples[0]!.dd);
  const [des, setDes] = useState(tables.tension.exemples[0]!.degats.nombre);
  const [carac, setCarac] = useState<Carac>(tables.tension.caracteristique);
  const [moitie, setMoitie] = useState(false);
  const [remede, setRemede] = useState<Remede>("lesser-restoration");

  const poisonChoisi = tables.poisons.find((p) => p.cle === poison);
  const contagionChoisie = tables.contagions.exemples.find((c) => c.cle === contagion);

  async function jouer(geste: Record<string, unknown>) {
    if (cibles.length === 0) {
      setErreur(t("personne"));
      return;
    }
    setOccupe(true);
    setErreur(null);
    try {
      const r = await fetch(`/api/campaigns/${campaignId}/afflictions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cibles, geste }) });
      const corps: unknown = await r.json().catch(() => null);
      if (!r.ok) {
        setErreur(corps && typeof corps === "object" && "error" in corps && typeof corps.error === "string" ? corps.error : t("erreur"));
        return;
      }
      const faits = corps && typeof corps === "object" && "faits" in corps && Array.isArray(corps.faits) ? corps.faits.filter((f): f is string => typeof f === "string") : [];
      onJoue(faits);
    } catch (e) {
      setErreur(`${t("erreur")} ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setOccupe(false);
    }
  }

  function envoyer() {
    if (onglet === "poison") {
      const dd = Number.parseInt(ddPoison, 10);
      void jouer({ kind: "poison", cle: poison, ...(Number.isFinite(dd) ? { dd } : {}), ...(insu ? { aSonInsu: true } : {}), ...(partielle ? { dosePartielle: true } : {}) });
    } else if (onglet === "contagion") {
      void jouer({ kind: "contagion", cle: contagion, ...(insu ? { aSonInsu: true } : {}), ...(propagation ? { parPropagation: true } : {}) });
    } else if (onglet === "substance") {
      void jouer({ kind: "substance", cle: substance });
    } else if (onglet === "peur") {
      void jouer({ kind: "peur", dd: ddPeur, source: source.trim() || t("onglets.peur"), ...(enPlus.length > 0 ? { enPlus } : {}) });
    } else if (onglet === "stress") {
      void jouer({ kind: "stress", dd: ddStress, des, source: source.trim() || t("onglets.stress"), ...(carac !== tables.tension.caracteristique ? { caracteristique: carac } : {}), ...(moitie ? { moitieSiReussi: true } : {}) });
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-edge bg-panel-sunken p-2.5">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("exposer")}</p>
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {ONGLETS.map((o) => (
          <button
            key={o}
            type="button"
            role="tab"
            aria-selected={onglet === o}
            onClick={() => setOnglet(o)}
            className={`rounded-full border px-2 py-0.5 text-xs ${onglet === o ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-soft hover:bg-panel-raised"}`}
          >
            {t(`onglets.${o}`)}
          </button>
        ))}
      </div>

      {onglet === "poison" && (
        <div className="flex flex-col gap-1.5">
          <select className={champ} value={poison} onChange={(e) => setPoison(e.target.value)}>
            {tables.poisons.map((p) => (
              <option key={p.cle} value={p.cle}>
                {p.nom}
              </option>
            ))}
          </select>
          {poisonChoisi?.sauvegarde && (
            <label className="flex items-center gap-2 text-xs text-ink-soft">
              {t("dd")}
              <input className={`w-16 text-center ${champ}`} inputMode="numeric" placeholder={String(poisonChoisi.sauvegarde.dd)} value={ddPoison} onChange={(e) => setDdPoison(e.target.value.replace(/\D/g, "").slice(0, 2))} />
              <span className="text-ink-muted">{t("ddDeLaRegle", { dd: poisonChoisi.sauvegarde.dd })}</span>
            </label>
          )}
          <Case checked={insu} onChange={setInsu} label={t("aSonInsu")} aide={t("aSonInsuAide")} />
          {poisonChoisi?.voie === "ingestion" && <Case checked={partielle} onChange={setPartielle} label={t("dosePartielle")} />}
        </div>
      )}

      {onglet === "contagion" && (
        <div className="flex flex-col gap-1.5">
          <select className={champ} value={contagion} onChange={(e) => setContagion(e.target.value)}>
            {tables.contagions.exemples.map((c) => (
              <option key={c.cle} value={c.cle}>
                {c.nom}
              </option>
            ))}
          </select>
          {contagionChoisie?.exposition && <p className="text-xs text-ink-muted">{t("ddDeLaRegle", { dd: contagionChoisie.exposition.dd })}</p>}
          <Case checked={insu} onChange={setInsu} label={t("aSonInsu")} aide={t("aSonInsuAide")} />
          {contagionChoisie?.propagation && <Case checked={propagation} onChange={setPropagation} label={t("parPropagation")} />}
        </div>
      )}

      {onglet === "substance" && (
        <div className="flex flex-col gap-1.5">
          <select className={champ} value={substance} onChange={(e) => setSubstance(e.target.value)} aria-label={t("substance")}>
            {SUBSTANCES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-ink-muted">{t("substanceAide")}</p>
        </div>
      )}

      {onglet === "peur" && (
        <div className="flex flex-col gap-1.5">
          <input className={champ} placeholder={t("source")} maxLength={80} value={source} onChange={(e) => setSource(e.target.value)} />
          <Dd valeur={ddPeur} onChange={setDdPeur} exemples={tables.peur.exemples} label={t("dd")} />
          {EFFETS_DE_PEUR_EN_PLUS.map((x) => (
            <Case key={x} checked={enPlus.includes(x)} onChange={(v) => setEnPlus((l) => (v ? [...l, x] : l.filter((y) => y !== x)))} label={t(`enPlus.${x}`)} />
          ))}
        </div>
      )}

      {onglet === "stress" && (
        <div className="flex flex-col gap-1.5">
          <input className={champ} placeholder={t("sourceStress")} maxLength={80} value={source} onChange={(e) => setSource(e.target.value)} />
          <Dd
            valeur={ddStress}
            onChange={(dd) => {
              setDdStress(dd);
              const ex = tables.tension.exemples.find((x) => x.dd === dd);
              if (ex) setDes(ex.degats.nombre);
            }}
            exemples={tables.tension.exemples}
            label={t("dd")}
          />
          <label className="flex items-center gap-2 text-xs text-ink-soft">
            {t("des")}
            <input className={`w-16 text-center ${champ}`} type="number" min={1} max={20} value={des} onChange={(e) => setDes(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-soft">
            {t("caracteristique")}
            <select className={champ} value={carac} onChange={(e) => setCarac(e.target.value as Carac)}>
              {CARACS.filter((c) => c === tables.tension.caracteristique || tables.tension.autres.includes(c)).map((c) => (
                <option key={c} value={c}>
                  {t(`caracs.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <Case checked={moitie} onChange={setMoitie} label={t("moitie")} />
        </div>
      )}

      {onglet === "malediction" ? (
        <OngletMalediction occupe={occupe || cibles.length === 0} onJouer={(geste) => void jouer(geste)} />
      ) : onglet === "soigner" ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <select className={`min-w-0 flex-1 ${champ}`} value={remede} onChange={(e) => setRemede(e.target.value as Remede)}>
              {REMEDES.map((r) => (
                <option key={r} value={r}>
                  {t(`remedes.${r}`)}
                </option>
              ))}
            </select>
            <button type="button" className={bouton} disabled={occupe} onClick={() => void jouer({ kind: "remede", remede })}>
              {t("appliquerRemede")}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={boutonSecondaire} disabled={occupe} onClick={() => void jouer({ kind: "secouer" })}>
              {t("secouer")}
            </button>
            <button type="button" className={boutonSecondaire} disabled={occupe} onClick={() => void jouer({ kind: "convalescence" })} title={t("convalescenceAide")}>
              {t("convalescence")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={`self-start ${bouton}`} disabled={occupe || cibles.length === 0} onClick={envoyer}>
          {occupe ? t("enCours") : t("jouer")}
        </button>
      )}
      {erreur && <p className="text-xs text-danger">{erreur}</p>}
    </div>
  );
}

function Case({ checked, onChange, label, aide }: { checked: boolean; onChange: (v: boolean) => void; label: string; aide?: string }) {
  return (
    <label className="flex items-start gap-2 text-xs text-ink-soft">
      <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {aide && <span className="block text-ink-muted">{aide}</span>}
      </span>
    </label>
  );
}

function Dd({ valeur, onChange, exemples, label }: { valeur: number; onChange: (dd: number) => void; exemples: readonly { cle: string; nom: string; dd: number }[]; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
      {label}
      <input className={`w-14 text-center ${champ}`} type="number" min={1} max={30} value={valeur} onChange={(e) => onChange(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} />
      {exemples.map((x) => (
        <button key={x.cle} type="button" onClick={() => onChange(x.dd)} className={`rounded-full border px-1.5 ${valeur === x.dd ? "border-accent text-accent" : "border-edge text-ink-soft hover:bg-panel-raised"}`}>
          {x.nom} · {x.dd}
        </button>
      ))}
    </div>
  );
}
