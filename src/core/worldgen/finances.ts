import { z } from "zod";
import type { RegimeDesArmes } from "./armes";
import type { FormeDeSociete } from "./groupes";
import { empriseDe, type Droits, type Regime, type ReponseDeDroit } from "./regimeAxes";
import type { CleDeTrace } from "./reponses";
import { ADMISE, statutDeForme } from "./servitude";
import type { CleDInstitution } from "./societe";
import type { Bond, RegimeDeTravail } from "./travail";
import { rangDeValeur, type Valeur } from "./valeurs";

/**
 * V4-340 (`specs/societes.md` §7.2 et §7.7, ADR 0205) — ce qu'un pouvoir
 * prélève : l'assiette, la forme, qui perçoit ; et les portes du soin d'une
 * ville. Rien n'est gardé ni tiré : des tables ordonnées, la première ligne
 * vraie l'emporte, relues à chaque fois (règle 16). Toutes sont des choix
 * maison (§7.10). Qui porte les armes est dans `armes.ts`, sur le même `EtatDesFinances`.
 *
 * L'impôt n'a **aucun taux** et n'appauvrit ni n'enrichit une ville par
 * nature : il agit par le tort qu'il fait (`lois.ts`) et par ce que la dépense rend.
 *
 * Module PUR.
 */

/** Le réglage `finances` d'un monde : les comptes d'avant ce ticket, ou l'impôt, la dépense et la levée lus sur le régime. */
export const CRANS_DE_FINANCES = ["simple", "alive"] as const;
export type CranDeFinances = (typeof CRANS_DE_FINANCES)[number];

// ——— Les trois axes ——————————————————————————————————————————————————————————

/** L'assiette : les têtes ; la terre ; la récolte ; les portes et les péages ; les ventes ; les métiers. */
export const TAX_BASES = ["heads", "land", "harvest", "gates", "sales", "trades"] as const;
export type TaxBase = (typeof TAX_BASES)[number];
/** En pièces, en nature, en journées. */
export const TAX_FORMS = ["coin", "kind", "labour"] as const;
export type TaxForm = (typeof TAX_FORMS)[number];
/** Des agents du prince ; des fermiers d'impôt, qui ont payé d'avance ; les maisons ; les communes. */
export const COLLECTORS = ["agents", "farmed", "houses", "communes"] as const;
export type Collector = (typeof COLLECTORS)[number];

export interface RegimeFiscal {
  base: TaxBase;
  form: TaxForm;
  collector: Collector;
}
/** Le champ `fiscal` du bloc « Régime » d'une capitale : un axe écrit par le MJ l'emporte. */
export const zFiscalEcrit = z.object({ base: z.enum(TAX_BASES), form: z.enum(TAX_FORMS), collector: z.enum(COLLECTORS) }).partial().strict();

// ——— Ce qu'on lit d'un État ——————————————————————————————————————————————————

/** Un État vu par ses finances : son régime, et ce que porte sa capitale. */
export interface EtatDesFinances {
  forme: FormeDeSociete;
  regime: Regime;
  /** Les vingt-huit valeurs de la capitale, dans l'ordre de `VALEURS` ; `null` pèse zéro. */
  valeurs: readonly (number | null)[];
  /** L'emprise du pouvoir, de −1 à 1. */
  emprise: number;
  institutions: readonly { cle: CleDInstitution; force: number }[];
  traces: ReadonlySet<CleDeTrace>;
  /** L'État tient un col, un détroit ou un nœud de routes. */
  passage: boolean;
  /** À qui est la terre, et sur quel lien on la travaille (§5.3). */
  terre: Pick<RegimeDeTravail, "owner" | "bond">;
  /** Sa loi de servitude ; `null` : on n'en sait rien, rien n'est admis. */
  servitude: readonly number[] | null;
  /** La part des gens tenus par une forme dure, de 0 à 1. */
  asservis: number;
  /** Ce que valent ses pièces : 1, tout leur métal. */
  monnaie: number;
  /** Son trésor, en années de recette. */
  tresor: number;
  /** Une puissance y règne (V4-42). */
  puissanceRegne: boolean;
  /** On y admet de relever les morts, et le pouvoir a des mages. */
  leveLesMorts: boolean;
  fiscalEcrit?: Partial<RegimeFiscal>;
  armesEcrites?: Partial<RegimeDesArmes>;
}

