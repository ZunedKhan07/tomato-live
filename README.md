# Tomato Live

## Setup
1. `docker compose up -d redis` (or use a cloud Redis URL)
2. `cd server && npm install`
3. Copy `.env.example` to `.env` (only if `.env` does not exist) and fill the values
4. `npm run seed && npm run dev`

## Architecture
```mermaid
flowchart LR
  Client --> API[Express API]
  Payment[Mock payment] -->|signed webhook| API
  API --> Mongo[(MongoDB)]
  API --> Redis[(Redis)]