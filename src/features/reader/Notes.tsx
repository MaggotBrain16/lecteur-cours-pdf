// Notes d'une fiche : bouton de l'en-tête du lecteur (avec le nombre de notes) et panneau latéral.
// Chaque note se modifie sur place (enregistrée en quittant le champ) ; les notes voyagent avec le téléphone.
import { useCallback, useEffect, useState } from "react";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { ajouterNote, lireNotes, modifierNote, supprimerNote } from "../../db/notes";
import { publierEtat } from "../partage/echangePc";
import { TEXTE_MAX, type Note } from "../sync/echange";
import { Icone } from "../../shared/ui";
import styles from "./Notes.module.css";

const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function BoutonNotes({ empreinte, titre }: { empreinte: string; titre: string }) {
  const { arbreComplet } = useBibliotheque();
  const [ouvert, setOuvert] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);

  const relire = useCallback(() => lireNotes(empreinte).then(setNotes), [empreinte]);
  // Relu aussi quand la bibliothèque change : une note arrivée du téléphone apparaît.
  useEffect(() => void relire(), [relire, arbreComplet]);

  const apres = async () => {
    await relire();
    await publierEtat().catch(() => {});
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-icone"
        aria-expanded={ouvert}
        aria-label={`Notes (${notes.length})`}
        title="Notes de la fiche"
        style={{ position: "relative" }}
        onClick={() => setOuvert(!ouvert)}
      >
        <Icone nom="note" taille={20} />
        {notes.length > 0 && <span className={styles.compte}>{notes.length}</span>}
      </button>
      {ouvert && (
        <aside className={`carte ${styles.panneau}`} aria-label="Notes de la fiche">
          <header className={styles.entete}>
            <h2>Notes</h2>
            <button type="button" className="btn btn-icone btn-fantome" aria-label="Fermer les notes" onClick={() => setOuvert(false)}>
              <Icone nom="croix" />
            </button>
          </header>
          <p className={`gris ${styles.titre}`}>{titre}</p>
          <div className={styles.liste}>
            {notes.length === 0 && <p className="gris">Aucune note pour l'instant.</p>}
            {notes.map((n) => (
              <NoteModifiable key={n.id} note={n} onChange={apres} />
            ))}
          </div>
          <NouvelleNote empreinte={empreinte} onAjout={apres} />
        </aside>
      )}
    </>
  );
}

function NoteModifiable({ note, onChange }: { note: Note; onChange: () => Promise<void> }) {
  const [texte, setTexte] = useState(note.texte);
  useEffect(() => setTexte(note.texte), [note.texte]);
  return (
    <div className={styles.note}>
      <textarea
        value={texte}
        maxLength={TEXTE_MAX}
        aria-label="Texte de la note"
        rows={Math.min(10, Math.max(2, texte.split("\n").length))}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={() => texte !== note.texte && void modifierNote(note, texte).then(onChange)}
      />
      <div className={styles.pied}>
        <span className="gris">{date.format(note.modifieLe)}</span>
        <button
          type="button"
          className="btn btn-icone btn-fantome"
          aria-label="Supprimer la note"
          title="Supprimer la note"
          onClick={() => void supprimerNote(note).then(onChange)}
        >
          <Icone nom="croix" taille={16} />
        </button>
      </div>
    </div>
  );
}

function NouvelleNote({ empreinte, onAjout }: { empreinte: string; onAjout: () => Promise<void> }) {
  const [texte, setTexte] = useState("");
  async function ajouter() {
    if (!texte.trim()) return;
    await ajouterNote(empreinte, texte.trim());
    setTexte("");
    await onAjout();
  }
  return (
    <div className={styles.nouvelle}>
      <textarea
        value={texte}
        maxLength={TEXTE_MAX}
        rows={3}
        placeholder="Nouvelle note… (Ctrl + Entrée pour ajouter)"
        aria-label="Nouvelle note"
        onChange={(e) => setTexte(e.target.value)}
        onKeyDown={(e) => {
          if (e.ctrlKey && e.key === "Enter") void ajouter();
        }}
      />
      <button type="button" className="btn btn-encre" disabled={!texte.trim()} onClick={() => void ajouter()}>
        <Icone nom="plus" /> Ajouter
      </button>
    </div>
  );
}
