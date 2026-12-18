"use client";

import { useEffect, useState } from "react";
import EmptyState from "@/components/shell/EmptyState";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { jouerUnGesteDePiege, lireLesPieges, type GesteDePiegeUi, type IssueDuGeste, type PiegeDuMj, type VueDesPieges } from "@/lib/ui/piegesApi";
import { texteDeCourse, texteDEffet, texteDeDetection, texteDeNeutralisation } from "@/lib/ui/piegesTexte";
import type { TrapsBlockData } from "@/src/core/schemas/blocks/traps";

/**
 * V4-96 (esquisse C, choisie par l'auteur le 17 décembre 2026) — le bloc
 * « Pièges » d'un lieu, pour le MJ seul (le bloc est réservé au MJ, filtré
 * côté serveur). Chaque piège : sa fiche du SRD, sa tranche de niveaux, sa
 * pièce, l'objet qui le porte, son état ; déplié, le tableau Remarquer /
 * Neutraliser / Effet et les gestes (repéré, neutralisé, réarmé, déclencher,
 * placer sur le plan du combat en cours, retirer).
 *
 * Tous les gestes passent par la route des pièges (dés lancés par le serveur,
 * règle 8) ; la donnée et la version écrites reviennent au bloc par
 * `onBlockRefreshed`. Une lecture à l'ouverture et après chaque geste.
 */

const ETATS: Record<PiegeDuMj["etat"], string> = { arme: "Armé", neutralise: "Neutralisé", inerte: "Inerte" };
const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

function Pastille({ children, ton = "neutre" }: { children: React.ReactNode; ton?: "neutre" | "danger" | "succes" | "accent" }) {
  const couleurs = { neutre: "border-edge text-ink-soft", danger: "border-danger text-danger", succes: "border-success text-success", accent: "border-accent text-accent" }[ton];
  return <span className={`rounded-full border px-2 py-0.5 text-xs ${couleurs}`}>{children}</span>;
}

