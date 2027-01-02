import type { LexiqueDeGestes } from "@/src/core/psyche/gestesDuTour";
import { formatCpFr } from "./fr";
import type { TermeDeGeste } from "./gestesFr";

/** L'argent donné aux pauvres, à un temple ou à un autel : ce qui s'écrit, et ce que le moteur en dit. */
export type GesteDeDon = "donner" | "aumone";
const t = (present: string, infinitif: string): TermeDeGeste => ({ present, infinitif });

/** Sans accents : la phrase se lit à plat. « Verser » et « rendre » n'y sont pas, on rembourse ainsi un prêt. */
export const GESTES_DE_DON_FR: LexiqueDeGestes<GesteDeDon> = {
  donner: { pronom: "tous", termes: [t("donne", "donner"), t("offre", "offrir"), t("laisse", "laisser"), t("depose", "deposer"), t("distribue", "distribuer"), t("jette", "jeter"), t("glisse", "glisser")] },
  aumone: { pronom: "tous", termes: [t("fais l'aumone", "faire l'aumone"), t("fais la charite", "faire la charite")] },
};

/** À qui va un don que personne ne reçoit en main propre. */
export const A_PLUS_PAUVRE_FR = /(?:^|[^a-z])(?:aux|au|a (?:la|l'|un|une|des|ce|cette|ces)|a l'|pour (?:les?|la)|dans le|sur l'|devant l')\s*(?:plus )?(?:pauvres?|mendiants?|mendiantes?|miserables|necessiteux|indigents?|affames?|orphelins?|orphelinat|malades|lepreux|refugies|temple|sanctuaire|chapelle|culte|clerge|autel|tronc|quete)(?![a-z])/;

export const AUMONE_FR = {
  faite: (qui: string, cp: number) => `${qui} donne ${formatCpFr(cp)} sans rien attendre en retour.`,
  bourse: (qui: string, cp: number) => `${qui} n'a pas ${formatCpFr(cp)} à donner.`,
};
