/**
 * V4-130 : les effets du Coup brutal (SRD 5.2.1, barbare 9 ; améliorés 13 et
 * 17). Un module à part, comme les Frappes malicieuses : la demande du tour
 * solo (`runtimeState.ts`) et le noyau du barbare (`barbare.ts`) partagent
 * cette liste.
 */
export const COUPS_BRUTAUX = ["forceful", "hamstring", "staggering", "sundering"] as const;
