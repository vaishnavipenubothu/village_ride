# RuralRide - MongoDB Setup Guide

## Required Environment Variables

Create a `.env.local` file in the project root:

```env
VITE_API_BASE_URL=http://localhost:3001
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/?retryWrites=true&w=majority
MONGODB_DB_NAME=village_ride
API_PORT=3001
```

## Run The App

Open two terminals in the project root:

1. Backend API
   - `npm run dev:api`
2. Frontend
   - `npm run dev`

## Initialize MongoDB Collections

Run once after setting `MONGODB_URI`:

- `npm run db:init-mongodb`

Collections used:
- `profiles`
- `user_roles`
- `vehicles`
- `rides`
- `pricing_config`

## Demo Login

Use these in the login screen:
- Rider: `rider@test.com` / `Test123456`
- Driver: `driver@test.com` / `Test123456`

If account does not exist, use Sign Up once and then login.
