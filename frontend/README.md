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
| `/` | Redirection vers `/admin` |
| `/admin` | Accueil de l’administration |
| `/admin/profils` | Profils |
| `/admin/equipements` | Équipements |
| `/admin/tableaux-de-bord` | Tableaux de bord |
| `/app` | Pages de l’utilisateur |
| `/login` | Point d’entrée de la connexion |

Le socle PIOT-22 utilise des écrans d’attente pour les modules à intégrer. Le client API et la gestion du JWT relèvent de PIOT-52. La connexion et la protection des routes relèvent de PIOT-56.

## Configuration de l’API (PIOT-52)

Lorsque FastAPI est disponible, créer un fichier `.env.local` dans le dossier `frontend/`.

```env
VITE_API_BASE_URL=http://localhost:8000
```

Cette URL est un exemple. La remplacer par l’adresse réelle de l’API et inclure son préfixe si nécessaire, par exemple `/api`. Redémarrer Vite après toute modification.

Le client ajoute l’en-tête `Authorization: Bearer <token>` quand un jeton JWT est disponible. Le jeton est conservé en mémoire et disparaît au rechargement de la page. Une réponse `401` efface le jeton utilisé par la requête s’il est toujours actif. Une réponse `403` conserve le jeton.