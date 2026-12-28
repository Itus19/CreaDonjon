import { z } from "zod";
import { DOSSIER_AZGAAR } from "./azgaar";
import { verrousDuGenerateur, type ReglagesDeCarte } from "./reglagesDeCarte";
import { zAzgaarExport } from "@/src/core/worldgen/azgaar/import";

/**
 * V4-244 (ADR 0191) — une graine donne une carte complète, sans réseau ni
 * fichier. Le générateur d'Azgaar tourne dans un cadre caché et isolé ; il rend
 * le même export que son bouton « Full JSON », que l'import sait déjà lire.
 */

/** Ce que `scripts/azgaar/pont.js` envoie. */
const zMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("azgaar:carte"), json: z.string() }),
  z.object({ type: z.literal("azgaar:erreur"), message: z.string() }),
]);

export type DemandeDeCarte = {
  graine: number;
  /** La taille du dessin, en points. Une autre taille donne un autre monde, à graine égale. */
  largeur?: number;
  hauteur?: number;
  /** Ce qui est choisi plutôt que tiré de la graine (V4-246). */
  reglages?: ReglagesDeCarte;
  /** Au-delà, la génération échoue. */
  delaiMs?: number;
  signal?: AbortSignal;
};

/** L'adresse du générateur pour une graine, une taille et des réglages. */
export function adresseDuGenerateur({ graine, largeur = 1536, hauteur = 722, reglages = {} }: DemandeDeCarte): string {
  const parametres = new URLSearchParams({ seed: String(graine), width: String(largeur), height: String(hauteur) });
  const verrous = verrousDuGenerateur(reglages);
  if (Object.keys(verrous).length > 0) parametres.set("verrous", JSON.stringify(verrous));
  return `${DOSSIER_AZGAAR}/index.html?${parametres}`;
}

/** Relit l'export reçu : c'est une donnée venue d'un code tiers. Lève une erreur s'il ne se lit pas. */
export function lireLExport(json: string): unknown {
  const carte: unknown = JSON.parse(json);
  zAzgaarExport.parse(carte);
  return carte;
}

export function genererLaCarte(demande: DemandeDeCarte): Promise<unknown> {
  const { largeur = 1536, hauteur = 722, delaiMs = 60_000, signal } = demande;
  return new Promise((rendre, echouer) => {
    if (signal?.aborted) return echouer(signal.reason);
    const cadre = document.createElement("iframe");
    // Sans `allow-same-origin` : ni la session, ni le stockage, ni la page de l'app ne lui sont ouverts.
    cadre.setAttribute("sandbox", "allow-scripts");
    cadre.setAttribute("aria-hidden", "true");
    cadre.tabIndex = -1;
    cadre.style.cssText = `position:fixed;left:-99999px;top:0;width:${largeur}px;height:${hauteur}px;border:0`;
    cadre.src = adresseDuGenerateur(demande);

    // Le générateur signale aussi des erreurs sans gravité : elles ne servent qu'à expliquer un échec.
    const erreurs: string[] = [];
    const ranger = () => {
      clearTimeout(minuterie);
      window.removeEventListener("message", ecouter);
      signal?.removeEventListener("abort", annuler);
      cadre.remove();
    };
    const annuler = () => {
      ranger();
      echouer(signal?.reason);
    };
    const ecouter = (e: MessageEvent) => {
      // Un cadre isolé a « null » pour origine : c'est sa fenêtre qui l'identifie.
      if (e.source !== cadre.contentWindow) return;
      const message = zMessage.safeParse(e.data);
      if (!message.success) return;
      if (message.data.type === "azgaar:erreur") return void erreurs.push(message.data.message);
      ranger();
      try {
        rendre(lireLExport(message.data.json));
      } catch (erreur) {
        echouer(erreur);
      }
    };
    const minuterie = setTimeout(() => {
      ranger();
      echouer(new Error(`Aucune carte après ${Math.round(delaiMs / 1000)} s.${erreurs.length > 0 ? ` Erreurs du générateur : ${erreurs.slice(0, 5).join(" ; ")}` : ""}`));
    }, delaiMs);

    window.addEventListener("message", ecouter);
    signal?.addEventListener("abort", annuler);
    document.body.append(cadre);
  });
}
