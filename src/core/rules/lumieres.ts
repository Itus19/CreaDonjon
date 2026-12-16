/**
 * V4-187 — les lumières qu'on allume : torche, bougie, lampe, lanternes (SRD
 * 5.2.1, « Équipement d'aventure »). Une lumière allumée est un effet qui dure
 * sur la personne qui la porte, lié à sa ligne du sac (`item:<id>`, comme
 * l'Arme sacrée) : la vue lit sa lumière (`light.bright`, `light.dim`, ADR
 * 0078), sa durée s'écoule, et une flamme nue (`open_flame`) s'éteint sous
 * un vent fort (Bourrasque). Les nombres viennent du texte du SRD, en mètres.
 *
 * Fonctions pures : le serveur lit le sac, compte l'action Bonus et écrit.
 */
import type { ActiveDurableEffect } from "./durableEffects";
import { premiereTournure } from "./actionsCommunes";
import { normalizeForMatching } from "../linker/normalize";

export interface LumiereDObjet {
  /** La clé de l'objet au SRD. */
  cle: string;
  /** Ce que dit l'effet allumé (« Torche allumée »). */
  allumee: string;
  /** Son nom dans une phrase (« une torche »), et défini (« la torche »). */
  nom: string;
  defini: string;
  vive: number;
  faible: number;
  /** Combien de temps elle brûle une fois allumée (la lampe et la lanterne : une flasque d'huile). */
  minutes: number;
  /** Une flamme à l'air libre (torche, bougie, lampe) ; une lanterne est protégée. */
  flammeNue: boolean;
  /** La lanterne à capuchon : capuchon baissé, 1,50 m de lumière faible seulement (action Bonus). */
  capuchon?: true;
  /** La lampe et les lanternes brûlent une flasque d'huile, prise au sac à l'allumage. */
  huile?: true;
  /** La torche et la bougie se consument : leur temps écoulé, il n'en reste rien au sac. */
  seConsume?: true;
  /** La lanterne sourde éclaire en cône, qu'on tourne (`faisceau` de l'effet), pas en rond. */
  cone?: true;
}

/** La boîte d'allume-feu : avec elle, allumer une torche, une bougie, une lampe ou une lanterne prend une action Bonus. */
export const CLE_BOITE_D_ALLUME_FEU = "tinderbox";

const LUMIERES: readonly LumiereDObjet[] = [
  { cle: "torch", nom: "une torche", defini: "la torche", allumee: "Torche allumée", vive: 6, faible: 6, minutes: 60, flammeNue: true, seConsume: true },
  { cle: "candle", nom: "une bougie", defini: "la bougie", allumee: "Bougie allumée", vive: 1.5, faible: 1.5, minutes: 60, flammeNue: true, seConsume: true },
  { cle: "lamp", nom: "une lampe", defini: "la lampe", allumee: "Lampe allumée", vive: 4.5, faible: 9, minutes: 360, flammeNue: true, huile: true },
  { cle: "lantern-hooded", nom: "sa lanterne à capuchon", defini: "la lanterne à capuchon", allumee: "Lanterne à capuchon allumée", vive: 9, faible: 9, minutes: 360, flammeNue: false, capuchon: true, huile: true },
  // Un cône de 18 m de lumière vive, puis 18 m de faible (`faisceau`) : il éclaire en rond tant qu'on ne l'a pas tourné.
  { cle: "lantern-bullseye", nom: "sa lanterne sourde", defini: "la lanterne sourde", allumee: "Lanterne sourde allumée", vive: 18, faible: 18, minutes: 360, flammeNue: false, huile: true, cone: true },
];

/** Ce qu'éclaire un objet du sac, par sa clé de règle ; `null` s'il ne s'allume pas. */
export function lumiereDeLObjet(cle: string | null | undefined): LumiereDObjet | null {
  return LUMIERES.find((l) => l.cle === cle) ?? null;
}

/** L'identifiant de l'effet d'une lumière allumée. */
export const EFFET_LUMIERE = "lumiere";
const ROUNDS_PAR_MINUTE = 10;
const CAPUCHON_BAISSE = 1.5;

const modificateurs = (vive: number, faible: number): ActiveDurableEffect["modifiers"] => [
  ...(vive > 0 ? [{ target: "light.bright", op: "max" as const, value: vive }] : []),
  ...(faible > 0 ? [{ target: "light.dim", op: "max" as const, value: faible }] : []),
];

