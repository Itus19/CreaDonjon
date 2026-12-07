import type { DeedKind } from "./natures";
import { NATURES } from "./natures";
import { bandeDeRenommee, renommee, type BandeDeRenommee, type RumeurDuPorteur } from "./rumeur";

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

export type RefusDeSurnom = "deja" | "renommee_trop_faible" | "sans_haut_fait" | "forme";

/** Un surnom : trois à soixante caractères, une ligne, sans chiffre ni balise. */
export function nettoyerSurnom(title: string): string | null {
  const t = title.replace(/\s+/g, " ").trim().replace(/^[«"“\s]+|[»"”\s]+$/g, "");
  if (t.length < 3 || t.length > 60 || /[0-9<>{}[\]\\]/.test(t)) return null;
  return t;
}

/**
 * Le moteur juge le surnom que propose la narration (règle 9) : la ville doit
 * en parler assez, ne pas l'avoir déjà surnommé, et une rumeur répandue qui
 * le relie à un acte de cette nature doit le justifier.
 */
export function jugerSurnomPropose(
  proposition: { title: string; deedKind: DeedKind },
  rumeurs: readonly RumeurDuPorteur[],
  dejaUnSurnom: boolean
): { ok: true; title: string; deedId: string } | { ok: false; raison: RefusDeSurnom } {
  if (dejaUnSurnom) return { ok: false, raison: "deja" };
  const title = nettoyerSurnom(proposition.title);
  if (!title) return { ok: false, raison: "forme" };
  if (!laVilleDit(rumeurs, null)?.peutSurnommer) return { ok: false, raison: "renommee_trop_faible" };
  const justifie = rumeurs
    .filter((r) => r.relieAuPersonnage && r.deedKind === proposition.deedKind && r.portee >= PORTEE_DU_SURNOM)
    .sort((a, b) => b.portee - a.portee)[0];
  return justifie ? { ok: true, title, deedId: justifie.deedId } : { ok: false, raison: "sans_haut_fait" };
}
