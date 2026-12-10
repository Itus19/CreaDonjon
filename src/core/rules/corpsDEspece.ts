/**
 * V4-58 — Le corps d'une espèce lu par le moteur : sa taille et sa vitesse,
 * déclarées dans le bloc `species_traits`, deviennent des modificateurs de la
 * fiche (`size`, rang de `TAILLES` ; `speed`, en pieds comme la vitesse de
 * base). Une espèce qui laisse choisir sa taille (Humain, Tieffelin : Petite
 * ou Moyenne) donne un choix `size` au personnage, résolu par le mécanisme
 * générique des choix (clé `<espèce>.size`).
 */
import type { Modifier as DeclaredModifier } from "../schemas/rule-blocks/primitives";
import type { ChoicesBlockData } from "../schemas/rule-blocks/choices";
import type { SpeciesTraitsBlockData } from "../schemas/rule-blocks/blocks";
import { TAILLES, tailleDe, type Taille } from "./tailles";

const LIBELLES: Record<Taille, { fr: string; en: string }> = {
  tiny: { fr: "Très petite", en: "Tiny" },
  small: { fr: "Petite", en: "Small" },
  medium: { fr: "Moyenne", en: "Medium" },
  large: { fr: "Grande", en: "Large" },
  huge: { fr: "Très grande", en: "Huge" },
  gargantuan: { fr: "Gargantuesque", en: "Gargantuan" },
};

const PIEDS_PAR_METRE = 10 / 3;

function vitesseEnPieds(speed: SpeciesTraitsBlockData["speed"]): number | null {
  if (!speed) return null;
  if (speed.unit === "ft") return speed.value;
  if (speed.unit === "m") return Math.round(speed.value * PIEDS_PAR_METRE);
  return null;
}

export interface CorpsDEspece {
  /** Modificateurs déclarés, posés sur l'espèce (couche 2). */
  modifiers: DeclaredModifier[];
  /** Présent seulement quand l'espèce laisse choisir entre plusieurs tailles. */
  choices?: ChoicesBlockData;
}

export function corpsDEspece(data: SpeciesTraitsBlockData | undefined): CorpsDEspece {
  const modifiers: DeclaredModifier[] = [];
  const pieds = vitesseEnPieds(data?.speed);
  if (pieds !== null) modifiers.push({ target: "speed", op: "set", value: pieds });

  const tailles: Taille[] = [];
  for (const option of data?.sizes ?? []) {
    const t = option.size ?? tailleDe(option.label);
    if (t && !tailles.includes(t)) tailles.push(t);
  }
  const rang = (t: Taille) => TAILLES.indexOf(t);
  if (tailles.length === 1) {
    modifiers.push({ target: "size", op: "set", value: rang(tailles[0]) });
    return { modifiers };
  }
  if (tailles.length > 1) {
    return {
      modifiers,
      choices: {
        grants: [
          {
            id: "size",
            label: { fr: "Taille", en: "Size" },
            from: {
              kind: "option",
              options: tailles.map((t) => ({ id: t, label: LIBELLES[t], modifiers: [{ target: "size", op: "set", value: rang(t) }] })),
            },
          },
        ],
      },
    };
  }
  return { modifiers };
}
