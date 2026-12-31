import type { CauseDeDetournement, Consigne, Delegue, FonctionTenue } from "@/src/core/fonctions/fonction";
import type { Declin, GesteDeDelegation } from "@/src/core/fonctions/deleguer";
import type { RefusDEmploi } from "@/src/core/fonctions/employer";
import { NOM_DU_METIER } from "./commerceFr";
import { formatCpFr } from "./fr";

/** V4-297 (`specs/societes.md` §12.8) — confier, en mots. Rien ici ne laisse voir un détournement que le personnage n'a pas découvert (règle 5) : des frais honnêtes et des frais faux se disent pareil. */

const MIEN: Partial<Record<string, string>> = {
  house: "ma maison", home: "ma maison", land: "ma terre", shop: "mon échoppe", ship: "mon navire", herd: "mon troupeau", shares: "mes parts", inn: "mon auberge", store: "mon commerce", workshop: "mon atelier",
  people: "mes gens", band: "ma compagnie", guild: "ma guilde", temple: "mon temple", school: "mon école", counter: "mon comptoir", refuge: "mon refuge", judge: "ma charge", guard: "ma charge", collector: "ma charge", council: "ma charge",
  fief: "mon fief", state: "mon royaume", regency: "ma régence",
};
/** « ma forge », comme le personnage le dit. */
export function laMienne(t: Pick<FonctionTenue, "fonction" | "commerce">): string {
  if (!t.commerce) return MIEN[t.fonction.objet] ?? "ma charge";
  const nom = NOM_DU_METIER[t.commerce.metier];
  return `${/^[aeiouyé]/.test(nom) || t.commerce.metier === "weaving" ? "mon" : "ma"} ${nom}`;
}
const maj = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const TALENT: Readonly<Record<Delegue["talent"], string>> = { low: "débute à cette tâche", fair: "sait s'y prendre", high: "y excelle" };
const CONSIGNE: Readonly<Record<Consigne, string>> = { hold: "tenir", grow: "étendre", save: "épargner" };
const CAUSE: Readonly<Record<CauseDeDetournement, string>> = { need: "la gêne", greed: "l'appât du gain, et personne pour regarder", low_pay: "des mois à épargner sur tout, sans rien y gagner" };
const REFUS: Readonly<Record<RefusDEmploi, (q: string) => string>> = {
  place: (q) => `${q} n'a pas la place de s'en occuper.`, deja: (q) => `${q} s'en occupe déjà, avec cette consigne.`, enfant: (q) => `${q} est trop jeune pour qu'on lui confie cela.`,
  pas_libre: (q) => `${q} n'est pas libre de s'engager : quelqu'un d'autre décide de son travail.`, hostile: (q) => `${q} refuse de rendre service au personnage.`, en_place: (q) => `${q} a déjà une bonne place et ne la quitterait que par amitié.`,
};
const DECLIN: Readonly<Record<Declin, (nom: string) => string>> = {
  closed: (n) => `${n} a fermé : personne ne s'en occupait.`, elected: (n) => `${n} : personne ne menait plus, et l'on a choisi quelqu'un d'autre.`,
  vacant: (n) => `${n} : la charge est restée vide trop longtemps, elle a été déclarée vacante.`, crisis: (n) => `${n} : sans personne pour régner, on se dispute déjà le pouvoir.`,
};
const PARTIE = { death: "n'est plus de ce monde", gone: "a quitté la ville", prison: "est en prison" } as const;

