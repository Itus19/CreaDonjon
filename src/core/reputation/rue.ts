import { NATURES } from "./natures";
import { bandeDeRenommee, renommee, type BandeDeRenommee, type RumeurDuPorteur } from "./rumeur";
import { deriveSeed } from "../worldgen/seed";
import { SURNOMS_FR } from "@/src/i18n/surnomsFr";

/**
 * V3.2-170 (specs/reputation.md §5, §6) — Ce que la rue montre du
 * personnage, et le surnom qu'une ville peut lui donner. Tout découle des
 * rumeurs de la ville (`rumeursDuPorteur`) ; rien n'est stocké que le surnom
 * retenu. Vers l'IA, des mots seulement (règle 8).
 */

export const HUMEURS = ["craint", "admire", "meprise", "partage"] as const;
export type Humeur = (typeof HUMEURS)[number];

/** Une rumeur assez répandue pour justifier un surnom (« on en parle » au moins). */
export const PORTEE_DU_SURNOM = 0.3;

const POIDS: Record<string, number> = { mineur: 0.3, notable: 0.6, marquant: 0.9, legendaire: 1 };

/** L'humeur de la ville : la réaction d'un auditeur neutre (`NATURES[kind].axes`), pondérée par la portée et la gravité racontée. */
export function humeurDeLaVille(rumeurs: readonly RumeurDuPorteur[]): Humeur {
  let peur = 0;
  let chaleur = 0;
  let poids = 0;
  for (const r of rumeurs.filter((x) => x.relieAuPersonnage)) {
    const w = r.portee * (POIDS[r.gravityRacontee] ?? 0.5);
    const a = NATURES[r.deedKind].axes;
    peur += w * Math.max(0, a.fear_assurance ?? 0);
    chaleur += w * ((a.trust_distrust ?? 0) + (a.friendship_hostility ?? 0) + (a.respect_contempt ?? 0));
    poids += w;
  }
  if (poids === 0) return "partage";
  const [p, c] = [peur / poids, chaleur / poids];
  if (p > 0.3 && c < 0) return "craint";
  if (c > 0.3) return "admire";
  if (c < -0.3) return "meprise";
  return "partage";
}

const PHRASES: Record<Humeur, [string, string]> = {
  craint: ["des conversations s'interrompent quand tu passes", "on s'écarte sur ton passage"],
  admire: ["on te salue d'un signe de tête", "des enfants te suivent en chuchotant ton nom"],
  meprise: ["des regards froids te suivent", "on crache par terre sur ton passage"],
  partage: ["quelques regards s'attardent sur toi", "on te dévisage, on chuchote derrière toi"],
};

export interface LaVilleDit {
  bande: BandeDeRenommee;
  humeur: Humeur;
  /** La ligne donnée à la narration, hors des secrets : ce que tout passant peut voir. */
  phrase: string;
  /** La ville parle assez du personnage pour lui donner un surnom (« connu » au moins). */
  peutSurnommer: boolean;
}

/** Ce que la rue montre. `null` quand la ville ne sait rien de lui : ni réaction, ni surnom. */
export function laVilleDit(rumeurs: readonly RumeurDuPorteur[], surnom: string | null): LaVilleDit | null {
  const bande = bandeDeRenommee(renommee(rumeurs));
  if (bande === "inconnu") return null;
  const humeur = humeurDeLaVille(rumeurs);
  const fort = bande !== "on_en_parle";
  const base = PHRASES[humeur][fort ? 1 : 0];
  return { bande, humeur, phrase: surnom ? `${base} ; on t'appelle « ${surnom} »` : base, peutSurnommer: fort };
}

/**
 * V4-23 — Le surnom qu'une ville donne au personnage : le moteur le tire dans
 * la table de la nature du haut fait dont on parle le plus, à graine fixe
 * (la même histoire dans la même ville donne toujours le même). `null` tant
 * que la renommée est trop faible, ou qu'aucune rumeur assez répandue ne le
 * relie à un acte.
 */
export function surnomDeLaVille(rumeurs: readonly RumeurDuPorteur[], graine: number, cityId: string): { title: string; deedId: string } | null {
  if (!laVilleDit(rumeurs, null)?.peutSurnommer) return null;
  const fait = rumeurs.filter((r) => r.relieAuPersonnage && r.portee >= PORTEE_DU_SURNOM).sort((a, b) => b.portee - a.portee || a.deedId.localeCompare(b.deedId))[0];
  if (!fait) return null;
  const table = SURNOMS_FR[fait.deedKind];
  return { title: table[deriveSeed(graine, "surnom", cityId, fait.deedId) % table.length]!, deedId: fait.deedId };
}
