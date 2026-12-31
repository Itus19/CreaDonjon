import type { Atelier } from "../plume/conditions";
import { SKILL_LABELS_FR } from "../../i18n/fr";
import { SeededRng } from "../dice/rng";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { SpellMaterial } from "../schemas/rule-blocks/spellBlocks";
import type { Skill } from "./abilities";
import { outilSrd } from "./actionsSrd";
import { composanteCouteuse, trouverComposante, type ComposanteCouteuse } from "./composantes";
import { FABRICATION_SRD, type CategorieHorsListe, type CategorieMagique, type Rarete, type TablesDeFabrication } from "./fabricationSrd";
import { seedFromId } from "./priceList";
import type { TailleDeLieu } from "./servicesSrd";
import type { ObjetFait } from "../butin/recette";
import type { Assemblage, EssaiDeMatieres, Ouvrage } from "./fabricationOuvrage";

/**
 * V4-89 — Fabriquer des objets (SRD 5.2.1) : objets ordinaires, potions de
 * guérison, parchemins de sort, objets magiques. Une règle générale, comme le
 * repos ou le voyage : aucune fiche, aucune brique d'effet.
 *
 * Trois temps, tous PURS :
 * 1. `planDOuvrage` lit la fiche de l'objet et dit ce qu'il faut : l'outil,
 *    les maîtrises, les matières, les jours, les sorts à préparer.
 * 2. `conditionsDuJour` vérifie, un jour donné, que le personnage (et ses
 *    aides) les remplit, et dit en mots chaque raison d'un refus.
 * 3. `jourDeTravail` avance l'ouvrage d'une journée ; `livrerLOuvrage` met
 *    l'objet fini dans le sac.
 *
 * Rien de dérivé n'est stocké (règle 16) : le coût et le nombre de jours se
 * recalculent depuis la fiche. L'ouvrage garde des faits : l'objet visé, le
 * travail fait (en journées-personnes), les matières payées, le jour du début.
 * Choix retenus par l'auteur (PR 266) : l'ouvrage vit dans le bloc
 * `inventory` ; une journée interrompue ne compte pas ; tout objet magique du
 * ruleset se fabrique dès que les conditions sont remplies.
 */

export type GenreDOuvrage = "objet" | "potion" | "parchemin" | "magique";

/** Un objet ordinaire, tel que sa fiche le dit. */
export interface FicheDObjet {
  genre: "objet";
  cle: string;
  nom: string;
  /** Le prix d'achat du lot entier, en cuivre ; `null` sans prix. */
  prixCp: number | null;
  /** Les outils dont la liste « Artisanat » nomme cet objet. */
  artisanat: readonly string[];
  /** Pour un objet absent de toute liste : la table fermée `outilHorsListe` donne l'outil. */
  categorie: CategorieHorsListe;
  /** Un lot (20 flèches) : le prix est celui du lot, on fabrique le lot. */
  lot?: number;
}

export type FicheAFabriquer =
  | FicheDObjet
  | {
      genre: "magique";
      cle: string;
      nom: string;
      /** La rareté telle que la fiche l'écrit (« Rare », « très rare »). */
      rarete: string | null;
      /** La catégorie telle que la fiche l'écrit (« Wondrous Items », « Armor »). */
      categorie: string | null;
      /** Un consommable (potion, objet que son usage consume) : temps et coût divisés. */
      consommable: boolean;
      /** Les sorts que l'objet permet de lancer : préparés chaque jour de travail. */
      sorts: readonly string[];
      /** L'objet est posé sur une arme ou une armure (fiche « Arme +1 ») : il faut cet objet de base. */
      recoit: "weapon" | "armor" | null;
      base: FicheDObjet | null;
    }
  | { genre: "parchemin"; sort: { cle: string; nom: string; niveau: number; materiel?: SpellMaterial } };

