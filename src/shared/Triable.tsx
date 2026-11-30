// Liste réordonnable par glisser-déposer, à la souris ET au clavier (bibliothèque dnd-kit).
// Clavier : Tab jusqu'à la poignée ⠿, Espace pour saisir, flèches pour déplacer, Espace pour déposer, Échap pour annuler.
import { createContext, useContext, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Icone } from "./ui";

interface Props {
  ids: number[];
  /** Nom lisible d'un élément, pour les annonces au lecteur d'écran. */
  nom: (id: number) => string;
  /** Appelée avec le nouvel ordre complet après un déplacement. */
  onReordonner: (ids: number[]) => void | Promise<void>;
  /** Disposition en grille (cartes) plutôt qu'en liste verticale. */
  grille?: boolean;
  rendu: (id: number) => ReactNode;
}

export function ListeTriable({ ids, nom, onReordonner, grille = false, rendu }: Props) {
  // Ordre affiché, mis à jour tout de suite au dépôt (sans attendre la base) : pas de saut visuel.
  const [ordre, setOrdre] = useState(ids);
  // Quand la base renvoie un nouvel ordre (ou des éléments ajoutés / retirés), on s'aligne dessus.
  // On compare le contenu (`cle`) et non le tableau, recréé à chaque affichage.
  const cle = ids.join(",");
  useEffect(() => setOrdre(cle ? cle.split(",").map(Number) : []), [cle]);

  const capteurs = useSensors(
    // 5 px de mouvement avant de commencer : un simple clic sur la poignée ne déclenche pas de glisser.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function deposer({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const nouvelOrdre = arrayMove(ordre, ordre.indexOf(Number(active.id)), ordre.indexOf(Number(over.id)));
    setOrdre(nouvelOrdre);
    void onReordonner(nouvelOrdre);
  }

  const position = (id: string | number) => ordre.indexOf(Number(id)) + 1;
  return (
    <DndContext
      sensors={capteurs}
      collisionDetection={closestCenter}
      onDragEnd={deposer}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "Pour déplacer cet élément, appuie sur Espace ou Entrée, puis utilise les flèches. Espace pour déposer, Échap pour annuler.",
        },
        announcements: {
          onDragStart: ({ active }) => `${nom(Number(active.id))} saisi, position ${position(active.id)} sur ${ordre.length}.`,
          onDragOver: ({ active, over }) => (over ? `${nom(Number(active.id))} : position ${position(over.id)} sur ${ordre.length}.` : undefined),
          onDragEnd: ({ active, over }) => (over ? `${nom(Number(active.id))} déposé en position ${position(over.id)}.` : "Déplacement annulé."),
          onDragCancel: ({ active }) => `Déplacement de ${nom(Number(active.id))} annulé.`,
        },
      }}
    >
      <SortableContext items={ordre} strategy={grille ? rectSortingStrategy : verticalListSortingStrategy}>
        {ordre.map((id) => (
          <ElementTriable key={id} id={id}>
            {rendu(id)}
          </ElementTriable>
        ))}
      </SortableContext>
    </DndContext>
  );
}

// Le contexte transmet à la poignée les propriétés de glisser de son élément.
const ContextePoignee = createContext<ButtonHTMLAttributes<HTMLButtonElement>>({});

function ElementTriable({ id, children }: { id: number; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        position: "relative",
        zIndex: isDragging ? 10 : undefined,
        opacity: isDragging ? 0.85 : undefined,
      }}
    >
      <ContextePoignee.Provider value={{ ...attributes, ...listeners }}>{children}</ContextePoignee.Provider>
    </div>
  );
}

/** Poignée ⠿ à placer dans l'élément : c'est elle qu'on saisit (souris ou clavier). */
export function Poignee({ libelle }: { libelle: string }) {
  const proprietes = useContext(ContextePoignee);
  return (
    <button
      type="button"
      className="btn btn-icone btn-fantome"
      style={{ width: 28, height: 32, color: "var(--gris)", cursor: "grab", touchAction: "none" }}
      aria-label={`Déplacer ${libelle}`}
      {...proprietes}
      // Dans un <summary>, un clic sur la poignée ne doit pas plier / déplier la section.
      onClick={(e) => e.preventDefault()}
    >
      <Icone nom="poignee" taille={16} />
    </button>
  );
}
