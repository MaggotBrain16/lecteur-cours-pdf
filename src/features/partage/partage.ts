// Partage Wi-Fi avec l'app mobile : démarrage du serveur Rust (src-tauri/src/partage.rs) et code d'accès.
// Le code et l'état « actif » sont mémorisés : au lancement suivant, le partage redémarre tout seul
// et le téléphone se reconnecte sans rescanner le QR code.
import { invoke } from "@tauri-apps/api/core";
import { ecrireParametre, lireParametre } from "../../db/parametres";
import { publierEtat } from "./echangePc";

export interface InfoPartage {
  /** Ex. "http://192.168.1.20:47823". */
  url: string;
  code: string;
}

/** Partage en cours (null = arrêté) : Réglages l'affiche sans redémarrer le serveur. */
let actuel: InfoPartage | null = null;
export const partageActuel = () => actuel;

/** Code aléatoire de 12 caractères faciles à recopier (sans 0/O ni 1/I/L). */
function nouveauCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const octets = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(octets, (o) => alphabet[o % alphabet.length]).join("");
}

async function codeMemorise(): Promise<string> {
  const code = await lireParametre("partage_code");
  if (code) return code;
  const nouveau = nouveauCode();
  await ecrireParametre("partage_code", nouveau);
  return nouveau;
}

export async function demarrerPartage(racine: string): Promise<InfoPartage> {
  actuel = await invoke<InfoPartage>("demarrer_partage", { racine, code: await codeMemorise() });
  await ecrireParametre("partage_actif", "1");
  await publierEtat(); // ordre et notes, lus par le téléphone sur /api/etat
  return actuel;
}

export async function arreterPartage(): Promise<void> {
  await invoke("arreter_partage");
  actuel = null;
  await ecrireParametre("partage_actif", "0");
}

/** Nouveau code : le téléphone déjà associé devra rescanner le QR code. */
export async function changerCode(racine: string): Promise<InfoPartage> {
  await ecrireParametre("partage_code", nouveauCode());
  return demarrerPartage(racine);
}

/** Au lancement (ou au changement de dossier) : relance le partage s'il était actif. */
export async function relancerSiActif(racine: string): Promise<InfoPartage | null> {
  if ((await lireParametre("partage_actif")) !== "1") return null;
  return demarrerPartage(racine);
}

/** Contenu du QR code lu par l'app mobile. */
export function contenuQr(info: InfoPartage): string {
  return JSON.stringify({ app: "revisions", url: info.url, code: info.code });
}