/** « Haute » au-dessus, « basse » au-dessous de l'opposé : le seuil des autres tables (§4.3, §5.3). */
const SEUIL = 0.25;
type AValeurs = { valeurs: readonly (number | null)[] };
const val = (v: AValeurs, cle: Valeur) => v.valeurs[rangDeValeur(cle)] ?? 0;
export const haute = (v: AValeurs, cle: Valeur): boolean => val(v, cle) >= SEUIL;
export const basse = (v: AValeurs, cle: Valeur): boolean => val(v, cle) <= -SEUIL;
export const tient = (v: Pick<EtatDesFinances, "institutions">, cle: CleDInstitution): boolean => v.institutions.some((i) => i.cle === cle && i.force > 0);
/** Un pouvoir qui surveille ou qui mobilise ; une ville ordinaire est laissée à elle-même. */
export const empriseHaute = (e: Pick<EtatDesFinances, "emprise">): boolean => empriseDe(e.emprise) !== "lets_be";
export const sansMaisons = (f: FormeDeSociete): boolean => f === "bands" || f === "lineages";

/**
 * Les pouvoirs sont-ils émiettés entre des **maisons** ? Dans une bande ou un
 * lignage ils le sont aussi (axe `powers`), mais entre tout le monde. Et comme
 * aucun fait de l'histoire n'émiette encore les pouvoirs d'un royaume, on lit
 * aussi la chose à sa cause : la terre est aux maisons, la maison passe avant
 * la personne, et le pouvoir n'a pas de prise (choix maison).
 */
export const pouvoirsAuxMaisons = (e: Pick<EtatDesFinances, "forme" | "regime" | "terre" | "valeurs" | "emprise">): boolean =>
  !sansMaisons(e.forme) && (e.regime.powers === "scattered" || (e.terre.owner === "house" && haute(e, "kinship") && e.emprise < 0));

// ——— D'où vient chaque axe (§7.2) ————————————————————————————————————————————

/** Sous cette valeur, on ne veut plus des pièces : l'impôt se paie en nature. */
const MONNAIE_QUI_NE_VAUT_PLUS = 0.7;

function assietteDe(e: EtatDesFinances): TaxBase {
  if (e.passage || e.forme === "merchant") return "gates";
  if (e.forme === "temple") return "harvest";
  if (e.terre.owner === "house") return "land";
  if (tient(e, "craft_guilds")) return "trades";
  if (haute(e, "commerce")) return "sales";
  return "heads";
}

function formeDe(e: EtatDesFinances): TaxForm {
  if (e.servitude !== null && statutDeForme(e.servitude, "corvee") === ADMISE) return "labour";
  if (e.monnaie < MONNAIE_QUI_NE_VAUT_PLUS || sansMaisons(e.forme) || e.forme === "temple") return "kind";
  return "coin";
}

function percepteurDe(e: EtatDesFinances): Collector {
  if (pouvoirsAuxMaisons(e)) return "houses";
  if (e.regime.lawmaker === "assembly" || e.forme === "lineages") return "communes";
  if (empriseHaute(e) || e.forme === "scribal") return "agents";
  // Qui n'a pas d'agents vend la perception.
  return "farmed";
}

/** Le régime fiscal d'un État. Un axe écrit par le MJ l'emporte sur le calcul. */
export function regimeFiscal(e: EtatDesFinances): RegimeFiscal {
  return { base: e.fiscalEcrit?.base ?? assietteDe(e), form: e.fiscalEcrit?.form ?? formeDe(e), collector: e.fiscalEcrit?.collector ?? percepteurDe(e) };
}

/** Ce que rend la perception (la recette vaut 1 par an), et ce que le percepteur ajoute au tort ressenti. */
export const PERCEPTEURS: Readonly<Record<Collector, { rendement: number; tort: number }>> = {
  agents: { rendement: 1.1, tort: 1 },
  // Le fermier a payé d'avance : il se rembourse sur les gens.
  farmed: { rendement: 1, tort: 1.5 },
  houses: { rendement: 0.9, tort: 1 },
  communes: { rendement: 0.9, tort: 0.7 },
};

// ——— Sur qui cela pèse ————————————————————————————————————————————————————————

/** L'assiette telle que la table des lois la lit (`lois.ts`) : là où la terre se loue, la charge descend sur qui la travaille. */
export const ASSIETTES = [...TAX_BASES, "land_tenancy"] as const;
export type Assiette = (typeof ASSIETTES)[number];
export const assietteDuGroupe = (base: TaxBase, lienDeLaTerre: Bond): Assiette => (base === "land" && lienDeLaTerre === "tenancy" ? "land_tenancy" : base);