export interface PlanDOuvrage {
  genre: GenreDOuvrage;
  /** La fiche de l'objet produit (`spell-scroll` pour un parchemin). */
  cle: string;
  nom: string;
  quantite: number;
  /** L'un de ces outils, possédé et maîtrisé ; vide : aucun outil requis. */
  outils: string[];
  /** Une maîtrise de compétence requise (Arcanes pour un objet magique). */
  competence: Skill | null;
  /** Un parchemin : la maîtrise d'Arcanes OU celle du matériel de calligraphe. */
  auChoix: { competence: Skill; outil: string } | null;
  matieresCp: number;
  /** Les jours de 8 heures, sans aide. */
  jours: number;
  /** Les sorts à préparer chaque jour de travail. */
  sorts: string[];
  sort: { cle: string; nom: string; niveau: number } | null;
  /** La composante coûteuse ou consumée du sort, à avoir sous la main ; consumée à la fin seulement. */
  composante: ComposanteCouteuse | null;
  /** L'objet de base d'un objet magique (une armure de plaque pour une Armure +1). */
  base: { cle: string; nom: string; prixCp: number } | null;
  /** Les matières d'un objet magique se trouvent ou non (75 % en ville, 25 % ailleurs). */
  matieresATrouver: boolean;
  /** V4-408 : l'objet assemblé que l'ouvrage donne, et le niveau de métier que sa matière demande. */
  assemblage?: Assemblage & { matiere: string; niveauRequis: number };
}

export type IssueDuPlan = { ok: true; plan: PlanDOuvrage } | { ok: false; raison: string };

const sansAccent = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** La rareté écrite sur la fiche, en anglais (SRD) ou en français (fiche personnelle). */
export function lireRarete(brut: string | null | undefined): Rarete | "artifact" | "variable" | null {
  if (!brut) return null;
  const t = sansAccent(brut);
  const trouvees = new Set<string>();
  for (const m of t.matchAll(/very rare|tres rare|uncommon|peu commun|legendary|legendaire|artifact|artefact|rare|common|commun|varies|variable/g)) {
    const mot = m[0];
    trouvees.add(
      mot === "very rare" || mot === "tres rare" ? "very_rare"
        : mot === "uncommon" || mot === "peu commun" ? "uncommon"
          : mot === "legendary" || mot === "legendaire" ? "legendary"
            : mot === "artifact" || mot === "artefact" ? "artifact"
              : mot === "common" || mot === "commun" ? "common"
                : mot === "varies" || mot === "variable" ? "variable"
                  : "rare"
    );
  }
  if (trouvees.size === 0) return null;
  if (trouvees.size > 1 || trouvees.has("variable")) return "variable";
  return [...trouvees][0] as Rarete | "artifact";
}

/** La catégorie d'un objet magique, lue dans le texte de sa fiche ; un objet sans catégorie lisible est un objet merveilleux. */
export function lireCategorieMagique(brut: string | null | undefined): CategorieMagique {
  const t = sansAccent(brut ?? "");
  if (/\barmou?r|\barmure|\bshield|\bbouclier/.test(t)) return "armor";
  if (/\bweapon|\barme\b|\barmes\b/.test(t)) return "weapon";
  if (/\bpotion/.test(t)) return "potion";
  if (/\bring|\banneau/.test(t)) return "ring";
  if (/\brod\b|\brods\b|\bsceptre/.test(t)) return "rod";
  if (/\bscroll|\bparchemin/.test(t)) return "scroll";
  if (/\bstaff|\bstaves|\bbaton/.test(t)) return "staff";
  if (/\bwand|\bbaguette/.test(t)) return "wand";
  return "wondrous";
}

/** L'outil d'un objet absent de toute liste « Artisanat » (table fermée ; le MJ peut le changer à la table). */
export function outilHorsListe(cle: string, categorie: CategorieHorsListe, tables: TablesDeFabrication = FABRICATION_SRD): string {
  return tables.horsListe.parCle[cle] ?? tables.horsListe.parCategorie[categorie];
}

function outilsDeLObjet(f: FicheDObjet, tables: TablesDeFabrication): string[] {
  return f.artisanat.length > 0 ? [...new Set(f.artisanat)] : [outilHorsListe(f.cle, f.categorie, tables)];
}

function planDObjet(f: FicheDObjet, tables: TablesDeFabrication): IssueDuPlan {
  if (tables.horsListe.nonFabricables.has(f.cle)) return { ok: false, raison: `${f.nom} ne se fabrique pas.` };
  if (f.prixCp === null || f.prixCp <= 0) return { ok: false, raison: `${f.nom} n'a pas de prix d'achat : rien ne dit ce que coûtent ses matières.` };
  return {
    ok: true,
    plan: {
      genre: "objet",
      cle: f.cle,
      nom: f.nom,
      quantite: f.lot ?? 1,
      outils: outilsDeLObjet(f, tables),
      competence: null,
      auChoix: null,
      // Matières : la moitié du prix, arrondie à l'inférieur ; jours : le prix en po ÷ 10, arrondi au jour supérieur.
      matieresCp: Math.floor(f.prixCp / tables.diviseurDesMatieres),
      jours: Math.max(1, Math.ceil(f.prixCp / tables.cpParJour)),
      sorts: [],
      sort: null,
      composante: null,
      base: null,
      matieresATrouver: false,
    },
  };
}

