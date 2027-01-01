import { ApiError } from '../api/client';

const messages: Partial<Record<number, string>> = {
  403: 'Vous n’avez pas l’autorisation d’envoyer cette commande.',
  404: 'Cet équipement est introuvable. Actualisez la liste.',
  409: 'Cet équipement n’est plus configuré comme actionneur.',
  422: 'La commande ne correspond pas au mapping du profil. Vérifiez sa configuration.',
  503: 'Le broker MQTT est indisponible. Réessayez plus tard.',
};

export function commandErrorMessage(error: unknown): string {
  return (error instanceof ApiError && messages[error.status]) || 'Impossible de vérifier l’envoi de la commande.';
}
