// Préparation de pdf.js, à importer AVANT tout autre module pdf.js.
// - le « worker » (fil de calcul séparé) qui analyse les PDF est servi par l'app elle-même (hors ligne) ;
// - le composant de visionneuse (pdf_viewer.mjs) lit pdf.js dans `globalThis.pdfjsLib`.
import * as pdfjsLib from "pdfjs-dist";
// `?url` : Vite copie le fichier dans le build et nous donne son adresse.
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
(globalThis as unknown as { pdfjsLib: typeof pdfjsLib }).pdfjsLib = pdfjsLib;

export { pdfjsLib };
