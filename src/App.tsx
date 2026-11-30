// Composant racine : choisit l'écran selon l'état de l'app, puis les routes.
import { Route, Routes, useLocation } from "react-router";
import { FiletErreur } from "./app/FiletErreur";
import { BibliothequeProvider, useBibliotheque } from "./app/BibliothequeContext";
import { Layout } from "./app/Layout";
import { Accueil } from "./features/library/Accueil";
import { Bienvenue } from "./features/library/Bienvenue";
import { PageListe } from "./features/library/ListeChapitres";
import { PageCours } from "./features/library/PageCours";
import { Lecteur } from "./features/reader/Lecteur";
import { Import } from "./features/importer/Import";
import { Palette } from "./features/search/Palette";
import { Reglages } from "./features/settings/Reglages";

export default function App() {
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
      {/* Palette Ctrl+K : présente sur tous les écrans, y compris le lecteur. */}
      <Palette />
      <Import />
      {/* Changer de page réessaie l'affichage après une erreur. */}
      <FiletErreur cleReinitialisation={pathname}>
      <Routes>
      <Route element={<Layout />}>
        <Route index element={<Accueil />} />
        <Route path="cours/:id" element={<PageCours />} />
        <Route path="liste/:type" element={<PageListe />} />
        <Route path="reglages" element={<Reglages />} />
      </Route>
      {/* Le lecteur occupe toute la fenêtre : pas de barre latérale. */}
      <Route path="chapitre/:id" element={<Lecteur />} />
      </Routes>
      </FiletErreur>
    </>
  );
}
