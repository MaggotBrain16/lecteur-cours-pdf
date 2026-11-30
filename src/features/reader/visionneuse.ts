// Point d'accès unique au composant de visionneuse de pdf.js.
// L'import de "../../shared/pdf" en premier garantit que `globalThis.pdfjsLib` existe
// quand pdf_viewer.mjs est évalué (les modules sont exécutés dans l'ordre des imports).
import "../../shared/pdf";
export { EventBus, PDFFindController, PDFLinkService, PDFViewer } from "pdfjs-dist/web/pdf_viewer.mjs";
