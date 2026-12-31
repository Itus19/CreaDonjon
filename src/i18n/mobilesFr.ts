import type { Decision, Mobile, Raison, Version } from "@/src/core/worldgen/mobiles";
import type { Ambition } from "@/src/core/worldgen/sieges";

/** V4-362 — les mots des mobiles et du caractère d'une personne qui pèse. Tournures épicènes. */

/** Chaque raison : telle qu'elle est, telle que le pouvoir la proclame, telle que l'autre camp la rapporte, telle qu'on la raconte. */
const RAISON_FR: Record<Raison, Record<Version, string>> = {
  arms: { true: "par goût des armes", power: "parce que la force était la seule langue entendue en face", rival: "pour le plaisir de voir brûler", tale: "parce que rien ne lui résistait" },
  quiet: { true: "pour en finir avec une querelle qui n'en finissait pas", power: "pour que la paix revienne", rival: "par peur de ce qui venait", tale: "pour faire taire les épées" },
  order: { true: "pour remettre de l'ordre", power: "pour rendre à la loi ce qui lui est dû", rival: "pour que tout le monde plie", tale: "pour que chaque chose reste à sa place" },
  liberty: { true: "pour ne plus devoir obéir", power: "pour la liberté des siens", rival: "par refus de toute règle", tale: "pour briser des chaînes" },
  gain: { true: "pour l'argent et les terres", power: "pour la prospérité du pays", rival: "pour s'emplir les poches", tale: "pour un trésor dont on parle encore" },
  honour: { true: "pour l'honneur de son nom", power: "pour tenir une parole donnée", rival: "par orgueil", tale: "pour une parole donnée, à n'importe quel prix" },
  self: { true: "pour ne le devoir à personne", power: "parce que personne d'autre n'osait", rival: "pour sa seule gloire", tale: "sans l'aide de personne" },
  kin: { true: "pour mettre les siens à l'abri", power: "pour protéger son peuple", rival: "pour placer sa famille", tale: "pour sauver les siens" },
  hold: { true: "pour garder ce qui était acquis", power: "pour défendre ce qui nous revient", rival: "par peur de tout perdre", tale: "pour garder la terre des aïeux" },
  grow: { true: "pour agrandir son domaine", power: "pour réunir ce qui n'aurait jamais dû être séparé", rival: "par appétit de terres", tale: "parce que l'horizon ne lui suffisait pas" },
  avenge: { true: "pour venger une défaite", power: "pour réparer un tort que personne n'a oublié", rival: "par rancune", tale: "pour venger ses morts" },
  faith: { true: "pour porter sa foi plus loin", power: "parce que le ciel le voulait", rival: "sous prétexte de foi", tale: "parce qu'un songe le lui avait commandé" },
};

/** La raison telle que seul le MJ la lit. */
export const raisonVraie = (r: Raison): string => RAISON_FR[r].true;

/** La décision, quand la frise n'a pas gardé le fait. */
export const DECISION_FR: Record<Decision, string> = { war: "une guerre gagnée", conquest: "une ville prise", founding: "une fondation", secession: "une sécession", preaching: "un prêche", banding: "une bande prend la route" };

export const TITRE_DU_CARACTERE = "Son caractère, ses raisons";

const SELON: Record<Version, string> = { true: "En vérité", power: "Le pouvoir l'a proclamé", rival: "En face, on disait", tale: "On raconte" };

export interface LigneDeMobile {
  version: Version;
  texte: string;
}

/** Les quatre versions d'un mobile ; `dieu` : celui que la légende y met, quand la foi d'ici en a un. */
export function lignesDuMobile(m: Mobile, p: { annee: number; dieu: string | null }): LigneDeMobile[] {
  return (["true", "power", "rival", "tale"] as const).map((version) => {
    const raison = RAISON_FR[m.raisons[version]][version];
    if (version !== "tale") return { version, texte: `${SELON[version]} : ${raison}.` };
    if (m.legende === null) return { version, texte: `${SELON[version]} : ${raison}. On s'en souvient encore bien.` };
    return { version, texte: `${SELON[version]} que c'était en ${p.annee + m.legende.decalage}, ${raison}${m.legende.dieu && p.dieu ? `, et que ${p.dieu} marchait devant` : ""}.` };
  });
}

/** Les quatre pôles, du côté − puis du côté +, en tournures sans genre. */
const POLE_FR: readonly (readonly [string, string])[] = [
  ["préfère traiter que se battre", "croit à la force"],
  ["tient à l'ordre", "tient à sa liberté"],
  ["compte ce que chaque chose rapporte", "met l'honneur avant l'argent"],
  ["pense d'abord à soi", "pense d'abord aux siens"],
];
const AMBITION_FR: Record<Ambition, string> = { keep: "garder ce qui est acquis", expand: "agrandir son domaine", enrich: "s'enrichir", avenge: "venger une défaite", convert: "gagner les gens à sa foi" };
/** En dessous, un pôle ne se remarque pas. */
const SEUIL_DU_CARACTERE = 2;

/** Son caractère en deux phrases : ses pôles marqués, le plus fort d'abord, puis ce que cette personne voulait. */
export function phraseDuCaractere(poles: readonly number[], ambition: Ambition): string {
  const marques = poles
    .map((v, k) => ({ v, k }))
    .filter((x) => Math.abs(x.v) >= SEUIL_DU_CARACTERE)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.k - b.k)
    .map((x) => POLE_FR[x.k]![x.v > 0 ? 1 : 0]);
  const traits = marques.length === 0 ? "Un caractère sans rien de tranché." : `Une personne qui ${marques.length === 1 ? marques[0] : `${marques.slice(0, -1).join(", ")} et ${marques.at(-1)}`}.`;
  return `${traits} Son ambition : ${AMBITION_FR[ambition]}.`;
}
