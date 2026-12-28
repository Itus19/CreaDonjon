import { join } from "node:path";
import { getCACertificates, setDefaultCACertificates } from "node:tls";

/**
 * Le premier fichier du processus serveur. Node ne connaît que sa propre liste
 * d'autorités de certification ; la fenêtre, elle, suit celle de Windows. Un
 * antivirus ou un réseau d'entreprise qui ajoute la sienne laisserait donc
 * s'ouvrir la fenêtre et échouer chaque lecture de la base. On joint les deux.
 */
setDefaultCACertificates([...getCACertificates("default"), ...getCACertificates("system")]);

const dossierDeLApp = process.argv[2];
if (!dossierDeLApp) throw new Error("Le dossier de l'app manque.");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- le serveur construit par Next est du CommonJS, à une adresse connue au lancement seulement.
require(join(dossierDeLApp, "server.js"));
