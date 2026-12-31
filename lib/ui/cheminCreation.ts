import { ABILITIES, SKILLS } from "@/src/core/rules/abilities";
import { localizedLabel, type ChoiceSource, type FeatChoiceData, type OpenChoice } from "@/src/core/rules/choices";
import { ASI_FEAT_KEY, isValidAsiChoice, parseAsiChoice } from "@/src/core/rules/abilityScoreImprovement";
import { SPELL_DAMAGE_TYPES } from "@/src/core/schemas/rule-blocks/spellBlocks";
import type { ChoiceFrom } from "@/src/core/schemas/rule-blocks/choices";
import type { RemainingChoiceView } from "@/components/blocks/useResolvedRuleset";

/**
 * V3.1-49 — Le chemin de création qui se ramifie : les étapes à gauche, et
 * sous chacune les choix qu'elle fait naître. Pur et recalculé à chaque
 * rendu : un choix existe parce que sa source est choisie, jamais parce qu'il
 * a été mémorisé. Changer d'espèce fait donc disparaître sa cascade, sans
 * effacer les réponses (une espèce rechoisie les retrouve).
 *
 * Deux origines de choix, rangées ensemble :
 * - les choix accordés (`resolveChoices`, V3.1-116) : traits, dons, options,
 *   aptitudes de classe ; leur fiche dit d'où ils viennent (`origin`) ;
 * - les anciens choix restants (compétences de classe, langues du
 *   personnage, maîtrise d'armes) ; le serveur dit aussi leur origine.
 *
 * Une position du parcours est une clé d'étape (`espece`) ou une clé de
 * choix préfixée (`c:versatile.feat`).
 */

export type CleEtape = "ident" | "descr" | "espece" | "classe" | "carac" | "pv" | "histo" | "equip" | "sorts" | "apercu";

export interface OptionChoix {
  cle: string;
  /** Libellé porté par la donnée (don, option nommée, sort). Absent : l'écran le traduit (compétence, langue, caractéristique). */
  libelle?: string;
  /** V3.1-118 : ce que donne l'option, quand la donnée le dit en une phrase (Ascendance gigante). */
  description?: string;
}

export interface SousEtape {
  cle: string;
  etape: CleEtape;
  libelle: string;
  /** D'où vient le choix, pour l'en-tête de son écran : « Polyvalent → Initié à la magie ». */
  source: string;
  nombre: number;
  choisis: string[];
  options: OptionChoix[];
  /** `groupe` (V3.1-50) : le don d'un historique, ses choix réunis en `sections`. `subclass` (V3.1-174) : le choix de la sous-classe d'une classe. */
  genre: ChoiceFrom["kind"] | "weapon_mastery" | "groupe" | "subclass";
  /** La réponse est imposée par une autre fiche (Argot des voleurs) : acquise, rien à choisir. */
  impose: boolean;
  fait: boolean;
  /** L'expertise attend des compétences maîtrisées : aucune option tant qu'il n'y en a pas. */
  attend: boolean;
  /** Un choix d'expertise : ses options sont des compétences déjà maîtrisées. */
  expertise: boolean;
  /** `groupe` seulement : les choix du don, dans l'ordre ; `choisis` y liste les sections faites. */
  sections?: SousEtape[];
  /** V3.1-51 : le niveau qui ouvre le choix (de SA classe si `classKey`), pour le placer sur sa ligne de progression. */
  niveau: number;
  classKey?: string;
  /** V3.1-174 : la sous-classe dont ce choix vient (`hunter` pour la Proie du chasseur) ; il se range sous elle. */
  sousClasse?: string;
}

/** V3.1-174 — Le choix de la sous-classe d'une classe, au niveau où elle l'accorde (l'assistant connaît le niveau et les sous-classes du monde). */
export interface SousClasseAChoisir {
  classKey: string;
  libelle: string;
  source: string;
  niveau: number;
  options: readonly OptionChoix[];
  /** La sous-classe choisie, ou `null`. */
  choisie: string | null;
}

export interface Etape {
  cle: CleEtape;
  sous: SousEtape[];
  aFaire: number;
}

