import { SeededRng } from "../dice/rng";
import type { RaisonDeGestion } from "../fonctions/choisir";
import { marcheDuDessous, porteOuverte } from "../economie/logement";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { AISANCES, bandeQuiRecrute, PART_EPARGNEE, pentesDuFil, psycheCalculee, venteDeSoiPossible, type Condition, type Pente, type PsycheDeCondition } from "./condition";
import type { EtatDeVie, EvenementDeVie, GesteSurUneVie, Mal, VieSuivie } from "./filDeVieEtat";
import { VIE_DE_REFERENCE } from "./longevite";
import { deriveSeed } from "./seed";

/**
 * V4-274 (specs/vie-du-monde.md §20, ADR 0211) — le fil de vie. Une personne
 * rencontrée avance d'un pas par saison : ce que le personnage lui a fait, ce
 * que sa ville a subi, la chaîne matérielle, une conduite que ses valeurs
 * choisissent, un événement. Le fil est REJOUÉ depuis son départ, jamais
 * gardé : même personne, mêmes saisons, même vie. Il ne change rien à la
 * ville. Module PUR.
 */

export type CauseDeVie = "you" | Mal | "poverty" | "hunger" | "street" | "age" | "trade" | "heart" | "kin" | "illness" | "luck" | RaisonDeGestion;
/** V4-301 — ce qu'elle décide de ce qu'elle tient : « price:low », ou l'un de ces gestes. */
export type GesteDeGestion = `${string}:${string}` | "buys_house" | "offers" | "shop_closes" | "herd_lost" | "herd_gone";
export interface FaitDeVie {
  saison: number;
  quoi: EvenementDeVie | Pente | GesteDeGestion;
  cause: CauseDeVie;
}
export interface FilDeVie {
  etat: EtatDeVie;
  faits: FaitDeVie[];
  /** Le personnage l'a aidée, et elle s'en souvient. */
  aidee: boolean;
}

/** Ce que la ville est aujourd'hui, et ce qu'elle a subi. */
export interface VilleDuFil {
  ville: SettlementBlockData;
  maux: readonly (readonly [Mal, number, number | null])[];
}

export const saisonDeLAnnee = (s: number): number => ((s % 4) + 4) % 4;
const HIVER = 3;

/** Ce que chaque malheur fait à qui n'est pas épargné : la chance, par saison, de descendre d'un cran (choix maison). */
const POIDS_DU_MAL: Readonly<Record<Mal, number>> = { famine: 0.8, epidemic: 0.35, war: 0.35, band: 0.2 };
/** Qui vend ou voyage souffre d'une route coupée ; les autres à peine. */
const VIT_DE_LA_ROUTE: ReadonlySet<string> = new Set(["marchand_etabli", "marchand_ambulant", "personnel_de_lieu"]);
const METIER_DANGEREUX: ReadonlySet<string> = new Set(["garde", "malfrat", "mercenaire", "journalier"]);
const REMONTE = 0.45;
const JOURNALIERE = "journalier";
/** Ces métiers n'ont pas de place à perdre. */
const SANS_PLACE: ReadonlySet<string | null> = new Set([null, "journalier", "pilier_de_bar", "enfant", "vieillard", "malfrat", "joueur"]);
/** On peut chercher du travail, demander ou mendier à chaque saison ; le reste ne se fait qu'une fois. */
const SE_REPETE: ReadonlySet<Pente> = new Set(["seek_work", "ask_help", "beg"]);

/** La photographie d'où part un fil : la condition du jour (§16), et rien d'autre. */
export function departDuFil(c: Condition, metier: string | null): EtatDeVie {
  const bourse = AISANCES.indexOf(c.aisance);
  return {
    bourse,
    dette: c.dette === null ? 0 : c.dette.poids === "heavy" ? 2 : 1,
    // Sans les toits de V4-350 : à soi quand on vit bien, loué quand on a juste assez, chez un logeur ensuite.
    toit: c.toit ?? (bourse >= 3 ? "own" : bourse >= 1 ? "rent" : "lodger"),
    travail: c.travail,
    metier,
    sante: "well",
    faim: c.faim,
    cran: 0,
    epuisees: [],
    repit: false,
    choc: false,
    absente: null,
    unie: false,
    enfants: 0,
  };
}

