import { COORD_SCALE } from "@/src/core/schemas/blocks/mapGeometry";
import type { MapView } from "@/src/core/worldgen/mapView";
import type { SceneWeatherView } from "@/lib/solo/types";
import type { Camera, CartePreparee } from "@/lib/carte/dessinCarte";

/**
 * V3.2-143 (ADR 0133) — les calques posés sur la carte du monde : le groupe,
 * le brouillard de guerre adouci, la météo du moment (ADR 0116), la nuit et
 * les villes éclairées.
 *
 * Tout se calcule dans le navigateur, depuis la carte déjà reçue (V3.2-142)
 * et la scène déjà chargée avec la page : changer l'heure ou la météo ne fait
 * que redessiner, sans aucune requête.
 *
 * Le brouillard a trois états : l'inconnu reste noir (rien n'en a été
 * envoyé), le pays déjà vu est voilé, le pays en vue autour du groupe est net.
 */

export interface Calques {
  /** La page du lieu de la scène : le groupe se pose sur la ville qui la porte, si elle est connue. */
  locationId: string | null;
  /** Le lieu englobant de la scène (une auberge est dans une ville) : le groupe s'y pose si le lieu lui-même n'est pas une ville de la carte. */
  nearestCityName: string | null;
  hour: number;
  minute: number;
  weather: SceneWeatherView | null;
}

/** Jusqu'où, autour du groupe, le pays est « en vue » : sa cellule et ses voisines. */
export const EN_VUE_KM = 70;
/** Jusqu'où porte la météo du moment autour du groupe. */
export const METEO_KM = 250;

/**
 * La ville où se trouve le groupe, en unités de la carte : celle dont la page
 * est le lieu de la scène, sinon celle qui porte le nom de son lieu
 * englobant. `null` si ni l'un ni l'autre n'est une ville connue de la carte.
 */
export function positionDuGroupe(view: Pick<MapView, "sites">, locationId: string | null, nearestCityName: string | null = null): { x: number; y: number } | null {
  const site =
    (locationId !== null ? view.sites.find((s) => s.entityId === locationId) : undefined) ??
    (nearestCityName !== null ? view.sites.find((s) => s.name === nearestCityName) : undefined);
  return site ? { x: site.x / COORD_SCALE, y: site.y / COORD_SCALE } : null;
}

/**
 * La nuit, de 0 (plein jour) à 1 (nuit noire) : nuit de 21 h à 5 h, et une
 * heure et demie de crépuscule de chaque côté (5 h à 6 h 30, 19 h 30 à 21 h).
 */
export function obscurite(hour: number, minute: number): number {
  const h = (((hour + minute / 60) % 24) + 24) % 24;
  if (h >= 21 || h < 5) return 1;
  if (h < 6.5) return 1 - (h - 5) / 1.5;
  if (h < 19.5) return 0;
  return (h - 19.5) / 1.5;
}

export interface EffetsMeteo {
  /** Couverture nuageuse, 0 à 1. */
  nuages: number;
  /** Gouttes par 10 000 px², 0 sans pluie. */
  pluie: number;
  /** Flocons par 10 000 px², 0 sans neige. */
  neige: number;
  brume: boolean;
}

const NUAGES: Record<SceneWeatherView["sky"], number> = { clear: 0, hazy: 0.15, cloudy: 0.35, overcast: 0.55 };
const PLUIE: Partial<Record<SceneWeatherView["precipitation"], number>> = { drizzle: 6, rain: 14, downpour: 26, thunderstorm: 30, sleet: 10, hail: 12 };
const NEIGE: Partial<Record<SceneWeatherView["precipitation"], number>> = { snow: 14, sleet: 6 };

