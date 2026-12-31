import { formatCpFr } from "./fr";
import type { EcartDesServices, RaisonDesServices } from "@/src/core/economie/carteDesServices";
import type { GenreDeToit, Landlord, Logis } from "@/src/core/economie/logement";
import { duAuLogis, type LogisAPrendre, type SuiteDeLogis, type ToitAPrendre } from "@/src/core/economie/seLoger";
import type { WardKind } from "@/src/core/worldgen/ville/quartiers";

/** V4-351 — les prix d'une ville et le logis du personnage, en mots : des faits que le moteur a décidés. */

const QUARTIER: Readonly<Record<WardKind, string>> = {
  slum: "les bas quartiers", gate: "le quartier des portes", craftsmen: "le quartier des artisans", market: "le quartier du marché", merchant: "le quartier des marchands", patriciate: "les beaux quartiers",
  castle: "le château", temple: "le quartier du temple", administration: "le quartier des offices", military: "le quartier des casernes", park: "les jardins", farm: "les fermes", countryside: "les alentours", village: "le village",
};
export const quartierFr = (q: WardKind): string => QUARTIER[q];
/** Le même, en tête de ligne d'un tableau étroit. */
const EN_TETE: Partial<Record<WardKind, string>> = { slum: "Bas quartiers", gate: "Portes", craftsmen: "Artisans", market: "Marché", merchant: "Marchands", patriciate: "Beaux quartiers", village: "Village" };
/** Comme dans la phrase qu'on propose : « quartier des artisans ». */
const quartierDit = (q: WardKind): string => QUARTIER[q].replace(/^(?:le|les) /, "");
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const RAISON: Readonly<Record<EcartDesServices["sens"], Partial<Record<RaisonDesServices, string>>>> = {
  cher: {
    foire: "Tout est cher ici depuis la foire : les lits manquent",
    pelerinage: "Tout est cher ici : le pèlerinage a rempli les auberges",
    monde: "Tout est cher ici : il est venu du monde, et les lits manquent",
    riche: "Se loger et manger coûtent cher ici : la ville est riche",
    beau_quartier: "Se loger et manger coûtent cher dans ce quartier",
    ordinaire: "Se loger et manger coûtent cher ici",
  },
  bon_marche: {
    pauvre: "On loge et on mange pour peu ici : la ville n'a plus d'argent",
    bas_quartier: "On loge et on mange pour peu dans ce quartier",
    ordinaire: "On loge et on mange pour peu ici",
  },
};
export const phraseDesServicesFr = (e: EcartDesServices): string => `${RAISON[e.sens][e.raison] ?? RAISON[e.sens].ordinaire}.`;

const PRENDRE: Readonly<Record<ToitAPrendre, { nom: string; phrase: string }>> = {
  rent: { nom: "un logis", phrase: "Je m'installe dans un logis au mois" },
  lodger: { nom: "une chambre chez l'habitant", phrase: "Je m'installe chez l'habitant" },
  own: { nom: "une maison", phrase: "Je m'installe dans une maison à moi" },
};
const dans = (q: WardKind): string => `dans ${QUARTIER[q]}`;

export function phraseDuLogis(s: SuiteDeLogis): string {
  switch (s.sorte) {
    case "installe":
      return s.logis.toit === "own"
        ? `Le personnage a sa maison ${dans(s.logis.quartier)}${s.payeCp > 0 ? `, payée ${formatCpFr(s.payeCp)}` : " : il y revient"}.`
        : s.logis.toit === "rent"
          ? `Le personnage loue un logis ${dans(s.logis.quartier)}, ${formatCpFr(s.logis.prixCp)} par mois, au terme échu.`
          : `Le personnage prend une chambre chez l'habitant ${dans(s.logis.quartier)} et paie le premier mois d'avance, ${formatCpFr(s.payeCp)}.`;
    case "trop_cher":
      return `Le personnage n'a pas ${formatCpFr(s.logis.prixCp)}, le prix demandé pour ${PRENDRE[s.logis.toit].nom} ${dans(s.logis.quartier)} : rien n'est conclu.`;
    case "pas_ici":
      return s.toit === "own" ? "Aucune maison ne se vend là." : s.toit === "rent" ? "Aucun logis ne s'y loue au mois." : "Personne n'y prend de pensionnaire.";
    case "arriere":
      return `On sait que le personnage doit encore ${formatCpFr(s.duCp)} de loyer : personne ne lui ouvre avant qu'il ait réglé.`;
    case "deja":
      return "Le personnage loge déjà là.";
    case "quitte":
      return s.duCp > 0 ? `Le personnage rend son logis, et doit encore ${formatCpFr(s.duCp)}.` : "Le personnage quitte son logis. Rien n'est dû.";
    case "regle":
      return s.resteCp === 0 ? `Le personnage règle ${formatCpFr(s.payeCp)} de loyer : il ne doit plus rien.` : s.payeCp === 0 ? `Le personnage n'a pas de quoi régler ce qu'il doit : ${formatCpFr(s.resteCp)}.` : `Le personnage règle ${formatCpFr(s.payeCp)} de loyer. Il doit encore ${formatCpFr(s.resteCp)}.`;
    case "rien_a_regler":
      return "Le personnage ne doit aucun loyer.";
  }
}

