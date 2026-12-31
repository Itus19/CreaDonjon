import { SeededRng } from "../dice/rng";
import { priceCp } from "../rules/priceList";
import { deNom } from "../plume/accord";
import { denreeEnGros } from "../economie/negoce";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { TravelTerrain } from "../voyage/terrain";
import { deriveSeed } from "../worldgen/seed";
import { especeDeBete, faitFace, familleDeLEspece, vitIci } from "./betes";
import { choisirLeGroupe, estAlteree, formesDIci, ordinaireDe, restesDeLaBete, TERRE_ORDINAIRE, type TerreDesBetes } from "./betesAlterees";
import { ANIMALS, type Animal, type ReserveFamily } from "./catalogue";
import { normaliser } from "./lexique";
import type { BetesDeLaScene, Carcasse, PrelevementGarde } from "./memoire";
import { CARCASSES_MAX } from "./memoire";
import { ddDeRecolte, portionEnKg } from "./recolte";
import { noterUnPrelevement, type Contree, type DateDeNature, type NiveauDeReserve } from "./reserve";

/**
 * V4-78 (specs/faune-et-flore.md §5) — traquer une grosse bête, et ce qu'on
 * tire de sa carcasse. Pur : les dés de Survie et de Discrétion viennent du
 * serveur (règle 8), la bête d'une graine fixe (même pays, même jour, même
 * piste). Une réserve vide et un jet raté donnent la même réponse (spec §2.6).
 */

export const MINUTES_DE_TRAQUE = 240;

// ——— Ce que la phrase dit ———

const ELAN = "(?: ?(?:vais|allons|va|pars|part|partons|me mets a|nous mettons a|se met a))?";
const SUJET = "(?:je|j'|on|nous)";
const TRAQUER = new RegExp(`\\b${SUJET}${ELAN} ?(?:traque|traquons|traquer|piste|pistons|pister|(?:suis|suivre|suivons|cherche|cherchons|chercher) (?:la piste|les traces|les empreintes|une piste|des traces))\\b([^.!?;]*)`);
const CHASSER = new RegExp(`\\b${SUJET}${ELAN} ?(?:chasse|chassons|chasser|braconne|braconnons|braconner)\\b([^.!?;]*)`);
const GROS = /\b(?:gros|grand|gros et grand) gibier\b|\b(?:grosse|grande) bete\b/;
const UNE_BETE = /\b(?:gibier|une? bete|la bete|un animal)\b/;
const PETIT = /\bpetit gibier\b/;

const AUTRES_NOMS: readonly (readonly [string, readonly string[]])[] = [
  ["biche", ["deer"]],
  ["faon", ["deer"]],
  ["laie", ["boar"]],
  ["louve", ["wolf"]],
  ["ourse", ["brown-bear", "black-bear"]],
  ["ours", ["brown-bear", "black-bear", "polar-bear"]],
];
const motif = (nom: string) => new RegExp(`\\b${normaliser(nom).replace(/[^a-z' ]+/g, " ").trim().split(" ").map((m) => `${m}(?:s|x)?`).join(" ")}\\b`);
const NOMS: readonly { especes: readonly string[]; gibier: boolean; mot: RegExp; long: number }[] = [
  ...ANIMALS.filter((a) => (a.role === "big_game" || a.role === "predator" || estAlteree(a.key)) && a.biomes.length > 0).map((a) => ({ especes: [a.key], gibier: a.role === "big_game", mot: motif(a.name), long: a.name.length })),
  ...AUTRES_NOMS.map(([nom, especes]) => ({ especes, gibier: especeDeBete(especes[0]!)?.role === "big_game", mot: motif(nom), long: nom.length })),
].sort((a, b) => b.long - a.long);

/** « Je traque un cerf », « je chasse le gros gibier » : les espèces visées (vide : la première venue), ou `null`. « Je chasse », seul, pose des collets. */
export function traqueEcrite(texte: string): { especes: readonly string[] } | null {
  const t = normaliser(texte);
  const traque = TRAQUER.exec(t);
  const quoi = traque?.[1] ?? CHASSER.exec(t)?.[1];
  if (quoi === undefined || PETIT.test(quoi)) return null;
  // « Je chasse le loup » le fait fuir ; « je traque le loup » le suit.
  const nommee = NOMS.find((n) => (traque || n.gibier) && n.mot.test(quoi));
  if (nommee) return { especes: nommee.especes };
  return GROS.test(quoi) || (traque && UNE_BETE.test(quoi)) ? { especes: [] } : null;
}

