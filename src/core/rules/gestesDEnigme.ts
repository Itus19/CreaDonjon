import { normalizeForMatching } from "../linker/normalize";
import { familleDeLOffrande, jouerLeGeste, type Choix, type EtatDeMecanisme } from "./mecanismes";

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.5) — ce qu'une phrase fait à un
 * mécanisme : « je tire le levier de la crue, puis celui du séisme ». Tous les
 * gestes d'un essai tiennent dans une phrase, donc dans un tour. Le texte ne
 * se compare qu'à ce que l'écran montre déjà ; rien ici ne connaît la réponse.
 * Module PUR.
 */

/** Une chose qu'on peut toucher, telle que l'écran la nomme. */
export interface Libelle {
  cle: string;
  libelle: string;
}

const net = (s: string): string => ` ${normalizeForMatching(s).replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Le nom sans l'article qui l'ouvre : « la crue » se dit aussi « de crue ». */
const nomSeul = (s: string): string => net(s).trim().replace(/^(?:(?:le|la|les|l|un|une|des|du|de|d) )+(?=.)/, "");

/** Ce que la phrase nomme, dans l'ordre où elle le nomme. Un nom contenu dans un autre plus long ne compte pas en plus. */
export function nommesDansLOrdre(texte: string, choses: readonly Libelle[]): string[] {
  const t = net(texte);
  const trouves = choses.flatMap(({ cle, libelle }) => {
    const nom = nomSeul(libelle);
    const spans: { cle: string; debut: number; fin: number }[] = [];
    for (let i = t.indexOf(` ${nom} `); nom !== "" && i >= 0; i = t.indexOf(` ${nom} `, i + 1)) spans.push({ cle, debut: i + 1, fin: i + 1 + nom.length });
    return spans;
  });
  return trouves
    .filter((a) => !trouves.some((b) => b !== a && b.debut <= a.debut && b.fin >= a.fin && b.fin - b.debut > a.fin - a.debut))
    .sort((a, b) => a.debut - b.debut)
    .map((x) => x.cle);
}

const NOMBRES = ["zero", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"];
/** « Quatre pains », « 4 poids ». */
function combienDePains(texte: string): number | null {
  const m = /\b(\d{1,3}|[a-z]+) (?:pains?|poids|plombs?)\b/.exec(net(texte));
  if (!m) return null;
  const n = /^\d+$/.test(m[1]!) ? Number(m[1]) : m[1] === "une" ? 1 : NOMBRES.indexOf(m[1]!);
  return n >= 0 ? n : null;
}

/** Le mot dit : entre guillemets, sinon après « je dis », « je réponds », « le mot est ». */
function motDit(texte: string): string | null {
  const cite = /[«“"]\s*([^»”"]{1,200}?)\s*[»”"]/.exec(texte)?.[1];
  const dit = /\b(?:dis|dit|réponds|reponds|prononce|souffle|murmure|crie)\b\s*(?:à la porte\s*)?(?:le nom\s*(?:de\s+|d['’])?)?:?\s*(.{1,200}?)\s*[.!]*$/iu.exec(texte)?.[1];
  const mot = (cite ?? dit)?.trim();
  return mot ? mot : null;
}

const POUR_POSER = /\b(?:pose|depose|offre|place|laisse|verse|mets)\b/;

/**
 * Le mécanisme après la phrase ; `null` : elle ne le touche pas. `rangees` est
 * ce que l'écran propose (`VueDEnigme.choix`) ; `sac`, les choses que le
 * personnage porte, pour une offrande.
 */
export function gestesDeLaPhrase(p: { texte: string; etat: EtatDeMecanisme; choix: Choix; rangees: readonly (readonly Libelle[])[]; sac: readonly string[] }): EtatDeMecanisme | null {
  const { texte, etat, choix, rangees } = p;
  const premiere = nommesDansLOrdre(texte, rangees[0] ?? []);
  switch (etat.of) {
    case "key_lock":
      return premiere.length === 1 ? jouerLeGeste(etat, { do: "turn_key", key: premiere[0]! }, choix) : null;
    case "lever_order": {
      if (premiere.length === 0) return null;
      return premiere.reduce<EtatDeMecanisme>((e, lever) => jouerLeGeste(e, { do: "pull", lever }, choix) ?? e, etat);
    }
    case "weight_plate": {
      const n = combienDePains(texte);
      return n === null || choix.of !== "weight_plate" || n > choix.pieces ? null : jouerLeGeste(etat, { do: "weigh", weight: n * choix.unit }, choix);
    }
    case "symbol_match": {
      // Les signes se lisent dans l'ordre des roues ; un seul signe ne tourne que la première roue qui l'attend.
      const tous = nommesDansLOrdre(texte, [...new Map(rangees.flat().map((x) => [x.cle, x])).values()]);
      if (tous.length === 0) return null;
      const depuis = tous.length < etat.wheels.length ? Math.max(0, etat.wheels.indexOf(null)) : 0;
      return tous.reduce<EtatDeMecanisme>((e, symbol, k) => jouerLeGeste(e, { do: "wheel", wheel: Math.min(depuis + k, 3), symbol }, choix) ?? e, etat);
    }
    case "light_beam": {
      // Un feu et une figure peuvent porter le même nom ; la phrase dit les feux, puis « vers » la figure.
      const [avant, apres] = texte.split(/\b(?:vers|sur)\b/i) as [string, string | undefined];
      const feux = nommesDansLOrdre(avant, rangees[0] ?? []);
      const figure = nommesDansLOrdre(apres ?? (feux.length === 0 ? texte : ""), rangees[1] ?? [])[0];
      if (feux.length === 0 && !figure) return null;
      return { ...etat, lit: feux.length > 0 ? feux : etat.lit, mirror: figure ?? etat.mirror };
    }
    case "water_level": {
      if (premiere.length === 0) return null;
      return { ...etat, open: [...new Set(premiere.map(Number))].sort((a, b) => a - b) };
    }
    case "password": {
      const mot = motDit(texte);
      return mot ? jouerLeGeste(etat, { do: "say", word: mot }, choix) : null;
    }
    case "offering": {
      if (!POUR_POSER.test(net(texte))) return null;
      const chose = nommesDansLOrdre(texte, p.sac.map((nom) => ({ cle: nom, libelle: nom })))[0];
      const famille = chose === undefined ? null : familleDeLOffrande(chose);
      return famille ? jouerLeGeste(etat, { do: "offer", family: famille }, choix) : null;
    }
  }
}