export function effetsMeteo(weather: SceneWeatherView | null): EffetsMeteo {
  if (!weather) return { nuages: 0, pluie: 0, neige: 0, brume: false };
  const orage = weather.precipitation === "thunderstorm" ? 0.15 : 0;
  return {
    nuages: Math.min(0.7, NUAGES[weather.sky] + orage),
    pluie: PLUIE[weather.precipitation] ?? 0,
    neige: NEIGE[weather.precipitation] ?? 0,
    brume: weather.fog,
  };
}

/** Un hasard stable : les gouttes et les flocons ne sautent pas d'une image à l'autre. */
function hasard(i: number, k: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

let texturesNuages: HTMLCanvasElement | null = null;

/** Une texture de nuages de 128 × 128, tirée une fois (bruit de valeur sur trois octaves), qui se répète sans couture. */
function textureNuages(): HTMLCanvasElement {
  if (texturesNuages) return texturesNuages;
  const n = 128;
  const c = document.createElement("canvas");
  c.width = n;
  c.height = n;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const img = ctx.createImageData(n, n);
  const valeur = (x: number, y: number, p: number) => {
    const g = (gx: number, gy: number) => hasard(((gx % p) + p) % p, (((gy % p) + p) % p) * 977);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
    const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let v = 0;
      let amp = 0.55;
      let total = 0;
      for (const p of [4, 8, 16]) {
        v += valeur((x / n) * p, (y / n) * p, p) * amp;
        total += amp;
        amp /= 2;
      }
      v /= total;
      const alpha = Math.max(0, Math.min(1, (v - 0.42) * 3.2));
      const i = (y * n + x) * 4;
      img.data[i] = 236;
      img.data[i + 1] = 240;
      img.data[i + 2] = 246;
      img.data[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  texturesNuages = c;
  return c;
}

/** Pose les calques sur la carte déjà dessinée par `dessinerCarte`, à la même caméra. */
export function dessinerCalques(
  ctx: CanvasRenderingContext2D,
  carte: CartePreparee,
  camera: Camera,
  largeur: number,
  hauteur: number,
  dpr: number,
  calques: Calques
): void {
  const { scale } = camera;
  const ox = camera.x - largeur / 2 / scale;
  const oy = camera.y - hauteur / 2 / scale;
  const ecran = (x: number, y: number) => [(x - ox) * scale, (y - oy) * scale] as const;
  const km = (k: number) => (k / carte.view.kmPerUnit) * scale;
  const groupe = positionDuGroupe(carte.view, calques.locationId, calques.nearestCityName);
  const nuit = obscurite(calques.hour, calques.minute);
  const meteo = effetsMeteo(calques.weather);

  // 1. Le brouillard : le pays déjà vu se voile, sauf autour du groupe.
  if (!carte.view.whole && groupe) {
    const [gx, gy] = ecran(groupe.x, groupe.y);
    ctx.save();
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -ox * scale * dpr, -oy * scale * dpr);
    ctx.clip(carte.connu);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const voile = ctx.createRadialGradient(gx, gy, km(EN_VUE_KM) * 0.7, gx, gy, km(EN_VUE_KM) * 1.3);
    voile.addColorStop(0, "rgba(14,16,22,0)");
    voile.addColorStop(1, "rgba(14,16,22,0.5)");
    ctx.fillStyle = voile;
    ctx.fillRect(0, 0, largeur, hauteur);
    ctx.restore();
  }
  // Le bord de l'inconnu s'estompe au lieu de trancher net.
  if (!carte.view.whole) {
    ctx.save();
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -ox * scale * dpr, -oy * scale * dpr);
    ctx.lineJoin = "round";
    for (const [largeurPx, alpha] of [
      [16, 0.22],
      [9, 0.35],
      [4, 0.6],
    ] as const) {
      ctx.strokeStyle = `rgba(22,24,29,${alpha})`;
      ctx.lineWidth = largeurPx / scale;
      ctx.stroke(carte.bordConnu);
    }
    ctx.restore();
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 2. La météo du moment, autour du groupe seulement.
  if (groupe && (meteo.nuages > 0 || meteo.pluie > 0 || meteo.neige > 0 || meteo.brume)) {
    const [gx, gy] = ecran(groupe.x, groupe.y);
    const rayon = km(METEO_KM);
    ctx.save();
    // Au-dessus du pays connu seulement : pas de nuages sur l'inconnu, qui reste noir.
    if (!carte.view.whole) {
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -ox * scale * dpr, -oy * scale * dpr);
      ctx.clip(carte.connu);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.beginPath();
    ctx.arc(gx, gy, rayon, 0, Math.PI * 2);
    ctx.clip();
    if (meteo.brume) {
      const brume = ctx.createRadialGradient(gx, gy, 0, gx, gy, rayon);
      brume.addColorStop(0, "rgba(225,230,236,0.45)");
      brume.addColorStop(1, "rgba(225,230,236,0)");
      ctx.fillStyle = brume;
      ctx.fillRect(0, 0, largeur, hauteur);
    }
    if (meteo.nuages > 0) {
      // Les nuages collent au pays : la texture suit la caméra, une tuile fait 120 unités de carte.
      const motif = ctx.createPattern(textureNuages(), "repeat");
      if (motif) {
        const tuile = 120 * scale;
        motif.setTransform(new DOMMatrix([tuile / 128, 0, 0, tuile / 128, -ox * scale, -oy * scale]));
        ctx.globalAlpha = meteo.nuages;
        ctx.fillStyle = motif;
        ctx.fillRect(0, 0, largeur, hauteur);
        ctx.globalAlpha = 1;
      }
    }
    const surface = (largeur * hauteur) / 10000;
    if (meteo.pluie > 0) {
      ctx.strokeStyle = "rgba(190,210,235,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < meteo.pluie * surface; i++) {
        const x = hasard(i, 1) * largeur;
        const y = hasard(i, 2) * hauteur;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2.5, y + 8);
      }
      ctx.stroke();
    }
    if (meteo.neige > 0) {
      ctx.fillStyle = "rgba(250,252,255,0.85)";
      ctx.beginPath();
      for (let i = 0; i < meteo.neige * surface; i++) {
        const x = hasard(i, 3) * largeur;
        const y = hasard(i, 4) * hauteur;
        const r = 0.8 + hasard(i, 5) * 1.2;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. La nuit, puis les villes éclairées par-dessus.
  if (nuit > 0) {
    ctx.fillStyle = `rgba(8,12,38,${0.55 * nuit})`;
    ctx.fillRect(0, 0, largeur, hauteur);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const s of carte.view.sites) {
      const [sx, sy] = ecran(s.x / COORD_SCALE, s.y / COORD_SCALE);
      if (sx < -40 || sy < -40 || sx > largeur + 40 || sy > hauteur + 40) continue;
      const r = (s.zone === "capitale" ? 22 : s.zone === "ville" ? 15 : 9) * Math.min(1.4, Math.max(0.6, scale / 1.2));
      const lueur = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      lueur.addColorStop(0, `rgba(255,190,110,${0.55 * nuit})`);
      lueur.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = lueur;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.restore();
  }
}

/** Le groupe : un jeton rouge cerclé de clair, posé après les noms, au-dessus de tout. */
export function dessinerGroupe(ctx: CanvasRenderingContext2D, carte: CartePreparee, camera: Camera, largeur: number, hauteur: number, dpr: number, calques: Calques): void {
  const groupe = positionDuGroupe(carte.view, calques.locationId, calques.nearestCityName);
  if (!groupe) return;
  const gx = (groupe.x - (camera.x - largeur / 2 / camera.scale)) * camera.scale;
  const gy = (groupe.y - (camera.y - hauteur / 2 / camera.scale)) * camera.scale;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.beginPath();
  ctx.arc(gx, gy, 9, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,250,240,0.9)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, gy, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#b8322a";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#2a1c12";
  ctx.stroke();
}
