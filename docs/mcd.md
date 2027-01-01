# Modèle de données

## MCD

```mermaid
erDiagram
    DEVICE_PROFILE ||--o{ DEVICE : "definit"
    DEVICE_PROFILE ||--o{ RULE : "possede"
    DEVICE ||--o{ TELEMETRY : "envoie"
    DEVICE ||--o{ COMMAND : "recoit"
    DEVICE ||--o{ ALARM : "declenche"
    RULE ||--o{ ALARM : "produit"
    USER ||--o{ PAGE : "cree"
    USER }o--o{ PAGE : "consulte"
    PAGE ||--o{ WIDGET : "contient"
    DEVICE |o--o{ WIDGET : "alimente"
```

## MLD

PK = clé primaire, FK = clé étrangère.

- **users** (id PK, email unique, password_hash, role, created_at)
- **device_profiles** (id PK, name unique, device_type, protocol, data_format, data_keys, mapping, expected_interval, created_at)
- **devices** (id PK, name, token unique, profile_id FK, identifier unique optionnel, last_seen, last_measure_at, topic unique optionnel, latitude, longitude, created_at)
- **telemetry** (id PK, device_id FK, data_key, value, ts)
- **commands** (id PK, device_id FK, name, params, status, created_at)
- **rules** (id PK, profile_id FK, data_key, operator, threshold, enabled)
- **alarms** (id PK, rule_id FK, device_id FK, data_key, operator, threshold, value, created_at, resolved_at)
- **pages** (id PK, title, created_by FK, created_at)
- **page_users** (page_id PK FK, user_id PK FK)
- **widgets** (id PK, page_id FK, device_id FK optionnelle, type, data_key, config, layout)

## Choix de conception

- La configuration et la télémétrie sont dans des tables séparées.
- `mapping` (JSON) décrit la traduction des données d'un profil.
- `data_format` indique comment lire le message : JSON, XML, CSV ou détection automatique.
- `last_seen` date le dernier message reçu et `last_measure_at` la dernière mesure valide. Le statut compare cette dernière à `expected_interval`.
- Une alarme est active tant que `resolved_at` est vide. Elle garde une copie de la condition pour que son historique reste exact si la règle change.
- La télémétrie stocke une mesure par ligne, ce qui permet d'ajouter un capteur sans changer le schéma.
- La relation plusieurs-à-plusieurs entre users et pages devient la table `page_users`