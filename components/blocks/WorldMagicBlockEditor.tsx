"use client";

import { useEffect, useState } from "react";
import EmptyState from "@/components/shell/EmptyState";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { jouerSurLaMagieDuLieu, lireLaMagieDuLieu, type GesteDeMagieUi, type VueDeLaMagieDuLieu } from "@/lib/ui/magieDuLieuApi";
import type { Familiarite } from "@/src/core/rules/voyageLointain";
import type { WorldMagicBlockData } from "@/src/core/schemas/blocks/worldMagic";

/**
 * V4-196 (esquisse 1 A, choisie par l'auteur le 18 décembre 2026) — le bloc
 * « Magie du lieu », pour le MJ seul : les objets du monde (porte, grille…)
 * et ce que les sorts leur ont fait, les illusions et qui les a percées, et
 * la fenêtre de destination d'une Téléportation. Les gestes passent par la
 * route de la magie du lieu (dés du serveur, règle 8) ; la donnée écrite
 * revient au bloc par `onBlockRefreshed`. Une lecture à l'ouverture et après
 * chaque geste.
 */

const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";
const TONS = { ok: "border-success text-success", mal: "border-danger text-danger", or: "border-accent text-accent", gris: "border-edge text-ink-soft" } as const;
const FAMILIARITES_FR: [Familiarite, string][] = [
  ["permanent_circle", "Cercle permanent"],
  ["linked_object", "Objet lié"],
  ["very_familiar", "Grande familiarité"],
  ["seen_casually", "Vu plusieurs fois"],
  ["viewed_once", "Vu une fois ou décrit"],
  ["false_destination", "Destination factice"],
];

