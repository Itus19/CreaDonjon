/**
 * V4-244 (ADR 0191) — la copie du générateur d'Azgaar servie par l'app, et
 * les consignes données au navigateur pour ce seul dossier. Lu par
 * `next.config.ts`, par l'écran et par `npm run verifier:azgaar`.
 */
export const VERSION_AZGAAR = "1.164.0";

export const DOSSIER_AZGAAR = `/azgaar/${VERSION_AZGAAR}`;

/**
 * Du code tiers : il tourne sans l'identité de l'app (`sandbox` sans
 * `allow-same-origin`), même si quelqu'un ouvre son adresse directement, et ne
 * parle à personne d'autre qu'à son dossier. `unsafe-eval` : ses règles de
 * répartition des biens sont des formules qu'il compile lui-même.
 */
export const ENTETES_AZGAAR = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Content-Security-Policy",
    value: [
      "sandbox allow-scripts",
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "form-action 'none'",
      "frame-ancestors 'self'",
    ].join("; "),
  },
  // Un cadre isolé n'a pas d'origine : sans cet en-tête, il ne peut pas charger ses propres modules.
  { key: "Access-Control-Allow-Origin", value: "*" },
  // Un jour, puis l'ancienne copie le temps de relire la nouvelle : le pont, lui, peut changer sans changer de version.
  { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=31536000" },
];
