import type { CauseDePerte } from "@/src/core/economie/troupeau";
import type { EspeceDeTroupeau, Troupeau } from "@/src/core/economie/troupeauEtat";
import type { BeteDuMonde, GesteDeTroupeau, ReglageDeTroupeau, SuiteDUnTroupeau } from "@/src/core/fonctions/elever";
import { cranDe, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { formatCpFr } from "./fr";

/** V4-385 (`specs/societes.md` §5.9) — le troupeau, en mots : ce qui est né, ce qui s'est perdu et pourquoi, ce qu'on peut en faire. */

type Sorte = EspeceDeTroupeau | BeteDuMonde;
const NOMS: Readonly<Record<Sorte, { une: string; des: string }>> = {
  cow: { une: "vache", des: "vaches" }, ewe: { une: "brebis", des: "brebis" }, goat: { une: "chèvre", des: "chèvres" }, sow: { une: "truie", des: "truies" }, mare: { une: "jument", des: "juments" }, hen: { une: "poule", des: "poules" },
  camel: { une: "chameau", des: "chameaux" }, "giant-lizard": { une: "lézard géant", des: "lézards géants" },
};
const sorteDe = (t: Pick<Troupeau, "espece" | "bete">): Sorte => (t.bete && t.bete in NOMS ? (t.bete as BeteDuMonde) : t.espece);
const tetes = (n: number, sorte: Sorte): string => `${n} ${n > 1 ? NOMS[sorte].des : NOMS[sorte].une}`;
const petits = (t: Troupeau): number => t.jeunes.reduce((n, j) => n + j.tetes, 0);
const enListe = (mots: readonly string[]) => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`);

export const nomDuTroupeau = (sorte: Sorte): string => `Le troupeau de ${NOMS[sorte].des}`;

const PAR: Readonly<Record<CauseDePerte, string>> = {
  winter: "mortes de faim, l'hiver, faute de foin", drought: "mortes de soif et de faim, la pâture brûlée par la sécheresse", pasture: "mortes de faim, la pâture trop petite pour elles",
  epizootic: "emportées par une maladie qui a couru tout le pays", raid: "prises par des pillards", predators: "prises par des bêtes sauvages", theft: "volées", age: "mortes d'âge ou de maladie",
};
const FIN: Readonly<Record<NonNullable<SuiteDUnTroupeau["perte"]>, string>> = {
  dead: "il n'en reste pas une bête", seized: "un an sans rien payer : les bêtes sont saisies et vendues de force", confiscated: "ceux qui tiennent la ville l'ont confisqué", enclosed: "la pâture a été enclose", burnt: "le feu a tout emporté",
};
const femininCompte = (n: number) => (n > 1 ? "s" : "");

/** Ce qui est arrivé aux bêtes, à la suite de l'argent (`phraseDesSaisons`). */
export function phraseDesBetes(r: SuiteDUnTroupeau, avant: Troupeau, nom: string): string {
  const sorte = sorteDe(avant);
  const apres = r.tenue?.troupeau;
  const vecu = [
    ...(r.nes > 0 ? [`${r.nes} ${r.nes > 1 ? "petits sont nés" : "petit est né"}`] : []),
    ...(r.vendues > 0 ? [`${r.vendues} ${r.vendues > 1 ? "bêtes ont été vendues" : "bête a été vendue"}`] : []),
  ];
  const perdues = (Object.keys(PAR) as CauseDePerte[]).flatMap((c) => (r.pertes[c] ? [`${r.pertes[c]} ${r.pertes[c]! > 1 ? PAR[c] : auSingulier(PAR[c])}`] : []));
  const dit = [...(vecu.length > 0 ? [enListe(vecu)] : []), ...(perdues.length > 0 ? [`bêtes perdues : ${enListe(perdues)}`] : [])].join(" ; ");
  const reste = r.perte ? `Le personnage ne l'a plus : ${FIN[r.perte]}.` : apres ? `Il compte ${compte(apres, sorte)}.` : "";
  return [`${nom}${dit ? ` : ${dit}` : ""}.`, reste].filter(Boolean).join(" ");
}
const auSingulier = (s: string): string => s.replace(/^(mort|emporté|pris|volé)es\b/, "$1e").replace("pour elles", "pour elle");
const compte = (t: Troupeau, sorte = sorteDe(t)): string => `${tetes(t.adultes, sorte)}${petits(t) > 0 ? ` et ${petits(t)} petit${femininCompte(petits(t))}` : ""}`;