// ——— L'écran « Te loger » —————————————————————————————————————————————————————

export interface CaseDeLogis {
  toit: ToitAPrendre;
  prix: string;
  phrase: string;
}
/** Ce que l'écran montre : où l'on loge, ce qu'on doit, puis ce qui se prend ici, un quartier par ligne. */
export interface VueDuLogis {
  /** Où il loge ; `null` : nulle part en particulier. */
  actuel: string | null;
  du: { texte: string; phrase: string } | null;
  quitter: string | null;
  /** À qui sont les murs de cette ville, et pourquoi les prix s'écartent. */
  ville: string[];
  quartiers: { nom: string; cases: CaseDeLogis[] }[];
}

const A_QUI: Readonly<Record<Landlord, string>> = {
  kin: "Ici, on loge chez les siens : une personne d'ailleurs n'y trouve qu'une chambre.",
  commons: "Ici, la commune attribue les maisons : une personne d'ailleurs n'y trouve qu'une chambre.",
  crown: "Ici, on loge où le pouvoir vous met : une personne d'ailleurs n'y trouve qu'une chambre.",
  temple: "Ici, les murs sont au temple : il loue, il ne vend pas.",
  houses: "Ici, quelques maisons possèdent les murs : elles louent, et parfois vendent.",
  self: "Ici, chacun a sa maison : il s'en loue peu, il s'en vend.",
};
const OU_L_ON_EST: Readonly<Partial<Record<GenreDeToit, string>>> = { own: "Ta maison", rent: "Ton logis", lodger: "Ta chambre chez l'habitant", hall: "Un lit à la maison de secours" };

export function vueDuLogis(p: { logis: Logis | undefined; cityId: string; jour: number; landlord: Landlord; offres: readonly LogisAPrendre[]; ecart: EcartDesServices | null }): VueDuLogis {
  const { logis } = p;
  const du = duAuLogis(logis);
  const loge = logis && OU_L_ON_EST[logis.toit] ? logis : null;
  const reste = loge ? Math.max(0, loge.prochaine - p.jour) : 0;
  const quartiers = [...new Set(p.offres.map((o) => o.quartier))];
  return {
    actuel: loge
      ? `${OU_L_ON_EST[loge.toit]}, ${dans(loge.quartier)}${loge.cityId === p.cityId ? "" : ", dans une autre ville"}${loge.parMoisCp > 0 ? `. ${formatCpFr(loge.parMoisCp)} par mois, prochain terme ${reste <= 1 ? "demain" : `dans ${reste} jours`}` : ""}.`
      : null,
    du: du > 0 ? { texte: `Tu dois ${formatCpFr(du)} de loyer.${logis!.impayes > 0 ? " Au prochain terme impayé, ce sera la porte." : ""}`, phrase: "Je règle le loyer que je dois." } : null,
    quitter: loge && loge.cityId === p.cityId ? (loge.toit === "lodger" ? "Je quitte ma chambre chez l'habitant." : "Je quitte mon logis.") : null,
    ville: [A_QUI[p.landlord], ...(p.ecart ? [phraseDesServicesFr(p.ecart)] : [])],
    quartiers: quartiers.map((q) => ({
      nom: EN_TETE[q] ?? majuscule(QUARTIER[q]),
      cases: p.offres.filter((o) => o.quartier === q).map((o) => ({ toit: o.toit, prix: formatCpFr(o.prixCp), phrase: `${PRENDRE[o.toit].phrase}, ${quartierDit(q)}.` })),
    })),
  };
}
