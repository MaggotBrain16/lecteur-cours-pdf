// Lecteur PDF — version provisoire : il est construit dans la branche feat/lecteur-pdf.
import { Link, useParams } from "react-router";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { situerChapitre } from "../library/arbre";

export function Lecteur() {
  const { id } = useParams();
  const { arbre } = useBibliotheque();
  const position = situerChapitre(arbre, Number(id));
  return (
    <main style={{ padding: 32 }}>
      <Link to={position ? `/cours/${position.cours.id}` : "/"}>‹ Retour</Link>
      <h1>{position?.chapitre.titre ?? "Chapitre introuvable"}</h1>
    </main>
  );
}
