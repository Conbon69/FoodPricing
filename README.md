# Price Tracker (Express + SQLite)

A lightweight API and UI to import distributor invoices (CSV), build a searchable price history, and benchmark product costs.

## Local development

```bash
npm install
npm start
# Open http://localhost:3000/app
```

Run tests:
```bash
npm test
```

## CLI

```bash
npm run cli -- import ./sample.csv
npm run cli -- list
npm run cli -- benchmark "Tomatoes (case 25 lb)"
```

## Deploy to Render

Option A: Use render.yaml in this folder

- The app includes `price-tracker/render.yaml` for a self-contained Web Service with a persistent disk.
- Push the repo to GitHub, then in Render choose "New + > Blueprint" and select this repo. Render will provision the service and disk from `render.yaml`.

Option B: Create a Web Service manually

1. Push this folder to a GitHub repo.
2. In Render, create a new Web Service from your repo and set Root Directory to `price-tracker/`.
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Add a persistent disk:
   - Name: `data`
   - Mount path: `/var/data`
   - Size: `1 GB`
6. Environment Variables:
   - `NODE_ENV=production`
   - `DATABASE_FILE=/var/data/data.db`

Render will inject `PORT`; the server respects it automatically.

## Environment variables

- `PORT`: Port to bind (Render sets this automatically)
- `DATABASE_FILE`: Path to the SQLite database file (default `data.db`). Use a path on a persistent disk in production.

## Notes

- UI is served at `/app`, API base is at `/`.
- CSV must include headers: `supplier,product_name,cost,date,invoice_id`.
- Benchmarks flag spikes when recent cost > 20% above historical average.