function Pastille({ children, ton }: { children: React.ReactNode; ton: keyof typeof TONS }) {
  return <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs ${TONS[ton]}`}>{children}</span>;
}

export default function WorldMagicBlockEditor({
  data,
  locationId,
  campaignId,
  pieces,
  onBlockRefreshed,
}: {
  data: WorldMagicBlockData;
  locationId: string;
  campaignId: string | null;
  /** Les noms des pièces du lieu (bloc « Pièces »). */
  pieces: string[];
  onBlockRefreshed: (fresh: { id: string; data: unknown; version: number }) => void;
}) {
  const [vue, setVue] = useState<VueDeLaMagieDuLieu | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [journal, setJournal] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [formulaire, setFormulaire] = useState<"objet" | "illusion" | "teleport" | null>(null);
  const [lecture, setLecture] = useState(0);

  useEffect(() => {
    if (!campaignId) return;
    let vivant = true;
    lireLaMagieDuLieu(campaignId, locationId).then(
      (v) => {
        if (!vivant) return;
        setVue(v);
        setErreur(null);
      },
      (e: unknown) => {
        console.error("Lecture de la magie du lieu en échec", e);
        if (vivant) setErreur(e instanceof Error ? e.message : "Lecture impossible.");
      },
    );
    return () => {
      vivant = false;
    };
  }, [campaignId, locationId, lecture]);

  async function jouer(geste: GesteDeMagieUi): Promise<boolean> {
    if (!campaignId) return false;
    setOccupe(true);
    setErreur(null);
    try {
      const r = await jouerSurLaMagieDuLieu(campaignId, locationId, geste);
      setJournal((j) => [...(r.faits ?? [r.fait]), ...j].slice(0, 8));
      if (r.bloc) onBlockRefreshed(r.bloc);
      setLecture((n) => n + 1);
      return true;
    } catch (e) {
      console.error("Geste sur la magie du lieu en échec", e);
      setErreur(e instanceof Error ? e.message : "Le geste a échoué.");
      return false;
    } finally {
      setOccupe(false);
    }
  }

  if (!campaignId) {
    return (
      <p className="text-sm text-ink-soft">
        {data.objets.length} objet{data.objets.length > 1 ? "s" : ""}, {data.illusions.length} illusion{data.illusions.length > 1 ? "s" : ""}. Ouvre ce lieu depuis une campagne pour les régler.
      </p>
    );
  }

  const personnages = vue?.personnages ?? [];
  const nomDe = (id: string) => personnages.find((p) => p.id === id)?.nom ?? "un personnage";
  const vide = (vue?.objets.length ?? 0) === 0 && (vue?.illusions.length ?? 0) === 0;

  return (
    <div className="flex flex-col gap-3" data-testid="bloc-magie-du-lieu">
      {vide && formulaire === null && (
        <EmptyState
          title="Rien de magique ici, pour l'instant"
          description="Une porte sous Verrou magique, une grille ouverte par Déblocage, un éboulis d'Image silencieuse. Réservé au MJ : la table ne voit d'une illusion que ce qu'elle montre."
        />
      )}

      {vue && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-ink-muted">Ici depuis {dureeEnMots(vue.minutes)}</span>
          {vue.pasDeTemps.map((m) => (
            <BoutonPetit key={m} disabled={occupe} onClick={() => void jouer({ kind: "temps", minutes: m })}>
              +{dureeEnMots(m)}
            </BoutonPetit>
          ))}
        </div>
      )}

      {vue?.objets.map((o) => (
        <LigneDObjet key={o.cle} objet={o} personnages={personnages} sorts={vue.sortsSurObjet} occupe={occupe} jouer={jouer} />
      ))}

      {vue?.illusions.map((i) => (
        <div key={i.id} className="flex flex-col gap-1.5 rounded-md border border-edge p-2">
          <div className="flex items-start justify-between gap-2 text-sm">
            <span className="min-w-0">
              <b>{i.apparence}</b> <span className="text-ink-muted">({i.engluage !== undefined ? i.sortNom : `${i.sortNom}, ${nomDe(i.lanceurId)}`}){i.piece ? ` · ${i.piece}` : ""}</span>
            </span>
            <span className="flex shrink-0 flex-wrap justify-end gap-1">
              <Pastille ton={i.engluage !== undefined ? "or" : "gris"}>DD {i.dd}{i.sens === "sound" ? " · son" : ""}</Pastille>
              {i.reste && <Pastille ton="gris">{i.reste}</Pastille>}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-ink-muted">Percée par</span>
            {personnages
              .filter((p) => p.id !== i.lanceurId)
              .map((p) => (
                <label key={p.id} className="flex items-center gap-1">
                  <input type="checkbox" disabled={occupe} checked={i.percee.includes(p.id)} onChange={(e) => void jouer({ kind: "illusion_percee", illusionId: i.id, parId: p.id, percee: e.target.checked })} />
                  {p.nom}
                </label>
              ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <ChoixDePersonnage libelle="Étude de…" personnages={personnages.filter((p) => p.id !== i.lanceurId && !i.percee.includes(p.id))} occupe={occupe} onChoisir={(id) => void jouer({ kind: "illusion_etude", illusionId: i.id, parId: id })} />
            {i.sens !== "sound" && <ChoixDePersonnage libelle="Touchée par…" personnages={personnages.filter((p) => p.id !== i.lanceurId && !i.percee.includes(p.id))} occupe={occupe} onChoisir={(id) => void jouer({ kind: "illusion_touchee", illusionId: i.id, parId: id })} />}
            <BoutonPetit disabled={occupe} onClick={() => void jouer({ kind: "illusion_retirer", illusionId: i.id })}>
              Dissiper
            </BoutonPetit>
          </div>
        </div>
      ))}

      {formulaire === "objet" && <FormulaireDObjet pieces={pieces} occupe={occupe} onPoser={(g) => void jouer(g).then((ok) => ok && setFormulaire(null))} onAnnuler={() => setFormulaire(null)} />}
      {formulaire === "illusion" && vue && <FormulaireDIllusion vue={vue} pieces={pieces} occupe={occupe} onPoser={(g) => void jouer(g).then((ok) => ok && setFormulaire(null))} onAnnuler={() => setFormulaire(null)} />}
      {formulaire === "teleport" && vue && <FenetreDeTeleportation vue={vue} occupe={occupe} onLancer={(g) => void jouer(g)} onFermer={() => setFormulaire(null)} />}

      {formulaire === null && (
        <div className="flex flex-wrap gap-2">
          <BoutonPetit disabled={occupe || !vue} onClick={() => setFormulaire("objet")}>+ Objet</BoutonPetit>
          <BoutonPetit disabled={occupe || !vue} onClick={() => setFormulaire("illusion")}>+ Illusion</BoutonPetit>
          <BoutonPetit disabled={occupe || !vue} onClick={() => setFormulaire("teleport")}>Téléportation…</BoutonPetit>
        </div>
      )}

      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
      {journal.map((f, k) => (
        <p key={k} className="border-l-2 border-accent pl-2 text-xs text-ink-soft">
          {f}
        </p>
      ))}
    </div>
  );
}

/** « 12 min », « 1 h », « 2 h 10 », « 3 j 4 h ». */
function dureeEnMots(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const j = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (j > 0) return h > 0 ? `${j} j ${h} h` : `${j} j`;
  return m > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

function ChoixDePersonnage({ libelle, personnages, occupe, onChoisir }: { libelle: string; personnages: { id: string; nom: string }[]; occupe: boolean; onChoisir: (id: string) => void }) {
  if (personnages.length === 0) return null;
  return (
    <select aria-label={libelle} disabled={occupe} value="" onChange={(e) => e.target.value && onChoisir(e.target.value)} className="rounded-full border border-edge bg-transparent px-2 py-1 text-xs text-ink">
      <option value="">{libelle}</option>
      {personnages.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nom}
        </option>
      ))}
    </select>
  );
}

function LigneDObjet({
  objet,
  personnages,
  sorts,
  occupe,
  jouer,
}: {
  objet: VueDeLaMagieDuLieu["objets"][number];
  personnages: { id: string; nom: string }[];
  sorts: VueDeLaMagieDuLieu["sortsSurObjet"];
  occupe: boolean;
  jouer: (g: GesteDeMagieUi) => Promise<boolean>;
}) {
  const [sort, setSort] = useState<VueDeLaMagieDuLieu["sortsSurObjet"][number]["cle"]>("knock");
  const etat = (e: "ouvrir" | "fermer" | "briser" | "retablir" | "retirer") => void jouer({ kind: "objet_etat", cle: objet.cle, etat: e });
  const lanceur = objet.lanceurVerrou ? personnages.find((p) => p.id === objet.lanceurVerrou)?.nom : null;
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-edge p-2">
      <div className="flex items-start justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">
          <b>{objet.nom}</b>
          {objet.piece ? <span className="text-ink-muted"> · {objet.piece}</span> : null}
        </span>
        <Pastille ton={objet.etat.ton}>
          {objet.etat.texte}
          {lanceur ? ` · ${lanceur}` : ""}
          {objet.reste ? ` · ${objet.reste}` : ""}
        </Pastille>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <BoutonPetit disabled={occupe} onClick={() => etat("ouvrir")}>Ouvrir</BoutonPetit>
        <BoutonPetit disabled={occupe} onClick={() => etat("fermer")}>Fermer</BoutonPetit>
        <BoutonPetit disabled={occupe} onClick={() => etat("briser")}>Briser</BoutonPetit>
        {objet.lanceurVerrou && <BoutonPetit disabled={occupe} onClick={() => etat("retablir")}>Rétablir le verrou</BoutonPetit>}
        <BoutonPetit disabled={occupe} danger onClick={() => etat("retirer")}>Retirer</BoutonPetit>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <select aria-label="Sort" value={sort} disabled={occupe} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-full border border-edge bg-transparent px-2 py-1 text-xs text-ink">
          {sorts.map((s) => (
            <option key={s.cle} value={s.cle}>
              {s.nom}
            </option>
          ))}
        </select>
        <ChoixDePersonnage libelle="lancé par…" personnages={personnages} occupe={occupe} onChoisir={(id) => void jouer({ kind: "objet_sort", cle: objet.cle, sort, lanceurId: id })} />
      </div>
    </div>
  );
}

function ChampPiece({ pieces, value, onChange }: { pieces: string[]; value: string | null; onChange: (v: string | null) => void }) {
  if (pieces.length === 0) return null;
  return (
    <select aria-label="Pièce" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={CHAMP}>
      <option value="">Tout le lieu</option>
      {pieces.map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </select>
  );
}

function FormulaireDObjet({ pieces, occupe, onPoser, onAnnuler }: { pieces: string[]; occupe: boolean; onPoser: (g: GesteDeMagieUi) => void; onAnnuler: () => void }) {
  const [nom, setNom] = useState("");
  const [piece, setPiece] = useState<string | null>(null);
  const [fermee, setFermee] = useState(true);
  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent/50 p-2">
      <span className="text-xs uppercase tracking-wider text-ink-muted">+ Objet</span>
      <div className="flex flex-wrap gap-2">
        <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="porte du caveau, grille, coffre…" maxLength={40} className={`${CHAMP} min-w-40 flex-1`} />
        <ChampPiece pieces={pieces} value={piece} onChange={setPiece} />
      </div>
      <label className="flex items-center gap-1.5 text-xs text-ink-soft">
        <input type="checkbox" checked={fermee} onChange={(e) => setFermee(e.target.checked)} /> Fermé à clé
      </label>
      <div className="flex gap-2">
        <BoutonPetit disabled={occupe || nom.trim() === ""} onClick={() => onPoser({ kind: "objet_poser", nom, piece, fermetures: fermee ? ["lock"] : [] })}>Poser</BoutonPetit>
        <BoutonPetit onClick={onAnnuler}>Annuler</BoutonPetit>
      </div>
    </div>
  );
}

function FormulaireDIllusion({ vue, pieces, occupe, onPoser, onAnnuler }: { vue: VueDeLaMagieDuLieu; pieces: string[]; occupe: boolean; onPoser: (g: GesteDeMagieUi) => void; onAnnuler: () => void }) {
  const [sort, setSort] = useState<VueDeLaMagieDuLieu["sortsDIllusion"][number]["cle"] | "tarot" | "mimique">(vue.sortsDIllusion[0]?.cle ?? "silent-image");
  const [lanceur, setLanceur] = useState(vue.personnages[0]?.id ?? "");
  const [apparence, setApparence] = useState("");
  const [piece, setPiece] = useState<string | null>(null);
  const [son, setSon] = useState(false);
  const [dd, setDd] = useState("");
  const auChoix = vue.sortsDIllusion.find((s) => s.cle === sort)?.auChoix ?? false;
  const tarot = sort === "tarot";
  const mimique = sort === "mimique";
  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent/50 p-2">
      <span className="text-xs uppercase tracking-wider text-ink-muted">+ Illusion</span>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={CHAMP}>
          {vue.sortsDIllusion.map((s) => (
            <option key={s.cle} value={s.cle}>
              {s.nom}
            </option>
          ))}
          <option value="tarot">Tarot fantasmagorique</option>
          <option value="mimique">Mimique (Changement d&apos;aspect)</option>
        </select>
        {!mimique && (
          <select aria-label={tarot ? "Tirée par" : "Lancée par"} value={lanceur} onChange={(e) => setLanceur(e.target.value)} className={CHAMP}>
            {vue.personnages.map((p) => (
              <option key={p.id} value={p.id}>
                {tarot ? `tirée par ${p.nom}` : p.nom}
              </option>
            ))}
          </select>
        )}
        <ChampPiece pieces={pieces} value={piece} onChange={setPiece} />
      </div>
      {tarot ? (
        <p className="text-xs text-ink-muted">Le serveur lance le d100 : la lame dit la créature. DD 15 pour la percer, jusqu&apos;à dissipation.</p>
      ) : (
        <input value={apparence} onChange={(e) => setApparence(e.target.value)} placeholder={mimique ? "Ce qu'elle imite : un coffre cerclé de fer" : "Ce qu'elle montre : un éboulis bouche le couloir"} maxLength={200} className={CHAMP} />
      )}
      {mimique && <p className="text-xs text-ink-muted">DD 15 pour la reconnaître (10 + sa Discrétion, choix du moteur) ; qui la touche lui adhère, Agrippé (évasion DD 13).</p>}
      {!tarot && !mimique && (
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        {auChoix && (
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={son} onChange={(e) => setSon(e.target.checked)} /> Un son plutôt qu&apos;une image
          </label>
        )}
        <label className="flex items-center gap-1.5">
          DD
          <input value={dd} onChange={(e) => setDd(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="fiche" inputMode="numeric" className={`${CHAMP} w-14`} />
        </label>
        <span className="text-ink-muted">Vide : le DD des sorts de la fiche du lanceur.</span>
      </div>
      )}
      <div className="flex gap-2">
        {tarot ? (
          <BoutonPetit disabled={occupe || !lanceur} onClick={() => onPoser({ kind: "illusion_tarot", lanceurId: lanceur, piece })}>
            Piocher une lame
          </BoutonPetit>
        ) : mimique ? (
          <BoutonPetit disabled={occupe || apparence.trim() === ""} onClick={() => onPoser({ kind: "mimique_poser", apparence, piece })}>
            Poser
          </BoutonPetit>
        ) : (
          <BoutonPetit disabled={occupe || !lanceur || apparence.trim() === ""} onClick={() => onPoser({ kind: "illusion_poser", sort, lanceurId: lanceur, apparence, piece, son, ...(dd ? { dd: Number(dd) } : {}) })}>
            Poser
          </BoutonPetit>
        )}
        <BoutonPetit onClick={onAnnuler}>Annuler</BoutonPetit>
      </div>
    </div>
  );
}

function FenetreDeTeleportation({ vue, occupe, onLancer, onFermer }: { vue: VueDeLaMagieDuLieu; occupe: boolean; onLancer: (g: GesteDeMagieUi) => void; onFermer: () => void }) {
  const [lanceur, setLanceur] = useState(vue.personnages[0]?.id ?? "");
  const [ville, setVille] = useState(vue.villes[0]?.id ?? "");
  const [familiarite, setFamiliarite] = useState<Familiarite | "">("");
  const [voyageurs, setVoyageurs] = useState<string[]>([]);
  if (vue.villes.length === 0) {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-accent/50 p-2 text-sm text-ink-soft">
        Ce monde n&apos;a pas de carte : la Téléportation n&apos;a aucune ville où mener.
        <BoutonPetit onClick={onFermer}>Fermer</BoutonPetit>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent/50 p-2">
      <span className="text-xs uppercase tracking-wider text-ink-muted">Téléportation</span>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Lanceur" value={lanceur} onChange={(e) => setLanceur(e.target.value)} className={CHAMP}>
          {vue.personnages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom}
            </option>
          ))}
        </select>
        <select aria-label="Destination" value={ville} onChange={(e) => setVille(e.target.value)} className={CHAMP}>
          {vue.villes.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nom}
              {v.cercle ? " (cercle)" : ""}
            </option>
          ))}
        </select>
        <select aria-label="Familiarité" value={familiarite} onChange={(e) => setFamiliarite(e.target.value as Familiarite | "")} className={CHAMP}>
          <option value="">Proposée par le moteur</option>
          {FAMILIARITES_FR.map(([cle, nom]) => (
            <option key={cle} value={cle}>
              {nom}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-ink-muted">Le moteur propose « objet lié » quand le sac du lanceur porte un objet pris là-bas, sinon « vu une fois ou décrit ». Le d100 est lancé par le serveur.</p>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-ink-muted">Avec</span>
        {vue.personnages
          .filter((p) => p.id !== lanceur)
          .map((p) => (
            <label key={p.id} className="flex items-center gap-1">
              <input type="checkbox" checked={voyageurs.includes(p.id)} onChange={(e) => setVoyageurs((v) => (e.target.checked ? [...v, p.id] : v.filter((x) => x !== p.id)))} />
              {p.nom}
            </label>
          ))}
      </div>
      <div className="flex gap-2">
        <BoutonPetit disabled={occupe || !lanceur || !ville} onClick={() => onLancer({ kind: "teleport", lanceurId: lanceur, siteId: ville, voyageurs: voyageurs.filter((v) => v !== lanceur), ...(familiarite ? { familiarite } : {}) })}>
          Lancer le d100
        </BoutonPetit>
        <BoutonPetit onClick={onFermer}>Fermer</BoutonPetit>
      </div>
    </div>
  );
}
