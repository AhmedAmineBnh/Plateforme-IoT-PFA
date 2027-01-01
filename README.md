\# Plateforme IoT générique, multiprotocole et configurable



Projet de fin d'année (PFA) réalisé par Zakaria El Bergui et Ahmed-amine Benhmammouche.



\## Objectif



Connecter des capteurs et des actionneurs via MQTT ou HTTP, traduire leurs données,

les stocker et les afficher dans des tableaux de bord configurés par l'administrateur.



\## Architecture



| Service | Technologie | Port |

|---|---|---|

| Frontend | React, Vite, TypeScript | 5173 |

| API | FastAPI (Python) | 8000 |

| Base de données | PostgreSQL | 5432 |

| Broker MQTT | Mosquitto | 1883 |



\## Structure du projet



\- `frontend/` : interface web

\- `backend/` : API



\## Lancer le frontend



```powershell

cd frontend

npm.cmd ci

npm.cmd run dev

```



\## Lancer tout le projet avec Docker



```powershell

docker compose up -d --build

docker compose ps

```



\- Frontend : http://localhost:5173

\- API : http://localhost:8000/health (documentation : `/docs`)



Si le port 1883 est déjà utilisé sur votre PC, créez un fichier `.env`

à la racine contenant `MQTT\_PORT=1884`.



Pour arrêter : `docker compose down`



## Authentification de l’API (PIOT-26)

Générez une clé JWT aléatoire depuis le terminal.

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Ajoutez `JWT_SECRET` avec cette valeur au fichier local `.env` à la racine du dépôt. Compose transmet la clé à l’API. Une clé absente ou trop courte rend la connexion indisponible (`503`).

```powershell
docker compose up -d --build
Invoke-RestMethod http://localhost:8000/health
```

Lorsque `/health` renvoie `ok`, créez vos comptes avec des mots de passe choisis à l’invite interactive.

```powershell
docker compose exec api python -m app.create_user admin@example.test --role admin
docker compose exec api python -m app.create_user user@example.test --role user
```