export const DELEGATION_FR = {
  refus: (r: RefusDEmploi, qui: string) => REFUS[r](qui),
  absente: "La personne à qui le personnage veut la confier n'est pas là.",
  rienATenir: "Le personnage ne tient rien de tel ici.",
  personne: (t: FonctionTenue) => `${t.fonction.nom} : le personnage ne l'a confiée à personne.`,
  confie: (t: FonctionTenue, d: Delegue) => `Le personnage confie à ${d.nom} : ${t.fonction.nom}. ${d.nom} ${TALENT[d.talent]}, et garde un dixième de ce qui rentre. Consigne : ${CONSIGNE[d.consigne]}.`,
  reprend: (t: FonctionTenue, d: Delegue) => `${t.fonction.nom} : le personnage s'en occupe de nouveau, ${d.nom} rend les clés.`,
  livresJustes: "Le personnage ne trouve rien à redire dans les livres.",
  dejaVus: "Le personnage a déjà regardé ces livres cette saison.",
  regardTropCher: (cp: number) => `Faire examiner les livres coûte ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  regardJuste: (cp: number) => `Pour ${formatCpFr(cp)}, quelqu'un du métier examine les livres : tout est juste.`,
  trouve: (d: Delegue) => `Les livres mentent : en ${d.pris!.saisons === 1 ? "une saison" : `${d.pris!.saisons} saisons`}, ${d.nom} a pris ${formatCpFr(d.pris!.cp)}. La cause : ${CAUSE[d.pris!.cause]}.`,
  sansPreuve: "Le personnage n'a rien trouvé dans les livres : il n'a rien à réclamer.",
  rend: (d: Delegue, cp: number) => `Mis devant les livres, ${d.nom} rend ${formatCpFr(cp)} : le reste est dépensé. ${d.nom} ne s'occupe plus de rien pour le personnage.`,
  usurpe: (t: FonctionTenue, qui: string) => `${t.fonction.nom} n'est plus au personnage : ${qui}, à qui il l'avait confiée, dit que c'est à soi, et la rue s'y est faite. Reste la justice.`,
  partie: (d: Delegue, quoi: keyof typeof PARTIE) => `${d.nom} ${PARTIE[quoi]} : personne ne s'occupe plus de ce que le personnage lui avait confié.`,
  decline: (d: Declin, nom: string) => DECLIN[d](nom),
  rienPerdu: "Personne n'a pris cela au personnage.",
  sansJuge: "La ville est trop troublée : aucun juge ne l'entendra.",
  procesTropCher: (cp: number) => `Porter l'affaire devant la justice coûte ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  rendueParLaJustice: (t: FonctionTenue, qui: string, cp: number) => `La justice entend le personnage, pour ${formatCpFr(cp)} de frais : ${t.fonction.nom} lui revient, et ${qui} doit partir.`,
} as const;

/** Les comptes rendus : ce qu'elle garde à découvert, et le reste, honnête ou non, sous le même nom. */
export function phraseDesComptesRendus(d: Delegue, p: { partCp: number; ajustementCp: number }): string {
  const frais = -p.ajustementCp - p.partCp;
  const suite = frais > 0 ? `, et compte ${formatCpFr(frais)} de frais` : frais < 0 ? `, et rapporte ${formatCpFr(-frais)} de plus` : "";
  return `${d.nom} rend ses comptes : garde ${p.partCp > 0 ? formatCpFr(p.partCp) : "peu de chose"} pour sa peine${suite}.`;
}

export type CleDeDelegation = GesteDeDelegation | "etendre" | "epargner" | "tenir";
export interface LigneDeDelegation {
  /** V4-299 : la fonction dont parle la ligne, si c'en est une ; elle va alors dans « Mes charges ». */
  id?: string;
  ville?: string;
  texte: string;
  gestes: { cle: CleDeDelegation; phrase: string }[];
}
export const texteConfie = (t: FonctionTenue): string => {
  const d = t.delegue!;
  return `${maj(t.fonction.nom)}, confiée à ${d.nom}, qui ${TALENT[d.talent]}. Consigne : ${CONSIGNE[d.consigne]}.${d.su && d.pris ? ` Il manque ${formatCpFr(d.pris.cp)} dans ses livres.` : ""}`;
};
export const texteSeul = (t: FonctionTenue): string => `${maj(t.fonction.nom)} : personne ne s'en occupe quand tu pars.`;
export const texteUsurpe = (t: FonctionTenue): string => `${maj(t.fonction.nom)} : ${t.usurpee!.nom} se l'est appropriée.`;
export function phraseDeDelegation(cle: CleDeDelegation, t: FonctionTenue): string {
  const m = laMienne(t);
  const qui = t.delegue?.nom ?? "quelqu'un";
  switch (cle) {
    case "confier": return `Je confie ${m} à quelqu'un.`;
    case "tenir": return `Je confie ${m} à ${qui}, avec la consigne de tenir.`;
    case "etendre": return `Je confie ${m} à ${qui}, avec la consigne d'étendre.`;
    case "epargner": return `Je confie ${m} à ${qui}, avec la consigne d'épargner.`;
    case "retirer": return `Je reprends en main ${m}.`;
    case "verifier": return `Je vérifie les livres de ${m}.`;
    case "expertiser": return `Je paie quelqu'un pour vérifier les livres de ${m}.`;
    case "reclamer": return `Je réclame à ${qui} ce qui manque dans les livres de ${m}.`;
    case "plaider": return `Je réclame ${m} devant la justice.`;
  }
}