/** La condition d'une personne dont la vie avance : ce que son fil dit l'emporte sur sa photographie. */
export function conditionDuFil(c: Condition, e: EtatDeVie, creancier: NonNullable<Condition["dette"]>["envers"] = "person"): Condition {
  return {
    ...c,
    aisance: AISANCES[e.bourse]!,
    dette: e.dette === 0 ? null : { ...(c.dette ?? { envers: creancier }), poids: e.dette === 2 ? "heavy" : "light" },
    faim: e.faim,
    travail: e.travail,
    ...(c.toit !== undefined || e.toit === "street" ? { toit: e.toit } : {}),
  };
}

export function psycheDeLaVie(v: Pick<VieSuivie, "psyche" | "seed">): PsycheDeCondition {
  return v.psyche ? { poles: v.psyche.poles, valeurs: v.psyche.valeurs, lignes: [] } : psycheCalculee(v.seed);
}

const enCours = (maux: VilleDuFil["maux"], s: number): Set<Mal> => new Set(maux.filter(([, a, b]) => a <= s && (b === null || s <= b)).map(([m]) => m));

const conditionDe = (e: EtatDeVie): Condition => ({ aisance: AISANCES[e.bourse]!, dette: e.dette === 0 ? null : { poids: e.dette === 2 ? "heavy" : "light", envers: "person" }, faim: e.faim, travail: e.travail, dependance: null, toit: e.toit, statut: null });

/** Descendre d'un cran (§20.5) ; tant qu'il reste de quoi payer, on ne perd pas son toit. */
function descendre(e: EtatDeVie, porte: boolean): void {
  if (e.cran === 0) {
    e.cran = 1;
    e.travail = e.travail === "steady" ? "precarious" : "none";
  } else if (e.bourse > 1 || (e.cran === 1 && e.bourse > 0)) {
    e.cran = 2;
    e.bourse -= 1;
  } else if (e.cran <= 2) e.cran = 3;
  else if (e.cran === 3) {
    e.cran = 4;
    e.bourse = 0;
    // Chez les siens ou à la caserne, on garde son lit ; ailleurs, une marche plus bas.
    if (e.toit !== "kin" && e.toit !== "hall") e.toit = e.toit === "own" ? "lodger" : marcheDuDessous(e.toit, porte);
  } else if (e.cran === 4) {
    e.cran = 5;
    e.faim = true;
  } else {
    e.cran = 6;
    e.sante = e.sante === "well" || e.sante === "hurt" ? "ill" : e.sante === "ill" ? "weakened" : "dead";
  }
}

/** Remonter d'un cran, jusqu'à sa vie ordinaire et jamais au-dessus. */
function remonter(e: EtatDeVie, ordinaire: VieSuivie["ordinaire"]): boolean {
  if (e.faim) e.faim = false;
  else if (e.travail !== ordinaire.travail && (e.travail === "none" || ordinaire.travail === "steady")) e.travail = e.travail === "none" ? "precarious" : "steady";
  else if (e.bourse < ordinaire.bourse) e.bourse += 1;
  else if (e.toit !== ordinaire.toit) e.toit = e.toit === "street" ? "lodger" : ordinaire.toit;
  else if (e.dette === 2) e.dette = 1;
  else {
    e.cran = 0;
    e.epuisees = [];
    return false;
  }
  e.cran = Math.max(0, e.cran - 1);
  return true;
}