Connectez-vous au [frontend](http://localhost:5173/) ou essayez `POST /auth/login` dans [Swagger](http://localhost:8000/docs) avec votre e-mail et votre mot de passe en JSON. Collez la valeur `access_token` dans **Authorize** pour appeler `GET /auth/me`.

Le JWT contient le rôle et expire après 30 minutes. L’API vérifie le rôle actuel du compte. Les opérations sur `/profiles` et `/devices` requièrent le rôle `admin`. Elles renvoient `401` si le jeton est absent ou invalide et `403` si le compte dispose du rôle `user`. Les équipements envoient leurs mesures avec leur propre jeton d’équipement.

\## Méthode de travail



1\. Une branche par US : `feature/PIOT-XX-description`

2\. Chaque message de commit commence par la clé Jira

3\. Une Pull Request relue par l'autre membre avant le merge dans `main`

## Traduction des données

Le `mapping` d’un profil indique où lire chaque mesure dans le message.

```json
{"temperature": {"path": "data.temp_c", "type": "number", "unit": "C", "min": -40, "max": 85}}
```

Dans l’interface, le mapping se saisit dans un formulaire : une ligne par mesure, avec un exemple du message attendu. Les types acceptés sont `number` et `boolean` (`true`, `false`, `1` ou `0`). Les mesures invalides sont rejetées et journalisées. Sans mapping, les valeurs numériques sont gardées telles quelles.

### Formats des messages

Le champ `data_format` du profil choisit le format reçu, en MQTT comme en HTTP.

| Format | Exemple | Chemin d’une mesure |
| --- | --- | --- |
| `json` | `{"air": {"temp": 23.4}}` | `air.temp` |
| `xml` | `<data><air><temp>23.4</temp></air></data>` | `air.temp` (sans la racine ; les attributs sont ignorés) |
| `csv` | `temp,humidity` puis `23.4,60` à la ligne suivante | titre de la colonne |

Le CSV contient une ligne d’en-têtes et une ligne de valeurs. Avec le séparateur `;`, la virgule est décimale. En HTTP, un message illisible renvoie `422`. Les commandes envoyées aux actionneurs restent en JSON.

### Modèles de capteurs

`GET /sensor-models` (admin) propose DHT22, DS18B20, BMP280, HC-SR04, PIR et MQ-2. Choisir un modèle préremplit les mesures, les unités et les limites du profil. Pour le MQ-2, la carte doit convertir la valeur brute en ppm.

## Temps réel

Les nouvelles mesures sont diffusées sur `ws://localhost:8000/ws/telemetry` (filtre facultatif `?device_id=1`). Ce WebSocket n’est pas encore protégé.

## Historique de télémétrie (correctif PIOT-19)

`GET /devices/{device_id}/telemetry?key=temperature&limit=60` lit les mesures enregistrées pour la clé canonique d’un équipement. Le JWT donne accès à toutes les sources pour un administrateur et aux sources des pages attribuées pour un utilisateur. Le résultat est trié de la plus ancienne à la plus récente parmi les dernières mesures demandées. `limit` va de 1 à 100 et vaut 60 par défaut. Utiliser `limit=1` pour obtenir la dernière mesure et `binary_only=true` pour limiter la lecture aux états `0` et `1`. Une clé sans mesure renvoie une liste vide.

L’API réutilise `SqlTelemetryRepository` et la table `telemetry`. Les réponses HTTP et les événements WebSocket incluent le même `id` et le même horodatage UTC pour chaque mesure, ce qui permet au frontend de les fusionner.

## Commandes des actionneurs

- `POST /devices/{id}/commands` avec `{"key": "power", "value": true}` (connexion requise).
- La commande est traduite avec le mapping puis publiée sur `devices/{token}/commands`.
- L’actionneur renvoie son état sur `devices/{token}/telemetry` ; la commande passe de `sent` à `confirmed`.
- `GET /devices/{id}/commands` liste les dernières commandes.

## Simulateur

```powershell
python simulator/simulate.py --token <TOKEN>
python simulator/simulate.py --token <TOKEN> --protocol http
python simulator/simulate.py --token <TOKEN> --actuator
python simulator/simulate.py --token <TOKEN> --model bmp280 --format xml
```

`--model` : `dht22` (par défaut), `ds18b20`, `bmp280`, `hc-sr04`, `pir` ou `mq-2`. `--format` : `json` (par défaut), `xml` ou `csv`, comme dans le profil.

Ajoutez `--mqtt-port 1884` si `MQTT_PORT=1884` est défini dans `.env`. Le simulateur nécessite `paho-mqtt`.

## Règles de seuil et alarmes

- `POST /rules` (admin) : `{"profile_id": 1, "data_key": "temperature", "operator": ">", "threshold": 30}`
- Opérateurs acceptés : `>`, `<`, `=`.
- La page **Règles d’alarme** permet de créer, modifier, activer et supprimer les règles. `PUT /rules/{id}` modifie une règle.
- Une seule alarme est active par règle et par équipement. Elle passe à l’état résolu quand la mesure redevient normale, quand la règle est modifiée ou désactivée, ou quand l’équipement change de profil.
- `GET /alarms` (admin) liste les 100 dernières alarmes, affichées dans la page **Alarmes**. `?active_only=true` garde les alarmes actives.
- `GET /devices/{id}/alarms` liste les 20 dernières alarmes d’un équipement. Un utilisateur y accède s’il a un widget Alarmes pour cet équipement.
- `DELETE /rules/{id}` supprime une règle et ses alarmes.

## Vue d’ensemble

`GET /overview` (admin) renvoie les équipements avec leur statut et leurs dernières mesures, les alarmes actives et le nombre de mesures reçues en 24 heures.

## Évolution de la base

Au démarrage, l’API crée les tables puis ajoute les colonnes manquantes listées dans `backend/app/migrations.py`, sans effacer les données. Les alarmes créées avant l’ajout de `resolved_at` sont reprises comme résolues.

## API des tableaux de bord (PIOT-40)

Les routes `/pages` exigent un JWT avec le rôle `admin`. Elles utilisent les tables `pages` et `widgets` existantes.

| Requête | Opération |
| --- | --- |
| `GET /pages` | Liste les pages avec leur `id` et leur `title`. |
| `POST /pages` | Crée une page et enregistre ses widgets. |
| `GET /pages/{id}` | Renvoie le titre et les widgets de la page. |
| `PUT /pages/{id}` | Remplace le titre et la configuration des widgets dans une même transaction. |

`POST` et `PUT` reçoivent `{title, widgets}`. Chaque widget contient `type` (`switch`, `slider`, `value`, `gauge`, `line`, `bar`, `history` ou `alarms`), `device_id`, `data_key` et `layout`. Les champs `device_id` et `data_key` acceptent `null`. `layout` contient une position et une taille `{x, y, w, h}` pour `wide`, `medium` et `narrow`.

La liste et l’éditeur sont accessibles depuis **Administration → Tableaux de bord**. L’attribution des pages et l’accès des utilisateurs relèvent de PIOT-20.

## Attribution des pages et contrôle d'accès

Routes réservées à l'admin :

- `GET /users` : liste les comptes de rôle `user`.
- `GET /pages/{id}/users` : utilisateurs qui ont accès à la page.
- `PUT /pages/{id}/users` : `{"user_ids": [2, 3]}` remplace la liste ; `[]` retire tous les accès.

Routes de l'utilisateur connecté :

- `GET /me/pages` : ses pages ; toutes les pages pour un admin.
- `GET /me/pages/{id}` : une de ses pages avec ses widgets ; `404` sinon.

Un utilisateur ne peut commander un actionneur que s'il a un widget Commande ou Curseur sur une de ses pages, et seulement pour la clé de ce widget. Il ne lit l'historique (`GET /devices/{id}/telemetry`) que pour les mesures affichées sur ses pages.

Limite actuelle : le WebSocket `/ws/telemetry` ne vérifie pas encore le jeton.