export interface Chemin {
  etapes: Etape[];
  /** Positions dans l'ordre de Précédent / Suivant : chaque étape, puis ses sous-étapes. */
  ordre: string[];
  aFaire: number;
}

export interface SortCandidat {
  cle: string;
  libelle: string;
  niveau?: number;
  listes?: readonly string[];
}

export interface EntreeChemin {
  restants: readonly RemainingChoiceView[];
  ouverts: readonly OpenChoice[];
  sources: readonly ChoiceSource[];
  reponses: Readonly<Record<string, unknown>>;
  avecPointsDeVie: boolean;
  avecSorts: boolean;
  /** Les langues proposables (clés). */
  langues: readonly string[];
  /** Ce qu'une expertise peut viser (`ResolvedChoices.proficientSkills`). */
  competencesMaitrisees: readonly string[];
  dons: Readonly<Record<string, FeatChoiceData>>;
  /** Les sorts du monde, pour un choix de sort. Absent : aucune option tant que le catalogue n'est pas là. */
  sorts?: readonly SortCandidat[];
  /** V3.1-174 : les sous-classes à choisir (classes qui ont atteint le niveau de leur sous-classe). */
  sousClasses?: readonly SousClasseAChoisir[];
  /** V3.2-104 : l'étape « Description » (création seulement, jamais la montée ni la réécriture d'une fiche). */
  avecDescription?: boolean;
  /** V3.2-104 : la description est exigée (solo) et encore vide : l'étape compte une chose à faire. */
  descriptionAFaire?: boolean;
  /**
   * V3.2-202 : les étapes dont le choix principal manque encore (le nom sous Identité, l'espèce, la classe,
   * l'historique). Chacune compte une chose à faire : sans cela, une étape sans sous-étape passait pour faite
   * alors que rien n'y était choisi.
   */
  principalesAFaire?: readonly CleEtape[];
  /** V5-52 : les étapes que ces règles ne connaissent pas (`etapesHorsDuJeu`) ; elles quittent le parcours et ne comptent rien à faire. */
  horsDuJeu?: readonly CleEtape[];
}

/**
 * V5-52 — Ce que les règles du monde n'ont pas ne se demande pas : sans
 * aucune classe, ni classe, ni dés de vie, ni sorts de classe ; si les
 * compétences progressent par la pratique, pas de caractéristiques non plus
 * (elles se lisent dessus) ; sans historique, pas d'historique. Des fiches
 * pas encore chargées ne retirent rien.
 */
export function etapesHorsDuJeu(fiches: readonly { entryType: string }[]): CleEtape[] {
  if (fiches.length === 0) return [];
  const a = (type: string) => fiches.some((f) => f.entryType === type);
  const sansClasse: CleEtape[] = a("class") ? [] : ["classe", ...(a("skill") ? (["carac"] as const) : []), "pv", "sorts"];
  return [...sansClasse, ...(a("background") ? [] : (["histo"] as const))];
}

const ORDRE_ETAPES: readonly CleEtape[] = ["ident", "descr", "espece", "classe", "carac", "pv", "histo", "equip", "sorts", "apercu"];

const ETAPE_DE_L_ORIGINE: Record<NonNullable<ChoiceSource["origin"]> | RemainingChoiceView["origin"], CleEtape> = {
  character: "ident",
  species: "espece",
  class: "classe",
  background: "histo",
};

function asKeys(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v !== "") : [];
}

/** La fiche racine d'une clé de choix : celle dont la clé préfixe le plus longuement. */
function racine(cle: string, sources: readonly ChoiceSource[]): ChoiceSource | undefined {
  let meilleure: ChoiceSource | undefined;
  for (const s of sources) {
    if ((cle === s.key || cle.startsWith(`${s.key}.`)) && (!meilleure || s.key.length > meilleure.key.length)) meilleure = s;
  }
  return meilleure;
}