/** Ce que le personnage lui a fait dans la saison : cela pèse d'abord, et sans tirage. */
function subir(e: EtatDeVie, quoi: GesteSurUneVie, force: number, ordinaire: VieSuivie["ordinaire"], noter: (quoi: FaitDeVie["quoi"], cause: CauseDeVie) => void): void {
  switch (quoi) {
    case "helped":
      e.repit = true;
      if (e.sante === "ill" || e.sante === "hurt") e.sante = "well";
      if (force >= 2) remonter(e, ordinaire);
      break;
    case "given":
      e.repit = true;
      e.faim = false;
      if (force >= 2) {
        e.dette = Math.max(0, e.dette - 1);
        remonter(e, ordinaire);
        // De quoi vivre une saison : la bourse remonte, au plus d'un cran au-dessus de son ordinaire.
        if (force === 3) e.bourse = Math.min(4, ordinaire.bourse + 1, e.bourse + 1);
        if (e.toit === "street") e.toit = "lodger";
      }
      break;
    case "robbed":
      if (force >= 2) {
        e.cran = Math.max(e.cran, 3);
        e.bourse = Math.min(e.bourse, Math.max(0, e.bourse - 1), 1);
        e.travail = e.travail === "steady" ? "precarious" : e.travail;
        e.choc = true;
      } else descendre(e, false);
      break;
    case "hurt":
      e.sante = force === 3 ? "weakened" : "hurt";
      if (e.travail === "steady") e.travail = "precarious";
      e.cran = Math.max(e.cran, 1);
      noter("injury", "you");
      break;
    case "denounced":
      e.absente = "prison";
      e.cran = Math.max(e.cran, 2);
      break;
    case "hired":
      e.travail = "steady";
      e.repit = true;
      remonter(e, ordinaire);
      break;
    case "dismissed":
      e.travail = "none";
      e.cran = Math.max(e.cran, 1);
      break;
    case "bereaved":
      e.cran = Math.max(e.cran, 2);
      e.choc = true;
      noter("bereavement", "you");
  }
}

/** Ce que donne une pente : `true` si elle réussit. `u` : le tirage de la saison. */
function prendre(e: EtatDeVie, g: Pente, u: number, maux: ReadonlySet<Mal>, v: VieSuivie, porte: boolean): boolean {
  switch (g) {
    case "seek_work":
      if (u >= (maux.has("famine") || maux.has("war") ? 0.25 : 0.6)) return false;
      e.travail = e.travail === "none" ? "precarious" : "steady";
      return true;
    case "sell_goods":
      e.repit = true;
      // Dans la misère, ce qu'on vend, c'est l'outil : le métier part avec.
      if (e.bourse === 0 && !SANS_PLACE.has(e.metier)) e.metier = JOURNALIERE;
      return true;
    case "borrow":
      if (u >= 0.7) return false;
      e.dette += 1;
      e.repit = true;
      return true;
    case "ask_help":
      if (u >= (porte ? 0.8 : 0.45)) return false;
      e.repit = true;
      e.faim = false;
      if (e.toit === "street" || e.toit === "lodger") e.toit = porte ? "hall" : "kin";
      return true;
    case "beg":
      if (u >= 0.6) return false;
      e.faim = false;
      e.repit = true;
      return true;
    case "take_bribe":
    case "inform":
      if (u >= 0.5) return false;
      e.repit = true;
      e.bourse = Math.min(Math.max(e.bourse, v.ordinaire.bourse), e.bourse + 1);
      return true;
    case "steal":
      // Une fois sur trois, on se fait prendre : c'est la prison, une saison.
      if (u >= 0.67) e.absente = "prison";
      else e.repit = true;
      return true;
    case "leave":
      if (u >= 0.5) return false;
      e.absente = "left";
      return true;
    case "join_gang":
      if (u >= 0.6) return false;
      e.absente = "gang";
      return true;
    case "sell_self":
      e.absente = "sold";
      e.dette = 0;
      return true;
  }
}

