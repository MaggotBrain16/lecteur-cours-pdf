// Réglages › Téléphone : active le partage Wi-Fi et affiche le QR code à scanner avec l'app mobile.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useBibliotheque } from "../../app/BibliothequeContext";
import { arreterPartage, changerCode, contenuQr, demarrerPartage, partageActuel, type InfoPartage } from "./partage";
import styles from "../settings/Reglages.module.css";

export function SectionTelephone() {
  const { racine } = useBibliotheque();
  // Le partage est relancé au démarrage par BibliothequeContext : on affiche juste son état.
  const [info, setInfo] = useState<InfoPartage | null>(partageActuel);
  const [qr, setQr] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!info) return setQr(null);
    QRCode.toString(contenuQr(info), { type: "svg", margin: 1, width: 200 }).then((svg) =>
      setQr(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`),
    );
  }, [info]);

  async function agir(action: () => Promise<InfoPartage | null | void>) {
    setErreur(null);
    try {
      setInfo((await action()) ?? null);
    } catch (e) {
      setErreur(String(e));
    }
  }

  if (!racine) return null;
  return (
    <section className={`carte ${styles.bloc}`} aria-labelledby="r-telephone">
      <div>
        <h2 id="r-telephone">Téléphone</h2>
        <p className="gris">
          Partage tes cours en Wi-Fi avec l'app mobile Révisions. Le téléphone et le PC doivent être sur le même
          réseau. Le partage est en lecture seule et protégé par un code.
        </p>
      </div>
      {info ? (
        <div className={styles.dossier}>
          {qr && <img src={qr} width={160} height={160} alt="QR code de connexion pour l'app mobile" style={{ background: "#fff", borderRadius: 8 }} />}
          <div className={styles.dossierTexte}>
            <strong>Partage actif</strong>
            <span className="gris">Dans l'app mobile : Réglages › Connecter mon PC, puis scanne ce QR code.</span>
            <span className="gris">
              Ou saisis l'adresse <strong>{info.url}</strong> et le code <strong>{info.code}</strong>
            </span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={() => agir(arreterPartage)}>
                Arrêter le partage
              </button>
              <button type="button" className="btn btn-fantome" onClick={() => agir(() => changerCode(racine))}>
                Changer le code
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.dossier}>
          <div className={styles.dossierTexte}>
            <strong>Partage désactivé</strong>
            <span className="gris">Windows peut demander d'autoriser Révisions sur le pare-feu : accepte pour les réseaux privés.</span>
          </div>
          <button type="button" className="btn btn-encre" onClick={() => agir(() => demarrerPartage(racine))}>
            Activer le partage Wi-Fi
          </button>
        </div>
      )}
      {erreur && <p role="alert">{erreur}</p>}
    </section>
  );
}
