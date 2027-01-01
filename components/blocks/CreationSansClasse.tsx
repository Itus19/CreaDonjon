"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import DescriptionStep from "@/components/blocks/characterCreatorSteps/DescriptionStep";
import FoiField from "@/components/blocks/characterCreatorSteps/FoiField";
import ChoixDesDons from "@/components/blocks/creationSansClasse/ChoixDesDons";
import ChoixDesHeures from "@/components/blocks/creationSansClasse/ChoixDesHeures";
import ChoixDuFoyer, { type FoyerEnCours } from "@/components/blocks/creationSansClasse/ChoixDuFoyer";
import { BOUTON, Champ, CHAMP, Section } from "@/components/blocks/creationSansClasse/commun";
import type { CreerNaissanceInput } from "@/lib/characterCreator/schemas";
import { descriptionRemplie, type ParagrapheDescription } from "@/src/core/entities/descriptionPersonnage";
import { budgetRestant, type DonPorte } from "@/src/core/rules/dons";
import { heuresDeDepart, partageDesHeures } from "@/src/core/rules/naitre";
import { adulteDe, ageOrdinaire, heuresLibres, naitreCommeChoisi, originesDIci, type Berceau, type NaissanceChoisie } from "@/src/core/rules/naissanceChoisie";
import { niveauDe } from "@/src/core/rules/pratique";
import { jeuDansCeMonde } from "@/src/core/rules/reglagesDeNaissance";
import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import type { TerreDeNaissance } from "@/src/core/worldgen/terreDeNaissance";
import { heuresFr } from "@/src/i18n/pratiqueFr";
import type { NaissanceProposee } from "@/src/server/services/naissanceChoisie";

const NOUVEAU_FOYER: FoyerEnCours = { home: "two_parents", origin: null, choices: [] };
const GENRES = ["unspecified", "feminine", "masculine", "neutral"] as const;
/** Combien de compétences de départ l'aperçu montre. */
const EN_VUE = 12;

/**
 * V5-26 (`specs/regles-sans-classes.md` §5, esquisse A) — créer un personnage
 * sans classe : une seule page, sa naissance, son foyer, ses dons, ses heures.
 * La barre du bas dit à tout moment ce qui reste du budget et ce qui empêche.
 * Tout se calcule ici sans requête ; le serveur refait le calcul à la création.
 *
 * Coût (docs/QUOTAS.md) : une petite lecture par ville choisie, jamais répétée.
 */
