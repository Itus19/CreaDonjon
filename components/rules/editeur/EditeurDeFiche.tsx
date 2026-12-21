"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { BlocDeFiche, ErreurDeFiche } from "@/src/core/rules/editeurDeFiche";
import type { RuleEntryDetail } from "@/src/server/services/rules";
import { isBlockType, type BlockType, type EntryType } from "@/src/core/schemas/rule-blocks";
import { DEFAULT_BLOCK_DISPLAY } from "@/src/core/schemas/rule-blocks/blockDisplay";
import { useWorldRuleEntries, clearWorldRuleEntriesCache } from "@/components/blocks/useWorldRuleEntries";
import Tabs from "@/components/shared/Tabs";
import Dropdown from "@/components/shared/Dropdown";
import { EDITEURS_DE_BLOC } from "@/components/rules/editeur/registre";
import { FournisseurEditeur } from "@/components/rules/editeur/contexte";
import { BLOCS_OUVERTS, BLOCS_SAISIS, BLOCS_SOUS_LE_GROUPE, apercuDeFiche, blocsRequis, donneeNeuve, ficheVide, ouvrirBlocs } from "@/lib/ui/editeurDeFiche";
import { citationDepuisSelection } from "@/lib/ui/briquesRegle";
import { effetsDeSortDepuisProposition } from "@/lib/ui/effetsDeSort";
import { proposerBriques, relireProposition } from "@/lib/ui/regleApi";

type Onglet = "ecrire" | "apercu";

interface FicheLue {
  entryKey: string;
  entryType: EntryType;
  name: string;
  blocks: BlocDeFiche[];
  origine: "maison" | "heritee";
}

/**
 * V4-63 — l'éditeur de fiche unique (`specs/editeur-de-fiche.md` §4,
 * esquisse A choisie par l'auteur le 20 décembre 2026) : deux colonnes, la
 * saisie à gauche (identité, puis une carte par bloc, chacune avec l'éditeur
 * de son bloc), l'aperçu à droite, qui est la vraie fiche du wiki
 * (`RuleEntryView`) appliquée au brouillon, avec l'état jouable au-dessus.
 * Au téléphone, deux onglets « Écrire » et « Aperçu ».
 *
 * Un seul enregistrement, une seule route (`PUT /api/worlds/[slug]/rules/sheet`) :
 * créer une fiche maison, la modifier, ou surcharger bloc par bloc une fiche
 * héritée dans la variante du monde. Rien ne s'écrit avant « Enregistrer ».
 */