/** Ce que demande la fabrication de cet objet ; la raison en mots s'il ne se fabrique pas. */
export function planDOuvrage(fiche: FicheAFabriquer, tables: TablesDeFabrication = FABRICATION_SRD): IssueDuPlan {
  // La potion de guérison a sa propre règle (matériel d'herboriste, 25 po, 1 jour), quelle que soit sa fiche.
  if (fiche.genre !== "parchemin" && fiche.cle === tables.potion.cle) {
    return {
      ok: true,
      plan: { genre: "potion", cle: fiche.cle, nom: fiche.nom, quantite: 1, outils: [...tables.potion.outils], competence: null, auChoix: null, matieresCp: tables.potion.matieresCp, jours: tables.potion.jours, sorts: [], sort: null, composante: null, base: null, matieresATrouver: false },
    };
  }
  if (fiche.genre === "objet") return planDObjet(fiche, tables);

  if (fiche.genre === "parchemin") {
    const ligne = tables.parchemin.parNiveau[fiche.sort.niveau];
    if (!ligne) return { ok: false, raison: `Aucun parchemin pour un sort de niveau ${fiche.sort.niveau}.` };
    return {
      ok: true,
      plan: {
        genre: "parchemin",
        cle: tables.parchemin.cle,
        nom: `Parchemin de sort (${fiche.sort.nom})`,
        quantite: 1,
        outils: [],
        competence: null,
        auChoix: { competence: tables.parchemin.competence, outil: tables.parchemin.outil },
        matieresCp: ligne.cp,
        jours: ligne.jours,
        sorts: [fiche.sort.cle],
        sort: { cle: fiche.sort.cle, nom: fiche.sort.nom, niveau: fiche.sort.niveau },
        composante: composanteCouteuse(fiche.sort.materiel),
        base: null,
        matieresATrouver: false,
      },
    };
  }

  if (fiche.cle === tables.parchemin.cle) return { ok: false, raison: "Un parchemin de sort s'écrit à partir d'un sort : dis lequel recopier." };

  const rarete = lireRarete(fiche.rarete);
  if (rarete === "artifact") return { ok: false, raison: `${fiche.nom} est un artefact : les artefacts ne se fabriquent pas.` };
  if (rarete === "variable") return { ok: false, raison: `La rareté de ${fiche.nom} varie : fabrique l'une de ses variantes.` };
  if (rarete === null) return { ok: false, raison: `${fiche.nom} n'a pas de rareté connue : rien ne dit son temps ni son coût.` };
  if (fiche.recoit && !fiche.base) return { ok: false, raison: `${fiche.nom} se pose sur ${fiche.recoit === "armor" ? "une armure" : "une arme"} : dis laquelle.` };
  let base: PlanDOuvrage["base"] = null;
  let outilsDeBase: string[] = [];
  if (fiche.base) {
    const planBase = planDObjet(fiche.base, tables);
    if (!planBase.ok) return { ok: false, raison: `L'objet de base ne convient pas. ${planBase.raison}` };
    base = { cle: fiche.base.cle, nom: fiche.base.nom, prixCp: fiche.base.prixCp ?? 0 };
    outilsDeBase = planBase.plan.outils;
  }

  const ligne = tables.magique.parRarete[rarete];
  const div = fiche.consommable ? tables.magique.diviseurConsommable : 1;
  const categorie = lireCategorieMagique(fiche.categorie);
  const regle = tables.magique.outils[categorie];
  let outils = [...regle.outils];
  if (regle.selonLaBase && outilsDeBase.length > 0) {
    const communs = outils.filter((o) => outilsDeBase.includes(o));
    if (communs.length > 0) outils = communs;
  }
  if (regle.ouCeluiDeLaBase) outils = [...new Set([...outils, ...outilsDeBase])];
  return {
    ok: true,
    plan: {
      genre: "magique",
      cle: fiche.cle,
      nom: base ? `${fiche.nom} (${base.nom})` : fiche.nom,
      quantite: 1,
      outils,
      competence: tables.magique.competence,
      auChoix: null,
      matieresCp: Math.floor(ligne.cp / div),
      jours: Math.max(1, Math.ceil(ligne.jours / div)),
      sorts: [...new Set(fiche.sorts)],
      sort: null,
      composante: null,
      base,
      matieresATrouver: true,
    },
  };
}

