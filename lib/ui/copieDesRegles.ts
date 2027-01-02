import { z } from "zod";

/** Comment s'est finie la copie des règles ; ce que dit l'adresse au retour. */
const zIssue = z.union([
  z.object({ sorte: z.literal("faite"), nombre: z.coerce.number().int().min(0), ecartes: z.coerce.number().int().min(0) }),
  z.object({ sorte: z.enum(["hors-ligne", "connexion", "autre-compte", "perimee", "echec"]) }),
]);
export interface ReglesSurLaMachine {
  /** Le nom de ses rulesets présents ici. */
  jeux: string[];
  issue: z.infer<typeof zIssue> | null;
}
export function issueDeLaCopie(params: { regles?: unknown; nombre?: unknown; ecartes?: unknown }): ReglesSurLaMachine["issue"] {
  return zIssue.safeParse({ sorte: params.regles, nombre: params.nombre, ecartes: params.ecartes }).data ?? null;
}
