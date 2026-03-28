# Fouto Health Sync — POC

Mini app iPhone qui lit Apple Santé (FC repos + sommeil) et pousse les données vers un backend Next.js.

## Structure

```
fouto/
├── backend/      # Next.js API + Prisma
└── mobile/       # Expo React Native (iOS)
```

---

## Backend

### Prérequis
- Node 18+
- PostgreSQL

### Setup

```bash
cd backend
cp .env.example .env
# Édite DATABASE_URL dans .env

npm install
npx prisma db push          # ou: psql < prisma/migrations/001_create_health_syncs.sql
npm run dev
```

### Endpoint

**POST** `/api/health/apple-sync`

```json
{
  "source": "apple_health",
  "restingHeartRate": 52,
  "sleepHours": 7.4,
  "capturedAt": "2026-03-29T08:15:00Z"
}
```

Réponse:
```json
{ "ok": true, "id": "cuid..." }
```

**GET** `/api/health/apple-sync` — retourne le dernier enregistrement (debug).

### Table `health_syncs`

| Colonne      | Type     |
|-------------|----------|
| id          | TEXT (PK)|
| userId      | TEXT     |
| source      | TEXT     |
| capturedAt  | TIMESTAMP|
| restingHr   | FLOAT    |
| sleepHours  | FLOAT    |
| rawJson     | JSONB    |
| createdAt   | TIMESTAMP|

---

## Mobile (Expo — iOS uniquement)

### Prérequis
- Compte Expo (EAS Build)
- Compte Apple Developer (pour signer l'app)
- HealthKit ne fonctionne **pas** dans le simulateur → iPhone physique obligatoire

### Setup

```bash
cd mobile
cp .env.example .env
# Édite EXPO_PUBLIC_API_URL avec l'URL de ton backend

npm install
```

### Build & installation sur iPhone

```bash
# 1. Connecte-toi à Expo
npx eas login

# 2. Configure le projet (1ère fois)
npx eas build:configure

# 3. Build development (installe via lien QR)
npx eas build --platform ios --profile development
```

EAS envoie l'IPA sur ton téléphone via un lien QR ou email.

### En local (même réseau Wi-Fi)

Mets l'IP de ta machine dans `.env` :
```
EXPO_PUBLIC_API_URL=http://192.168.1.42:3000
```

---

## Ordre de test

1. Lance le backend (`npm run dev`)
2. Installe l'app sur ton iPhone (EAS Build)
3. "Autoriser Apple Santé" → accorde la permission
4. "Lire les données" → vérifie FC + sommeil
5. "Envoyer à mon site" → vérifie dans ta DB :
   ```sql
   SELECT * FROM health_syncs ORDER BY created_at DESC LIMIT 5;
   ```

## Critère de succès du POC

- [ ] L'app affiche la FC au repos
- [ ] L'app affiche les heures de sommeil
- [ ] Les données arrivent dans `health_syncs`
