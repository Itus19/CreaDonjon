import type { CauseDeVie, FaitDeVie } from "@/src/core/worldgen/filDeVie";
import type { EtatDeVie, FaitGarde } from "@/src/core/worldgen/filDeVieEtat";

/** V4-274 — les mots du fil de vie. Le nom porte la phrase : rien ne s'accorde. */

const PARCE_QUE: Readonly<Record<CauseDeVie, string>> = {
  you: "depuis ce que tu lui as fait",
  famine: "à cause de la disette",
  epidemic: "à cause de l'épidémie",
  war: "à cause de la guerre",
  band: "parce que la route n'est plus sûre",
  poverty: "faute d'argent",
  hunger: "à force d'avoir faim",
  street: "après des nuits dehors en plein hiver",
  age: "avec l'âge",
  trade: "au travail",
  heart: "",
  kin: "",
  illness: "après une maladie",
  luck: "",
};
const avec = (phrase: string, cause: CauseDeVie): string => `${phrase}${PARCE_QUE[cause] ? `, ${PARCE_QUE[cause]}` : ""}.`;

/** Comment on parle de cette personne : son nom, ou ce que l'on a vu d'elle. */
export const nomDeLaVie = (v: { nom: string; sansNom?: true }): string => (v.sansNom ? `une personne que tu connais (${v.nom})` : v.nom);

/** Ce qui est arrivé, en une phrase ; `null` : cela ne se dit pas à qui joue. */
export function direLeFaitDeVie(nom: string, f: Pick<FaitDeVie, "quoi" | "cause">, etat: Pick<EtatDeVie, "toit" | "absente">): string | null {
  const phrase = leFaitDeVie(nom, f, etat);
  return phrase === null ? null : phrase.charAt(0).toUpperCase() + phrase.slice(1);
}
function leFaitDeVie(nom: string, f: Pick<FaitDeVie, "quoi" | "cause">, etat: Pick<EtatDeVie, "toit" | "absente">): string | null {
  switch (f.quoi) {
    case "death":
      if (f.cause === "luck") return `La mort a emporté ${nom}.`;
      return f.cause === "age" ? `La vieillesse a emporté ${nom}.` : f.cause === "hunger" ? `La faim a emporté ${nom}.` : `La maladie a emporté ${nom}.`;
    case "departure":
      return etat.absente === "gang" ? `${nom} a pris la route avec une bande, à ce qu'on dit.` : avec(`${nom} a quitté la ville`, f.cause);
    case "ruin":
      return `${avec(`${nom} a perdu sa place`, f.cause)} ${etat.toit === "kin" ? "On dit que des proches l'hébergent." : etat.toit === "street" ? "On dit qu'il n'y a plus de toit pour ses nuits." : "Quelqu'un d'autre fait son travail."}`;
    case "return":
      return `${nom} est de retour en ville.`;
    case "steal":
      return etat.absente === "prison" ? `${nom} dort en prison pour un vol.` : null;
    case "sell_self":
      return `${nom} a vendu sa liberté pour payer ses dettes.`;
    case "injury":
      return f.cause === "you" ? `${nom} porte encore la marque de tes coups.` : avec(`${nom} se remet d'une blessure`, f.cause);
    case "illness":
      return avec(`${nom} a eu la maladie`, f.cause === "epidemic" ? "luck" : f.cause);
    case "bereavement":
      return avec(`${nom} porte le deuil d'un proche`, f.cause);
    case "wedding":
      return `${nom} a célébré ses noces.`;
    case "birth":
      return `Un enfant est né chez ${nom}.`;
    case "promotion":
      return `${nom} a pris du galon, et cela se voit à sa mise.`;
    case "ask_help":
      return avec(`${nom} vit de l'aide des autres`, f.cause);
    case "beg":
      return avec(`${nom} mendie`, f.cause);
    case "sell_goods":
      return avec(`${nom} a vendu une partie de ses biens`, f.cause);
    default:
      return null;
  }
}

const SAISONS_FR = ["printemps", "été", "automne", "hiver"] as const;
/** « hiver 1243 », pour une saison comptée année × 4 + saison. */
export const saisonDeVieFr = (saison: number): string => `${SAISONS_FR[((saison % 4) + 4) % 4]} ${Math.floor(saison / 4)}`;

/**
 * V4-361 — un fait déjà passé, tel que la page de la personne le garde : les
 * mots du MJ s'il en a écrit, sinon la phrase du moteur, sans rien dire de son
 * toit ni de sa peine d'aujourd'hui. `null` : cela se cache.
 */
export function raconterLeFaitDeVie(nom: string, f: Pick<FaitGarde, "quoi" | "cause" | "texte">, etat: Pick<EtatDeVie, "toit" | "absente">): string | null {
  if (f.texte) return f.texte;
  const quoi = f.quoi as FaitDeVie["quoi"];
  if (quoi === "steal") return etat.absente === "prison" ? direLeFaitDeVie(nom, { quoi, cause: "luck" }, etat) : `${nom.charAt(0).toUpperCase()}${nom.slice(1)} a dormi en prison pour un vol.`;
  return direLeFaitDeVie(nom, { quoi, cause: f.cause as CauseDeVie }, { toit: "rent", absente: etat.absente });
}

const DIT_AU_MJ: Partial<Record<FaitDeVie["quoi"], string>> = {
  borrow: "a dû emprunter, et le cache",
  take_bribe: "a accepté un pot-de-vin, et le cache",
  inform: "a dénoncé quelqu'un contre de l'argent, et le cache",
  steal: "a volé pour vivre, et le cache",
  seek_work: "a cherché du travail et en a trouvé",
};

/** Réservé au MJ : ce que cette personne a vécu depuis la dernière fois, ce qu'elle cache, et ce qu'elle doit au personnage. */
export function phraseDuFil(nom: string, faits: readonly (Pick<FaitDeVie, "quoi" | "cause"> & { texte?: string })[], etat: EtatDeVie, aidee: boolean): string {
  const dits = faits.map((f) => f.texte ?? direLeFaitDeVie(nom, f, etat) ?? (DIT_AU_MJ[f.quoi] ? `${nom} ${DIT_AU_MJ[f.quoi]}.` : null)).filter((x): x is string => x !== null);
  if (aidee) dits.push("L'aide du personnage a compté, et cette personne s'en souvient.");
  return dits.length === 0 ? "" : `Depuis leur dernière rencontre : ${dits.join(" ")} Cela se voit à sa mise et à son humeur ; ne le lui fais dire que si l'on en parle.`;
}
