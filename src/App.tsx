// Routes de l'app et composant racine (choix de l'écran selon l'état de l'app).
// Routeur « data » (createHashRouter) : c'est lui qui permet les transitions fluides entre écrans
// (View Transitions : l'ancien écran se fond dans le nouveau, ce qui ne change pas reste immobile).
import { createHashRouter, Outlet, useLocation } from "react-router";
import { BibliothequeProvider, useBibliotheque } from "./app/BibliothequeContext";
import { FiletErreur } from "./app/FiletErreur";
import { Layout } from "./app/Layout";
import { Accueil } from "./features/library/Accueil";
import { Bienvenue } from "./features/library/Bienvenue";
import { PageListe } from "./features/library/ListeChapitres";
import { PageCours } from "./features/library/PageCours";
import { Import } from "./features/importer/Import";
import { Lecteur } from "./features/reader/Lecteur";
import { Palette } from "./features/search/Palette";
import { Reglages } from "./features/settings/Reglages";

export const routeur = createHashRouter([
  {
    element: <App />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <Accueil /> },
          { path: "cours/:id", element: <PageCours /> },
          { path: "liste/:type", element: <PageListe /> },
          { path: "reglages", element: <Reglages /> },
        ],
      },
      // Le lecteur occupe toute la fenêtre : pas de barre latérale.
      { path: "chapitre/:id", element: <Lecteur /> },
    ],
  },
]);

function App() {
  return (
    <BibliothequeProvider>
      <Ecrans />
    </BibliothequeProvider>
  );
}

function Ecrans() {
  const { etat, arbre } = useBibliotheque();
  const { pathname } = useLocation();
  if (etat === "sans-dossier") return <Bienvenue />;
  if (etat === "introuvable") return <Bienvenue introuvable />;
  // Pendant le premier scan, on attend d'avoir quelque chose à montrer.
  if (etat === "chargement" && arbre.length === 0) return <p role="status" style={{ padding: 32 }}>Chargement de ta bibliothèque…</p>;

  return (
    <>
      {/* Palette Ctrl+K et import : présents sur tous les écrans, y compris le lecteur. */}
      <Palette />
      <Import />
      {/* Changer de page réessaie l'affichage après une erreur. */}
      <FiletErreur cleReinitialisation={pathname}>
        <Outlet />
      </FiletErreur>
    </>
  );
}
