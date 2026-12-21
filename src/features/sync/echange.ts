// Échanges entre le PC et le téléphone au-delà des fichiers : ordre de rangement, notes, déplacements.
//
//   PC → téléphone : l'« état » (ordre + notes), publié par l'app de bureau et servi sur /api/etat ;
//   téléphone → PC : des « opérations » envoyées sur /api/operations à chaque synchro.
// Le PC reste la référence : le téléphone applique l'état reçu, sauf ses propres changements pas encore envoyés.
//
// Fichier identique dans l'app de bureau et l'app mobile. Fonctions pures, testées dans echange.test.ts.

/** Une note attachée à une fiche (désignée par l'empreinte de sa version PC, comme le statut et le favori). */
export interface Note {
  /** Identifiant unique, créé par l'appareil qui écrit la note. */
  id: string;
  empreinte: string;
  texte: string;
  creeLe: number;
  /** Date de dernière modification (ms) : départage deux versions d'une même note. */
  modifieLe: number;
  /** Suppression « douce » : la suppression doit voyager jusqu'à l'autre appareil. */
  supprime: boolean;
}

/** Longueur maximale d'une note (une fiche de révision, pas un roman) : protège la base et le réseau. */
export const TEXTE_MAX = 10_000;

/** Ordre de rangement choisi à la main (glisser-déposer). Les dossiers sont désignés par leur nom sur le disque. */
export interface Ordre {
  cours: [nomDossier: string, ordre: number][];
  sousModules: [cours: string, sousModule: string, ordre: number][];
  chapitres: [cheminRelatif: string, ordre: number][];
}

export interface EtatPc {
  version: 1;
  notes: Note[];
  ordre: Ordre;
  /** Place des fiches dans leur module, lue par le PC dans le texte des PDF (vide si le PC est trop ancien). */
  positions: [cheminRelatif: string, position: number][];
}

export type Operation =
  | { type: "note"; note: Note }
  | { type: "ordre"; niveau: "cours"; cles: string[] }
  | { type: "ordre"; niveau: "sous_module"; cles: [string, string][] }
  | { type: "ordre"; niveau: "chapitre"; cles: string[] }
  /** Oublie l'ordre manuel de ces fiches : elles reprennent l'ordre du cours. */
  | { type: "ordre_cours"; cles: string[] }
  /** Fait par le serveur du PC lui-même (src-tauri/src/partage.rs) : la fiche est désignée par son empreinte. */
  | { type: "deplacer"; empreinte: string; dossier: string[] };

/** Nouvelle note, prête à enregistrer. */
export function nouvelleNote(id: string, empreinte: string, texte: string, maintenant = Date.now()): Note {
  return { id, empreinte, texte: texte.slice(0, TEXTE_MAX), creeLe: maintenant, modifieLe: maintenant, supprime: false };
}

/** La version à garder quand deux appareils ont la même note : la plus récemment modifiée. */
export function plusRecente(locale: Note | undefined, recue: Note): Note {
  return !locale || recue.modifieLe > locale.modifieLe ? recue : locale;
}

/** Notes d'une fusion qu'il faut écrire en base (nouvelles ou plus récentes que la version locale). */
export function notesAEcrire(locales: Note[], recues: Note[]): Note[] {
  const parId = new Map(locales.map((n) => [n.id, n]));
  return recues.filter((n) => {
    const locale = parId.get(n.id);
    return !locale || n.modifieLe > locale.modifieLe;
  });
}

const estTexte = (v: unknown, max = 1000): v is string => typeof v === "string" && v.length <= max;
const estNombre = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Vérifie une note venue de l'autre appareil (jamais de confiance aveugle dans ce qui arrive du réseau). */
export function estNote(v: unknown): v is Note {
  if (typeof v !== "object" || v === null) return false;
  const n = v as Record<string, unknown>;
  return (
    estTexte(n.id, 100) && n.id.length > 0 &&
    estTexte(n.empreinte, 200) && n.empreinte.length > 0 &&
    estTexte(n.texte, TEXTE_MAX) &&
    estNombre(n.creeLe) && estNombre(n.modifieLe) &&
    typeof n.supprime === "boolean"
  );
}

/** Vérifie une opération reçue du téléphone (types, longueurs, au plus 2 000 clés). */
export function estOperation(v: unknown): v is Operation {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  if (o.type === "note") return estNote(o.note);
  if (o.type === "ordre_cours") return Array.isArray(o.cles) && o.cles.length <= 2000 && o.cles.every((c) => estTexte(c));
  if (o.type === "ordre") {
    if (!Array.isArray(o.cles) || o.cles.length > 2000) return false;
    if (o.niveau === "cours" || o.niveau === "chapitre") return o.cles.every((c) => estTexte(c));
    if (o.niveau === "sous_module") {
      return o.cles.every((c) => Array.isArray(c) && c.length === 2 && estTexte(c[0]) && estTexte(c[1]));
    }
  }
  return false;
}

/** Lit l'état reçu du PC ; ce qui est mal formé est ignoré plutôt que de faire échouer la synchro. */
export function lireEtat(v: unknown): EtatPc {
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const ordre = (typeof o.ordre === "object" && o.ordre !== null ? o.ordre : {}) as Record<string, unknown>;
  const liste = (x: unknown) => (Array.isArray(x) ? x : []);
  return {
    version: 1,
    notes: liste(o.notes).filter(estNote),
    ordre: {
      cours: liste(ordre.cours).filter((c): c is [string, number] => Array.isArray(c) && estTexte(c[0]) && estNombre(c[1])),
      sousModules: liste(ordre.sousModules).filter(
        (c): c is [string, string, number] => Array.isArray(c) && estTexte(c[0]) && estTexte(c[1]) && estNombre(c[2]),
      ),
      chapitres: liste(ordre.chapitres).filter(
        (c): c is [string, number] => Array.isArray(c) && estTexte(c[0]) && estNombre(c[1]),
      ),
    },
    positions: liste(o.positions).filter(
      (c): c is [string, number] => Array.isArray(c) && estTexte(c[0]) && estNombre(c[1]) && c[1] > 0,
    ),
  };
}
