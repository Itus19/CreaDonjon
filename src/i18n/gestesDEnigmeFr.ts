import type { Mecanisme } from "../core/rules/mecanismes";

/**
 * V4-359 — ce qu'on a touché à l'écran, devenu une phrase de tour. Aucune
 * règle ici : `gestesDeLaPhrase` relit la phrase comme si la personne l'avait
 * écrite, et elle peut toujours l'écrire autrement. `null` : l'essai n'est pas
 * complet. Module PUR, sans rien de la réponse.
 */
export interface Brouillon {
  /** Les libellés touchés, une liste par rangée de `VueDEnigme.choix`, dans l'ordre où on les a touchés. */
  rangees: readonly (readonly string[])[];
  /** Le mot dit, ce qu'on dépose, ou le nombre de pains. */
  texte: string;
}

export function phraseDeLEssai(mecanisme: Mecanisme, b: Brouillon, roues = 0): string | null {
  const un = b.rangees[0] ?? [];
  const mot = b.texte.trim();
  switch (mecanisme) {
    case "key_lock":
      return un.length === 1 ? `Je tourne dans la serrure la clé au nom de ${un[0]}.` : null;
    case "lever_order":
      return un.length > 0 ? `J'abaisse les leviers dans cet ordre : ${un.join(", puis ")}.` : null;
    case "symbol_match":
      return roues > 0 && Array.from({ length: roues }, (_, k) => b.rangees[k]?.length === 1).every(Boolean) ? `Je règle les roues, de la première à la dernière : ${b.rangees.map((r) => r[0]).join(", puis ")}.` : null;
    case "light_beam":
      return un.length > 0 && b.rangees[1]?.length === 1 ? `J'allume ${un.join(", puis ")}, et je tourne la lumière vers ${b.rangees[1][0]}.` : null;
    case "water_level":
      return un.length > 0 ? `J'ouvre ${un.join(", puis ")}, et je laisse les autres fermées.` : null;
    case "weight_plate":
      return /^[1-9]\d{0,2}$/.test(mot) ? `Je pose ${mot} pain${mot === "1" ? "" : "s"} de plomb sur la dalle.` : null;
    case "password":
      return mot ? `Je dis à la porte : « ${mot.replace(/[«»“”"]/g, "")} ».` : null;
    case "offering":
      return mot ? `Je dépose ${mot} sur la table.` : null;
  }
}