// ——— La piste ———

/**
 * La bête dont on peut trouver la piste ce jour-là ; `null` : aucune. Sans
 * nom dans la phrase, un gros gibier que `pxMax` laisse affronter s'il y en a.
 * V4-100 : une forme altérée ne se piste que les jours où la terre en envoie ;
 * qui suit un loup peut alors trouver au bout ce que la magie en a fait, si le
 * combat reste à sa mesure.
 */
export function betePistee(c: Contree, jour: number, niveaux: Readonly<Record<ReserveFamily, NiveauDeReserve>>, especes: readonly string[], pxMax: number, terre: TerreDesBetes = TERRE_ORDINAIRE): Animal | null {
  const sePiste = (a: Animal) => {
    const f = familleDeLEspece(a);
    return a.xp !== undefined && (a.srd ?? a.modelSrd) !== undefined && f !== null && niveaux[f] !== "rien";
  };
  const ordinaires = ANIMALS.filter((a) => !estAlteree(a.key) && (especes.length > 0 ? especes.includes(a.key) : a.role === "big_game") && vitIci(a, c)).filter(sePiste);
  const alterees = formesDIci(terre, (a) => vitIci(a, c))
    .filter((a) => (especes.length > 0 ? especes.includes(a.key) || (especes.includes(ordinaireDe(a.key)?.key ?? "") && a.xp! <= pxMax) : a.role === "big_game" && a.xp! <= pxMax))
    .filter(sePiste);
  const ici = choisirLeGroupe(ordinaires, alterees, terre.niveau, new SeededRng(deriveSeed(c.graineMeteo, "piste-alteree", c.id, jour)));
  const aMaTaille = especes.length > 0 ? [] : ici.filter((a) => a.xp! <= pxMax);
  const parmi = aMaTaille.length > 0 ? aMaTaille : ici;
  return parmi.length > 0 ? parmi[new SeededRng(deriveSeed(c.graineMeteo, "piste", c.id, jour)).nextInt(parmi.length)]! : null;
}

/** Le DD de Survie pour trouver la piste : celui du terrain, plus bas quand la bête abonde, comme à la cueillette. */
export function ddDeLaPiste(terrain: TravelTerrain, a: Pick<Animal, "key" | "role">, niveaux: Readonly<Record<ReserveFamily, NiveauDeReserve>>): number {
  return ddDeRecolte(terrain, niveaux[familleDeLEspece(a) ?? "big_game"]);
}

/** L'approche : Discrétion contre la Perception passive. Vue, une proie détale ; une bête qui fait face, non. */
export function issueDeLApproche(a: Pick<Animal, "key" | "role">, discretion: number, perceptionPassive: number): "surprise" | "face" | "fuite" {
  return discretion >= perceptionPassive ? "surprise" : faitFace(a) ? "face" : "fuite";
}

const enMots = (a: Pick<Animal, "name">) => deNom(a.name.toLowerCase());

/** Sans piste, ni le jet ni le DD : rien n'y distingue un pays vide d'un jet raté. */
export const phraseSansPiste = "Quatre heures à chercher une piste : tu n'as rien trouvé.";
export const phraseDeLaPiste = (a: Pick<Animal, "name">, total: number) => `Quatre heures de traque : Survie ${total}, réussi. La piste ${enMots(a)} mène jusqu'à la bête.`;

// ——— La carcasse ———

/** La viande et le poisson frais se gâtent : combien de jours ils tiennent après celui de la prise. */
export const JOURS_DE_FRAICHEUR = 3;
const SE_GATENT: ReadonlySet<string> = new Set<ReserveFamily>(["small_game", "big_game", "predators", "fish"]);
export const fraisJusquA = (family: string, jour: number): number | undefined => (SE_GATENT.has(family) ? jour + JOURS_DE_FRAICHEUR : undefined);

/** Ce qu'une personne lève de viande en une heure. */
const KG_PAR_HEURE = 50;

