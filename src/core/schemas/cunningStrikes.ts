/**
 * V4-125 : les Frappes malicieuses (SRD 5.2.1). Un module à part : la demande
 * du tour solo (`runtimeState.ts`), la fenêtre de réaction et le noyau du
 * roublard (`roublard.ts`, `FRAPPES_MALICIEUSES`) partagent cette liste.
 */
export const CUNNING_STRIKES = ["poison", "trip", "withdraw", "daze", "knock-out", "obscure", "stealth-attack"] as const;
