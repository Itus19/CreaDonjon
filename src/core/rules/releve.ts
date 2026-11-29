import type { GameTime, SceneState } from "./scene";

/**
 * ADR 0130 — La relève : le personnage est mort, quelqu'un d'autre reprend
 * dans le même monde (ADR 0124, étape 2). Fonctions pures ; le service
 * (`soloReleve.ts`) les applique.
 */

/**
 * La scène que laisse le défunt : le lieu et l'heure restent (le monde ne
 * remonte pas le temps), tout ce qui était à lui part. Les présents, les
 * esquisses et le combat appartenaient à sa scène ; l'ardoise était la
 * sienne (l'héritage la reprend à part) ; les derniers événements citent un
 * journal qui se ferme. La marque `releve` fait passer la suite par
 * l'ouverture.
 */
export function sceneDeReleve(scene: SceneState): SceneState {
  const { tabs: _ardoise, combatMinds: _esprits, ...reste } = scene;
  void _ardoise;
  void _esprits;
  return {
    ...reste,
    present: [],
    sketches: [],
    activeCombatId: null,
    recentEvents: [],
    budgets: {},
    room: null,
    releve: true,
  };
}

/** Les minutes qui séparent `de` du lendemain à `heure` pile : on n'arrive jamais avant la mort, ni le soir même. */
export function minutesJusquAuLendemain(de: GameTime, heure: number): number {
  return 24 * 60 - (de.hour * 60 + de.minute) + heure * 60;
}

/**
 * Le paragraphe ajouté à la page du défunt. Tournure épicène ; ce qu'on ne
 * sait pas est omis, jamais deviné. Pas de cause : le journal ne garde que la
 * phrase du dernier jet, qui n'a pas sa place dans le wiki.
 */
export function phraseDuDefunt(faits: { jour: number | null; lieu: string | null }): string {
  let phrase = "A trouvé la mort";
  if (faits.jour !== null) phrase += ` le jour ${faits.jour}`;
  if (faits.lieu) phrase += `, à ${faits.lieu}`;
  return `${phrase}.`;
}