/** Le nom d'un outil, pour une phrase (« des outils de forgeron », « du matériel d'herboriste »). */
export function nomDOutil(cle: string): string {
  const nom = (outilSrd(cle)?.nom ?? cle).toLowerCase();
  if (/^(outils|ustensiles|accessoires|instruments|cartes|des)\b/.test(nom)) return nom.startsWith("des ") ? nom : `des ${nom}`;
  if (/^(materiel|matériel)\b/.test(nom)) return `du ${nom}`;
  return `de ${nom}`;
}

const sansArticle = (t: string) => t.replace(/^(des|du|de) /, "");

/** Qui travaille : ses maîtrises, telles que sa fiche les porte. */
export interface Artisan {
  nom: string;
  outilsMaitrises: readonly string[];
  competences: readonly Skill[];
}

/** Le personnage qui fabrique : ses maîtrises, ce qu'il a sous la main, ses sorts préparés. */
export interface PersoArtisan extends Artisan {
  outilsPossedes: readonly string[];
  sortPrepare: (cle: string) => boolean;
  /** Ce que porte son sac, pour la composante d'un sort. */
  objets: readonly { id: string; nom: string; qty: number; valeurPo: number | null }[];
  /** V4-408 : son niveau de métier avec cet outil (caractéristique et maîtrise) : ce qu'il ajoute au dé de la facture. */
  niveauDeMetier?: (outil: string) => number;
  /** Les noms des sorts, pour les phrases. */
  nomDuSort?: (cle: string) => string;
}

export type ConditionsDuJour =
  | { ok: true; outil: string | null; aides: string[]; aidesRefusees: { nom: string; raison: string }[]; composanteId: string | null }
  | { ok: false; raisons: string[] };

/** La maîtrise qui manque à cet artisan ; `outil` : l'outil du jour (null : on ne juge que la compétence). */
export function maitriseQuiManque(plan: PlanDOuvrage, a: Artisan, outil: string | null): string | null {
  if (plan.auChoix) {
    if (a.competences.includes(plan.auChoix.competence) || a.outilsMaitrises.includes(plan.auChoix.outil)) return null;
    return `la maîtrise d'${SKILL_LABELS_FR[plan.auChoix.competence]} ou ${nomDOutil(plan.auChoix.outil)}`;
  }
  if (plan.competence && !a.competences.includes(plan.competence)) return `la maîtrise d'${SKILL_LABELS_FR[plan.competence]}`;
  if (outil && !a.outilsMaitrises.includes(outil)) return `la maîtrise ${nomDOutil(outil)}`;
  return null;
}

/**
 * Le jour peut-il compter ? L'outil sous la main et maîtrisé, la compétence,
 * chaque sort préparé ce jour-là, la composante du sort sous la main. Les
 * aides qui n'ont pas les mêmes maîtrises ne comptent pas, ni celles au-delà
 * du nombre permis (une seule en temps normal). `outilImpose` : celui que le
 * MJ a choisi à la table, à la place de la liste.
 */
export function conditionsDuJour(p: { plan: PlanDOuvrage; perso: PersoArtisan; aides?: readonly Artisan[]; maxAides?: number; outilImpose?: string | null; tables?: TablesDeFabrication }): ConditionsDuJour {
  const tables = p.tables ?? FABRICATION_SRD;
  const { plan, perso } = p;
  const raisons: string[] = [];
  const candidats = p.outilImpose ? [p.outilImpose] : plan.outils;
  let outil: string | null = null;
  if (candidats.length > 0) {
    const sousLaMain = candidats.filter((o) => perso.outilsPossedes.includes(o));
    outil = sousLaMain.find((o) => perso.outilsMaitrises.includes(o)) ?? null;
    if (sousLaMain.length === 0) raisons.push(`il te faut ${candidats.map(nomDOutil).join(" ou ")}, sous la main`);
    else if (!outil) raisons.push(`il te manque la maîtrise ${sousLaMain.map(nomDOutil).join(" ou ")}`);
  }
  if (plan.assemblage && outil && perso.niveauDeMetier) {
    const niveau = perso.niveauDeMetier(outil);
    const requis = plan.assemblage.niveauRequis;
    if (niveau < requis) raisons.push(`cette matière (${plan.assemblage.matiere}) demande un métier de ${requis}, et le tien est de ${niveau}`);
  }
  const manque = maitriseQuiManque(plan, perso, null);
  if (manque) raisons.push(`il te manque ${manque}`);
  for (const s of plan.sorts) if (!perso.sortPrepare(s)) raisons.push(`tu n'as pas préparé ${perso.nomDuSort?.(s) ?? s} aujourd'hui`);
  let composanteId: string | null = null;
  if (plan.composante) {
    const trouvee = trouverComposante(plan.composante, perso.objets);
    if (!trouvee) raisons.push(`il te faut sous la main la composante du sort : ${plan.composante.texte}`);
    else if (plan.composante.consumee) composanteId = trouvee.id;
  }
  if (raisons.length > 0) return { ok: false, raisons };

  const max = p.maxAides ?? tables.aidesParDefaut;
  const aides: string[] = [];
  const aidesRefusees: { nom: string; raison: string }[] = [];
  for (const a of p.aides ?? []) {
    const m = maitriseQuiManque(plan, a, outil);
    if (m) aidesRefusees.push({ nom: a.nom, raison: `il lui manque ${m}` });
    else if (aides.length >= max) aidesRefusees.push({ nom: a.nom, raison: max === 1 ? "une seule personne peut t'aider" : `${max} personnes au plus peuvent t'aider` });
    else aides.push(a.nom);
  }
  return { ok: true, outil, aides, aidesRefusees, composanteId };
}

