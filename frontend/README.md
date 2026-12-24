# Frontend de la plateforme IoT

Application React, TypeScript et Vite. Utiliser Node.js 20.19+ (branche 20) ou 22.12+.

Depuis la racine du dépôt, sous PowerShell :

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Vite affiche l’adresse locale à ouvrir. Pour vérifier la compilation, lancer `npm.cmd run build` depuis `frontend/`.

| Route | Écran |
| --- | --- |
| `/` | Redirection vers la connexion ou l’accueil selon le rôle |
| `/admin` | Accueil de l’administration |
| `/admin/profils` | Liste et gestion des profils |
| `/admin/equipements` | Liste et gestion des équipements |
| `/admin/tableaux-de-bord` | Tableaux de bord |
| `/app` | Pages de l’utilisateur |
| `/login` | Formulaire de connexion |

Le socle PIOT-22 utilise des écrans d’attente pour les modules à intégrer. Les routes `/admin` et leurs sous-routes sont accessibles dans le frontend avec le rôle `admin`. L’espace `/app` requiert une session.

## Configuration de l’API (PIOT-52)

Lorsque FastAPI est disponible, créer un fichier `.env.local` dans le dossier `frontend/`.

```env
VITE_API_BASE_URL=http://localhost:8000
```

Cette URL est un exemple. La remplacer par l’adresse réelle de l’API et inclure son préfixe si nécessaire, par exemple `/api`. Redémarrer Vite après toute modification.

Le client ajoute l’en-tête `Authorization: Bearer <token>` quand un jeton JWT est disponible. Le jeton est conservé en mémoire et disparaît au rechargement de la page. Une réponse `401` efface le jeton utilisé par la requête s’il est toujours actif. Une réponse `403` conserve le jeton.

## Connexion (PIOT-56)

Le formulaire utilise le contrat d’API suivant, à valider avec le backend lors de l’intégration.

| Requête | Données utilisées par le frontend |
| --- | --- |
| `POST /auth/login` | Envoie `email` et `password` en JSON, reçoit `access_token` |
| `GET /auth/me` | Envoie le jeton Bearer et lit le rôle `admin` ou `user` |

Une réponse `401` à une requête authentifiée ou une déconnexion ramène l’utilisateur au formulaire. L’API contrôle les permissions sur les données et les opérations.

## Profils d’équipements (PIOT-30)

Le formulaire gère le type, le protocole, les clés de données et le mapping via `/profiles`. Saisir le mapping sous forme d’objet JSON. `{}` représente un mapping vide.

## Équipements (PIOT-58)

Rattacher chaque équipement à un profil existant. La page affiche le jeton généré par `/devices` et l’état de connexion renvoyé par l’API. Utiliser **Actualiser** pour demander l’état le plus récent.
