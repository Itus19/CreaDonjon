import { compagnieDeLaReleve } from "./compagnie";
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
 * journal qui se ferme ; un vol à la tire pas encore remarqué (V3.2-39)
 * visait sa bourse, et ne s'annonce pas à quelqu'un d'autre. La marque
 * `releve` fait passer la suite par l'ouverture.
 */
export function sceneDeReleve(scene: SceneState, heritage?: NonNullable<SceneState["heritage"]>): SceneState {
  const { tabs: ardoise, combatMinds: _esprits, deferredDiscoveries: _vols, conversations: _dites, savoir: _savoir, compagnies: _compagnies, ...reste } = scene;
  // V4-354 : une personne qui n'en était pas ne la reprend pas ; ses membres se dispersent.
  void _compagnies;
  // V4-275 : ce qu'on lui avait confié et ce qu'il avait vendu partent avec lui.
  void _dites;
  void _savoir;
  void _esprits;
  void _vols;
  return {
    ...reste,
    // 2c : l'héritier reprend les dettes du défunt, ardoise comprise.
    ...(heritage ? { heritage, ...(ardoise ? { tabs: ardoise } : {}) } : {}),
    present: [],
    sketches: [],
    activeCombatId: null,
    recentEvents: [],
    budgets: {},
    room: null,
    releve: true,
  };
}

/**
 * La scène quand un compagnon reprend (2b) : on reste là, à la même heure,
 * avec les mêmes gens, sans passer par l'ouverture. Le compagnon quitte les
 * présents (il devient le personnage joué) ; le combat, l'ardoise et les
 * derniers événements partent avec le défunt, comme pour toute relève, et
 * le vol à la tire qu'il n'avait pas encore remarqué. V4-354 : la compagnie
 * de `pjId`, le défunt, continue avec qui reprend.
 */
export function sceneDuCompagnon(scene: SceneState, compagnonId: string, pjId?: string): SceneState {
  const { tabs: _ardoise, combatMinds: _esprits, releve: _marque, deferredDiscoveries: _vols, conversations: _dites, savoir: _savoir, ...reste } = scene;
  void _dites;
  void _savoir;
  void _ardoise;
  void _vols;
  void _esprits;
  void _marque;
  const { compagnies, ...sans } = reste;
  const sienne = pjId === undefined ? undefined : compagnies?.[pjId];
  return { ...sans, ...(sienne ? { compagnies: { [compagnonId]: compagnieDeLaReleve(sienne, compagnonId) } } : {}), present: scene.present.filter((p) => p.entityId !== compagnonId), activeCombatId: null, recentEvents: [], budgets: {} };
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

/** L'amitié envers le défunt à partir de laquelle un présent peut reprendre (axe `friendship_hostility`, de -100 à 100). */
export const SEUIL_D_AMITIE = 40;

/**
 * Qui peut reprendre la route après la mort (« Reprendre un compagnon ») :
 * un présent de la scène, vivant, qui était l'ami du défunt (amitié d'au
 * moins `SEUIL_D_AMITIE`) ou qui le défendait au combat (but `defendre`).
 * L'ordre est celui des présents.
 */
export function compagnonsPossibles(p: {
  pjId: string;
  presents: readonly string[];
  morts: ReadonlySet<string>;
  attitudes: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  esprits?: Readonly<Record<string, { but: string; protege: string | null }>>;
  /** V4-354 : les membres de sa compagnie, liés par elle. */
  membres?: ReadonlySet<string>;
}): string[] {
  return p.presents.filter((id) => {
    if (id === p.pjId || p.morts.has(id)) return false;
    if (p.membres?.has(id)) return true;
    const amitie = p.attitudes.get(id)?.friendship_hostility;
    if (typeof amitie === "number" && amitie >= SEUIL_D_AMITIE) return true;
    const esprit = p.esprits?.[id];
    return esprit?.but === "defendre" && esprit.protege === p.pjId;
  });
}
