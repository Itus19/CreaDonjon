/**
 * V4-4 — l'origine d'un lien à donner à quelqu'un (partage, invitation,
 * réinitialisation, règle). Sur un poste, `window.location.origin` vaut
 * `127.0.0.1` et n'ouvre rien ailleurs : le layout racine pose l'adresse du
 * portail sur `<html data-portail>`. Côté navigateur seulement.
 */
export function origineDesLiens(): string {
  return document.documentElement.dataset.portail ?? window.location.origin;
}
