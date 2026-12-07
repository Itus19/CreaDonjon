/**
 * V3.2-210 — Le paragraphe de présentation d'une fiche (historique, espèce) :
 * le texte du bloc `description` de la fiche de règle, tel que le serveur le
 * rend dans la langue du monde.
 *
 * L'import du SRD pose, sur toute fiche sans prose, une ligne de repli
 * (« Sage — voir le tableau de donnees pour le detail. ») qui n'est pas un
 * texte à lire : elle est écartée, l'écran n'affiche alors rien.
 */

const REPLI_IMPORT = /voir le tableau de donnees pour le detail\.?$/i;

interface BlocLu {
  blockType: string;
  data: unknown;
}

export function textePresentation(blocs: readonly BlocLu[] | undefined): string | null {
  const bloc = blocs?.find((b) => b.blockType === "description");
  if (!bloc || typeof bloc.data !== "object" || bloc.data === null) return null;
  const segments = (bloc.data as { segments?: unknown }).segments;
  if (!Array.isArray(segments)) return null;
  const textes = segments
    .map((s) => (typeof s === "object" && s !== null && typeof (s as { text?: unknown }).text === "string" ? (s as { text: string }).text.trim() : ""))
    .filter((t) => t !== "");
  const texte = textes.join("\n\n");
  if (texte === "" || REPLI_IMPORT.test(texte)) return null;
  return texte;
}