/** Le refus en une phrase, pour les faits du tour. */
const ATELIERS: Readonly<Record<string, Atelier>> = {
  "smiths-tools": "forge", "jewelers-tools": "forge", "tinkers-tools": "forge", "glassblowers-tools": "forge",
  "alchemists-supplies": "alambic", "brewers-supplies": "alambic", "cooks-utensils": "alambic", "herbalism-kit": "alambic", "poisoners-kit": "alambic",
  "calligraphers-supplies": "ecritoire", "cartographer-tools": "ecritoire", "forgery-kit": "ecritoire", "painters-supplies": "ecritoire",
};
/** V4-315 : où l'ouvrage se fait, pour le raconter : la forge, l'alambic, l'écritoire, sinon l'établi. */
export const atelierDe = (plan: Pick<PlanDOuvrage, "genre" | "outils">): Atelier => (plan.genre === "parchemin" ? "ecritoire" : (ATELIERS[plan.outils[0] ?? ""] ?? "etabli"));

export function phraseDuRefus(nom: string, raisons: readonly string[]): string {
  return `Impossible de travailler à ${nom} aujourd'hui : ${raisons.join(" ; ")}.`;
}

// --- L'ouvrage en cours, gardé dans le bloc `inventory` ------------------

export { OUVRAGES_MAX, zOuvrage, zEssaiDeMatieres, zFabrication, type Ouvrage, type EssaiDeMatieres, type Fabrication } from "./fabricationOuvrage";

/** Les jours qui restent, au rythme de `personnes` (soi et ses aides). */
export function joursRestants(plan: Pick<PlanDOuvrage, "jours">, ouvrage: Pick<Ouvrage, "progress">, personnes = 1): number {
  return Math.max(0, Math.ceil((plan.jours - ouvrage.progress) / Math.max(1, personnes)));
}

/** Le nombre de jours au total, au rythme de `personnes` : divisé, puis arrondi au jour supérieur. */
export function joursAvecAides(jours: number, personnes: number): number {
  return Math.ceil(jours / Math.max(1, personnes));
}

/** L'ouvrage qui commence : aucune journée faite, les matières payées. */
export function nouvelOuvrage(p: { id: string; plan: PlanDOuvrage; jour: number; baseItemId?: string | null }): Ouvrage {
  return {
    id: p.id,
    kind: p.plan.genre,
    key: p.plan.cle,
    label: p.plan.nom,
    ...(p.plan.assemblage ? { make: { material: p.plan.assemblage.material, ...(p.plan.assemblage.material_from ? { material_from: p.plan.assemblage.material_from } : {}), ...(p.plan.assemblage.traits ? { traits: p.plan.assemblage.traits } : {}) } } : {}),
    ...(p.plan.sort ? { spell: p.plan.sort.cle } : {}),
    ...(p.plan.base ? { base: { key: p.plan.base.cle, ...(p.baseItemId ? { item_id: p.baseItemId } : {}) } } : {}),
    progress: 0,
    materials_paid_cp: p.plan.matieresCp + (p.plan.base && !p.baseItemId ? p.plan.base.prixCp : 0),
    started_day: p.jour,
  };
}

/** Ce que coûte le départ : les matières, plus l'objet de base acheté s'il n'est pas dans le sac. */
export function coutDuDepart(plan: PlanDOuvrage, basePossedee: boolean): number {
  return plan.matieresCp + (plan.base && !basePossedee ? plan.base.prixCp : 0);
}

