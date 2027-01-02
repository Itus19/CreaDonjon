/**
 * V4-5 (spec app-sur-le-poste §4) — l'environnement du serveur de l'app.
 *
 * On ne lui passe PAS celui de l'ordinateur : une variable qui y traînerait
 * (une clé service-role, un fournisseur d'IA) changerait le comportement de
 * l'app. Il reçoit ce que Windows exige pour faire tourner un programme, les
 * réglages réseau de la personne, et les variables du poste.
 */
type Env = Readonly<Record<string, string | undefined>>;

const DU_SYSTEME = new Set(
  ["SystemRoot", "windir", "SystemDrive", "ComSpec", "PATH", "PATHEXT", "TEMP", "TMP", "TMPDIR", "APPDATA", "LOCALAPPDATA", "USERPROFILE", "HOME", "LANG", "TZ",
    "NUMBER_OF_PROCESSORS", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS"].map((n) => n.toLowerCase()),
);

export type Poste = {
  readonly port: number;
  readonly base: { readonly url: string; readonly clePublique: string };
  readonly portail: string;
  readonly dossier: string;
  /** La clé de la machine, ouverte par Windows. `null` : le serveur garde la sienne dans un fichier. */
  readonly cleMachine: string | null;
  /** V5-72 — la base de la machine. `null` : elle n'est pas là, et le serveur ne connaît que la table en ligne. */
  readonly machine: { readonly url: string; readonly cles: { readonly anon: string; readonly comptes: string; readonly moteur: string } } | null;
};

export function environnementDuServeur(systeme: Env, poste: Poste): Record<string, string> {
  const env: Record<string, string> = {};
  // Windows ignore la casse des noms (`Path`, `PATH`).
  for (const [nom, valeur] of Object.entries(systeme)) if (valeur !== undefined && DU_SYSTEME.has(nom.toLowerCase())) env[nom] = valeur;
  return {
    ...env,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    // La machine seulement (P6) : ni le réseau de la maison, ni celui d'un café.
    HOSTNAME: "127.0.0.1",
    PORT: String(poste.port),
    MODE_POSTE: "1",
    POSTE_PORTAIL_URL: poste.portail,
    POSTE_DOSSIER: poste.dossier,
    AI_ALLOW_PRIVATE_ADDRESSES: "1",
    NEXT_PUBLIC_SUPABASE_URL: poste.base.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: poste.base.clePublique,
    // Sans NEXT_PUBLIC_ : lues au lancement, et jamais envoyées à la page. La clé service n'en fait pas partie (règle 2).
    ...(poste.machine ? { POSTE_BASE_URL: poste.machine.url, POSTE_BASE_CLE_PUBLIQUE: poste.machine.cles.anon, POSTE_CLE_COMPTES: poste.machine.cles.comptes, POSTE_CLE_MOTEUR: poste.machine.cles.moteur } : {}),
    ...(poste.cleMachine ? { POSTE_CLE_MACHINE: poste.cleMachine } : {}),
  };
}