/** Le fil d'une personne, de son départ à la saison `jusqua` comprise. */
export function filDe(v: VieSuivie, jusqua: number, { ville, maux }: VilleDuFil): FilDeVie {
  const e: EtatDeVie = structuredClone(v.depart);
  const faits: FaitDeVie[] = [];
  const aidee = v.gestes.some(([, g]) => g === "given" || g === "helped" || g === "hired");
  const psyche = psycheDeLaVie(v);
  const jamais = new Set(v.psyche?.jamais ?? []);
  const porte = porteOuverte(ville);
  const epargnee = (deriveSeed(v.seed, "fil", "epargnee") % 1_000) / 1_000 < PART_EPARGNEE;
  const majeure = v.age !== undefined && v.age >= Math.max(18, v.adulte ?? 18);
  const enfant = v.depart.metier === "enfant" || (v.age !== undefined && v.age < (v.adulte ?? 18));

  if (v.figee) return { etat: e, faits, aidee };
  for (let s = v.depuis; s <= jusqua && e.sante !== "dead"; s++) {
    // Trois tirages, toujours, dans le même ordre : ce qui arrive une saison ne décale pas les suivantes.
    const rng = new SeededRng(deriveSeed(v.seed, "fil", String(s)));
    const [uChaine, uConduite, uEvenement] = [rng.nextInt(10_000) / 10_000, rng.nextInt(10_000) / 10_000, rng.nextInt(10_000) / 10_000] as const;
    const noter = (quoi: FaitDeVie["quoi"], cause: CauseDeVie) => faits.push({ saison: s, quoi, cause });
    // La saison de la rencontre, seuls les gestes du personnage comptent : elle est telle qu'on l'a vue.
    const gestes = v.gestes.filter(([quand]) => quand === s);
    const premiere = s === v.depuis;
    const metierAvant = e.metier;
    let change = false;

    if (e.absente !== null && !premiere) {
      const revient = e.absente === "prison" || (e.absente === "left" && maux.every(([, , fin]) => fin !== null && fin < s) && uEvenement < 0.2) || (e.absente === "gang" && uEvenement < 0.06);
      if (!revient) continue;
      e.absente = null;
      e.travail = "precarious";
      noter("return", "luck");
      continue;
    }

    for (const [, quoi, force] of gestes) {
      subir(e, quoi, force, v.ordinaire, noter);
      change = true;
    }
    if (premiere) continue;

    const mal = enCours(maux, s);
    const pese = epargnee ? null : ([...mal].map((m) => [m, POIDS_DU_MAL[m] * (m === "band" && !VIT_DE_LA_ROUTE.has(e.metier ?? "") ? 0.25 : 1)] as const).sort((a, b) => b[1] - a[1])[0] ?? null);
    // Ce qui tire vers le bas : un malheur de la ville, puis sa propre gêne ; un coup dur ne s'amortit pas.
    const chute = e.choc ? 1 : e.repit ? 0 : Math.max(pese?.[1] ?? 0, e.travail === "none" && v.ordinaire.travail !== "none" ? 0.4 : 0, e.sante === "well" ? 0 : 0.25);
    const causeDeLaChute: CauseDeVie = pese?.[0] ?? (e.choc && gestes.length === 0 ? "you" : e.sante !== "well" ? "illness" : "poverty");
    e.repit = false;
    if (gestes.length === 0) {
      if (uChaine < chute) {
        descendre(e, porte);
        e.choc = false;
        change = true;
      } else if (pese === null && uChaine > 1 - REMONTE) change = remonter(e, v.ordinaire);
    }
    if ((e.sante as string) === "dead") {
      noter("death", e.faim ? "hunger" : "illness");
      break;
    }
    if (e.cran >= 4 && !SANS_PLACE.has(e.metier) && e.bourse === 0) e.metier = JOURNALIERE;

    // Sa conduite : la pente la plus basse que ses valeurs ouvrent, et qui n'est pas épuisée.
    if (e.cran > 0) {
      const g = pentesDuFil(conditionDe(e), psyche, ville, enfant).find(
        (x) => !jamais.has(x) && !e.epuisees.includes(x) && (x !== "seek_work" || e.travail !== "steady") && (x !== "borrow" || e.dette < 2) && (x !== "beg" || e.bourse === 0) && (x !== "sell_self" || (majeure && venteDeSoiPossible(ville))) && (x !== "join_gang" || bandeQuiRecrute(ville) !== null)
      );
      if (g !== undefined) {
        const reussit = prendre(e, g, uConduite, mal, v, porte);
        if (!reussit || !SE_REPETE.has(g)) e.epuisees = [...e.epuisees, g];
        else e.epuisees = e.epuisees.filter((x) => !SE_REPETE.has(x as Pente));
        if (reussit) noter(g === "leave" || g === "join_gang" ? "departure" : g, e.cran >= 4 ? "poverty" : causeDeLaChute === "you" ? "you" : (pese?.[0] ?? "poverty"));
      }
    }
    if (e.metier !== metierAvant && e.absente === null) noter("ruin", causeDeLaChute);
    if (change || e.absente !== null) continue;

    evenement(e, v, s, uEvenement, mal, epargnee, majeure, noter);
  }
  return { etat: e, faits, aidee };
}