function optionsAccordees(choix: OpenChoice, entree: EntreeChemin, languesPrises: ReadonlySet<string>): { options: OptionChoix[]; attend: boolean } {
  const from = choix.from;
  switch (from.kind) {
    case "skill": {
      // Le SRD écrit « animal-handling », la fiche « animal_handling » (même normalisation que le noyau).
      const permises: readonly string[] = from.options?.map((o) => o.replace(/-/g, "_")) ?? SKILLS;
      if (from.expertise) {
        const options = entree.competencesMaitrisees.filter((s) => permises.includes(s)).map((cle) => ({ cle }));
        return { options, attend: options.length === 0 };
      }
      return { options: permises.map((cle) => ({ cle })), attend: false };
    }
    case "language":
      return { options: (from.options ?? entree.langues.filter((l) => !languesPrises.has(l) || choix.chosen.includes(l))).map((cle) => ({ cle })), attend: false };
    case "tool":
      return { options: (from.options ?? []).map((cle) => ({ cle })), attend: false };
    case "ability":
      return { options: (from.options ?? ABILITIES).map((cle) => ({ cle })), attend: false };
    case "damage_type":
      return { options: (from.options ?? SPELL_DAMAGE_TYPES).map((cle) => ({ cle })), attend: false };
    case "option":
      return {
        options: from.options.map((o) => ({ cle: o.id, libelle: localizedLabel(o.label, o.id), ...(o.description ? { description: localizedLabel(o.description, "") } : {}) })),
        attend: false,
      };
    case "feat":
      return {
        options: Object.values(entree.dons)
          .filter((d) => from.category === undefined || d.category === from.category)
          .map((d) => ({ cle: d.key, libelle: d.label })),
        attend: false,
      };
    case "spell": {
      const options = (entree.sorts ?? []).filter((s) => {
        if (from.level !== undefined && s.niveau !== undefined && s.niveau !== from.level) return false;
        if (from.max_level !== undefined && s.niveau !== undefined && s.niveau > from.max_level) return false;
        const listes = from.list ? [from.list] : from.lists;
        if (listes && s.listes && !listes.some((l) => s.listes?.includes(l))) return false;
        return true;
      });
      return { options: options.map((s) => ({ cle: s.cle, libelle: s.libelle })), attend: false };
    }
  }
}

export function construireChemin(entree: EntreeChemin): Chemin {
  const sous: SousEtape[] = [];
  const clesAccordees = new Set(entree.ouverts.map((c) => c.key));

  // Les langues déjà acquises ailleurs ne se proposent plus (l'Argot des voleurs, une langue choisie sous Identité).
  const languesPrises = new Set<string>();
  for (const c of entree.ouverts) if (c.from.kind === "language") for (const l of c.chosen) languesPrises.add(l);
  for (const r of entree.restants) if (r.kind === "language") for (const l of asKeys(entree.reponses[r.id])) languesPrises.add(l);

  for (const r of entree.restants) {
    if (clesAccordees.has(r.id)) continue;
    const choisis = asKeys(entree.reponses[r.id]).filter((v) => r.options.includes(v)).slice(0, r.count);
    sous.push({
      cle: r.id,
      etape: ETAPE_DE_L_ORIGINE[r.origin],
      libelle: r.label,
      source: r.label,
      nombre: r.count,
      choisis,
      options: r.options.map((cle) => ({ cle })),
      genre: r.kind,
      impose: false,
      fait: choisis.length >= r.count,
      attend: false,
      expertise: false,
      // Les anciens choix restants sont tous du niveau 1 ; ceux d'une classe portent sa clé en préfixe (« fighter.skills »).
      niveau: 1,
      ...(r.origin === "class" ? { classKey: r.id.split(".")[0] } : {}),
    });
  }

  /** V3.1-118 : le don « Amélioration de caractéristique » n'est fait qu'avec son +2 / +1+1 valide (`<classe>.l<n>.asi`). */
  function ameliorationComplete(c: OpenChoice, reponses: Readonly<Record<string, unknown>>): boolean {
    if (c.from.kind !== "feat" || c.chosen[0] !== ASI_FEAT_KEY || !/\.l\d+\.feat$/.test(c.key)) return true;
    const asi = parseAsiChoice(reponses[c.key.replace(/\.feat$/, ".asi")]);
    return asi !== null && isValidAsiChoice(asi);
  }

  const racineDe = new Map<string, ChoiceSource>();
  for (const c of entree.ouverts) {
    const fiche = racine(c.key, entree.sources);
    if (fiche) racineDe.set(c.key, fiche);
    const etape = fiche?.origin ? ETAPE_DE_L_ORIGINE[fiche.origin] : "classe";
    const don = c.sourceKey !== fiche?.key ? entree.dons[c.sourceKey.split(".").pop() ?? ""] : undefined;
    const { options, attend } = c.preset ? { options: c.chosen.map((cle) => ({ cle })), attend: false } : optionsAccordees(c, entree, languesPrises);
    sous.push({
      cle: c.key,
      etape,
      libelle: c.label,
      source: [fiche?.label, don?.label].filter(Boolean).join(" → "),
      nombre: c.count,
      choisis: c.chosen,
      options,
      genre: c.from.kind,
      impose: c.preset,
      fait: c.chosen.length >= c.count && ameliorationComplete(c, entree.reponses),
      attend,
      expertise: c.from.kind === "skill" && c.from.expertise === true,
      niveau: c.atLevel,
      ...(c.classKey ? { classKey: c.classKey } : {}),
    });
  }

  regrouperDonsDHistorique(sous, racineDe, entree.ouverts);
  rangerSousClasses(sous, entree.sousClasses ?? []);

  const etapes: Etape[] = ORDRE_ETAPES.filter(
    (cle) => !entree.horsDuJeu?.includes(cle) && (cle !== "pv" || entree.avecPointsDeVie) && (cle !== "sorts" || entree.avecSorts) && (cle !== "descr" || entree.avecDescription === true)
  ).map((cle) => {
    const ici = sous.filter((s) => s.etape === cle);
    const principale = (cle === "descr" && entree.descriptionAFaire) || (entree.principalesAFaire?.includes(cle) ?? false);
    return { cle, sous: ici, aFaire: ici.filter((s) => !s.fait).length + (principale ? 1 : 0) };
  });

  const ordre = etapes.flatMap((e) => [e.cle, ...e.sous.map((s) => `c:${s.cle}`)]);
  return { etapes, ordre, aFaire: etapes.reduce((n, e) => n + e.aFaire, 0) };
}