/** Les bêtes tuées d'une rencontre : la pression sur la contrée, et les carcasses laissées là. `mortes` : leurs pages. */
export function apresLaMise(p: { betes: BetesDeLaScene; mortes: ReadonlySet<string>; prelevements: readonly PrelevementGarde[]; carcasses: readonly Carcasse[]; jour: number; locationId: string }): { prelevements: PrelevementGarde[]; carcasses: Carcasse[]; tombees: Animal[] } {
  const tombees = p.betes.creatures.filter((b) => p.mortes.has(b.entityId)).flatMap((b) => especeDeBete(b.espece) ?? []);
  const date: DateDeNature = { jour: p.jour, phase: null, joursParAn: p.betes.joursParAn };
  const prelevements = tombees.reduce<PrelevementGarde[]>((g, a) => {
    const famille = familleDeLEspece(a);
    return famille ? noterUnPrelevement(g, { contree: p.betes.contree, famille, quantite: 1, date }) : g;
  }, [...p.prelevements]);
  const neuves = tombees.filter(aDepecer).map((a): Carcasse => ({ espece: a.key, locationId: p.locationId, jour: p.jour, kg: a.meatKg ?? 0, peau: a.hide?.sells === true, ...(restesDeLaBete(a.key) ? { restes: true as const } : {}) }));
  return { prelevements, carcasses: [...carcassesFraiches(p.carcasses, p.jour), ...neuves].slice(-CARCASSES_MAX), tombees };
}

const aDepecer = (a: Animal) => (a.meatKg ?? 0) > 0 || a.hide?.sells === true || restesDeLaBete(a.key) !== null;
export const carcassesFraiches = (carcasses: readonly Carcasse[], jour: number): Carcasse[] => carcasses.filter((c) => jour <= c.jour + JOURS_DE_FRAICHEUR);

/** « La carcasse de cerf peut se dépecer » ; `null` s'il n'y a rien à en tirer. */
export function phraseDesCarcasses(tombees: readonly Animal[]): string | null {
  const noms = [...new Set(tombees.filter(aDepecer).map((a) => a.name.toLowerCase()))];
  if (noms.length === 0) return null;
  return `À dépecer sur place, une heure de travail : ${noms.join(", ")}.`;
}

