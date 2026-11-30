// Filet de sécurité : si un écran plante, on affiche un message au lieu d'une page blanche.
// React n'offre ce mécanisme (« error boundary ») qu'avec un composant classe.
import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Quand cette valeur change (ex. la page affichée), l'erreur est oubliée et l'écran réessaie. */
  cleReinitialisation: string;
}

export class FiletErreur extends Component<Props, { erreur: Error | null }> {
  state = { erreur: null as Error | null };

  // Appelée par React quand un composant enfant lève une erreur pendant l'affichage.
  static getDerivedStateFromError(erreur: Error) {
    return { erreur };
  }

  componentDidUpdate(precedentes: Props) {
    if (this.state.erreur && precedentes.cleReinitialisation !== this.props.cleReinitialisation) {
      this.setState({ erreur: null });
    }
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <main role="alert" style={{ padding: 40, display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
        <h1 style={{ fontSize: 28 }}>Cet écran n'a pas pu s'afficher</h1>
        <p className="gris" style={{ margin: 0 }}>
          Ta bibliothèque et ta progression ne sont pas touchées. Détail technique : {this.state.erreur.message}
        </p>
        <a href="#/" className="btn btn-encre">Retour à l'accueil</a>
      </main>
    );
  }
}