/** La position suivante (`sens` 1) ou précédente (-1) ; une position inconnue repart de la première étape. */
export function voisin(chemin: Chemin, position: string, sens: 1 | -1): string {
  const i = Math.max(0, chemin.ordre.indexOf(position));
  return chemin.ordre[Math.min(chemin.ordre.length - 1, Math.max(0, i + sens))];
}

/** Une position existe encore dans le chemin (un choix disparaît quand sa source change). */
export function positionValide(chemin: Chemin, position: string): boolean {
  return chemin.ordre.includes(position);
}

/** L'étape qui contient une position. */
export function etapeDe(chemin: Chemin, position: string): CleEtape | null {
  if (!position.startsWith("c:")) return chemin.etapes.some((e) => e.cle === position) ? (position as CleEtape) : null;
  const cle = position.slice(2);
  return chemin.etapes.find((e) => e.sous.some((s) => s.cle === cle))?.cle ?? null;
}

/**
 * Les choix encore ouverts, pour les rappeler sur la fiche (V3.1-49 : un
 * choix ouvert n'empêche pas de créer, la fiche le rappelle). Même règle que
 * le chemin : un choix imposé est fait, un ancien choix restant dont la clé
 * est aussi un choix accordé ne compte qu'une fois.
 */
export function choixOuverts(
  restants: readonly RemainingChoiceView[],
  ouverts: readonly OpenChoice[],
  reponses: Readonly<Record<string, unknown>>
): { cle: string; libelle: string }[] {
  const clesAccordees = new Set(ouverts.map((c) => c.key));
  const anciens = restants
    .filter((r) => !clesAccordees.has(r.id) && asKeys(reponses[r.id]).filter((v) => r.options.includes(v)).length < r.count)
    .map((r) => ({ cle: r.id, libelle: r.label }));
  const accordes = ouverts.filter((c) => !c.preset && c.chosen.length < c.count).map((c) => ({ cle: c.key, libelle: c.label }));
  return [...anciens, ...accordes];
}