const DEPECER = /\b(?:depec\w*|debit\w* (?:la|le|les|l'|cette|ce)|ecorch\w*|equarri\w*|(?:prends?|prenons|recupere|recuperons|preleve|prelevons|decoupe|decoupons|leve) (?:un peu de |de )?(?:la |sa |leur |les )?(?:viande|peaux?|carcasse|fourrure|venaison))\b/;
export const depecageEcrit = (texte: string): boolean => DEPECER.test(normaliser(texte));

/** Le poids d'une peau, en livres, à la mesure de la bête ; une bête sans viande à prendre a celle d'un loup. */
export function poidsDeLaPeau(a: Pick<Animal, "meatKg">): number {
  return Math.min(60, Math.max(2, Math.round((a.meatKg || 30) * 0.2)));
}

/** Une peau brute vaut la moitié du prix des fourrures en gros, au poids. */
export function valeurDeLaPeau(species: string): number {
  const a = especeDeBete(species);
  const gros = denreeEnGros("fourrures")!;
  return a ? Math.round((priceCp(gros.prix) / gros.poidsLb) * poidsDeLaPeau(a) * 0.5) : 0;
}

export const estUnePeau = (i: Pick<InventoryItem, "wild">): boolean => i.wild?.uses?.includes("hide") === true;
const LIVRES_PAR_KG = 2.2046;

type Restes = NonNullable<ReturnType<typeof restesDeLaBete>>;

export interface Depecage {
  bete: Animal;
  /** Les repas de 250 g pris. */
  portions: number;
  kg: number;
  /** La peau entre au sac. */
  peau: boolean;
  /** V4-100 : ce qu'une bête altérée laisse, pris avant tout le reste. */
  restes: Restes | null;
  carcasses: Carcasse[];
  /** Ce qui n'a pas été pris faute de place ou de temps. */
  resteKg: number;
  peauLaissee: boolean;
  restesLaisses: Restes | null;
}

/** Une heure sur la carcasse d'ici : ce qu'une bête altérée a de rare, la peau, puis la viande, dans ce que le personnage peut encore porter. `null` : aucune carcasse ici. */
export function depecer(carcasses: readonly Carcasse[], p: { locationId: string; jour: number; placeLb: number | null; phrase: string }): Depecage | null {
  const fraiches = carcassesFraiches(carcasses, p.jour);
  const ici = fraiches.filter((c) => c.locationId === p.locationId && especeDeBete(c.espece));
  const t = normaliser(p.phrase);
  const c = ici.find((x) => motif(especeDeBete(x.espece)!.name).test(t)) ?? ici[0];
  if (!c) return null;
  const bete = especeDeBete(c.espece)!;
  const restesIci = c.restes ? restesDeLaBete(c.espece) : null;
  const restes = restesIci && restesIci.lb <= (p.placeLb ?? Infinity) ? restesIci : null;
  const place = (p.placeLb ?? Infinity) - (restes?.lb ?? 0);
  const peau = c.peau && poidsDeLaPeau(bete) <= place;
  const portionKg = portionEnKg("big_game");
  const placeKg = (place - (peau ? poidsDeLaPeau(bete) : 0)) / LIVRES_PAR_KG;
  const portions = Math.max(0, Math.floor(Math.min(c.kg, KG_PAR_HEURE, placeKg) / portionKg));
  const kg = portions * portionKg;
  const { restes: _pris, ...sansRestes } = c;
  const reste: Carcasse = { ...(restes ? sansRestes : c), kg: Math.round((c.kg - kg) * 100) / 100, peau: c.peau && !peau };
  const finie = reste.kg < portionKg && !reste.peau && !reste.restes;
  return { bete, portions, kg, peau, restes, carcasses: fraiches.flatMap((x) => (x !== c ? [x] : finie ? [] : [reste])), resteKg: finie ? 0 : reste.kg, peauLaissee: reste.peau, restesLaisses: restes ? null : restesIci };
}

const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const enListe = (l: readonly string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l.at(-1)}` : (l[0] ?? ""));

export function phraseDuDepecage(d: Depecage): string {
  const pris = [...(d.restes ? [minuscule(d.restes.name)] : []), ...(d.kg > 0 ? [`${d.kg.toLocaleString("fr-FR")} kg de viande`] : []), ...(d.peau ? ["la peau"] : [])];
  if (pris.length === 0) return `Le sac est trop lourd pour emporter quoi que ce soit de la carcasse ${enMots(d.bete)}.`;
  const laisse = [...(d.restesLaisses ? [minuscule(d.restesLaisses.name)] : []), ...(d.resteKg >= 0.25 ? [`${d.resteKg.toLocaleString("fr-FR")} kg de viande`] : []), ...(d.peauLaissee ? ["la peau"] : [])];
  return `Une heure à dépecer la carcasse ${enMots(d.bete)} : ${enListe(pris)}.${laisse.length > 0 ? ` Il reste sur place : ${enListe(laisse)}.` : ""}`;
}

/** Le nom de la peau qu'elle donne, tel qu'il entre au sac. */
export const nomDeLaPeau = (a: Pick<Animal, "name">): string => `Peau ${enMots(a)}`;

/** La peau au sac, avec les autres de la même bête. */
export function ajouterUnePeau(inv: InventoryBlockData, a: Animal, id: string): InventoryBlockData {
  const family = familleDeLEspece(a) ?? "big_game";
  const k = inv.items.findIndex((i) => estUnePeau(i) && i.wild?.species === a.key);
  if (k >= 0) return { ...inv, items: inv.items.map((i, j) => (j === k ? { ...i, qty: i.qty + 1 } : i)) };
  const peau = { id, label: nomDeLaPeau(a), qty: 1, weight: { value: poidsDeLaPeau(a), unit: "lb" as const }, wild: { family, known: true, species: a.key, edible: false, uses: ["hide"] } } as InventoryItem;
  return { ...inv, items: [...inv.items, peau] };
}

/** Ce qu'une bête altérée laisse, au sac : un objet à part, que les connaisseurs achètent. */
export function ajouterDesRestes(inv: InventoryBlockData, r: Restes, id: string): InventoryBlockData {
  const k = inv.items.findIndex((i) => i.remains?.kind === r.kind && i.remains.species === r.key);
  if (k >= 0) return { ...inv, items: inv.items.map((i, j) => (j === k ? { ...i, qty: i.qty + 1 } : i)) };
  const item = { id, label: r.name, qty: 1, weight: { value: r.lb, unit: "lb" as const }, remains: { kind: r.kind, species: r.key } } as InventoryItem;
  return { ...inv, items: [...inv.items, item] };
}

/** Ce qui s'est gâté dans le sac à ce jour ; le même sac s'il n'y a rien. */
export function jeterLaViandeGatee(inv: InventoryBlockData, jour: number): { inv: InventoryBlockData; jetees: string[] } {
  const gatee = (i: InventoryItem) => i.wild?.fresh_until !== undefined && i.wild.fresh_until < jour;
  const jetees = inv.items.filter(gatee).map((i) => ("label" in i ? i.label : ""));
  return jetees.length > 0 ? { inv: { ...inv, items: inv.items.filter((i) => !gatee(i)) }, jetees } : { inv, jetees };
}
