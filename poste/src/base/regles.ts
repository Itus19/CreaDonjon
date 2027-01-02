import { readFile } from "node:fs/promises";
import { empreinteDesRegles, sqlDesRegles, SQL_DE_L_EMPREINTE } from "../noyau/regles";
import type { Postgres } from "./postgres";

/** V5-71 (ADR 0236) — donner à la base les règles officielles de cette version de l'app. Rend faux si elle les avait déjà. */
export async function poserLesRegles(postgres: Postgres, fichier: string, avant: () => void): Promise<boolean> {
  const copie = await readFile(fichier, "utf8");
  if ((await postgres.sql(SQL_DE_L_EMPREINTE)).trim() === empreinteDesRegles(copie)) return false;
  avant();
  await postgres.sql(sqlDesRegles(copie));
  return true;
}
