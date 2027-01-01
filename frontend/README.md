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
| `/admin` | Vue d’ensemble : équipements, alarmes actives, dernières mesures |
| `/admin/profils` | Liste et gestion des profils |
| `/admin/equipements` | Liste et gestion des équipements |
| `/admin/regles` | Gestion des règles d’alarme |
| `/admin/alarmes` | Alarmes actives et résolues |
| `/admin/tableaux-de-bord` | Éditeur de tableaux de bord |
| `/app` | Liste des pages attribuées ; toutes les pages pour un admin |
| `/app/:pageId` | Tableau de bord attribué, en lecture seule |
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

Le formulaire gère le type, le protocole, le format (JSON, XML ou CSV) et les mesures via `/profiles`. Chaque mesure a un nom, un chemin dans le message, un type, une unité et des limites. Un modèle de capteur préremplit ces champs. Décocher **Définir les mesures attendues** enregistre un mapping vide : les valeurs numériques sont gardées telles quelles.

## Équipements (PIOT-58)

Rattacher chaque équipement à un profil, ou garder **Détection automatique**. La page affiche le jeton généré par `/devices` et l’état de connexion renvoyé par l’API. Utiliser **Actualiser** pour demander l’état le plus récent.

## Commande d’un actionneur (PIOT-36)

Dans **Équipements**, choisir un actionneur et une clé dans **Commander un actionneur**, puis cliquer sur **ON** ou **OFF**. Pour un profil avec un mapping, les clés de type `boolean` apparaissent dans la liste. Avec un mapping vide, le widget propose les clés déclarées ou permet d’en saisir une si aucune n’est déclarée.

Pour un essai, utiliser un profil actionneur MQTT avec le mapping `{"power":{"path":"relay.on","type":"boolean"}}`. Lancer le [simulateur](../README.md#simulateur) en mode `--actuator` avec le jeton de l’équipement, puis choisir la commande `power`. Le message **Commande envoyée** indique que l’API a accepté l’envoi.

## État de l’actionneur (PIOT-60)

Après la sélection de l’actionneur et de la clé, le widget charge le dernier état enregistré et affiche son horodatage. Il affiche **Inconnu** si aucun état valide n’est disponible, puis **ON** pour `1` ou **OFF** pour `0`. Le WebSocket `/ws/telemetry` actualise l’état à chaque mesure correspondante. Une coupure conserve le dernier état connu et la reconnexion actualise la lecture enregistrée.

Le WebSocket utilise l’hôte et le préfixe de `VITE_API_BASE_URL`. Les boutons attendent l’ouverture de la première connexion ou l’expiration de son délai. Les commandes sont disponibles pendant la reconnexion. Pour tester, envoyer **ON**, puis **OFF** avec le simulateur actif et vérifier que le widget affiche chaque état renvoyé.

## Grille du tableau de bord (PIOT-39)

Dans **Tableaux de bord**, cliquer sur **Ajouter un widget** puis choisir un modèle. Déplacer une carte par son en-tête et la redimensionner par sa poignée dans le coin inférieur droit. **Position et taille** permet de régler les mêmes paramètres avec des champs numériques. **Supprimer** retire le widget.

La bibliothèque propose Valeur, Courbe, Barres, Historique, Jauge, Cadran, Réservoir, Batterie, Signal, Carte, Alarmes, Commande et Curseur. La carte utilise Leaflet et les fonds OpenStreetMap : elle demande une connexion Internet. La jauge et le curseur utilisent les limites du profil, ou 0 à 100 par défaut. Le curseur commande les clés numériques d’un actionneur.

Le widget **Commande** utilise les actionneurs existants et affiche leur état renvoyé. Chaque tableau de bord possède une disposition pour les écrans larges, moyens et étroits.

## Enregistrement des tableaux de bord (PIOT-40)

Dans **Tableaux de bord**, donner un nom au brouillon, ajouter les widgets, puis cliquer sur **Enregistrer**. Pour reprendre une page, la sélectionner dans **Tableaux de bord enregistrés** et cliquer sur **Ouvrir**. Les enregistrements suivants mettent à jour la page ouverte. **Nouveau** reprend avec un brouillon vide.

L’enregistrement conserve le nom, l’ordre des widgets, leurs équipements et clés, ainsi que les trois dispositions. Après un rechargement du navigateur, se reconnecter et rouvrir la page enregistrée. Si l’enregistrement échoue pendant que la session reste ouverte, le brouillon reste disponible dans l’éditeur.

## Sources des widgets Courbe et Valeur (PIOT-41)

Dans chaque widget **Courbe** ou **Valeur**, choisir un équipement, puis une clé de mesure. La liste affiche les clés du mapping de son profil avec leur unité éventuelle. Si le mapping est vide, elle affiche les clés déclarées dans le profil. Si aucune clé n’est déclarée, saisir la clé telle qu’elle apparaît dans la télémétrie, par exemple `data.temperature`.

Changer d’équipement réinitialise la clé. **Enregistrer** conserve les deux sélections avec le tableau de bord.

## Mesures en temps réel (PIOT-42)

À l’ouverture du tableau de bord ou après le choix d’une source, **Valeur** charge la dernière mesure enregistrée avec son unité et son horodatage. **Courbe** charge les 60 dernières mesures enregistrées et les trace avec [Recharts](https://recharts.github.io/). L’historique réapparaît après reconnexion, y compris depuis un autre navigateur.

Les widgets d’un même équipement partagent une connexion à `/ws/telemetry`. Ils fusionnent les nouvelles mesures avec l’historique par identifiant. Une coupure conserve les dernières mesures affichées avec le statut du flux, puis les widgets relisent l’historique à la reconnexion. Changer l’équipement ou la clé charge les mesures de la nouvelle source.

## Attribuer une page (PIOT-62)

En tant qu’admin, enregistrer ou ouvrir un tableau de bord dans **Tableaux de bord**. Dans **Attribution aux utilisateurs**, cocher les comptes autorisés et cliquer sur **Enregistrer les attributions**. Décocher un compte et enregistrer lui retire l’accès. La sélection complète remplace les attributions précédentes.

## Consulter les pages attribuées (PIOT-44)

Se connecter avec un compte utilisateur puis ouvrir une page sous **Vos pages**. La grille reprend les dispositions enregistrées. Les widgets affichent l’historique et l’état disponible de leur source. Les boutons **ON/OFF** envoient les commandes autorisées par l’API.

La vue utilisateur actualise les mesures via l’API authentifiée toutes les deux secondes après la réponse précédente. Elle revérifie l’accès à la page ouverte toutes les cinq secondes. L’API de détail fournit la clé et l’identifiant de l’équipement pour chaque widget.
