import { SeededRng } from "../dice/rng";
import type { CranDeViolence, RegistreDuRecit } from "../campaigns/recit";
import { CORPS_HUMAIN, corpsDeLaCreature } from "./anatomie";
import { direLeCombat } from "./combat";
import { memoireApres } from "./combatAuJournal";
import { fait, ref, type FaitNarrable } from "./fait";
import type { TourDEssai } from "./partieDEssai";

/**
 * Des combats d'essai (V4-313) : deux contre deux, dix rounds chacun, à graine
 * fixe, par la VRAIE plume. Les jets sont ceux d'une bagarre ordinaire (+5
 * contre CA 14). Comme la partie d'essai, ils servent à lire et à mesurer.
 * Module PUR.
 */
export const ROUNDS = 10;
const AUBE = ref("participant:pj", "Aube", { genre: "f", estLePersonnage: true });
const BRAN = ref("participant:b", "Bran");
const LOUP = ref("participant:l", "Loup");
const LOUP2 = ref("participant:l2", "Loup 2");
const DU_LOUP = corpsDeLaCreature({ type: "beast", noms: ["Loup"] });
const CORPS_DU_COMBAT = { [BRAN.id]: CORPS_HUMAIN, [LOUP.id]: DU_LOUP, [LOUP2.id]: DU_LOUP };
const COUPS = [[AUBE, LOUP, "slashing", "Hache"], [BRAN, LOUP2, "piercing", "Lance"], [LOUP, AUBE, "piercing", "Morsure"], [LOUP2, BRAN, "piercing", "Morsure"]] as const;

export function jouerLesCombats(graine: number, combien: number, registre?: RegistreDuRecit, violence: CranDeViolence = "modest", chutes = false): TourDEssai[] {
  const rng = new SeededRng(graine);
  let dejaDites: string[] = [];
  /** `chutes` : les coups s'additionnent, et qui n'en peut plus tombe ; un autre prend sa place. */
  const pris = new Map<string, number>();
  return Array.from({ length: combien * ROUNDS }, (_, tour) => {
    const types: FaitNarrable[] = [];
    for (const [acteur, cible, cle, nom] of COUPS) {
      const de = rng.nextInt(20) + 1;
      const total = de + 5;
      const touche = de === 20 || (de > 1 && total >= 14);
      const issue = de === 20 ? "critique" : de === 1 ? "fumble" : touche ? "reussite" : "echec";
      fait(types, { sorte: "coup", acteur, cible, moyen: { cle, nom }, issue, texte: `${nom} : ${total} contre CA 14`, mesures: { total, dd: 14, ...(touche ? { degats: 5, part_pv: (rng.nextInt(60) + 1) / 100 } : {}) } });
      const part_pv = types.at(-1)!.mesures!.part_pv ?? 0;
      const somme = (pris.get(cible.id) ?? 0) + part_pv;
      const tombe = chutes && somme >= 1;
      pris.set(cible.id, tombe ? 0 : somme);
      if (tombe) fait(types, { sorte: "pv", cible, mesures: { degats: 5, part_pv }, circonstances: cible === BRAN ? ["a_zero", "allie"] : ["a_zero"], texte: `${cible.nom} tombe` });
    }
    const dit = direLeCombat({ graine, tour: `r${tour}`, personne: "tu", violence, corps: CORPS_DU_COMBAT, ...(registre ? { registre } : {}), faits: types, dejaDites });
    dejaDites = memoireApres(dejaDites, dit?.tournures ?? []);
    const moule = dit?.tournures.join("+") ?? null;
    return {
      lieu: `Combat ${Math.floor(tour / ROUNDS) + 1}`, jour: 1, heure: 9, action: `round ${(tour % ROUNDS) + 1} : ${types.map((t) => t.texte).join(", ")}`,
      texte: dit?.texte ?? null, phrases: (dit?.phrases ?? []).map((texte, i) => ({ texte, moule: i === 0 ? moule : null })), causes: [], replique: null,
    };
  });
}