/**
 * V3.1-50 — Le don qu'accorde l'historique (Initié à la magie de l'Acolyte)
 * devient UNE sous-étape, « Initié à la magie (Clerc) · n/3 », dont l'écran
 * réunit les choix en sections. Une réponse imposée (la liste du clerc) n'est
 * pas une section : elle précise le nom. La cascade d'un don choisi sous
 * Espèce (Polyvalent) garde ses sous-étapes séparées.
 */
function regrouperDonsDHistorique(sous: SousEtape[], racineDe: ReadonlyMap<string, ChoiceSource>, ouverts: readonly OpenChoice[]): void {
  const dons = new Map<string, ChoiceSource>();
  for (const fiche of racineDe.values()) {
    if (fiche.origin === "background" && !fiche.key.startsWith("background:")) dons.set(fiche.key, fiche);
  }
  for (const don of dons.values()) {
    const membres = sous.filter((s) => racineDe.get(s.cle)?.key === don.key);
    if (membres.length === 0) continue;
    const precisions: string[] = [];
    for (const m of membres) {
      if (!m.impose) continue;
      const ouvert = ouverts.find((o) => o.key === m.cle);
      if (ouvert?.from.kind !== "option") continue;
      const from = ouvert.from;
      for (const c of m.choisis) {
        const option = from.options.find((o) => o.id === c);
        if (option) precisions.push(localizedLabel(option.label, option.id));
      }
    }
    const sections = membres.filter((m) => !m.impose);
    const groupe: SousEtape = {
      cle: `don:${don.key}`,
      etape: membres[0].etape,
      libelle: precisions.length > 0 ? `${don.label} (${precisions.join(", ")})` : don.label,
      source: don.label,
      nombre: sections.length,
      choisis: sections.filter((m) => m.fait).map((m) => m.cle),
      options: [],
      genre: "groupe",
      impose: false,
      fait: sections.every((m) => m.fait),
      attend: false,
      expertise: false,
      sections,
      niveau: membres[0].niveau,
    };
    const premier = sous.indexOf(membres[0]);
    for (let i = sous.length - 1; i >= 0; i--) if (membres.includes(sous[i])) sous.splice(i, 1);
    sous.splice(premier, 0, groupe);
  }
}


/**
 * V3.1-174 — Chaque sous-classe à choisir devient une sous-étape de Classe,
 * après les autres choix de sa classe ; une fois choisie, les choix qu'elle
 * accorde (leur clé commence par la sienne, `hunter.…`) la suivent, marqués
 * `sousClasse`.
 */
function rangerSousClasses(sous: SousEtape[], aChoisir: readonly SousClasseAChoisir[]): void {
  for (const sc of aChoisir) {
    const etape: SousEtape = {
      cle: `sousclasse:${sc.classKey}`,
      etape: "classe",
      libelle: sc.libelle,
      source: sc.source,
      nombre: 1,
      choisis: sc.choisie ? [sc.choisie] : [],
      options: [...sc.options],
      genre: "subclass",
      impose: false,
      fait: sc.choisie !== null,
      attend: false,
      expertise: false,
      niveau: sc.niveau,
      classKey: sc.classKey,
    };
    const siens = sc.choisie ? sous.filter((s) => s.cle.startsWith(`${sc.choisie}.`)) : [];
    for (const s of siens) sous.splice(sous.indexOf(s), 1);
    // Après le dernier choix de sa classe ; sinon après le dernier choix de Classe ; sinon en fin de liste.
    const deSaClasse = (s: SousEtape) => s.etape === "classe" && (s.classKey === sc.classKey || s.cle.startsWith(`${sc.classKey}.`));
    let dernier = sous.findLastIndex(deSaClasse);
    if (dernier === -1) dernier = sous.findLastIndex((s) => s.etape === "classe");
    const position = dernier === -1 ? sous.length : dernier + 1;
    // L'en-tête de ces choix nomme la sous-classe en français (le moteur, lui, porte le nom anglais de l'aptitude).
    const nomSousClasse = sc.options.find((o) => o.cle === sc.choisie)?.libelle;
    const marques = sc.choisie
      ? siens.map((s) => ({ ...s, sousClasse: sc.choisie as string, ...(nomSousClasse ? { source: `${nomSousClasse} — ${s.libelle}` } : {}) }))
      : [];
    sous.splice(position, 0, etape, ...marques);
  }
}