const CONDUITE: Readonly<Record<string, string>> = { usual: "on garde ce que la pâture nourrit", keep: "on garde tous les petits, et l'on achète le foin qui manque", sell: "on vend tous les petits" };
const SOINS: Readonly<Record<string, string>> = { none: "personne ne les garde", usual: "un berger les garde", good: "un berger les garde, et on les soigne bien" };

/** La ligne de la carte « Ce que tu possèdes ». */
export function texteDuTroupeau(t: FonctionTenue, betes: Troupeau): string {
  const du = t.duCp > 0 ? `. Restent à payer dessus ${formatCpFr(t.duCp)}, sans quoi les bêtes seront saisies` : "";
  return `${nomDuTroupeau(sorteDe(betes))} : ${compte(betes)} ; ${CONDUITE[cranDe(t.fonction, "young")]} ; ${SOINS[cranDe(t.fonction, "upkeep")]}${du}.`;
}
export const texteDuTroupeauAVendre = (espece: EspeceDeTroupeau, n: number, cp: number): string => `À vendre ici : un troupeau de ${tetes(n, espece)}, ${formatCpFr(cp)}.`;

/** Les phrases que l'écran propose, et que le tour comprend (`paroleDeTroupeau`). */
export const phraseDAchatDeTroupeau = (sorte: Sorte, n: number): string => `J'achète un troupeau de ${tetes(n, sorte)}.`;
export function phraseDeTroupeau(geste: GesteDeTroupeau, betes: Troupeau, lot: number): string {
  const sorte = sorteDe(betes);
  const mon = `mon troupeau de ${NOMS[sorte].des}`;
  const dire: Readonly<Record<GesteDeTroupeau, string>> = {
    agrandir: `J'achète ${tetes(lot, sorte)} de plus pour mon troupeau`, vendre: `Je vends ${mon}`,
    mesure: `Je garde ce que la pâture nourrit dans ${mon}`, petits: `Je garde tous les petits de ${mon}`, ceder: `Je vends tous les petits de ${mon}`,
    berger: `Je paie un berger pour ${mon}`, soigner: `Je soigne mieux ${mon}`, negliger: `Je ne paie plus de berger pour ${mon}`,
  };
  return `${dire[geste]}.`;
}

export const TROUPEAU_FR = {
  achete: (n: number, sorte: Sorte, cp: number) => `Le personnage achète ${tetes(n, sorte)}, ${formatCpFr(cp)}. Un berger d'ici les garde.`,
  agrandit: (n: number, sorte: Sorte, cp: number) => `Le personnage ajoute ${tetes(n, sorte)} à son troupeau, ${formatCpFr(cp)}.`,
  tropCher: (n: number, sorte: Sorte, cp: number) => `Le personnage n'a pas ${formatCpFr(cp)}, le prix de ${tetes(n, sorte)} : rien n'est conclu.`,
  pasIci: (sorte: Sorte) => `Personne n'élève de ${NOMS[sorte].des} dans ce pays.`,
  penurie: "On ne vend plus de bêtes ici en ce moment.",
  trop: "Le personnage tient déjà tout ce qu'une personne peut tenir : rien n'est conclu.",
  vendu: (n: number, sorte: Sorte, cp: number, reste: number) => `Le personnage vend ${reste > 0 ? tetes(n, sorte) : `tout son troupeau de ${NOMS[sorte].des}`}, ${formatCpFr(cp)}.`,
  regle: (g: ReglageDeTroupeau) => `C'est entendu pour le troupeau : ${({ mesure: CONDUITE.usual, petits: CONDUITE.keep, ceder: CONDUITE.sell, berger: SOINS.usual, soigner: SOINS.good, negliger: "plus personne ne les garde, et l'on ne fait plus les foins" } as const)[g]}.`,
  dejaCela: "C'est déjà ce qui se fait.",
  aucun: "Le personnage n'a pas de troupeau de ce genre ici.",
  lequel: "Le personnage a plusieurs troupeaux ici : lequel ? Il faut dire les bêtes.",
} as const;
export const sorteDuTroupeau = sorteDe;
