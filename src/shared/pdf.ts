// Préparation de pdf.js, à importer AVANT tout autre module pdf.js.
// - le « worker » (fil de calcul séparé) qui analyse les PDF est servi par l'app elle-même (hors ligne) ;
// - le composant de visionneuse (pdf_viewer.mjs) lit pdf.js dans `globalThis.pdfjsLib`.
import * as pdfjsLib from "pdfjs-dist";
// `?url` : Vite copie le fichier dans le build et nous donne son adresse.
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * Netteté : pdf.js dessine chaque page à la densité de l'écran (devicePixelRatio).
 * Avec la mise à l'échelle Windows à 125 % (ratio 1,25), le canvas est légèrement redimensionné
 * par le navigateur et la page tombe entre deux pixels : le texte paraît flou.
 * On dessine donc au moins en 2× : réduire une image plus fine donne un texte net.
 * pdf.js plafonne toujours la taille des canvas (limitCanvas) : pas de risque mémoire.
 */
const RATIO_MINIMUM = 2;
class OutputScaleNette extends pdfjsLib.OutputScale {
  constructor() {
    super();
    const ratio = Math.max(RATIO_MINIMUM, globalThis.devicePixelRatio || 1);
    this.sx = ratio;
    this.sy = ratio;
  }
}

// La visionneuse lit ses outils dans globalThis.pdfjsLib : on lui donne la version nette.
(globalThis as unknown as { pdfjsLib: typeof pdfjsLib }).pdfjsLib = { ...pdfjsLib, OutputScale: OutputScaleNette };

export { pdfjsLib };