export default function CreationSansClasse({
  worldSlug,
  proposee,
  foi,
  nomInitial,
  descriptionObligatoire = false,
  sansDescription = false,
  onCreate,
  onCancel,
}: {
  worldSlug: string;
  proposee: NaissanceProposee;
  foi: { fois: readonly FoiProposee[]; initiale?: string };
  /** Un personnage ouvert, déjà nommé. */
  nomInitial?: string;
  /** V3.2-104 : exigée en solo. */
  descriptionObligatoire?: boolean;
  /** Une page déjà écrite garde sa description. */
  sansDescription?: boolean;
  onCreate: (worldSlug: string, input: CreerNaissanceInput) => Promise<{ error: string } | void>;
  onCancel?: () => void;
}) {
  const t = useTranslations("naissance");
  const { jeu: regles, especes, reglages, graine, annee, villes } = proposee;
  const [prenomInitial, ...reste] = (nomInitial ?? "").trim().split(/\s+/);
  const [prenom, setPrenom] = useState(prenomInitial ?? "");
  const [nom, setNom] = useState(reste.join(" "));
  const [genre, setGenre] = useState<NaissanceChoisie["genre"]>("unspecified");
  const [espece, setEspece] = useState<string | null>(null);
  const [autreParent, setAutreParent] = useState<string | null>(null);
  const [age, setAge] = useState(() => ageOrdinaire(18));
  const [ville, setVille] = useState<string | null>(null);
  const [terres, setTerres] = useState<Record<string, TerreDeNaissance | "erreur">>({});
  const [foyers, setFoyers] = useState<FoyerEnCours[]>([NOUVEAU_FOYER]);
  const [jeunesse, setJeunesse] = useState<string | null>(null);
  const [libres, setLibres] = useState<Record<string, number>>({});
  const [dons, setDons] = useState<DonPorte[]>([]);
  const [croyance, setCroyance] = useState(foi.initiale ?? "");
  const [description, setDescription] = useState<ParagrapheDescription[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const lue = ville ? terres[ville] : undefined;
  useEffect(() => {
    if (!ville || lue !== undefined) return;
    let annule = false;
    fetch(`/api/worlds/${worldSlug}/naissance?ville=${ville}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ terre: TerreDeNaissance }>) : Promise.reject(new Error(`ville : ${r.status}`))))
      .then(({ terre }) => {
        if (!annule) setTerres((x) => ({ ...x, [ville]: terre }));
      })
      .catch((e: unknown) => {
        console.error("Ville de naissance non lue", ville, e);
        if (!annule) setTerres((x) => ({ ...x, [ville]: "erreur" }));
      });
    return () => {
      annule = true;
    };
  }, [ville, lue, worldSlug]);

  const terre = typeof lue === "object" ? lue : null;
  const berceau = useMemo<Berceau>(() => ({ jeu: regles, especes, reglages, graine, annee, terre }), [regles, especes, reglages, graine, annee, terre]);
  const jeu = useMemo(() => jeuDansCeMonde(regles, reglages.channeling), [regles, reglages.channeling]);
  const origines = useMemo(() => originesDIci(berceau), [berceau]);
  const adulte = adulteDe(especes, espece);
  const temps = partageDesHeures(reglages.starting_hours ?? heuresDeDepart(age, adulte));
  const aPlacer = heuresLibres({ age, espece, jeunesse }, berceau);
  const placees = Object.values(libres).reduce((s, h) => s + h, 0);
  const recus = (especes.find((e) => e.key === espece)?.gifts ?? []).filter((k) => jeu.dons.some((d) => d.key === k)).map((key) => ({ key }));

  const naissance: NaissanceChoisie = {
    prenom: prenom.trim(),
    nom: nom.trim(),
    genre,
    espece,
    ...(autreParent ? { autreParent } : {}),
    age,
    ville,
    foyers: foyers.map(({ home, origin, choices, lore }) => ({ home, origin: origin ?? "", choices, ...(lore ? { lore } : {}) })),
    jeunesse,
    libres,
    dons,
  };
  const manques = [
    ...(naissance.prenom === "" ? [t("manque.prenom")] : []),
    ...(especes.length > 0 && espece === null ? [t("manque.espece")] : []),
    ...(ville && lue === undefined ? [t("manque.ville")] : []),
    ...(lue === "erreur" ? [t("villeErreur")] : []),
    ...(foyers.some((f) => f.origin === null) ? [t("manque.origine")] : []),
  ];
  const essai = foyers.every((f) => f.origin !== null) ? naitreCommeChoisi(naissance, berceau) : null;
  const refus = [
    ...manques,
    ...(essai && "refus" in essai ? essai.refus : []),
    ...(descriptionObligatoire && !sansDescription && !descriptionRemplie(description) ? [t("manque.description")] : []),
  ];
  // Un don qui reste à nommer ne doit pas éteindre l'aperçu des niveaux : on le calcule alors sans lui.
  const nommes = dons.filter((d) => d.of !== undefined || !jeu.dons.find((x) => x.key === d.key)?.choose);
  const apercu = essai && "refus" in essai && nommes.length < dons.length ? naitreCommeChoisi({ ...naissance, dons: nommes }, berceau) : essai;
  const heures = apercu && "ne" in apercu ? apercu.ne.practice.hours : null;
  const niveaux = heures && Object.fromEntries(Object.entries(heures).map(([k, h]) => [k, niveauDe(h)]));
  const enVue = niveaux ? jeu.competences.filter((c) => (niveaux[c.key] ?? 0) > 0).sort((a, b) => niveaux[b.key]! - niveaux[a.key]! || a.name.localeCompare(b.name, "fr")).slice(0, EN_VUE) : [];
  const malheurs = terre && annee !== null ? terre.malheurs.filter(([an]) => an >= annee - age && an <= annee - age + adulte) : [];
  const nomsDEspeces = especes.map((e) => ({ value: e.key, label: e.label }));

  function creer() {
    setErreur(null);
    demarrer(async () => {
      try {
        const r = await onCreate(worldSlug, { naissance, description: description.filter((p) => p.text.trim() !== ""), faith: croyance });
        if (r?.error) setErreur(r.error);
      } catch (e) {
        // Une redirection de Next passe par une exception : elle suit son chemin.
        if (e instanceof Error && "digest" in e && String(e.digest).startsWith("NEXT_REDIRECT")) throw e;
        console.error("Naissance non créée", e);
        setErreur(t("echec"));
      }
    });
  }

  return (
    <div className="@container/naissance flex flex-col gap-4">
      {onCancel && (
        <div className="flex justify-end">
          <button type="button" className={BOUTON} onClick={onCancel}>
            {t("annuler")}
          </button>
        </div>
      )}

      <Section titre={t("sections.naissance")}>
        <div className="grid gap-3 @lg/naissance:grid-cols-2">
          <Champ titre={t("prenom")}>
            <input value={prenom} onChange={(e) => setPrenom(e.target.value)} maxLength={100} aria-label={t("prenom")} className={CHAMP} />
          </Champ>
          <Champ titre={t("nom")}>
            <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={100} aria-label={t("nom")} className={CHAMP} />
          </Champ>
          <Champ titre={t("genre")}>
            <Dropdown size="md" className="w-full" aria-label={t("genre")} value={genre} options={GENRES.map((g) => ({ value: g, label: t(`genres.${g}`) }))} onChange={(v) => setGenre(v as NaissanceChoisie["genre"])} />
          </Champ>
          <Champ titre={t("espece")}>
            <Dropdown
              size="md"
              className="w-full"
              aria-label={t("espece")}
              value={espece ?? ""}
              options={[{ value: "", label: t("aChoisir") }, ...nomsDEspeces]}
              onChange={(v) => {
                setEspece(v || null);
                // L'âge suit l'espèce : vingt ans humains n'en sont pas vingt pour qui vit sept siècles.
                setAge(Math.max(1, Math.round((age * adulteDe(especes, v || null)) / adulte)));
              }}
            />
          </Champ>
          <Champ titre={t("autreParent")}>
            <Dropdown size="md" className="w-full" aria-label={t("autreParent")} value={autreParent ?? ""} options={[{ value: "", label: t("memeEspece") }, ...nomsDEspeces.filter((e) => e.value !== espece)]} onChange={(v) => setAutreParent(v || null)} />
          </Champ>
          <Champ titre={t("age")}>
            <input type="number" min={1} max={100000} value={age} aria-label={t("age")} onChange={(e) => setAge(Math.min(100_000, Math.max(1, Math.round(Number(e.target.value)) || 1)))} className={CHAMP} />
            <span className="text-xs text-ink-muted">{t(reglages.starting_hours === null ? "ageNote" : "ageNoteFixe", { adulte })}</span>
          </Champ>
        </div>
        {villes.length > 0 && (
          <Champ titre={t("ville")}>
            <Dropdown
              size="md"
              className="w-full max-w-80"
              aria-label={t("ville")}
              value={ville ?? ""}
              options={[{ value: "", label: t("ailleurs") }, ...villes.map((v) => ({ value: v.id, label: t("villeHabitants", { nom: v.name, n: v.population.toLocaleString("fr-FR") }), labelCourt: v.name }))]}
              onChange={(v) => {
                setVille(v || null);
                // Une ville qui n'a pas pu se lire se relit quand on la choisit de nouveau.
                setTerres((x) => Object.fromEntries(Object.entries(x).filter(([k, l]) => k !== v || l !== "erreur")));
              }}
            />
            {ville && lue === undefined && <span className="text-xs text-ink-muted">{t("villeLecture")}</span>}
            {terre?.langue && <span className="text-xs text-ink-muted">{t("langue", { nom: terre.langue.name })}</span>}
            {malheurs.map(([an, quoi]) => (
              <span key={`${an}-${quoi}`} className="text-xs text-ink-muted">
                {t("malheur", { an, quoi })}
              </span>
            ))}
          </Champ>
        )}
      </Section>

      <Section titre={t("sections.foyer")}>
        {foyers.map((f, i) => (
          <div key={i} className={`flex flex-col gap-2 ${i > 0 ? "border-t border-edge pt-3" : ""}`}>
            {foyers.length > 1 && (
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-ink">{t("foyerN", { n: i + 1 })}</h3>
                <button type="button" className={BOUTON} onClick={() => setFoyers(foyers.filter((_, j) => j !== i))}>
                  {t("retirerFoyer")}
                </button>
              </div>
            )}
            <ChoixDuFoyer foyer={f} jeu={jeu} origines={origines} onChange={(x) => setFoyers(foyers.map((y, j) => (j === i ? x : y)))} />
          </div>
        ))}
        {foyers.length < 2 && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BOUTON} onClick={() => setFoyers([...foyers, NOUVEAU_FOYER])}>
              {t("second")}
            </button>
            <span className="text-xs text-ink-muted">{t("secondNote")}</span>
          </div>
        )}
      </Section>

      <Section titre={t("sections.dons")}>
        <ChoixDesDons worldSlug={worldSlug} jeu={jeu} reglages={reglages} choisis={dons} recus={recus} onChange={setDons} />
      </Section>

      <Section titre={t("sections.heures")}>
        <ChoixDesHeures
          jeu={jeu}
          temps={{ total: temps.enfance + temps.jeunesse + temps.libres, enfance: temps.enfance, jeunesse: temps.jeunesse }}
          jeunesse={jeunesse}
          libres={libres}
          aPlacer={aPlacer}
          niveaux={niveaux}
          onJeunesse={setJeunesse}
          onLibres={setLibres}
        />
        <Champ titre={t("depart")}>
          {enVue.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {enVue.map((c) => (
                <li key={c.key} className="rounded-full border border-edge px-2 py-0.5 text-xs text-ink">
                  {c.name} <strong className="text-accent">{niveaux![c.key]}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">{t("departVide")}</p>
          )}
        </Champ>
      </Section>

      <Section titre={t("sections.recit")}>
        <FoiField value={croyance} onChange={setCroyance} fois={foi.fois} />
        {!sansDescription && <DescriptionStep paragraphes={description} onChange={setDescription} obligatoire={descriptionObligatoire} />}
      </Section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-edge bg-bg px-4 py-3" role="status">
        <span className="text-sm text-ink">{t("pointsRestants", { n: budgetRestant(jeu.dons, dons, reglages.gift_budget) })}</span>
        <span className="text-sm text-ink">{t("heuresRestantes", { heures: heuresFr(aPlacer - placees) })}</span>
        <button type="button" disabled={refus.length > 0 || enCours} onClick={creer} className="ml-auto rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40">
          {t(enCours ? "creation" : "creer")}
        </button>
        {refus.length === 0 ? (
          <p className="w-full text-xs text-ink-muted">{t(aPlacer > placees ? "heuresNonPlacees" : "pret")}</p>
        ) : (
          <details className="w-full text-xs text-ink-soft">
            <summary className="cursor-pointer">
              {refus.length > 1 && <span className="text-ink-muted">{t("aRegler", { n: refus.length })} · </span>}
              {refus[0]}
            </summary>
            {refus.length > 1 && (
              <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4">
                {refus.slice(1).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </details>
        )}
        {erreur && (
          <p role="alert" className="w-full text-sm text-danger">
            {erreur}
          </p>
        )}
      </div>
    </div>
  );
}
