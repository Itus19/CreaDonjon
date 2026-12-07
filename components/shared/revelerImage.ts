/**
 * V3.2-179 — rappel de ref d'une `<img>` : si l'image n'est pas encore
 * chargée, elle reste cachée (`data-revele="attente"`) puis sort de la brume
 * à son chargement (`data-revele="fait"`, animation `image-brume` dans
 * app/globals.css). Une image déjà en cache ne reçoit rien et s'affiche telle
 * quelle, sans clignoter ; une image en erreur est rendue à son appelant, qui
 * garde son comportement (initiales, ou rien).
 *
 * Pour les portraits et les illustrations, jamais pour les petites icônes.
 * Renvoie le nettoyage (React 19 l'appelle au démontage).
 */
export function revelerImage(image: HTMLImageElement | null): (() => void) | undefined {
  if (!image || image.complete) return undefined;
  image.dataset.revele = "attente";
  function charge() {
    if (image) image.dataset.revele = "fait";
  }
  function echec() {
    if (image) delete image.dataset.revele;
  }
  image.addEventListener("load", charge, { once: true });
  image.addEventListener("error", echec, { once: true });
  return () => {
    image.removeEventListener("load", charge);
    image.removeEventListener("error", echec);
  };
}
