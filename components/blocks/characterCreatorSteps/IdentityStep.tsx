"use client";

import PronomsField from "@/components/blocks/PronomsField";
import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import Dropdown from "@/components/shared/Dropdown";
import FoiField from "./FoiField";
import { BirthFields, NameFields, GENDER_OPTIONS, genderDropdownValue } from "../CharacterSheetHeader";

/**
 * Etape « Identite » de l'assistant de creation (V3-Z1) : qui est le
 * personnage, avant ce qu'il sait faire. Prénom, nom, genre, pronoms et naissance, aucun obligatoire —
 * l'etape se passe sans rien remplir, et un personnage sans age reste un
 * personnage valide (`age`, `gender`, `pronouns` sont `.optional()` dans le
 * bloc). Memes controles que la rangee d'identite de `CharacterSheetHeader`,
 * importes plutot que recopies : on les retrouve au meme geste sur la fiche.
 */
export default function IdentityStep({
  character,
  patchCharacter,
  foi,
}: {
  character: CharacterBlockData;
  patchCharacter: (fields: Partial<CharacterBlockData>) => void;
  /** V4-326 : absente quand l'assistant ne demande pas la foi (fiche déjà en place : son infobox la dit). */
  foi?: { value: string; onChange: (foi: string) => void; fois: readonly FoiProposee[] };
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-muted">Qui est ce personnage ? Rien n&apos;est obligatoire ici : tout se complète plus tard sur la fiche.</p>
      <div className="flex flex-wrap items-start gap-3">
        <NameFields character={character} patchCharacter={patchCharacter} className="w-40" formulaire />
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-ink-muted">
          Genre
          <Dropdown
            size="md"
            value={genderDropdownValue(character.gender)}
            options={GENDER_OPTIONS}
            onChange={(v) =>
              patchCharacter({
                gender:
                  v === "custom"
                    ? { custom: typeof character.gender === "object" ? character.gender.custom : "" }
                    : (v as Exclude<CharacterBlockData["gender"], { custom: string } | undefined>),
              })
            }
            aria-label="Genre"
          />
          {typeof character.gender === "object" && (
            <input
              value={character.gender.custom}
              onChange={(e) => patchCharacter({ gender: { custom: e.target.value } })}
              placeholder="préciser…"
              aria-label="Genre personnalisé"
              className="w-32 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
            />
          )}
        </label>
        <PronomsField value={character.pronouns} onChange={(pronouns) => patchCharacter({ pronouns })} formulaire />
      </div>
      <BirthFields character={character} patchCharacter={patchCharacter} className="w-24" formulaire />
      {foi && <FoiField {...foi} />}
    </div>
  );
}
