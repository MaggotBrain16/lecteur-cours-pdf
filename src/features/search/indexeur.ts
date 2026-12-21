// Indexation en tâche de fond : pour chaque PDF pas encore traité,
// extrait le texte page par page (FTS5) et crée la miniature de la page 1.
import { join } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";
import { completerPositions, enregistrerTexte, lireAIndexer } from "../../db/texte";
import { pdfjsLib } from "../../shared/pdf";
import { estImage } from "../reader/communs";
import { creerMiniature, creerMiniatureImage } from "./miniatures";

/**
 * Rend la main à l'interface entre deux PDF (clics, défilement restent fluides).
 * `scheduler.yield()` plutôt que `setTimeout` : quand la fenêtre est réduite ou cachée, WebView2 ralentit
 * fortement les minuteries enchaînées, ce qui figeait l'indexation (mesuré : 14 s pour un PDF de 2 Ko).
 */
const pause = (): Promise<void> => {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return s?.yield ? s.yield() : new Promise((r) => setTimeout(r, 0));
};

/**
 * Traite toute la file. `progression(fait, total)` est appelée après chaque PDF.
 * À lancer via `fileUnique` (jamais deux indexations en parallèle).
 */
export async function indexerEnAttente(racine: string, progression: (fait: number, total: number) => void): Promise<void> {
  await completerPositions();
  const file = await lireAIndexer();
  for (let i = 0; i < file.length; i++) {
    const { empreinte, cheminRelatif } = file[i];
    progression(i, file.length);
    try {
      const donnees = await readFile(await join(racine, ...cheminRelatif.split("/")));
      // Image : pas de texte à extraire (pas d'OCR), seulement une miniature ; une image = 1 page.
      if (estImage(cheminRelatif)) {
        await creerMiniatureImage(new Blob([donnees]), empreinte).catch(() => {});
        await enregistrerTexte(empreinte, [], 1);
        await pause();
        continue;
      }
      const chargement = pdfjsLib.getDocument({ data: donnees });
      try {
        const pdf = await chargement.promise;
        const pages = await extraireTexte(pdf);
        await creerMiniature(pdf, empreinte).catch(() => {
          // Une miniature ratée n'empêche pas l'indexation : l'app affichera la page stylisée.
        });
        await enregistrerTexte(empreinte, pages, pdf.numPages);
      } finally {
        await chargement.destroy(); // libère la mémoire, même en cas d'erreur
      }
    } catch {
      // PDF illisible (protégé, endommagé, supprimé entre-temps) : marqué indexé sans texte pour ne pas boucler.
      // S'il a disparu, la prochaine synchro le retire de toute façon.
      await enregistrerTexte(empreinte, [], null);
    }
    await pause();
  }
  progression(file.length, file.length);
}

/** Texte de chaque page (index 0 = page 1). */
async function extraireTexte(pdf: pdfjsLib.PDFDocumentProxy): Promise<string[]> {
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const contenu = await page.getTextContent();
    // Chaque « item » est un morceau de texte ; hasEOL indique une fin de ligne.
    pages.push(
      contenu.items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
        .join("")
        .replace(/[ \t]+/g, " ")
        .trim(),
    );
    page.cleanup();
  }
  return pages;
}
