/**
 * V4-5 (specs/app-sur-le-poste.md §4, P2) — chercher un secret dans le paquet
 * livré. Échoue sur : la valeur d'un secret présent dans l'environnement de
 * qui construit, une forme de clé connue, un jeton de la base autre que sa clé
 * publique, un fichier `.env`. N'affiche jamais la valeur trouvée.
 *
 * Le nom d'une variable n'est pas un secret : le code de l'app le lit, et sait
 * s'en passer sur un poste. Il est seulement recensé.
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

const SECRETS = ["SUPABASE_SERVICE_ROLE_KEY", "AI_SECRETS_KEY", "ENGINE_SIGNING_KEY", "ANTHROPIC_API_KEY", "VOYAGE_API_KEY", "AI_LOCAL_API_KEY", "MANUAL_TEST_PASSWORD", "GITHUB_TOKEN", "GH_TOKEN"];
const FORMES = [
  ["clé Anthropic", /sk-ant-[a-z0-9]+-[\w-]{40,}/],
  ["clé secrète Supabase", /sb_secret_[\w-]{20,}/],
  ["clé Voyage", /\bpa-[\w-]{40,}/],
  ["jeton GitHub", /\bgh[pousr]_[A-Za-z0-9]{36,}/],
  ["clé privée", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\r\n]+[A-Za-z0-9+/=]{40,}/],
];
const JETON = /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{20,}/g;

/** Le rôle qu'un jeton de la base donne (« anon », « service_role »), ou `null` si ce n'en est pas un. */
export function roleDeLaCle(jeton) {
  if (jeton.startsWith("sb_publishable_")) return "anon";
  try {
    const role = JSON.parse(Buffer.from(jeton.split(".")[1] ?? "", "base64url").toString("utf8")).role;
    return typeof role === "string" ? role : null;
  } catch {
    // catch-attendu : ce texte n'est pas un jeton.
    return null;
  }
}

function lister(dossier) {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    // Un lien sortirait du paquet : ni cherché, ni valable sur une autre machine.
    if (e.isSymbolicLink()) throw new Error(`Lien dans le paquet : ${chemin}`);
    return e.isDirectory() ? lister(chemin) : [chemin];
  });
}

/**
 * @param {string} dossier
 * @param {string} clePublique
 * @param {Record<string, string | undefined>} env
 */
export function chercherSecrets(dossier, clePublique, env = process.env) {
  const valeurs = SECRETS.flatMap((nom) => ((env[nom]?.length ?? 0) >= 12 ? [{ nom, valeur: String(env[nom]) }] : []));
  /** @type {string[]} */
  const constats = [];
  /** @type {Set<string>} */
  const noms = new Set();
  const fichiers = lister(dossier);
  for (const fichier of fichiers) {
    // `latin1` : un octet, un caractère. Les binaires et l'archive de la fenêtre se lisent comme le reste.
    const contenu = readFileSync(fichier, "latin1");
    if (basename(fichier).startsWith(".env")) constats.push(`fichier ${fichier}`);
    for (const { nom, valeur } of valeurs) if (contenu.includes(valeur)) constats.push(`valeur de ${nom} dans ${fichier}`);
    for (const [quoi, forme] of FORMES) if (forme.test(contenu)) constats.push(`${quoi} dans ${fichier}`);
    for (const [jeton] of contenu.matchAll(JETON)) {
      if (jeton !== clePublique && roleDeLaCle(jeton) !== null) constats.push(`jeton de base (${roleDeLaCle(jeton)}) dans ${fichier}`);
    }
    for (const nom of SECRETS) if (contenu.includes(nom)) noms.add(nom);
  }
  return { constats, fichiers: fichiers.length, noms: [...noms] };
}
