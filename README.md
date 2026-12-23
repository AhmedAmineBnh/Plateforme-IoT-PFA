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



\## Méthode de travail



1\. Une branche par US : `feature/PIOT-XX-description`

2\. Chaque message de commit commence par la clé Jira

3\. Une Pull Request relue par l'autre membre avant le merge dans `main`