export interface JourDeTravail {
  ouvrage: Ouvrage;
  fini: boolean;
  /** Les jours qui restent au même rythme. */
  restants: number;
  fait: string;
}

/**
 * Une journée de 8 heures, conditions déjà vérifiées : l'ouvrage avance d'une
 * journée par personne au travail. Les jours n'ont pas à se suivre.
 */
export function jourDeTravail(p: { ouvrage: Ouvrage; plan: PlanDOuvrage; aides: readonly string[]; jour: number }): JourDeTravail {
  const personnes = 1 + p.aides.length;
  const ouvrage: Ouvrage = { ...p.ouvrage, progress: Math.min(p.plan.jours, p.ouvrage.progress + personnes), last_day: p.jour };
  const fini = ouvrage.progress >= p.plan.jours;
  const restants = joursRestants(p.plan, ouvrage, personnes);
  const avec = p.aides.length > 0 ? `, avec l'aide de ${p.aides.join(" et ")}` : "";
  const fait = fini
    ? `Une journée de travail${avec} : ${p.plan.nom} est fini${p.plan.quantite > 1 ? `, ${p.plan.quantite} pièces` : ""}.`
    : `Une journée de travail${avec} sur ${p.plan.nom} : ${p.plan.jours - ouvrage.progress} journée${p.plan.jours - ouvrage.progress > 1 ? "s" : ""} de travail restent${personnes > 1 ? ` (${restants} à ce rythme)` : ""}.`;
  return { ouvrage, fini, restants, fait };
}

/** Les valeurs du parchemin écrit : le DD et l'attaque de qui l'a écrit, et son niveau pour un sort mineur. */
export interface ValeursDuParchemin {
  dc?: number;
  attack_bonus?: number;
  caster_level?: number;
}

/** Ce que l'ouvrage fini donne : son lot, autant de fois qu'il a de doses (V4-99). */
export const quantiteLivree = (plan: Pick<PlanDOuvrage, "quantite">, ouvrage: Pick<Ouvrage, "doses">): number => plan.quantite * (ouvrage.doses ?? 1);

/**
 * L'objet fini entre dans le sac ; l'ouvrage en sort. Un objet magique bâti
 * sur une base du sac la transforme (une ligne de la pile s'en détache) ; une
 * base achetée entre avec lui. Un parchemin porte son sort et les valeurs de
 * qui l'a écrit ; la composante consumée par le sort part à ce moment-là.
 */
export function livrerLOuvrage(p: { inventaire: InventoryBlockData; ouvrage: Ouvrage; plan: PlanDOuvrage; nouvelId: () => string; /** V4-408 : la recette de l'objet assemblé, facture jetée. */ made?: ObjetFait; parchemin?: ValeursDuParchemin; composanteId?: string | null }): InventoryBlockData {
  let items: InventoryItem[] = [...p.inventaire.items];
  const { ouvrage, plan } = p;
  if (plan.genre === "magique" && ouvrage.base) {
    const magic = { kind: "rule" as const, key: ouvrage.key };
    const ligne = ouvrage.base.item_id ? items.find((i) => i.id === ouvrage.base!.item_id) : undefined;
    if (ligne && ligne.qty > 1) {
      items = items.map((i) => (i.id === ligne.id ? { ...i, qty: i.qty - 1 } : i));
      items.push({ ...ligne, id: p.nouvelId(), qty: 1, equipped: false, magic });
    } else if (ligne) {
      items = items.map((i) => (i.id === ligne.id ? { ...i, magic } : i));
    } else {
      items.push({ id: p.nouvelId(), ref: { kind: "rule", key: ouvrage.base.key }, qty: 1, magic });
    }
  } else if (plan.genre === "parchemin" && ouvrage.spell) {
    const valeurs = p.parchemin ?? {};
    const scroll = Object.keys(valeurs).length > 0 ? { scroll: valeurs } : {};
    items.push({ id: p.nouvelId(), ref: { kind: "rule", key: ouvrage.key }, qty: 1, spell: { kind: "rule", key: ouvrage.spell }, ...scroll });
  } else if (p.made) {
    items.push({ id: p.nouvelId(), ref: { kind: "rule", key: ouvrage.key }, qty: quantiteLivree(plan, ouvrage), made: p.made });
  } else {
    const quantite = quantiteLivree(plan, ouvrage);
    const pile = items.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === ouvrage.key && !i.magic && !i.made && !i.spell && !i.crafted && i.identified !== false);
    if (pile) items = items.map((i) => (i.id === pile.id ? { ...i, qty: i.qty + quantite } : i));
    else items.push({ id: p.nouvelId(), ref: { kind: "rule", key: ouvrage.key }, qty: quantite });
  }
  if (p.composanteId) items = items.flatMap((i) => (i.id !== p.composanteId ? [i] : i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : []));
  const fab = p.inventaire.crafting;
  const works = (fab?.works ?? []).filter((w) => w.id !== ouvrage.id);
  return { ...p.inventaire, items, crafting: { ...(fab ?? {}), works } };
}

