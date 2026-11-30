// Écrans affichés avant la bibliothèque : premier lancement, ou dossier introuvable.
import { useBibliotheque } from "../../app/BibliothequeContext";
import { Icone } from "../../shared/ui";

export function Bienvenue({ introuvable = false }: { introuvable?: boolean }) {
  const { choisirDossier, racine } = useBibliotheque();
  return (
    <main
      style={{ minHeight: "100%", display: "grid", placeItems: "center", padding: 32 }}
    >
      <div className="carte" style={{ maxWidth: 560, padding: 40, display: "flex", flexDirection: "column", gap: 18 }}>
        <span className="mk" style={{ background: "var(--rose)", alignSelf: "flex-start", fontFamily: "'Bricolage Grotesque Variable'", fontWeight: 800, fontSize: 24 }}>
          Révisions
        </span>
        {introuvable ? (
          <>
            <h1 style={{ fontSize: 30 }}>Dossier introuvable</h1>
            <p className="gris" style={{ margin: 0 }}>
              Le dossier <strong>{racine}</strong> n'existe plus ou n'est pas accessible (clé USB débranchée, dossier
              renommé…). Ta progression est conservée : choisis à nouveau ton dossier de cours.
            </p>
          </>
        ) : (
          <>
            <h1 style={{ fontSize: 30 }}>Où sont tes cours ?</h1>
            <p className="gris" style={{ margin: 0 }}>
              Choisis le dossier qui contient tes cours, rangés ainsi : <strong>Cours › Sous-module › Chapitre.pdf</strong>.
              L'app le lit et se met à jour toute seule quand tu y ajoutes des fichiers. Elle ne modifie jamais tes PDF.
            </p>
          </>
        )}
        <button type="button" className="btn btn-encre" style={{ alignSelf: "flex-start" }} onClick={choisirDossier}>
          <Icone nom="dossier" /> Choisir mon dossier de cours
        </button>
      </div>
    </main>
  );
}