/** Ce qu'une personne est devant l'impôt. Même fonction pour le personnage et un PNJ. */
export interface PersonneDevantLImpot {
  /** Ses droits ici (§2.6). */
  droits: Droits;
  desNotres: boolean;
  aUnRang?: boolean;
  clerge?: boolean;
  possedeLaTerre?: boolean;
  travailleLaTerre?: boolean;
  commerce?: boolean;
  metierDeGuilde?: boolean;
}

/** Le rang exempte, là où il compte : qui n'a droit à aucune charge ici n'y est qu'une tête de plus. */
const exempte = (p: PersonneDevantLImpot) => p.clerge === true || (p.aUnRang === true && p.droits.office !== "none");

export function paieLImpot(base: TaxBase, lienDeLaTerre: Bond, p: PersonneDevantLImpot): boolean {
  // Qui ne peut rien avoir à soi ne doit rien : on paie pour lui.
  if (p.droits.own === "none") return false;
  switch (base) {
    case "heads":
      return !exempte(p);
    case "land":
      return !exempte(p) && (lienDeLaTerre === "tenancy" ? p.travailleLaTerre === true : p.possedeLaTerre === true);
    case "harvest":
      return p.travailleLaTerre === true;
    case "gates":
      return p.commerce === true || !p.desNotres;
    case "sales":
      return true;
    case "trades":
      return p.metierDeGuilde === true;
  }
}

// ——— Le soin (§7.7) ——————————————————————————————————————————————————————————

/** Les siens ; une guérisseuse ; le temple ; l'école ; un sort payant. */
export const PORTES_DU_SOIN = ["kin", "healer", "temple", "school", "magic"] as const;
export type PorteDuSoin = (typeof PORTES_DU_SOIN)[number];

/** Des jours de son propre train de vie ; un sort garde les prix de V4-97. */
export type PrixDuSoin = { sorte: "free" } | { sorte: "days"; jours: number } | { sorte: "offering" } | { sorte: "spell" };
export type PublicDuSoin = "kin" | "payers" | "faithful" | "everyone";
export interface SoinOffert {
  porte: PorteDuSoin;
  pour: PublicDuSoin;
  prix: PrixDuSoin;
}

export interface VilleQuiSoigne {
  valeurs: readonly (number | null)[];
  institutions: readonly { cle: CleDInstitution; force: number }[];
  traces: ReadonlySet<CleDeTrace>;
  /** La ville a quelqu'un dont c'est le métier. */
  guerisseuse: boolean;
  /** Quelqu'un y lance des sorts contre paiement (V4-97). */
  lanceur: boolean;
  /** Le statut de la magie ici (`statutDeLaMagie`). */
  magie: ReponseDeDroit;
  /** Le pouvoir paie le poste du soin (§7.3). */
  soinFinance: boolean;
}

const JOURS_D_UNE_GUERISSEUSE = 1;
const JOURS_DE_L_ECOLE = 3;

/** Les portes que la ville a, dans l'ordre de `PORTES_DU_SOIN`, pour qui et à quel prix. */
export function portesDuSoin(v: VilleQuiSoigne): SoinOffert[] {
  const out: SoinOffert[] = [{ porte: "kin", pour: "kin", prix: { sorte: "free" } }];
  if (v.guerisseuse) out.push({ porte: "healer", pour: "payers", prix: { sorte: "days", jours: JOURS_D_UNE_GUERISSEUSE } });
  if (tient(v, "temple_order") || tient(v, "relief_house")) out.push({ porte: "temple", pour: haute(v, "mutual_aid") ? "everyone" : "faithful", prix: { sorte: "offering" } });
  if (v.traces.has("medicine") || tient(v, "school")) {
    out.push({ porte: "school", ...(v.soinFinance ? { pour: "everyone", prix: { sorte: "free" } } : { pour: "payers", prix: { sorte: "days", jours: JOURS_DE_L_ECOLE } }) });
  }
  if (v.lanceur && v.magie !== "none") out.push({ porte: "magic", pour: "payers", prix: { sorte: "spell" } });
  return out;
}

/** Les portes ouvertes à cette personne ; celles qui se paient lui sont montrées avec leur prix, qu'elle ait de quoi ou non. */
export const soinsOuverts = (p: { parente: boolean; fidele: boolean }, v: VilleQuiSoigne): SoinOffert[] =>
  portesDuSoin(v).filter((s) => (s.pour === "kin" ? p.parente : s.pour === "faithful" ? p.fidele : true));
