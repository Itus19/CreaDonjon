"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * V6-18 — le lien de l'application : la page visée n'est préchargée que
 * lorsqu'on s'en approche (survol, clavier, doigt posé), jamais parce que le
 * lien est à l'écran. Chaque préchargement est une requête au serveur, donc à
 * la base (`docs/QUOTAS.md`) : la fiche en lançait 54 à son arrivée.
 * `prefetch={false}` reste possible pour un lien qui ne doit rien précharger.
 */
export default function Lien({ prefetch, onMouseEnter, onFocus, onTouchStart, ...props }: ComponentProps<typeof NextLink>) {
  const [vise, setVise] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={prefetch ?? (vise ? null : false)}
      onMouseEnter={(e) => {
        setVise(true);
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        setVise(true);
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        setVise(true);
        onTouchStart?.(e);
      }}
    />
  );
}