/** L'effet d'une lumière allumée, sur `porteur`, liée à la ligne `ligneId` de son sac. */
export function allumer(l: LumiereDObjet, at: { ligneId: string; porteur: string; round: number | null }): ActiveDurableEffect {
  return {
    instanceId: `${EFFET_LUMIERE}:${at.ligneId}:${at.porteur}`,
    effectId: EFFET_LUMIERE,
    activationId: `${EFFET_LUMIERE}:${at.ligneId}`,
    label: l.allumee,
    bearer: at.porteur,
    source: at.porteur,
    conditions: [],
    // Le cône ne passe pas par la fiche (elle ne connaît que des rayons) : il est lu comme une source à part (`sourcesPortees`).
    modifiers: l.cone ? [] : modificateurs(l.vive, l.faible),
    ...(l.cone ? { faisceau: { bright: l.vive, dim: l.faible } } : {}),
    concentration: false,
    endsOn: [],
    remainingRounds: l.minutes * ROUNDS_PAR_MINUTE,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: at.round,
    ruleKey: l.cle,
    item: `item:${at.ligneId}`,
    ...(l.flammeNue ? { tags: ["open_flame" as const] } : {}),
  };
}

/** Tourner une lumière en cône vers `vers` (degrés, 0 = +x) ; rien pour une autre lumière. */
export function tournerLeFaisceau(e: ActiveDurableEffect, vers: number): ActiveDurableEffect {
  if (!e.faisceau) return e;
  const v = ((Math.round(vers) % 360) + 360) % 360;
  return { ...e, faisceau: { ...e.faisceau, vers: v > 180 ? v - 360 : v } };
}

/**
 * Les lumières que porte quelqu'un, posé en `pos`, pour la vue : la lumière
 * de sa fiche (en rond, `sheet.light`) et chaque faisceau de ses effets.
 */
export function sourcesPortees(
  pos: { x: number; y: number },
  lumiereDeFiche: { bright: number; dim: number } | null,
  effets: readonly ActiveDurableEffect[],
): { pos: { x: number; y: number }; bright: number; dim: number; vers?: number }[] {
  return [
    ...(lumiereDeFiche ? [{ pos, ...lumiereDeFiche }] : []),
    ...effets.flatMap((e) => (e.faisceau ? [{ pos, bright: e.faisceau.bright, dim: e.faisceau.dim, ...(e.faisceau.vers !== undefined ? { vers: e.faisceau.vers } : {}) }] : [])),
  ];
}

/** La lanterne à capuchon, capuchon baissé (1,50 m de lumière faible) ou relevé. */
export function baisserLeCapuchon(e: ActiveDurableEffect, baisse: boolean): ActiveDurableEffect {
  const l = lumiereDeLObjet(e.ruleKey);
  if (!l?.capuchon) return e;
  return { ...e, modifiers: baisse ? modificateurs(0, CAPUCHON_BAISSE) : modificateurs(l.vive, l.faible) };
}

/** Le capuchon est-il baissé ? */
export function capuchonBaisse(e: ActiveDurableEffect): boolean {
  return lumiereDeLObjet(e.ruleKey)?.capuchon === true && !e.modifiers.some((m) => m.target === "light.bright");
}

/** La lumière allumée d'une ligne du sac, parmi les effets de son porteur. */
export function lumiereAllumee(effets: readonly ActiveDurableEffect[], ligneId: string): ActiveDurableEffect | undefined {
  return effets.find((e) => e.effectId === EFFET_LUMIERE && e.item === `item:${ligneId}`);
}

/** Les flammes nues que porte quelqu'un (une Bourrasque les éteint). */
export function flammesNuesPortees(effets: readonly ActiveDurableEffect[]): ActiveDurableEffect[] {
  return effets.filter((e) => e.tags?.includes("open_flame") === true);
}

/** L'huile au sac : `oil` (SRD 5.2.1), `oil-flask` (fiches SRD 5.1). */
const CLES_D_HUILE: readonly string[] = ["oil", "oil-flask"];

/**
 * La ligne d'huile où puiser une flasque pour allumer `l` ; `null` si la
 * lumière n'en brûle pas, `undefined` si elle en brûle et que le sac n'en a
 * plus. Une flasque brûle 6 heures dans la lampe ou la lanterne (SRD).
 */
export function flasqueDHuile<T extends { id: string; ref: string | null; qty: number }>(l: LumiereDObjet, sac: readonly T[]): T | null | undefined {
  if (!l.huile) return null;
  return sac.find((i) => i.ref !== null && CLES_D_HUILE.includes(i.ref) && i.qty > 0);
}

/**
 * La ligne du sac qu'une lumière consumée emporte : la torche ou la bougie
 * dont le temps s'est écoulé (`duration`) ; rien pour une lampe (seule
 * l'huile brûle), ni pour une flamme éteinte avant la fin.
 */
export function ligneConsumee(e: ActiveDurableEffect, raison: string): string | null {
  if (e.effectId !== EFFET_LUMIERE || raison !== "duration" || !e.item?.startsWith("item:")) return null;
  return lumiereDeLObjet(e.ruleKey)?.seConsume ? e.item.slice("item:".length) : null;
}

