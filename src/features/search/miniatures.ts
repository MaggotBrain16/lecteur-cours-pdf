// Miniatures (image de la page 1) : fichiers WebP dans le dossier de données de l'app,
// jamais dans le dossier des cours. Affichées via le protocole « asset » de Tauri.
import { appLocalDataDir, sep } from "@tauri-apps/api/path";
import { convertFileSrc } from "@tauri-apps/api/core";
import { BaseDirectory, mkdir, remove, writeFile } from "@tauri-apps/plugin-fs";
import type { PDFDocumentProxy } from "pdfjs-dist";

const DOSSIER = "miniatures";
const LARGEUR = 240; // pixels : assez pour un affichage net jusqu'à ~120 px en écran haute densité

/** Chemin absolu du dossier des miniatures (à résoudre une fois au démarrage). */
export const dossierMiniatures: Promise<string> = appLocalDataDir().then((d) => `${d}${sep()}${DOSSIER}`);

/**
 * Adresse utilisable dans <img src>. `version` (date d'indexation) change à chaque ré-indexation :
 * le navigateur ne réutilise pas une ancienne image en cache.
 */
export function urlMiniature(dossier: string, empreinte: string, version: number): string {
  return `${convertFileSrc(`${dossier}${sep()}${empreinte}.webp`)}?v=${version}`;
}

/** Dessine la page 1 du PDF dans un canvas hors écran et l'enregistre en WebP. */
export async function creerMiniature(pdf: PDFDocumentProxy, empreinte: string): Promise<void> {
  const page = await pdf.getPage(1);
  const echelle = LARGEUR / page.getViewport({ scale: 1 }).width;
  const vue = page.getViewport({ scale: echelle });
  const canvas = new OffscreenCanvas(Math.ceil(vue.width), Math.ceil(vue.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport: vue }).promise;
  await enregistrer(canvas, empreinte);
}

/** Miniature d'un chapitre image : l'image réduite à LARGEUR pixels de large. */
export async function creerMiniatureImage(image: Blob, empreinte: string): Promise<void> {
  const bitmap = await createImageBitmap(image);
  const echelle = Math.min(1, LARGEUR / bitmap.width);
  const canvas = new OffscreenCanvas(Math.ceil(bitmap.width * echelle), Math.ceil(bitmap.height * echelle));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  await enregistrer(canvas, empreinte);
}

/** Enregistre le canvas en WebP dans le dossier des miniatures. */
async function enregistrer(canvas: OffscreenCanvas, empreinte: string): Promise<void> {
  const image = await canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
  await mkdir(DOSSIER, { baseDir: BaseDirectory.AppLocalData, recursive: true });
  await writeFile(`${DOSSIER}/${empreinte}.webp`, new Uint8Array(await image.arrayBuffer()), {
    baseDir: BaseDirectory.AppLocalData,
  });
}

/** Efface toutes les miniatures (ré-indexation complète). */
export async function effacerMiniatures(): Promise<void> {
  await remove(DOSSIER, { baseDir: BaseDirectory.AppLocalData, recursive: true }).catch(() => {
    // Dossier absent : rien à effacer.
  });
}