export default function EditeurDeFiche({
  worldSlug,
  entryType: typeCree,
  entryKey,
  onDone,
  onCancel,
  apercu: rendreApercu,
}: {
  worldSlug: string;
  /** Le rendu de la fiche du wiki (`RuleEntryView` en mode aperçu), passé par l'appelant : la fiche ouvre l'éditeur, l'éditeur montre la fiche, sans import circulaire. */
  apercu: (entry: RuleEntryDetail) => ReactNode;
  /** Le type d'une fiche à créer (sans `entryKey`). */
  entryType: EntryType;
  /** La fiche à modifier ; absente : on en crée une. */
  entryKey?: string;
  onDone: (entryKey: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("regles.editeur");
  const regles = useWorldRuleEntries(worldSlug);
  const [chargement, setChargement] = useState<"en_cours" | "pret" | string>(entryKey ? "en_cours" : "pret");
  const [origine, setOrigine] = useState<"neuve" | "maison" | "heritee">(entryKey ? "maison" : "neuve");
  const [entryType, setEntryType] = useState<EntryType>(typeCree);
  const [nom, setNom] = useState("");
  /** V4-63, PR 3 : la classe d'une sous-classe, choisie à la création ; fixe ensuite (lue dans la liste des règles). */
  const [classeChoisie, setClasseChoisie] = useState("");
  const [blocs, setBlocs] = useState<BlocDeFiche[]>(() => (entryKey ? [] : ficheVide(typeCree)));
  /** Clé de montage par bloc : une proposition du modèle remplace un bloc, son éditeur repart de la nouvelle donnée. */
  const [generation, setGeneration] = useState(0);
  const [erreursLocales, setErreursLocales] = useState<Record<string, string[]>>({});
  const [erreursServeur, setErreursServeur] = useState<ErreurDeFiche[]>([]);
  const [messageServeur, setMessageServeur] = useState<string | null>(null);
  const [enregistrement, setEnregistrement] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>("ecrire");
  const [selection, setSelection] = useState<string | null>(null);
  const [proposition, setProposition] = useState<string | null>(null);
  const [propositionEnCours, setPropositionEnCours] = useState(false);
  const racine = useRef<HTMLDivElement>(null);

  // Lecture de la fiche à modifier : sa donnée de base (non traduite), une fois au clic « Modifier ».
  useEffect(() => {
    if (!entryKey) return;
    let annule = false;
    fetch(`/api/worlds/${worldSlug}/rules/sheet?entryKey=${encodeURIComponent(entryKey)}`)
      .then(async (res) => {
        const corps = (await res.json().catch(() => null)) as (FicheLue & { error?: string }) | null;
        if (annule) return;
        if (!res.ok || !corps) {
          setChargement(corps?.error ?? t("lectureImpossible"));
          return;
        }
        setEntryType(corps.entryType);
        setNom(corps.name);
        setBlocs(ouvrirBlocs(corps.entryType, corps.blocks));
        setOrigine(corps.origine);
        setChargement("pret");
      })
      .catch((erreur: unknown) => {
        console.error("lecture de la fiche pour l'éditeur", erreur);
        if (!annule) setChargement(t("lectureImpossible"));
      });
    return () => {
      annule = true;
    };
  }, [entryKey, worldSlug, t]);

  // « Citer » : le passage sélectionné dans le texte de la règle (la zone marquée `data-texte-regle`, ou l'aperçu).
  useEffect(() => {
    function capturer() {
      const actif = document.activeElement;
      if (actif instanceof HTMLTextAreaElement && actif.dataset.texteRegle !== undefined && racine.current?.contains(actif)) {
        const brut = actif.value.slice(actif.selectionStart, actif.selectionEnd);
        const c = citationDepuisSelection(brut);
        if (c) setSelection(c);
        return;
      }
      const s = window.getSelection();
      if (!s || s.isCollapsed || !s.anchorNode || !racine.current?.contains(s.anchorNode)) return;
      const c = citationDepuisSelection(s.toString());
      if (c) setSelection(c);
    }
    document.addEventListener("selectionchange", capturer);
    return () => document.removeEventListener("selectionchange", capturer);
  }, []);

  const saisis = BLOCS_SAISIS[entryType] ?? [];
  const requis = blocsRequis(entryType);
  const ouverts: readonly string[] = BLOCS_OUVERTS[entryType] ?? [];
  // Sous la carte « Ce que la règle fait », ressources, lacunes et échecs forcés n'ont pas de carte à eux.
  const sousLeGroupe = (type: string) => saisis.includes("activation") && BLOCS_SOUS_LE_GROUPE.includes(type);
  const absents = saisis.filter((b) => !blocs.some((x) => x.block_type === b));
  const noms = useMemo(() => new Map(regles.map((r) => [r.key, r.name])), [regles]);
  const apercu = useMemo(() => apercuDeFiche({ entryKey: entryKey ?? "", entryType, name: nom, blocks: blocs, noms }), [entryKey, entryType, nom, blocs, noms]);
  const sansClasse = entryType === "subclass" && !entryKey && classeChoisie === "";
  const enErreur = Object.values(erreursLocales).some((e) => e.length > 0) || sansClasse;
  const classeParente = entryKey ? (regles.find((r) => r.key === entryKey)?.parentClassKey ?? "") : classeChoisie;
  const texteRegle = useMemo(() => {
    const d = blocs.find((b) => b.block_type === "description")?.data as { segments?: { text: string }[] } | undefined;
    return (d?.segments ?? []).map((s) => s.text).join("\n").trim();
  }, [blocs]);

  function majBloc(type: string, data: unknown) {
    setBlocs((avant) => avant.map((b) => (b.block_type === type ? { ...b, data } : b)));
    setErreursServeur((e) => e.filter((x) => x.bloc !== type));
  }

  function majBlocs(changes: Readonly<Record<string, unknown>>) {
    setBlocs((avant) => {
      const suivant: BlocDeFiche[] = [];
      for (const b of avant) {
        if (!(b.block_type in changes)) suivant.push(b);
        else if (changes[b.block_type] !== null && changes[b.block_type] !== undefined) suivant.push({ ...b, data: changes[b.block_type] });
      }
      for (const [type, data] of Object.entries(changes)) {
        if (data !== null && data !== undefined && !avant.some((b) => b.block_type === type)) suivant.push({ block_type: type, data });
      }
      return suivant;
    });
    setErreursServeur((e) => e.filter((x) => x.bloc === null || !(x.bloc in changes)));
  }

  function retirerBloc(type: string) {
    setBlocs((avant) => avant.filter((b) => b.block_type !== type));
    setErreursLocales((avant) => Object.fromEntries(Object.entries(avant).filter(([k]) => k !== type)));
  }

  function ajouterBloc(type: BlockType) {
    // Dans l'ordre de la fiche : le bloc ajouté prend sa place parmi les blocs saisis.
    setBlocs((avant) => {
      const suivant = [...avant, { block_type: type, data: donneeNeuve(type, avant) }];
      const rang = (b: BlocDeFiche) => {
        const i = saisis.indexOf(b.block_type as BlockType);
        return i === -1 ? saisis.length : i;
      };
      return suivant.sort((a, b) => rang(a) - rang(b));
    });
  }

  /** V3.2-270 : le modèle lit le texte de la règle et propose ses effets ; rien ne s'écrit avant « Enregistrer ». */
  async function proposer() {
    if (!entryKey) return;
    setMessageServeur(null);
    setPropositionEnCours(true);
    const r = await proposerBriques(worldSlug, entryKey);
    setPropositionEnCours(false);
    if (!r.ok) {
      setMessageServeur([r.message, ...r.problemes].join(" "));
      return;
    }
    if (entryType === "spell") {
      const nomsEtats = Object.fromEntries(regles.filter((x) => x.entryType === "condition").map((x) => [x.key, x.name]));
      const effets = effetsDeSortDepuisProposition(r.blocs, nomsEtats);
      setBlocs((avant) => {
        const sans = avant.filter((b) => b.block_type !== "effects");
        const i = sans.findIndex((b) => b.block_type === "spell_casting");
        sans.splice(i + 1, 0, { block_type: "effects", data: effets });
        return sans;
      });
    } else {
      // Une aptitude : la proposition EST le groupe « Ce que la règle fait » ; ce qu'elle ne propose pas s'enlève.
      majBlocs(Object.fromEntries(["resources", "activation", "coverage", "forced_save_failures"].map((t) => [t, r.blocs.find((b) => b.blockType === t)?.data ?? null])));
      setBlocs((avant) => ouvrirBlocs(entryType, avant));
    }
    setGeneration((g) => g + 1);
    setProposition(r.proposalId);
  }

  async function annuler() {
    // Une proposition non enregistrée est classée : elle ne reste pas en attente sans écran pour la relire.
    if (proposition && entryKey) {
      const r = await relireProposition(worldSlug, proposition, { action: "reject", entryKey });
      if (!r.ok) console.error("Proposition d'effets non classée", r.message);
    }
    onCancel();
  }

  async function enregistrer() {
    setMessageServeur(null);
    setErreursServeur([]);
    setEnregistrement(true);
    const res = await fetch(`/api/worlds/${worldSlug}/rules/sheet`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(entryKey ? { entryKey } : {}),
        entryType,
        name: nom,
        blocks: blocs.filter((b) => b.data !== null && b.data !== undefined),
        ...(proposition ? { proposalId: proposition } : {}),
        ...(entryType === "subclass" && !entryKey ? { parentClassKey: classeChoisie } : {}),
      }),
    });
    const corps = (await res.json().catch(() => null)) as { entryKey?: string; error?: string; erreurs?: ErreurDeFiche[] } | null;
    setEnregistrement(false);
    if (!res.ok || typeof corps?.entryKey !== "string") {
      setMessageServeur(corps?.error ?? t("enregistrementImpossible"));
      setErreursServeur(corps?.erreurs ?? []);
      return;
    }
    // Les listes latérales vivent dans un cache du navigateur : elles relisent la fiche créée ou renommée.
    clearWorldRuleEntriesCache(worldSlug);
    onDone(corps.entryKey);
  }

  if (chargement !== "pret") {
    return (
      <section className="rounded-2xl border border-accent/40 bg-panel-sunken p-4 text-sm text-ink-muted">
        {chargement === "en_cours" ? t("lecture") : <span className="text-danger">{chargement}</span>}
        <div className="mt-3">
          <button type="button" onClick={onCancel} className="rounded-full border border-edge px-3 py-1 text-xs text-ink-soft hover:text-ink">
            {t("annuler")}
          </button>
        </div>
      </section>
    );
  }

  const erreursGenerales = erreursServeur.filter((e) => e.bloc === null || !blocs.some((b) => b.block_type === e.bloc));

  const saisie = (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("nom")}
          <input
            value={nom}
            maxLength={200}
            readOnly={origine === "heritee"}
            onChange={(e) => setNom(e.target.value)}
            className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-base font-medium text-ink outline-none"
          />
        </label>
        {origine === "heritee" && <p className="text-xs text-ink-muted">{t("heritee")}</p>}
      </div>

      {entryType === "subclass" && (
        <div className="flex flex-col gap-1 text-xs text-ink-soft">
          <span>{t("classeParente")}</span>
          {entryKey ? (
            <span className="text-sm text-ink">{regles.find((r) => r.key === classeParente)?.name ?? classeParente}</span>
          ) : (
            <Dropdown
              value={classeChoisie}
              options={[{ value: "", label: t("choisirClasse") }, ...regles.filter((r) => r.entryType === "class").map((c) => ({ value: c.key, label: c.name }))]}
              onChange={setClasseChoisie}
              aria-label={t("classeParente")}
              triggerClassName="w-56 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            />
          )}
          {entryKey && <span className="text-ink-muted">{t("classeFixe")}</span>}
        </div>
      )}

      {blocs.filter((b) => !sousLeGroupe(b.block_type)).map((b) => {
        const Editeur = EDITEURS_DE_BLOC[b.block_type as BlockType];
        // La carte « Ce que la règle fait » tient plusieurs blocs : elle porte son propre titre.
        const libelle = b.block_type === "activation" ? t("ceQueFaitLaRegle") : isBlockType(b.block_type) ? DEFAULT_BLOCK_DISPLAY[b.block_type].label : b.block_type;
        const erreurs = [...(erreursLocales[b.block_type] ?? []), ...erreursServeur.filter((e) => e.bloc === b.block_type).map((e) => e.message)];
        const retirable = !requis.includes(b.block_type) && !(b.block_type === "activation" && ouverts.includes("activation"));
        const porteLaProposition = b.block_type === (entryType === "spell" ? "effects" : "activation");
        return (
          <section key={`${b.block_type}:${generation}`} className="flex flex-col gap-2 rounded-xl border border-edge/70 bg-panel p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="block-title">{libelle}</h3>
              {retirable && (
                <button type="button" onClick={() => retirerBloc(b.block_type)} className="text-xs text-ink-muted hover:text-danger">
                  {t("retirerBloc")}
                </button>
              )}
            </div>
            {porteLaProposition && entryKey && texteRegle !== "" && !proposition && (
              <button
                type="button"
                onClick={() => void proposer()}
                disabled={propositionEnCours}
                className="w-fit rounded-full border border-accent/60 px-3 py-1 text-xs text-accent hover:bg-accent/10 disabled:opacity-50"
              >
                {propositionEnCours ? t("propositionEnCours") : t("proposer")}
              </button>
            )}
            {porteLaProposition && proposition && <p className="text-xs text-accent">{t("propositionARelire")}</p>}
            {Editeur ? (
              <Editeur
                data={b.data}
                onChange={(data) => majBloc(b.block_type, data)}
                onErreurs={(e) => setErreursLocales((avant) => ({ ...avant, [b.block_type]: e }))}
              />
            ) : (
              <p className="text-xs text-ink-muted">{t("garde")}</p>
            )}
            {erreurs.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-xs text-danger">
                {erreurs.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {absents.some((type) => !sousLeGroupe(type)) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted">{t("ajouterBloc")}</span>
          {absents.filter((type) => !sousLeGroupe(type)).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => ajouterBloc(type)}
              className="rounded-full border border-edge px-3 py-1 text-xs text-ink-soft hover:border-accent hover:text-ink"
            >
              + {type === "activation" ? t("ceQueFaitLaRegle") : DEFAULT_BLOCK_DISPLAY[type].label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const vue = (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-xs font-medium uppercase tracking-wide text-ink-muted">{t("apercu")}</span>
      <div className="rounded-xl border border-edge/70 bg-panel p-4">
        {rendreApercu(apercu)}
      </div>
    </div>
  );

  return (
    <FournisseurEditeur value={{ worldSlug, entryType, regles, selection, blocs, majBlocs }}>
      <section ref={racine} className="flex flex-col gap-4 rounded-2xl border border-accent/40 bg-panel-sunken p-4">
        <div className="lg:hidden">
          <Tabs
            value={onglet}
            onChange={setOnglet}
            idPrefix="editeur-fiche"
            aria-label={t("onglets")}
            items={[
              { value: "ecrire", label: t("ecrire") },
              { value: "apercu", label: t("apercu") },
            ]}
          />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className={onglet === "ecrire" ? "" : "hidden lg:block"}>{saisie}</div>
          <div className={onglet === "apercu" ? "" : "hidden lg:block"}>
            <div className="lg:sticky lg:top-4">{vue}</div>
          </div>
        </div>

        {(messageServeur || erreursGenerales.length > 0) && (
          <div role="alert" className="flex flex-col gap-0.5 text-xs text-danger">
            {messageServeur && <p>{messageServeur}</p>}
            {erreursGenerales.map((e, i) => (
              <p key={i}>{e.message}</p>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void enregistrer()}
            disabled={enregistrement || enErreur}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {enregistrement ? t("enregistrementEnCours") : t("enregistrer")}
          </button>
          <button type="button" onClick={() => void annuler()} className="rounded-full border border-edge px-4 py-2 text-sm text-ink-soft hover:text-ink">
            {t("annuler")}
          </button>
          {enErreur && <span className="text-xs text-danger">{t("corrigerAvant")}</span>}
        </div>
      </section>
    </FournisseurEditeur>
  );
}
