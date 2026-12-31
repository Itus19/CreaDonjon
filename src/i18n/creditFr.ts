import { pretDeLArdoise, type OffreDePret, type Refus, type SuiteDuCredit } from "@/src/core/rules/credit";
import type { Credit, Pret } from "@/src/core/rules/creditEtat";
import type { SceneTabLine } from "@/src/core/rules/scene";
import type { Creancier, EtapeDuDefaut, Surete, Usure } from "@/src/core/worldgen/credit";
import { pluriel } from "./devoirsFr";
import { formatCpFr } from "./fr";

/**
 * V4-335 (`specs/societes.md` §5.8) — le crédit, dit : au récit (« le
 * personnage ») et sur la carte « Ce que tu dois » (« tu »). Les montants
 * viennent des règles, et le prix se dit avant que l'on accepte.
 */

const QUI_PRETE: Readonly<Record<Creancier, string>> = { person: "un marchand", guild: "la guilde du personnage", temple: "le temple", state: "le pouvoir" };
const nomDuPreteur = (o: Pick<OffreDePret, "creancier" | "proche" | "cache">): string => (o.proche ? "les siens" : o.cache ? "quelqu'un qui se cache pour le faire" : QUI_PRETE[o.creancier]);
const SURETE_FR: Readonly<Record<Surete, string>> = { pledge: "un gage laissé", surety: "quelqu'un qui répond de la dette", word: "la parole seule" };
const ou = (mots: readonly string[]) => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} ou ${mots[mots.length - 1]}`);
const taux = (t: number) => (t === 0 ? "sans intérêt" : `à ${t} % par an`);

export function phraseDeLUsure(u: Usure): string {
  switch (u.statut) {
    case "open":
      return "Ici, prêter à intérêt est un métier comme un autre.";
    case "tolerated":
      return "Ici, on prête à intérêt, et l'on évite d'en parler.";
    case "reserved":
      return u.groupe?.genre === "faith" ? `Ici, prêter à intérêt est mal jugé : on le laisse aux fidèles de ${u.groupe.nom}, et on leur en veut.` : `Ici, prêter à intérêt est mal jugé : on le laisse à un peuple d'ici, « ${u.groupe?.cle ?? ""} », et on lui en veut.`;
    case "forbidden":
      return "Ici, prêter à intérêt est puni : personne n'en propose au grand jour.";
  }
}

/** Qui prête, à quel prix et contre quoi ; le prêt caché n'est dit qu'à qui le cherche. */
export function phraseDesOffres(u: Usure, offres: readonly OffreDePret[], p: { cache: boolean; marque: boolean }): string {
  const vues = offres.filter((o) => p.cache || !o.cache);
  const dites = vues.map((o) => `${nomDuPreteur(o)} prête${o.proche ? "nt" : ""} ${taux(o.tauxAn)}, jusqu'à ${formatCpFr(o.plafondCp)}, contre ${ou(o.suretes.map((s) => SURETE_FR[s]))}`);
  const marque = p.marque ? " On sait ici que le personnage ne rend pas ce qu'il doit : personne d'autre que les siens ne lui prête." : "";
  if (dites.length === 0) return `${phraseDeLUsure(u)}${marque || " Personne ne prête au personnage."}`;
  const texte = dites.join(" ; ");
  return `${phraseDeLUsure(u)} ${texte.charAt(0).toUpperCase()}${texte.slice(1)}. Sur un gage, on prête la moitié de ce qu'il vaut.${marque}`;
}

const REFUS: Readonly<Record<Refus, string>> = {
  personne: "Personne ici ne fait ce prêt au personnage.",
  surete: "On ne prête pas au personnage sur sa seule parole : il faut un gage, ou quelqu'un d'ici qui réponde de lui.",
  trop: "La somme est trop haute pour ce que le personnage apporte en garantie.",
  plein: "Le personnage a déjà trop de prêts en cours pour qu'on lui en fasse un autre.",
};