/** Une boîte d'allume-feu dans le sac (`ref` : la clé de règle de la ligne). */
export function peutAllumer(sac: readonly { ref: string | null }[]): boolean {
  return sac.some((i) => i.ref === CLE_BOITE_D_ALLUME_FEU);
}

export type GesteDeLumiereLu = "allumer" | "eteindre" | "capuchon";

/**
 * V4-187 — « j'allume ma torche », « je souffle la bougie », « je baisse le
 * capuchon » : le geste et la lumière nommée (sa clé de règle, d'après
 * `mots`). Sans lumière nommée, rien : « j'allume un feu » n'est pas une
 * torche. Le capuchon nomme la lanterne à lui seul.
 */
export function lireGesteDeLumiere(
  texte: string,
  lexique: Readonly<Record<GesteDeLumiereLu, readonly string[]>>,
  mots: Readonly<Record<string, readonly string[]>>,
): { geste: GesteDeLumiereLu; cle: string } | null {
  const lue = premiereTournure(texte, lexique, ["capuchon", "allumer", "eteindre"] as const);
  if (!lue) return null;
  if (lue.cle === "capuchon") return { geste: "capuchon", cle: "lantern-hooded" };
  const reste = ` ${normalizeForMatching(lue.reste)} `;
  for (const [cle, termes] of Object.entries(mots)) {
    if (termes.some((t) => reste.includes(` ${normalizeForMatching(t)}`))) return { geste: lue.cle, cle };
  }
  return null;
}

/**
 * V4-187 (esquisse A) — « je tourne ma lanterne vers le nord », « … vers
 * l'ogre » : ce qui suit la tournure (`reste`, normalisé), et la direction
 * en degrés si elle est nommée (`derriere` : `NaN`, le demi-tour ; à
 * l'appelant de la lire depuis le faisceau actuel). `null` : pas une phrase
 * de lanterne.
 */
export function lireTournerLaLanterne(
  texte: string,
  lexique: Readonly<Record<"tourner", readonly string[]>>,
  directions: readonly (readonly [string, number])[],
): { reste: string; angle: number | null } | null {
  const lue = premiereTournure(texte, lexique, ["tourner"] as const);
  if (!lue) return null;
  const reste = ` ${normalizeForMatching(lue.reste).replace(/[-'’]/g, " ")} `;
  // Un point cardinal compte après « vers le », « au », « à l' », « plein » : « l'ogre qui est blessé » n'est pas l'est.
  const dir = directions.find(([mot]) => {
    const m = normalizeForMatching(mot).replace(/-/g, " ");
    return Number.isNaN(directions.find(([x]) => x === mot)?.[1]) ? reste.includes(` ${m} `) : [" vers le ", " vers l ", " vers ", " au ", " a l ", " plein "].some((avant) => reste.includes(`${avant}${m} `));
  });
  return { reste: lue.reste, angle: dir ? dir[1] : null };
}

/**
 * V4-187 (esquisse A) — la lumière d'une créature sans fiche de personnage
 * (un gobelin, un garde du bestiaire) : une marque sur sa ligne du combat,
 * `lumiere:<clé>` (`lumiere:<clé>:<degrés>` pour une lanterne sourde
 * tournée). Pas d'effet, pas de sac : la vue la lit sur la ligne, sans
 * requête ; la Bourrasque efface une flamme nue ; elle ne se consume pas.
 */
export const MARQUE_LUMIERE = "lumiere:";

/** Les lumières qu'on donne à une créature sans fiche, dans l'ordre du menu. */
export const LUMIERES_DES_CREATURES = ["torch", "lantern-hooded", "candle"] as const;

export function marqueDeLumiere(cle: string, vers?: number): string {
  return `${MARQUE_LUMIERE}${cle}${vers !== undefined ? `:${Math.round(vers)}` : ""}`;
}

/** La lumière d'une marque, ou `null` si ce n'en est pas une (ou une clé inconnue). */
export function lireMarqueDeLumiere(c: unknown): { lumiere: LumiereDObjet; vers?: number } | null {
  if (typeof c !== "string" || !c.startsWith(MARQUE_LUMIERE)) return null;
  const [cle, v] = c.slice(MARQUE_LUMIERE.length).split(":");
  const lumiere = lumiereDeLObjet(cle);
  if (!lumiere) return null;
  const vers = v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined;
  return { lumiere, ...(vers !== undefined ? { vers } : {}) };
}

/** Les états d'une ligne sans ses marques de lumière (la capsule des états ne les montre pas). */
export function sansMarquesDeLumiere(conditions: readonly string[]): string[] {
  return conditions.filter((c) => !c.startsWith(MARQUE_LUMIERE));
}

