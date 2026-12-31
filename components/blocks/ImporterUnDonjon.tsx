"use client";

import { useRef, useState } from "react";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { ajouterLesSalles, lireUnDonjon, OCTETS_D_UN_DONJON, type DonjonImporte, type RefusDeDonjon } from "@/src/core/worldgen/lieu/donjonImporte";
import type { RoomsBlockData } from "@/src/core/schemas/blocks/rooms";

const REFUS: Record<RefusDeDonjon, string> = {
  trop_gros: "Ce fichier est trop gros (200 ko au plus).",
  illisible: "Ce fichier n'est pas un JSON lisible. Dans One Page Dungeon, exporte en JSON.",
  pas_un_donjon: "Ce fichier n'est pas un donjon de One Page Dungeon : on n'y trouve ni salles ni portes attendues.",
  sans_salle: "Ce donjon n'a aucune salle, seulement des couloirs.",
  trop_de_salles: "Ce donjon a plus de 40 salles, la limite d'un lieu.",
  plus_de_place: "Avec les pièces déjà écrites, ce lieu dépasserait 40 pièces.",
};

const metres = (n: number) => n.toLocaleString("fr-FR");
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/**
 * V5-63 — le fichier JSON de One Page Dungeon, lu dans le navigateur, puis un
 * aperçu : rien n'est écrit avant « Ajouter ces salles », et l'écriture passe
 * par l'enregistrement ordinaire du bloc (Zod, `canEditEntity`).
 */
export default function ImporterUnDonjon({ data, onChange, onFermer }: { data: RoomsBlockData; onChange: (d: RoomsBlockData) => void; onFermer: () => void }) {
  const choisir = useRef<HTMLInputElement>(null);
  const [donjon, setDonjon] = useState<DonjonImporte | null>(null);
  const [refus, setRefus] = useState<RefusDeDonjon | null>(null);

  const lire = async (fichier: File | undefined) => {
    if (!fichier) return;
    // Un fichier trop gros n'est même pas chargé.
    const lu = fichier.size > OCTETS_D_UN_DONJON ? ({ ok: false, raison: "trop_gros" } as const) : lireUnDonjon(await fichier.text());
    setDonjon(lu.ok ? lu.donjon : null);
    setRefus(lu.ok ? null : lu.raison);
  };

  const ajout = donjon && ajouterLesSalles(data, donjon);
  const message = refus ?? (ajout && !ajout.ok ? ajout.raison : null);

  return (
    <div className="flex flex-col gap-2 rounded-md border border-accent/50 p-3 text-sm" data-testid="importer-un-donjon">
      <p className="text-xs text-ink-soft">
        Un donjon dessiné dans One Page Dungeon (watabou), exporté en JSON : ses salles, leurs dimensions et leurs portes deviennent des pièces de ce lieu.
      </p>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {REFUS[message]} Rien n&apos;a été écrit.
        </p>
      )}
      {donjon && ajout?.ok && (
        <>
          <p className="text-ink">
            <span className="font-semibold">{donjon.titre || "Donjon sans titre"}</span> : {pluriel(donjon.salles.length, "salle")}
            {data.rooms.length > 0 && `, à la suite ${data.rooms.length > 1 ? `des ${data.rooms.length} pièces déjà écrites, qui ne changent pas` : "de la pièce déjà écrite, qui ne change pas"}`}.
          </p>
          <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-md bg-panel-sunken p-2 text-xs">
            {donjon.salles.map((s, k) => (
              <li key={k}>
                <span className="font-medium text-ink">{ajout.noms[k]}</span>{" "}
                <span className="text-ink-muted">
                  {metres(s.size.w)} × {metres(s.size.d)} m · {pluriel(s.portes.length, "porte")}
                  {s.portes.some((p) => p.vers === null) && " · donne dehors"}
                </span>
                {s.description && <span className="block text-ink-soft">{s.description}</span>}
              </li>
            ))}
          </ul>
          {donjon.salles.some((s) => s.description) && (
            <p className="text-xs text-ink-soft">Les notes du dessin deviennent les descriptions : qui voit ce bloc les lit. Si elles en disent trop, réserve le bloc au MJ ou corrige-les.</p>
          )}
          {donjon.secrets.length > 0 && (
            <p className="text-xs text-ink-soft">
              Passages secrets, qui ne seront pas écrits ici (à noter dans un bloc réservé au MJ) :{" "}
              {donjon.secrets.map(([a, b]) => `${ajout.noms[a]} et ${ajout.noms[b]}`).join(" ; ")}.
            </p>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {donjon && ajout?.ok && (
          <BoutonPetit
            onClick={() => {
              onChange(ajout.data);
              onFermer();
            }}
          >
            Ajouter ces salles
          </BoutonPetit>
        )}
        <BoutonPetit onClick={() => choisir.current?.click()}>{donjon || refus ? "Choisir un autre fichier" : "Choisir le fichier"}</BoutonPetit>
        <BoutonPetit onClick={onFermer}>Annuler</BoutonPetit>
      </div>
      <input
        ref={choisir}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Fichier du donjon"
        onChange={(e) => {
          void lire(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
