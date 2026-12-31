import { landlordDeLaPage, seVend, type Landlord } from "../economie/logement";
import { villeDesServices, type VilleDesServices } from "../economie/services";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { PERCEPTEURS, type TaxBase } from "../worldgen/finances";
import { financesDeLaPage, occupee, villeDevantLaLoiDeLaPage } from "../worldgen/financesEnVille";
import { APPARTENANCES, type Appartenance, type Droits, type Regime } from "../worldgen/regimeAxes";
import { partRetenue, type Entry, type Owner, type Secteur } from "../worldgen/travail";
import { travailDeLaPage } from "../worldgen/travailEnVille";
import type { Fonction } from "./fonction";

/**
 * V4-293 (`specs/societes.md` §12.2 et §12.3) — la ville telle que les
 * fonctions la lisent : ses prix, qui possède, ce que l'impôt prend, ce qui
 * l'accable ; et ce que sa loi exige pour tenir une fonction. Rien n'est lu
 * deux fois : une page, une ville. Module PUR.
 */
export interface VilleDesFonctions {
  services: VilleDesServices | null;
  population: number;
  landlord: Landlord | null;
  /** La part que retient qui possède, et qui peut exercer, par secteur ; vide là où le travail est resté simple. */
  secteurs: Partial<Record<Secteur, { retient: number; entry: Entry; owner: Owner }>>;
  /** Ce que prend l'impôt, et combien le percepteur y ajoute ; `null` au réglage simple. */
  impot: { base: TaxBase; tort: number } | null;
  selection: Regime["selection"];
  /** V4-294 — la ville a été prise, et une garnison la tient ; une loi enclôt les petites terres. */
  occupee: boolean;
  enclot: boolean;
  port: boolean;
  guerre: boolean;
  famine: boolean;
  epidemie: boolean;
  /** V4-299 — une saison où rien n'arrive : le compte attendu, jamais une ville vraie. */
  calme?: true;
}

const LUES = new WeakMap<object, VilleDesFonctions>();

export function villeDesFonctions(page: SettlementBlockData): VilleDesFonctions {
  let v = LUES.get(page);
  if (!v) {
    const h = page.history_present;
    const f = financesDeLaPage(page);
    const loi = villeDevantLaLoiDeLaPage(page);
    v = {
      services: villeDesServices(page),
      population: page.population,
      landlord: landlordDeLaPage(page),
      secteurs: Object.fromEntries((travailDeLaPage(page)?.regimes ?? []).map((r) => [r.secteur, { retient: partRetenue(r.regime), entry: r.regime.entry, owner: r.regime.owner }])),
      impot: f ? { base: f.base, tort: PERCEPTEURS[f.collector].tort } : null,
      selection: loi.regime.selection,
      occupee: occupee(page),
      enclot: loi.traces.has("enclosure"),
      port: page.townFeatures?.port === true,
      guerre: (h?.war ?? null) !== null,
      famine: h?.famine?.end === null,
      epidemie: h?.epidemic?.end === null,
    };
    LUES.set(page, v);
  }
  return v;
}

/** Le secteur dont une fonction suit les règles ; `null` : aucun. */
export function secteurDe(f: Pick<Fonction, "objet">): Secteur | null {
  switch (f.objet) {
    case "land":
    case "fief":
      return "land";
    case "herd":
      return "wilds";
    case "workshop":
    case "people":
    case "guild":
      return "workshops";
    case "store":
    case "inn":
    case "ship":
    case "shares":
    case "counter":
      return "trade";
    default:
      return null;
  }
}

// ——— Ce que la loi exige ————————————————————————————————————————————————————————

export type Exigence =
  /** Être au moins cela, ici. */
  | { quoi: "rang"; rang: Appartenance }
  /** La loi reconnaît ce droit à la personne. */
  | { quoi: "droit"; droit: keyof Droits }
  /** Les murs d'ici ne se vendent pas : on les reçoit. */
  | { quoi: "ne_se_vend_pas"; landlord: Landlord }
  /** Le métier est fermé : il faut y être reçu·e. */
  | { quoi: "metier"; secteur: Secteur; entry: Entry }
  /** On n'y vient que par cette voie (§12.5). */
  | { quoi: "voie"; selection: Regime["selection"] };

/** Ce que la loi du lieu demande pour tenir cette fonction, dans l'ordre où on le dit ; vide : à qui veut. */
export function exigencesDe(f: Pick<Fonction, "genre" | "objet">, v: VilleDesFonctions): Exigence[] {
  switch (f.genre) {
    case "household":
    case "company":
      return [];
    case "owner": {
      const murs = f.objet === "house" || f.objet === "shop";
      return [
        { quoi: "rang", rang: f.objet === "land" ? "ours" : "resident" },
        { quoi: "droit", droit: "own" },
        ...(murs && v.landlord && !seVend(v.landlord) ? [{ quoi: "ne_se_vend_pas" as const, landlord: v.landlord }] : []),
      ];
    }
    case "keeper":
    case "employer": {
      const secteur = secteurDe(f);
      const entry = secteur ? v.secteurs[secteur]?.entry : undefined;
      return [{ quoi: "droit", droit: "trade" }, ...(secteur && entry && entry !== "open" ? [{ quoi: "metier" as const, secteur, entry }] : [])];
    }
    case "master":
      return [{ quoi: "rang", rang: "resident" }];
    case "office":
      return [{ quoi: "rang", rang: "ours" }, { quoi: "droit", droit: "office" }, { quoi: "voie", selection: v.selection }];
    case "lord":
    case "ruler":
      return [{ quoi: "droit", droit: "office" }, { quoi: "voie", selection: v.selection }];
  }
}

export interface PersonneQuiPrend {
  appartenance: Appartenance;
  droits: Droits;
  /** Les secteurs dont un corps l'a reçue. */
  metiers: ReadonlySet<Secteur>;
  /** Elle y vient par la voie que la ville suit : élue, née, présentée… ; ou on le lui donne. */
  parLaVoie: boolean;
}

/** Ce qui manque à cette personne ; vide : la loi l'admet. La même question pour le personnage et un PNJ. */
export function ceQuiManque(exigences: readonly Exigence[], p: PersonneQuiPrend): Exigence[] {
  return exigences.filter((e) => {
    switch (e.quoi) {
      case "rang":
        return APPARTENANCES.indexOf(p.appartenance) > APPARTENANCES.indexOf(e.rang);
      case "droit":
        return p.droits[e.droit] === "none";
      case "ne_se_vend_pas":
        return !p.parLaVoie;
      case "metier":
        return !p.metiers.has(e.secteur);
      case "voie":
        return !p.parLaVoie;
    }
  });
}