export const CREDIT_FR = {
  refus: (r: Refus) => REFUS[r],
  emprunte: (p: Pret, jour: number) =>
    `${nomDuPreteur(p).charAt(0).toUpperCase()}${nomDuPreteur(p).slice(1)} prête${p.proche ? "nt" : ""} ${formatCpFr(p.principalCp)} au personnage${p.gage ? `, contre son gage : ${p.gage.nom}` : p.caution ? `, et ${p.caution.nom} répond pour lui` : ""}. Il devra rendre ${formatCpFr(p.resteCp)} dans ${pluriel(p.terme - jour, "jour")}.`,
  prete: (p: Pret, jour: number) => `Le personnage prête ${formatCpFr(p.principalCp)} à ${p.avec?.nom ?? "quelqu'un"}, qui doit lui rendre ${formatCpFr(p.resteCp)} dans ${pluriel(p.terme - jour, "jour")}.`,
  combien: "Il faut dire quelle somme, et à qui.",
  pasDeQuoiPreter: "Le personnage n'a pas cette somme.",
  pasBesoin: (nom: string) => `${nom} n'a pas besoin d'emprunter, et décline.`,
  defendu: "Ici, le personnage ne peut pas prêter à intérêt au grand jour. Sans intérêt, on accepterait.",
  deja: (nom: string) => `${nom} doit déjà quelque chose au personnage.`,
  cautionRefuse: (nom: string) => `${nom} ne connaît pas assez le personnage pour répondre de lui.`,
  rembourse: (p: Pret, cp: number, fini: boolean) => (fini ? `Le personnage rend ${formatCpFr(cp)} : il ne doit plus rien sur ce prêt${p.gage ? `, et reprend son gage, ${p.gage.nom}` : ""}.` : `Le personnage rend ${formatCpFr(cp)} : il doit encore ${formatCpFr(p.resteCp - cp)}.`),
  betes: (prises: readonly { nom: string; cp: number }[]) => `La bourse du personnage ne suffit pas à payer sa dette : on lui prend et on vend, pour ${formatCpFr(prises.reduce((s, b) => s + b.cp, 0))} : ${prises.map((b) => b.nom).join(", ")}.`,
  rienARendre: "Le personnage ne doit rien à personne d'ici.",
  bourseVide: "Le personnage n'a rien à rendre pour l'instant.",
} as const;

const DEFAUT_DU: Readonly<Record<EtapeDuDefaut["quoi"], (p: Pret, cp: number) => string>> = {
  pledge_lost: (p) => `Le terme du prêt est passé : le gage du personnage${p.gage ? `, ${p.gage.nom},` : ""} est perdu, et la dette avec.`,
  surety_pays: (p, cp) => `Le terme du prêt est passé : ${p.caution?.nom ?? "la caution"} a payé ${formatCpFr(cp)} à la place du personnage, et ne l'oubliera pas. C'est une dette d'honneur.`,
  seized: (_p, cp) => `Le terme du prêt est passé : on saisit ${formatCpFr(cp)} dans la bourse du personnage.`,
  bonded: (_p, cp) => `Il manque ${formatCpFr(cp)} : la loi d'ici donne le personnage à son créancier, qu'il doit servir jusqu'à ce que ses journées aient payé la dette.`,
  flight: (_p, cp) => `Le personnage doit encore ${formatCpFr(cp)} et n'a pas payé à temps : on le cherche pour cela, et plus personne ne lui prêtera dans cette ville.`,
};
const PAS_RENDU: Readonly<Partial<Record<EtapeDuDefaut["quoi"], string>>> = {
  bonded: "travaillera une saison de plus pour rendre le reste, comme la loi d'ici l'admet",
  flight: "ne rend pas le reste, et évite désormais le personnage",
};

