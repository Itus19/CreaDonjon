import type { Faiblesse, Fleau, Matiere, PlanDeCorps, SoucheUnique } from "@/src/core/rules/creatureUnique";

/**
 * V5-45 (`specs/creatures-uniques.md` §6 à §8) — les mots d'une créature unique :
 * son nom, ce qu'on en voit, ses traces, et ce qu'on raconte de sa faiblesse.
 * Ses nombres n'en dépendent pas.
 */
const CORPS: Readonly<Record<PlanDeCorps, { nom: string; le: string; vue: string; membres: string }>> = {
  fauve: { nom: "fauve", le: "le fauve", vue: "d'un grand fauve", membres: "Quatre pattes lourdes la portent sans un bruit." },
  serpent: { nom: "serpent", le: "le serpent", vue: "d'un serpent très grand", membres: "Son corps sans membres laisse un sillon derrière lui." },
  rapace: { nom: "rapace", le: "le rapace", vue: "d'un grand rapace", membres: "Deux ailes couvrent tout ce qu'elle survole ; ses serres pendent, ouvertes." },
  colosse: { nom: "colosse", le: "le colosse", vue: "d'un colosse très grand", membres: "Deux bras trop longs touchent presque le sol." },
  araignee: { nom: "araignée", le: "l'araignée", vue: "d'une grande araignée", membres: "Huit pattes la tiennent aux murs comme au sol." },
  amas: { nom: "amas", le: "l'amas", vue: "d'un grand amas sans forme", membres: "Des bras en sortent, tâtonnent, et s'y fondent de nouveau." },
};
const DE_MATIERE: Readonly<Record<Matiere, { de: string; vue: string }>> = {
  cendre: { de: "de cendre", vue: "fait de cendre" }, givre: { de: "de givre", vue: "fait de givre" }, pierre: { de: "de pierre", vue: "fait de pierre" },
  os: { de: "d'os", vue: "fait d'os" }, fange: { de: "de fange", vue: "fait de fange" }, ronce: { de: "de ronce", vue: "fait de ronces" },
};

type Cle = Fleau | Extract<Faiblesse, "lente" | "esprit">;
const cleDe = (s: Pick<SoucheUnique, "faiblesse" | "fleau">): Cle => s.fleau ?? (s.faiblesse === "lente" ? "lente" : "esprit");

const SIGNES: Readonly<Record<Cle, { signe: string; trace: string; dit: string }>> = {
  fire: { signe: "Elle se tient loin des braises.", trace: "De vieux feux entourent l'entrée ; aucun n'a été franchi.", dit: "elle craint le feu" },
  cold: { signe: "Elle ne sort pas quand il gèle.", trace: "Ses traces s'arrêtent là où le froid prend.", dit: "elle craint le froid" },
  acid: { signe: "Sa peau est creusée de sillons nets, comme rongée.", trace: "Là où le sol suinte, elle a fait un détour.", dit: "elle craint l'acide" },
  thunder: { signe: "Elle se fige au moindre fracas.", trace: "Une cloche fendue pend encore à l'entrée.", dit: "elle craint le tonnerre" },
  radiant: { signe: "Elle se détourne de ce qui est consacré.", trace: "Les signes sacrés ont été retournés contre le mur.", dit: "elle craint la lumière des dieux" },
  bludgeoning: { signe: "Elle porte des fêlures là où on l'a déjà frappée.", trace: "Une masse brisée gît par terre, et des éclats tout autour.", dit: "elle craint les masses et les marteaux" },
  slashing: { signe: "Ses tiges tranchées net n'ont pas repoussé.", trace: "Une faux rouillée est plantée dans une souche morte.", dit: "elle craint les lames" },
  lente: { signe: "Elle met longtemps à se retourner.", trace: "Ses proies ont été prises dans les passages étroits, jamais à découvert.", dit: "elle ne sait pas esquiver" },
  esprit: { signe: "Elle suit le dernier bruit, quel qu'il soit.", trace: "Un leurre de chiffons a été mis en pièces, plusieurs fois.", dit: "un rien la trompe" },
};

/** « serpent de cendre ». */
export const nomDeLUnique = (s: Pick<SoucheUnique, "plan" | "matiere">): string => `${CORPS[s.plan].nom} ${DE_MATIERE[s.matiere].de}`;
/** « Vharn, le serpent de cendre » : le titre de sa page. */
export const titreDeLUnique = (propre: string, s: Pick<SoucheUnique, "plan" | "matiere">): string => `${propre}, ${CORPS[s.plan].le} ${DE_MATIERE[s.matiere].de}`;

/** Ce qu'on en voit, en trois phrases : le corps, ses membres, le signe de sa faiblesse. */
export function vueDeLUnique(s: Pick<SoucheUnique, "plan" | "matiere" | "faiblesse" | "fleau">): string {
  const c = CORPS[s.plan];
  return `La créature a le corps ${c.vue}, ${DE_MATIERE[s.matiere].vue}. ${c.membres} ${SIGNES[cleDe(s)].signe}${s.faiblesse === "regen" ? " Ses plaies se referment à vue d'œil." : ""}`;
}
/** Ce que son lieu laisse voir d'elle avant elle : toujours vrai. */
export const traceDeLUnique = (s: Pick<SoucheUnique, "faiblesse" | "fleau">): string => SIGNES[cleDe(s)].trace;
/** Sa faiblesse telle qu'on la raconte : la vraie, ou celle qu'on lui prête. */
export const faiblesseDite = (s: Pick<SoucheUnique, "faiblesse" | "fleau">, prete: Fleau | null): string => SIGNES[prete ?? cleDe(s)].dit;
/** Sa faiblesse, pour le MJ. */
export const faiblesseVraie = (s: Pick<SoucheUnique, "faiblesse" | "fleau">): string =>
  s.faiblesse === "regen" ? `Elle se régénère, sauf après ces dégâts : ${SIGNES[cleDe(s)].dit}.` : `Sa vraie faiblesse : ${SIGNES[cleDe(s)].dit}.`;
