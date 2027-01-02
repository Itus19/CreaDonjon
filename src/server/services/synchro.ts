import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Cote } from "@/lib/poste/cote";
import { passage } from "@/lib/poste/passage";
import { coteDuClient } from "@/lib/supabase/cote";
import { partiesAEchanger, type Sens, type VersionCourte } from "@/src/core/saves/synchro";
import { listSoloVersions } from "@/src/server/repos/gameSave";
import { commencer, estFini, quiDonne, recevoir, servir, travaux } from "@/src/server/services/descente";
import { lireLaSynchro } from "@/src/server/services/registreDeSynchro";

/**
 * V5-5 (ADR 0241) — l'échange que l'app installée mène seule : au lancement,
 * de temps en temps et à la fermeture. Elle suit les pas que le serveur lui
 * dit, d'une adresse à l'autre, et ne voit passer que des jetons. La machine
 * dit ses versions, la table les compare aux siennes, puis chaque partie
 * voyage comme dans une descente (`descente.ts`).
 */
type TypedClient = SupabaseClient<Database>;
const AUTRE: Readonly<Record<Cote, Cote>> = { table: "machine", machine: "table" };

export type Etape = "debut" | "comparer" | "pas" | "colis";
export type Suite =
  | { readonly fini: false; readonly cote: Cote; readonly etape: Etape; readonly jeton: string }
  /** Ce qui a bougé, pour le journal de l'app et pour relire une page d'accueil. */
  | { readonly fini: true; readonly echanges: readonly { readonly sens: Sens; readonly issue: string }[] };

const demandes = passage<{ userId: string; machine: readonly VersionCourte[]; calmeMs: number }>("synchro");
const RIEN: Suite = { fini: true, echanges: [] };

async function suiteDuTravail(jeton: string): Promise<Suite> {
  const t = travaux.regarder(jeton)!;
  return estFini(t) ? { fini: true, echanges: t.lignes.map(({ sens, issue }) => ({ sens, issue })) } : { fini: false, cote: quiDonne(t), etape: "pas", jeton };
}

/** Un pas. `null` : jeton inconnu, déjà pris, ou d'un autre compte. */
export async function avancer(client: TypedClient, userId: string, p: { etape: Etape; jeton?: string; calmeMs: number }): Promise<Suite | null> {
  const cote = coteDuClient(client);
  if (p.etape === "debut") {
    if (cote !== "machine") throw new Error("L'échange commence sur la machine.");
    const machine = (await listSoloVersions(client, userId)).filter((v) => v.tour > 0);
    return machine.length === 0 ? RIEN : { fini: false, cote: "table", etape: "comparer", jeton: demandes.deposer({ userId, machine, calmeMs: p.calmeMs }) };
  }
  if (!p.jeton) return null;
  if (p.etape === "comparer") {
    const demande = demandes.prendre(p.jeton);
    if (!demande || demande.userId !== userId || cote !== "table") return null;
    const table = await listSoloVersions(client, userId, demande.machine.map((v) => v.id));
    const taches = partiesAEchanger({ machine: demande.machine, table, registre: await lireLaSynchro(userId), maintenant: Date.now(), calmeMs: demande.calmeMs });
    return taches.length === 0 ? RIEN : suiteDuTravail(commencer(userId, taches, true));
  }
  if (p.etape === "pas") {
    const colis = await servir(client, userId, p.jeton);
    return colis === null ? null : { fini: false, cote: AUTRE[cote], etape: "colis", jeton: colis };
  }
  const travail = await recevoir(client, userId, p.jeton);
  return travail === null ? null : suiteDuTravail(travail);
}