export function phraseDeLaSuiteDuCredit(s: SuiteDuCredit): string {
  switch (s.quoi) {
    case "preavis":
      return `Le personnage doit rendre ${formatCpFr(s.pret.resteCp)} dans ${pluriel(s.jours, "jour")}${s.pret.gage ? `, ou il perd son gage, ${s.pret.gage.nom}` : s.pret.caution ? `, ou c'est ${s.pret.caution.nom} qui paiera` : ""}.`;
    case "defaut":
      return DEFAUT_DU[s.etape.quoi](s.pret, "cp" in s.etape ? s.etape.cp : 0);
    case "rendu":
      return `${s.pret.avec?.nom ?? "Quelqu'un"} rend ${formatCpFr(s.cp)} au personnage${s.cp < s.pret.resteCp ? ", et n'a pas plus" : ""}.`;
    case "pas_rendu":
      return `${s.pret.avec?.nom ?? "Quelqu'un"} ${PAS_RENDU[s.etape.quoi] ?? "ne rend pas ce prêt"}.`;
    case "libere":
      return "Les journées du personnage ont payé sa dette : il ne sert plus personne.";
    case "evade":
      return "Le personnage a quitté la ville où il servait pour sa dette : on le tient pour en fuite.";
  }
}

export type CleDeGesteDuCredit = "rendre" | "demander";
export interface LigneDeCredit {
  ville?: string;
  texte: string;
  gestes: { cle: CleDeGesteDuCredit; phrase: string }[];
}

/** « Ce que tu dois » : ses prêts, ses ardoises, ce qu'on lui doit ; puis ce que cette ville pense du prêt. */
export function lignesDuCredit(c: Credit | null, p: { jour: number; ardoises: readonly SceneTabLine[]; ici: { cityId: string; usure: Usure } | null; villeDe: (id: string) => string }): LigneDeCredit[] {
  const lignes: LigneDeCredit[] = [];
  for (const x of c?.prets ?? []) {
    const reste = x.terme - p.jour;
    const quand = x.enFuite ? "le terme est passé, et l'on te cherche" : reste > 0 ? `dans ${pluriel(reste, "jour")}` : "maintenant";
    const a = x.avec?.nom ?? (x.proche ? "aux tiens" : null);
    const texte = x.du
      ? `Tu dois ${formatCpFr(x.resteCp)} ${x.avec ? `à ${x.avec.nom}` : (a ?? { person: x.cache ? "à qui te l'a prêté en cachette" : "à un marchand", guild: "à ta guilde", temple: "au temple", state: "au pouvoir" }[x.creancier])}, à rendre ${quand}.${x.gage ? ` Ton gage : ${x.gage.nom}.` : x.caution ? ` ${x.caution.nom} répond de toi.` : ""}`
      : `${a ?? "On"} te doit ${formatCpFr(x.resteCp)}, à rendre ${reste > 0 ? quand : "à ton prochain passage"}.`;
    lignes.push({ ville: p.villeDe(x.cityId), texte, gestes: x.du && p.ici?.cityId === x.cityId ? [{ cle: "rendre", phrase: `Je rembourse ce que je dois${x.avec ? ` à ${x.avec.nom}` : ""}.` }] : [] });
  }
  if (c?.servitude) lignes.push({ ville: p.villeDe(c.servitude.cityId), texte: `Tu sers ton créancier : encore ${pluriel(c.servitude.jours, "journée")}.`, gestes: [] });
  // L'ardoise se règle là où elle est, comme avant (V3.2-11).
  const parLieu = new Map<string, { cp: number; nom: string | null }>();
  for (const l of p.ardoises) {
    const x = pretDeLArdoise(l);
    const cle = `${l.locationId}|${x.nom ?? ""}`;
    parLieu.set(cle, { cp: (parLieu.get(cle)?.cp ?? 0) + x.resteCp, nom: x.nom });
  }
  for (const [cle, x] of parLieu) lignes.push({ ville: p.villeDe(cle.split("|")[0]!), texte: `Une ardoise de ${formatCpFr(x.cp)}${x.nom ? `, due à ${x.nom}` : ""}, sur parole.`, gestes: [] });
  if (p.ici) lignes.push({ ville: p.villeDe(p.ici.cityId), texte: phraseDeLUsure(p.ici.usure), gestes: [{ cle: "demander", phrase: "Qui prête de l'argent, ici ?" }] });
  return lignes;
}
