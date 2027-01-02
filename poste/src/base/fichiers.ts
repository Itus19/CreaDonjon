import { createReadStream } from "node:fs";
import { copyFile, mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { compartimentPermis, lireLaDemande, nomPermis, signerLAdresse, typeOuvertPar } from "../noyau/fichiers";

/**
 * V5-69 (ADR 0235) — les fichiers de la base de la machine, dans un dossier.
 *
 * Qui a le droit de quoi se décide dans la base, pas ici : chaque geste passe
 * d'abord par `storage.objects`, avec la session de la personne et les mêmes
 * politiques qu'en ligne. Le disque ne suit que si la base a dit oui.
 */
export type Compartiment = { readonly id: string; readonly file_size_limit: number | null; readonly allowed_mime_types: readonly string[] | null };

type Options = {
  readonly dossier: string;
  readonly cle: string;
  readonly compartiments: readonly Compartiment[];
  /** Le port de l'accès aux données. */
  readonly donnees: () => Promise<number>;
};

type Objet = { readonly name: string; readonly metadata: { readonly mimetype?: string; readonly size?: number } | null };

class Refus extends Error {
  constructor(
    readonly code: number,
    readonly quoi: string,
    message: string,
  ) {
    super(message);
  }
}
const introuvable = () => new Refus(404, "not_found", "Object not found");

export class Fichiers {
  constructor(private readonly o: Options) {}

  private chemin(compartiment: string, nom: string): string {
    // Déjà contrôlés par `lireLaDemande` ; revus ici, où ils deviennent un chemin.
    if (!compartimentPermis(compartiment) || !nomPermis(nom)) throw new Refus(400, "InvalidKey", "Invalid key");
    return join(this.o.dossier, compartiment, ...nom.split("/"));
  }

  /** Une demande à `storage.objects`, au nom de la personne. */
  private async table(req: IncomingMessage, methode: string, question: string, corps?: object, prefere = "return=representation"): Promise<Objet[]> {
    const cle = typeof req.headers.apikey === "string" ? req.headers.apikey : "";
    const reponse = await fetch(`http://127.0.0.1:${await this.o.donnees()}/objects${question}`, {
      method: methode,
      headers: { authorization: req.headers.authorization ?? `Bearer ${cle}`, "accept-profile": "storage", "content-profile": "storage", "content-type": "application/json", prefer: prefere },
      ...(corps ? { body: JSON.stringify(corps) } : {}),
    });
    if (reponse.status === 409) throw new Refus(409, "Duplicate", "The resource already exists");
    if (reponse.status === 401 || reponse.status === 403) throw new Refus(403, "Unauthorized", "new row violates row-level security policy");
    if (!reponse.ok) throw new Error(`storage.objects : ${reponse.status} ${await reponse.text()}`);
    const texte = await reponse.text();
    return texte ? (JSON.parse(texte) as Objet[]) : [];
  }

  private async trouver(req: IncomingMessage, compartiment: string, nom: string): Promise<Objet> {
    const [objet] = await this.table(req, "GET", `?select=name,metadata&bucket_id=eq.${compartiment}&name=eq.${encodeURIComponent(nom)}`);
    if (!objet) throw introuvable();
    return objet;
  }

  /** La ligne d'abord (c'est elle qui dit oui), le fichier ensuite ; sans fichier, la ligne repart. */
  private async inscrire(req: IncomingMessage, compartiment: string, nom: string, metadata: Objet["metadata"], poser: (chemin: string) => Promise<void>): Promise<void> {
    const chemin = this.chemin(compartiment, nom);
    const provisoire = `${chemin}.${randomUUID()}.incomplet`;
    await mkdir(dirname(chemin), { recursive: true });
    await poser(provisoire);
    try {
      await this.table(req, "POST", "", { bucket_id: compartiment, name: nom, metadata }, "return=minimal");
      await rename(provisoire, chemin);
    } catch (erreur) {
      await rm(provisoire, { force: true });
      throw erreur;
    }
  }

  private async deposer(req: IncomingMessage, compartiment: string, nom: string): Promise<object> {
    const regles = this.o.compartiments.find((c) => c.id === compartiment);
    if (!regles) throw new Refus(404, "Bucket not found", "Bucket not found");
    const type = (req.headers["content-type"] ?? "").split(";")[0]!.trim();
    if (regles.allowed_mime_types && !regles.allowed_mime_types.includes(type)) throw new Refus(415, "invalid_mime_type", `mime type ${type} is not supported`);
    const morceaux: Buffer[] = [];
    let taille = 0;
    for await (const morceau of req as AsyncIterable<Buffer>) {
      if ((taille += morceau.length) > (regles.file_size_limit ?? Infinity)) throw new Refus(413, "Payload too large", "The object exceeded the maximum allowed size");
      morceaux.push(morceau);
    }
    await this.inscrire(req, compartiment, nom, { mimetype: type, size: taille }, (vers) => writeFile(vers, Buffer.concat(morceaux)));
    return { Id: randomUUID(), Key: `${compartiment}/${nom}` };
  }

  private async copier(req: IncomingMessage): Promise<object> {
    const { bucketId, sourceKey, destinationKey } = await lireObjet(req);
    if (typeof bucketId !== "string" || typeof sourceKey !== "string" || typeof destinationKey !== "string") throw new Refus(400, "InvalidRequest", "Il manque le fichier à copier.");
    const source = this.chemin(bucketId, sourceKey);
    const objet = await this.trouver(req, bucketId, sourceKey);
    await this.inscrire(req, bucketId, destinationKey, objet.metadata, (vers) => copyFile(source, vers));
    return { Key: `${bucketId}/${destinationKey}` };
  }

  private async retirer(req: IncomingMessage, compartiment: string): Promise<object> {
    const { prefixes } = await lireObjet(req);
    if (!Array.isArray(prefixes) || !prefixes.every((p): p is string => typeof p === "string" && nomPermis(p))) throw new Refus(400, "InvalidKey", "Invalid key");
    if (prefixes.length === 0) return [];
    // Les guillemets : un nom permis n'en contient pas.
    const retires = await this.table(req, "DELETE", `?bucket_id=eq.${compartiment}&name=in.(${prefixes.map((p) => encodeURIComponent(`"${p}"`)).join(",")})`);
    await Promise.all(retires.map((o) => rm(this.chemin(compartiment, o.name), { force: true })));
    return retires;
  }

  private async envoyer(res: ServerResponse, compartiment: string, nom: string, type: string): Promise<void> {
    const chemin = this.chemin(compartiment, nom);
    // catch-attendu : un fichier absent du disque est un fichier introuvable.
    const infos = await stat(chemin).catch(() => null);
    if (!infos?.isFile()) throw introuvable();
    res.writeHead(200, { "content-type": type, "content-length": infos.size, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "access-control-allow-origin": "*" });
    await new Promise<void>((rendre, refuser) => {
      const lecture = createReadStream(chemin);
      lecture.once("error", refuser);
      res.once("close", () => {
        lecture.destroy();
        rendre();
      });
      lecture.pipe(res);
    });
  }

  private async jouer(req: IncomingMessage, res: ServerResponse, adresse: string): Promise<object | null> {
    const demande = lireLaDemande(req.method ?? "GET", adresse);
    if (!demande) throw new Refus(501, "not_implemented", "Ce geste n'existe pas sur cet ordinateur.");
    switch (demande.geste) {
      case "deposer":
        return this.deposer(req, demande.compartiment, demande.nom);
      case "copier":
        return this.copier(req);
      case "retirer":
        return this.retirer(req, demande.compartiment);
      case "signer": {
        const { expiresIn } = await lireObjet(req);
        const objet = await this.trouver(req, demande.compartiment, demande.nom);
        const type = objet.metadata?.mimetype ?? "application/octet-stream";
        return { signedURL: signerLAdresse(demande.compartiment, demande.nom, type, typeof expiresIn === "number" ? expiresIn : 60, this.o.cle, Math.floor(Date.now() / 1000)) };
      }
      case "lire": {
        const objet = await this.trouver(req, demande.compartiment, demande.nom);
        await this.envoyer(res, demande.compartiment, demande.nom, objet.metadata?.mimetype ?? "application/octet-stream");
        return null;
      }
      case "lire-signe": {
        const type = typeOuvertPar(demande.jeton, demande.compartiment, demande.nom, this.o.cle, Math.floor(Date.now() / 1000));
        if (!type) throw new Refus(400, "InvalidJWT", "Cette adresse a expiré.");
        await this.envoyer(res, demande.compartiment, demande.nom, type);
        return null;
      }
    }
  }

  async repondre(req: IncomingMessage, res: ServerResponse, adresse: string): Promise<void> {
    let code = 200;
    let corps: object | null;
    try {
      corps = await this.jouer(req, res, adresse);
    } catch (erreur) {
      if (!(erreur instanceof Refus)) throw erreur;
      req.resume();
      code = erreur.code;
      corps = { statusCode: String(erreur.code), error: erreur.quoi, message: erreur.message };
    }
    if (corps === null) return;
    res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(corps));
  }
}

async function lireObjet(req: IncomingMessage): Promise<Record<string, unknown>> {
  const morceaux: Buffer[] = [];
  let taille = 0;
  for await (const morceau of req as AsyncIterable<Buffer>) {
    if ((taille += morceau.length) > 1_000_000) throw new Refus(413, "Payload too large", "Demande trop longue.");
    morceaux.push(morceau);
  }
  try {
    const objet: unknown = JSON.parse(Buffer.concat(morceaux).toString("utf8"));
    if (typeof objet === "object" && objet !== null) return objet as Record<string, unknown>;
  } catch {
    // catch-attendu : un corps illisible est une demande mal faite, dite juste après.
  }
  throw new Refus(400, "InvalidRequest", "Demande illisible.");
}
