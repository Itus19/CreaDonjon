"use client";

import type { ImgHTMLAttributes } from "react";
import { revelerImage } from "./revelerImage";

/**
 * V3.2-179 — une `<img>` qui sort de la brume une fois chargée, pour les
 * composants serveur qui ne peuvent pas poser de ref eux-mêmes (les images de
 * bloc du wiki, `PublicBlockView`).
 */
export default function ImageRevelee(props: ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- `alt` arrive par les props de l'appelant.
  return <img ref={revelerImage} {...props} />;
}