/** La lumière que porte une ligne, d'après ses marques (la première). */
export function lumiereDesMarques(conditions: unknown): { lumiere: LumiereDObjet; vers?: number } | null {
  if (!Array.isArray(conditions)) return null;
  for (const c of conditions) {
    const lu = lireMarqueDeLumiere(c);
    if (lu) return lu;
  }
  return null;
}

/** Les sources de lumière d'une ligne posée en `pos`, d'après ses marques : en rond, ou en cône tourné. */
export function sourcesDesMarques(pos: { x: number; y: number }, conditions: unknown): { pos: { x: number; y: number }; bright: number; dim: number; vers?: number }[] {
  const lu = lumiereDesMarques(conditions);
  if (!lu) return [];
  return [{ pos, bright: lu.lumiere.vive, dim: lu.lumiere.faible, ...(lu.lumiere.cone && lu.vers !== undefined ? { vers: lu.vers } : {}) }];
}

/** La marque d'une flamme soufflée : la créature sait qu'elle peut la rallumer ; ni lumière ni état. */
export const MARQUE_SOUFFLEE = `${MARQUE_LUMIERE}soufflee:`;

/**
 * Les états après le passage du vent (la Bourrasque) : la flamme nue que porte
 * la ligne devient une marque soufflée. `null` si elle n'en porte pas.
 */
export function sansFlammeNue(conditions: readonly string[]): string[] | null {
  const soufflees = conditions.flatMap((c) => {
    const lu = lireMarqueDeLumiere(c);
    return lu?.lumiere.flammeNue ? [lu.lumiere.cle] : [];
  });
  if (soufflees.length === 0) return null;
  const garde = conditions.filter((c) => !(lireMarqueDeLumiere(c)?.lumiere.flammeNue) && !c.startsWith(MARQUE_SOUFFLEE));
  return [...garde, `${MARQUE_SOUFFLEE}${soufflees[0]}`];
}

/**
 * V4-187 — en solo, un PNJ rallume la flamme que le vent a soufflée (action
 * Bonus) s'il a une boîte d'allume-feu. Rend sa clé et ses états rallumés,
 * ou `null` (rien de soufflé, ou de quoi rallumer).
 */
export function lumiereARallumer(conditions: readonly string[], cles: readonly string[]): { cle: string; conditions: string[] } | null {
  const soufflee = conditions.find((c) => c.startsWith(MARQUE_SOUFFLEE));
  const cle = soufflee?.slice(MARQUE_SOUFFLEE.length);
  if (!cle || !lumiereDeLObjet(cle) || !cles.includes(CLE_BOITE_D_ALLUME_FEU)) return null;
  return { cle, conditions: [...sansMarquesDeLumiere(conditions), marqueDeLumiere(cle)] };
}

/**
 * V4-187 (esquisse A, en solo) — la lumière qu'un PNJ allume de lui-même quand
 * le combat s'ouvre dans la pénombre ou le noir : la première que son
 * inventaire porte, dans l'ordre du menu (torche, lanterne à capuchon,
 * bougie). `null` en pleine lumière, ou s'il n'en a aucune.
 */
export function lumiereAAllumer(ambiante: string, cles: readonly string[]): string | null {
  if (ambiante !== "dim" && ambiante !== "dark") return null;
  return LUMIERES_DES_CREATURES.find((c) => cles.includes(c)) ?? null;
}

/**
 * V4-187 (esquisse A du halo) — la lumière en rond que porte une ligne, pour
 * le plan de la table : sa marque de créature sans fiche, les modificateurs
 * `light.*` de ses effets (torche, Arme sacrée du paladin) et une lanterne sourde pas
 * encore tournée. La plus grande de chaque portée ; `null` s'il n'en porte pas.
 * Un cône tourné se peint à part (le faisceau).
 */
export function haloDe(conditions: unknown, effets: readonly Pick<ActiveDurableEffect, "modifiers" | "faisceau">[]): { vive: number; faible: number } | null {
  let vive = 0;
  let faible = 0;
  const marque = lumiereDesMarques(conditions);
  if (marque && !(marque.lumiere.cone && marque.vers !== undefined)) {
    vive = Math.max(vive, marque.lumiere.vive);
    faible = Math.max(faible, marque.lumiere.faible);
  }
  for (const e of effets) {
    for (const m of e.modifiers) {
      if (typeof m.value !== "number") continue;
      if (m.target === "light.bright") vive = Math.max(vive, m.value);
      if (m.target === "light.dim") faible = Math.max(faible, m.value);
    }
    if (e.faisceau && e.faisceau.vers === undefined) {
      vive = Math.max(vive, e.faisceau.bright);
      faible = Math.max(faible, e.faisceau.dim);
    }
  }
  return vive + faible > 0 ? { vive, faible } : null;
}