/** L'ouvrage écrit dans le sac (remplacé s'il y était, ajouté sinon). */
export function poserLOuvrage(inventaire: InventoryBlockData, ouvrage: Ouvrage): InventoryBlockData {
  const fab = inventaire.crafting ?? { works: [] };
  const deja = fab.works.some((w) => w.id === ouvrage.id);
  const works = deja ? fab.works.map((w) => (w.id === ouvrage.id ? ouvrage : w)) : [...fab.works, ouvrage];
  return { ...inventaire, crafting: { ...fab, works } };
}

/** L'ouvrage abandonné : il sort du sac, les matières payées sont perdues. */
export function abandonnerLOuvrage(inventaire: InventoryBlockData, id: string): InventoryBlockData {
  const fab = inventaire.crafting;
  if (!fab) return inventaire;
  return { ...inventaire, crafting: { ...fab, works: fab.works.filter((w) => w.id !== id) } };
}

// --- Les matières d'un objet magique ---------------------------------------

export type DisponibiliteDesMatieres = { ok: true } | { ok: false; raison: string; essai?: EssaiDeMatieres };

/**
 * Les matières d'un objet magique se trouvent-elles ici ? 75 % dans une ville,
 * 25 % dans une autre localité, rien hors d'une localité (pas de marchand).
 * Tirage du serveur à graine fixe (partie, lieu, objet, jour) ; un essai raté
 * se garde, et aucun nouvel essai n'a lieu avant sept jours : redemander le
 * même jour rend la même réponse.
 */
export function matieresDisponibles(p: { graine: string; lieuId: string | null; taille: TailleDeLieu | null; cle: string; jour: number; essais: readonly EssaiDeMatieres[]; /** V4-275 : la recette dit chez qui trouver les matières : plus rien ne se tire. */ recette?: boolean; /** V4-345 : `present`, des forges d'ici font les armes de maître ; `absent`, personne ici ne sait les faire. Absent : le monde ne le dit pas. */ savoirFaire?: "present" | "absent"; tables?: TablesDeFabrication }): DisponibiliteDesMatieres {
  const tables = p.tables ?? FABRICATION_SRD;
  if (!p.lieuId || !p.taille) return { ok: false, raison: "aucun marchand ici : pas de matières à acheter" };
  if (p.recette || p.savoirFaire === "present") return { ok: true };
  const attente = tables.disponibilite.joursAvantNouvelEssai;
  const rate = p.essais.find((e) => e.key === p.cle && e.location_id === p.lieuId && p.jour < e.day + attente);
  if (rate) {
    const dans = rate.day + attente - p.jour;
    return { ok: false, raison: `les matières n'étaient pas à vendre ici ; nouvel essai dans ${dans} jour${dans > 1 ? "s" : ""}` };
  }
  // Choix maison : là où personne ne sait le beau métal, une ville n'est pas mieux pourvue qu'un bourg.
  const pourcent = p.taille === "ville" && p.savoirFaire !== "absent" ? tables.disponibilite.villePourcent : tables.disponibilite.autrePourcent;
  const tirage = new SeededRng(seedFromId(`fabrication:${p.graine}:${p.lieuId}:${p.cle}:${p.jour}`)).nextInt(100);
  if (tirage < pourcent) return { ok: true };
  return { ok: false, raison: `les matières ne sont pas à vendre ici ; nouvel essai dans ${attente} jours`, essai: { key: p.cle, location_id: p.lieuId, day: p.jour } };
}

/** L'essai raté retenu dans le sac ; les essais trop vieux pour compter s'effacent. */
export function retenirLEssai(inventaire: InventoryBlockData, essai: EssaiDeMatieres, tables: TablesDeFabrication = FABRICATION_SRD): InventoryBlockData {
  const fab = inventaire.crafting ?? { works: [] };
  const checks = [...(fab.checks ?? []).filter((e) => e.day + tables.disponibilite.joursAvantNouvelEssai > essai.day), essai].slice(-50);
  return { ...inventaire, crafting: { ...fab, checks } };
}