export default function TrapsBlockEditor({
  data,
  locationId,
  campaignId,
  pieces,
  onBlockRefreshed,
}: {
  data: TrapsBlockData;
  locationId: string;
  campaignId: string | null;
  /** Les noms des pièces du lieu (bloc « Pièces »). */
  pieces: string[];
  onBlockRefreshed: (fresh: { id: string; data: unknown; version: number }) => void;
}) {
  const [vue, setVue] = useState<VueDesPieges | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [faits, setFaits] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [pose, setPose] = useState(false);

  // Relue à l'ouverture et après chaque geste (`lecture` change), jamais en boucle.
  const [lecture, setLecture] = useState(0);
  useEffect(() => {
    if (!campaignId) return;
    let vivant = true;
    lireLesPieges(campaignId, locationId).then(
      (v) => {
        if (!vivant) return;
        setVue(v);
        setErreur(null);
      },
      (e: unknown) => {
        console.error("Lecture des pièges en échec", e);
        if (vivant) setErreur(e instanceof Error ? e.message : "Lecture impossible.");
      },
    );
    return () => {
      vivant = false;
    };
  }, [campaignId, locationId, lecture]);

  async function jouer(geste: GesteDePiegeUi): Promise<IssueDuGeste | null> {
    if (!campaignId) return null;
    setOccupe(true);
    setErreur(null);
    try {
      const r = await jouerUnGesteDePiege(campaignId, locationId, geste);
      setFaits(r.faits);
      if (r.bloc) onBlockRefreshed(r.bloc);
      setLecture((n) => n + 1);
      return r;
    } catch (e) {
      console.error("Geste sur un piège en échec", e);
      setErreur(e instanceof Error ? e.message : "Le geste a échoué.");
      return null;
    } finally {
      setOccupe(false);
    }
  }

  if (!campaignId) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-ink-soft">
          {data.traps.length} piège{data.traps.length > 1 ? "s" : ""} posé{data.traps.length > 1 ? "s" : ""}. Ouvre ce lieu depuis une campagne pour en poser ou les jouer.
        </p>
      </div>
    );
  }

  const pieges = vue?.pieges ?? [];
  return (
    <div className="flex flex-col gap-3" data-testid="bloc-pieges">
      {pieges.length === 0 && !pose && (
        <EmptyState
          title="Aucun piège"
          description="Une fosse dans le couloir, une aiguille dans la serrure du coffre. Réservé au MJ : la table n'en sait que ce qu'elle a repéré."
          action={<BoutonPetit onClick={() => setPose(true)}>Poser un piège</BoutonPetit>}
        />
      )}

      {pieges.map((p) => (
        <LigneDePiege
          key={p.id}
          piege={p}
          ouvert={ouvert === p.id}
          onOuvrir={() => setOuvert(ouvert === p.id ? null : p.id)}
          repereParLaTable={vue?.reperesParLaTable.includes(p.id) ?? false}
          vue={vue}
          occupe={occupe}
          jouer={jouer}
        />
      ))}

      {pose && vue ? (
        <FormulaireDePose vue={vue} pieces={pieces} occupe={occupe} onAnnuler={() => setPose(false)} onPoser={async (g) => (await jouer(g)) !== null && setPose(false)} />
      ) : (
        pieges.length > 0 && (
          <div>
            <BoutonPetit onClick={() => setPose(true)} disabled={!vue}>
              + Poser un piège
            </BoutonPetit>
          </div>
        )
      )}

      {faits.length > 0 && (
        <ul className="flex flex-col gap-0.5 rounded-md border border-accent/50 bg-accent/10 px-2 py-1.5 text-xs text-ink" aria-live="polite" data-testid="pieges-faits">
          {faits.map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      )}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}

function LigneDePiege({
  piege: p,
  ouvert,
  onOuvrir,
  repereParLaTable,
  vue,
  occupe,
  jouer,
}: {
  piege: PiegeDuMj;
  ouvert: boolean;
  onOuvrir: () => void;
  repereParLaTable: boolean;
  vue: VueDesPieges | null;
  occupe: boolean;
  jouer: (g: GesteDePiegeUi) => Promise<IssueDuGeste | null>;
}) {
  const [cibles, setCibles] = useState<string[]>([]);
  const [repere, setRepere] = useState<string>("table");
  const palier = p.palierDeLaFiche;
  const combat = vue?.combatEnCours ?? null;
  const surCePlan = p.plan && combat && p.plan.combatId === combat.id;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-edge/60 p-2" data-testid={`piege-${p.id}`}>
      <button type="button" onClick={onOuvrir} aria-expanded={ouvert} className="flex flex-wrap items-center gap-2 text-left">
        <span className="text-sm font-semibold text-ink">{p.nom}</span>
        <span className="text-xs text-ink-soft">
          {[p.piece ?? "espace principal", p.objet ? `sur ${p.objet}` : "le sol", palier ? `niveaux ${palier.niveaux[0]} à ${palier.niveaux[1]}` : null].filter(Boolean).join(" · ")}
        </span>
        <span className="ml-auto flex flex-wrap gap-1">
          <Pastille ton={p.etat === "arme" || p.roule ? "danger" : "neutre"}>{p.roule ? "Roule" : ETATS[p.etat]}</Pastille>
          {repereParLaTable && <Pastille ton="accent">Repéré par la table</Pastille>}
          {p.plan && <Pastille>Sur le plan · {p.plan.cases.length} case{p.plan.cases.length > 1 ? "s" : ""}</Pastille>}
          <span aria-hidden="true" className="text-xs text-ink-muted">
            {ouvert ? "▴" : "▾"}
          </span>
        </span>
      </button>

      {ouvert && (
        <>
          <table className="w-full border-collapse text-xs">
            <tbody>
              <tr className="odd:bg-panel-sunken/60">
                <th className="w-28 py-1 pr-2 text-left align-top font-semibold text-ink-soft">Remarquer</th>
                <td className="py-1 text-ink">{p.detection.length > 0 ? p.detection.map((d) => <p key={d.id}>{texteDeDetection(d)}</p>) : "Rien ne le trahit."}</td>
              </tr>
              <tr className="odd:bg-panel-sunken/60">
                <th className="py-1 pr-2 text-left align-top font-semibold text-ink-soft">Neutraliser</th>
                <td className="py-1 text-ink">{p.neutralisation.map((n) => <p key={n.id}>{texteDeNeutralisation(n)}</p>)}</td>
              </tr>
              <tr className="odd:bg-panel-sunken/60">
                <th className="py-1 pr-2 text-left align-top font-semibold text-ink-soft">Effet</th>
                <td className="py-1 text-ink">{palier ? texteDEffet(palier) : "Ce niveau n'est pas prévu par la fiche."}</td>
              </tr>
            </tbody>
          </table>

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-ink-soft">
              Repéré par
              <select value={repere} onChange={(e) => setRepere(e.target.value)} className={CHAMP}>
                <option value="table">Toute la table</option>
                {vue?.personnages.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>
            <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "repere", trapId: p.id, pour: repere === "table" ? "table" : [repere] })}>
              Dire repéré
            </BoutonPetit>
            {p.etat === "arme" ? (
              <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "etat", trapId: p.id, etat: "neutralise" })}>
                Neutralisé
              </BoutonPetit>
            ) : (
              <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "etat", trapId: p.id, etat: "arme" })}>
                Réarmer
              </BoutonPetit>
            )}
          </div>

          {vue && vue.personnages.length + vue.creatures.length > 0 && (
            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="mb-1 text-xs text-ink-soft">{p.roule ? "Sur son chemin ce round" : "Déclencher sur"}</legend>
              {[...vue.personnages, ...vue.creatures].map((c) => (
                <label key={c.id} className="flex items-center gap-1 text-xs text-ink">
                  <input type="checkbox" checked={cibles.includes(c.id)} onChange={(e) => setCibles(e.target.checked ? [...cibles, c.id] : cibles.filter((x) => x !== c.id))} />
                  {c.nom}
                </label>
              ))}
              <BoutonPetit
                danger
                disabled={occupe || cibles.length === 0}
                onClick={async () => {
                  if ((await jouer(p.roule ? { kind: "rouler", trapId: p.id, cibles } : { kind: "declencher", trapId: p.id, cibles })) !== null) setCibles([]);
                }}
              >
                {p.roule ? "Le rocher les frappe" : "Déclencher"}
              </BoutonPetit>
              {p.roule && (
                <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "arreter", trapId: p.id })}>
                  Le rocher s&apos;arrête
                </BoutonPetit>
              )}
            </fieldset>
          )}
          {p.roule && p.course && (
            <p className="text-xs text-ink-soft" data-testid="piege-roule">
              {texteDeCourse(p.course)}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {combat && !surCePlan && (
              <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "plan", trapId: p.id, combatId: combat.id })}>
                Placer sur le plan{combat.nom ? ` (${combat.nom})` : ""}
              </BoutonPetit>
            )}
            {p.plan && (
              <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "plan", trapId: p.id, combatId: null })}>
                Retirer du plan
              </BoutonPetit>
            )}
            {surCePlan && p.plan!.cases.length === 0 && <span className="text-xs text-ink-soft">Peins ses cases dans l&apos;écran de bataille, outil « Pièges ».</span>}
            <span className="ml-auto">
              <BoutonPetit danger disabled={occupe} onClick={() => void jouer({ kind: "retirer", trapId: p.id })}>
                Retirer le piège
              </BoutonPetit>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function FormulaireDePose({
  vue,
  pieces,
  occupe,
  onAnnuler,
  onPoser,
}: {
  vue: VueDesPieges;
  pieces: string[];
  occupe: boolean;
  onAnnuler: () => void;
  onPoser: (g: GesteDePiegeUi) => Promise<unknown>;
}) {
  const [cle, setCle] = useState(vue.modeles[0]?.cle ?? "");
  const modele = vue.modeles.find((m) => m.cle === cle);
  const [palier, setPalier] = useState(modele?.paliers[0] ?? 1);
  const [piece, setPiece] = useState<string>("");
  const [objet, setObjet] = useState("");
  const objetManquant = modele?.sur === "objet" && objet.trim().length === 0;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent/60 p-2" data-testid="poser-un-piege">
      <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          Piège
          <select
            value={cle}
            onChange={(e) => {
              setCle(e.target.value);
              setPalier(vue.modeles.find((m) => m.cle === e.target.value)?.paliers[0] ?? 1);
            }}
            className={CHAMP}
          >
            {vue.modeles.map((m) => (
              <option key={m.cle} value={m.cle}>
                {m.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          Niveaux
          <select value={palier} onChange={(e) => setPalier(Number(e.target.value))} className={CHAMP}>
            {modele?.paliers.map((n, i) => {
              const fin = modele.paliers[i + 1] ? modele.paliers[i + 1]! - 1 : 20;
              return (
                <option key={n} value={n}>
                  {n} à {fin}
                </option>
              );
            })}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          Pièce
          <select value={piece} onChange={(e) => setPiece(e.target.value)} className={CHAMP}>
            <option value="">Espace principal du lieu</option>
            {pieces.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {modele?.sur === "objet" ? "Sur quel objet (coffre, porte…)" : "Sur un objet (facultatif, sinon le sol)"}
          <input value={objet} maxLength={60} onChange={(e) => setObjet(e.target.value)} className={CHAMP} />
        </label>
      </div>
      {modele && <p className="text-xs text-ink-soft">Déclencheur : {modele.declencheur}.</p>}
      <div className="flex gap-2">
        <BoutonPetit onClick={onAnnuler} disabled={occupe}>
          Annuler
        </BoutonPetit>
        <BoutonPetit
          disabled={occupe || !modele || objetManquant}
          onClick={() => void onPoser({ kind: "poser", cle, palier, piece: piece === "" ? null : piece, objet: objet.trim() === "" ? null : objet.trim() })}
        >
          Poser
        </BoutonPetit>
      </div>
    </div>
  );
}