/** Un événement de vie, dans une saison où rien d'autre n'a bougé (§20.6). Chacun a sa cause ; le premier dont la part contient le tirage arrive. */
function evenement(e: EtatDeVie, v: Pick<VieSuivie, "vie" | "age" | "depuis"> & { ordinaire: { bourse: number } }, s: number, u: number, mal: ReadonlySet<Mal>, epargnee: boolean, majeure: boolean, noter: (quoi: FaitDeVie["quoi"], cause: CauseDeVie) => void): void {
  const vie = v.vie ?? VIE_DE_REFERENCE;
  const lenteur = VIE_DE_REFERENCE / vie;
  const age = v.age === undefined ? null : v.age + (s - v.depuis) / 4;
  const vieillesse = age === null ? 0 : Math.max(0, age / vie - 0.75) / 0.25;
  // Une maladie, une blessure : la plupart guérissent dans l'année.
  if (e.sante === "ill" || e.sante === "hurt") {
    if (u < 0.6) e.sante = "well";
    else if (u > 1 - 0.05 - 0.15 * vieillesse - (e.faim ? 0.1 : 0)) {
      e.sante = "dead";
      noter("death", "illness");
    }
    return;
  }
  const parts: readonly [number, () => void][] = [
    [0.06 * vieillesse * vieillesse * lenteur, () => { e.sante = "dead"; noter("death", "age"); }],
    [
      (mal.has("epidemic") && !epargnee ? 0.25 : 0) + (e.faim ? 0.15 : 0) + (e.toit === "street" && saisonDeLAnnee(s) === HIVER ? 0.25 : 0) + 0.02 * vieillesse,
      () => { e.sante = "ill"; if (e.travail === "steady") e.travail = "precarious"; noter("illness", mal.has("epidemic") ? "epidemic" : e.toit === "street" ? "street" : e.faim ? "hunger" : "age"); },
    ],
    [(METIER_DANGEREUX.has(e.metier ?? "") ? 0.02 : 0) + (mal.has("war") ? 0.02 : 0), () => { e.sante = "hurt"; noter("injury", mal.has("war") ? "war" : "trade"); }],
    [(mal.has("epidemic") ? 0.08 : 0) + (mal.has("war") ? 0.04 : 0) + 0.006 * lenteur, () => { noter("bereavement", mal.has("epidemic") ? "epidemic" : mal.has("war") ? "war" : "kin"); }],
    // Rien de ce qui touche à une union ne concerne une personne mineure ou d'âge inconnu (V4-49).
    [majeure && !e.unie && vieillesse === 0 && e.cran === 0 ? 0.025 * lenteur : 0, () => { e.unie = true; noter("wedding", "heart"); }],
    [majeure && e.unie && vieillesse === 0 && e.enfants < 6 ? 0.06 * lenteur : 0, () => { e.enfants += 1; noter("birth", "heart"); }],
    [e.cran === 0 && e.metier !== null && !SANS_PLACE.has(e.metier) && mal.size === 0 && e.bourse < 4 && e.bourse <= v.ordinaire.bourse ? 0.015 : 0, () => { e.travail = "steady"; e.bourse += 1; noter("promotion", "trade"); }],
  ];
  let cumul = 0;
  for (const [part, arriver] of parts) {
    cumul += part;
    if (u < cumul) return arriver();
  }
}