/** Pour les phrases et l'écran : les mots d'un outil sans article. */
export function libelleDOutil(cle: string): string {
  const n = sansArticle(nomDOutil(cle));
  return n.charAt(0).toUpperCase() + n.slice(1);
}

// --- La phrase du solo ------------------------------------------------------

/** Ce que la phrase demande : un ouvrage nouveau, un parchemin, la suite d'un ouvrage ; et combien de jours. */
export interface FabricationLue {
  kind: "nouveau" | "parchemin" | "continuer";
  /** Les jours demandés ; `null` : un seul ; `Infinity` : jusqu'au bout. */
  jours: number | null;
}

const NOMBRES_FR: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20, trente: 30 };

/** Les mots, sans accents ni majuscules, pour comparer une phrase à des noms. */
export function motsDe(texte: string): string {
  return ` ${sansAccent(texte).replace(/[’']/g, " ").replace(/[^a-z0-9+]+/g, " ").trim()} `;
}

/**
 * Le lexique fermé de la fabrication (ADR 0145) : « je forge une épée longue », « je prépare une potion de
 * guérison », « je recopie Projectile magique sur un parchemin », « je continue mon armure ». `null` : la phrase
 * ne parle pas de fabriquer, elle suit le chemin commun. Le moteur choisit seul l'outil et vérifie tout.
 */
export function lireFabrication(texte: string): FabricationLue | null {
  const t = motsDe(texte);
  const jours = joursDemandes(t);
  if (/ (recopie|recopier|ecris|ecrit|ecrire|inscris|inscrit|inscrire|transcris|transcrit|transcrire|copie|copier) .* parchemin /.test(t) || / (fabrique|fabriquer|prepare|preparer|cree|creer) .*parchemin de sort/.test(t)) return { kind: "parchemin", jours };
  if (/ (continue|continuer|reprends|reprendre|poursuis|poursuit|poursuivre|termine|terminer|acheve|achever|finis|finir) (a travailler (a|sur) |le travail (de|sur) |de |a )?(mon|ma|mes|l|le|la|les) /.test(t)) return { kind: "continuer", jours };
  if (/ (forge|forger|fabrique|fabriquer|confectionne|confectionner|faconne|faconner|tisse|tisser|cous|coudre|brasse|brasser|distille|distiller|sculpte|sculpter|enchante|enchanter) /.test(t)) return { kind: "nouveau", jours };
  if (/ (prepare|preparer|concocte|concocter|cree|creer) (une|des|la|les|un) (potion|potions|philtre|elixir|onguent|baguette|anneau|amulette|cape|objet magique) /.test(t)) return { kind: "nouveau", jours };
  return null;
}

/** Les journées que demande une phrase déjà passée par `motsDe` ; `Infinity` : jusqu'au bout. */
export function joursDemandes(t: string): number | null {
  if (/ jusqu (au bout|a la fin|a ce que (ce soit|ca soit|l ouvrage soit) (fini|termine|acheve)) /.test(t)) return Infinity;
  const m = new RegExp(` (\\d{1,3}|${Object.keys(NOMBRES_FR).join("|")}) (jours|journees|jour|journee) `).exec(t);
  if (!m) return / (une|la) semaine /.test(t) && / (pendant|durant|toute) /.test(t) ? 7 : null;
  const n = /^\d+$/.test(m[1]!) ? Number(m[1]) : (NOMBRES_FR[m[1]!] ?? 1);
  return n > 0 ? n : null;
}

/** Le candidat dont un nom paraît en mots entiers dans la phrase ; le nom le plus long l'emporte. */
export function trouverParLeNom<T extends { noms: readonly string[] }>(texte: string, candidats: readonly T[]): T | null {
  const t = motsDe(texte);
  let meilleur: { c: T; long: number } | null = null;
  for (const c of candidats) {
    for (const nom of c.noms) {
      const n = motsDe(nom);
      if (n.trim().length < 3 || !t.includes(n)) continue;
      if (!meilleur || n.length > meilleur.long) meilleur = { c, long: n.length };
    }
  }
  return meilleur?.c ?? null;
}

/** Le bonus d'un objet magique générique écrit dans la phrase (« épée longue +1 ») ; `null` sans. */
export function bonusEcrit(texte: string): 1 | 2 | 3 | null {
  const m = /\+\s?([123])\b/.exec(texte);
  return m ? (Number(m[1]) as 1 | 2 | 3) : null;
}