/**
 * V4-364 — une saison d'une personne qui tient un siège : les mêmes événements
 * que tout le monde, sans la chaîne de la gêne (un trône ne perd ni son toit ni
 * son métier). `p` est mis à jour ; rend ce qui est arrivé.
 */
export function saisonDeHautRang(p: { sante: Exclude<EtatDeVie["sante"], "dead">; unie: boolean; enfants: number }, { graine, age, vie, adulte }: { graine: number; age: number; vie: number; adulte: number }, s: number, mal: ReadonlySet<Mal>): EvenementDeVie | null {
  const rng = new SeededRng(deriveSeed(graine, "fil", String(s)));
  rng.nextInt(10_000);
  rng.nextInt(10_000);
  const e: EtatDeVie = { bourse: 4, dette: 0, toit: "own", travail: "steady", metier: null, sante: p.sante, faim: false, cran: 0, epuisees: [], repit: false, choc: false, absente: null, unie: p.unie, enfants: p.enfants };
  let quoi: EvenementDeVie | null = null;
  evenement(e, { vie, age: Math.floor(age), depuis: s, ordinaire: { bourse: 4 } }, s, rng.nextInt(10_000) / 10_000, mal, false, age >= Math.max(18, adulte), (x) => void (quoi = x as EvenementDeVie));
  if (e.sante !== "dead") p.sante = e.sante;
  p.unie = e.unie;
  p.enfants = e.enfants;
  return quoi;
}

/** V4-301 — ce qui se voit d'une décision. Une charge qui se vend n'est pas là : cela se cache (`estCache`). */
const DE_LA_GESTION: Readonly<Record<string, number>> = {
  shop_closes: 8, offers: 6, buys_house: 4, herd_gone: 7, herd_lost: 4, "young:sell": 2, "price:low": 3, "price:usual": 2, "price:high": 3, "rent:low": 3, "rent:usual": 2, "rent:high": 3, "upkeep:none": 1, "upkeep:usual": 1, "upkeep:good": 1,
  "dues:low": 3, "dues:usual": 2, "dues:high": 3, "admission:open": 2, "admission:usual": 1, "admission:closed": 2, "hand:fair": 2, "hand:lenient": 3, "hand:harsh": 3,
};
/** Ce qui compte dans une vie, du plus lourd au plus léger : c'est cet ordre que suit ce qu'on en dit. */
const POIDS: Readonly<Record<string, number>> = { death: 10, departure: 9, ruin: 8, return: 7, sell_self: 9, steal: 6, injury: 5, bereavement: 5, wedding: 5, birth: 5, promotion: 5, illness: 4, inform: 0, take_bribe: 0, borrow: 0, ask_help: 3, beg: 3, sell_goods: 2, seek_work: 1, ...DE_LA_GESTION };
export const poidsDuFait = (f: Pick<FaitDeVie, "quoi">): number => POIDS[f.quoi] ?? 0;
/** Ce qu'elle cache (§16.5) : une dette, une dénonciation, un pot-de-vin. Cela ne se dit jamais à qui joue. */
export const estCache = (f: Pick<FaitDeVie, "quoi">): boolean => poidsDuFait(f) === 0;
