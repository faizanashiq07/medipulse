# MediPulse

MediPulse is a local-first medicine inventory and stockout-prevention workspace for healthcare centre networks. The demo uses seeded inventory and stores changes in the browser's localStorage; it needs no API keys, database, or external service.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Add and edit stock records, acknowledge or resolve warnings, adjust forecasting assumptions, ask Pulse inventory questions, and record simulated transfers. Data remains in the current browser profile.

## Validation

```powershell
npm test
npm run lint
npm run build
```

## Deploy to Vercel

1. Push the project to a Git provider on the existing branch.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Keep the detected Next.js framework and default build settings (`npm run build`); no environment variables are required.
4. Select **Deploy**. Vercel will build and publish the app.

Each visitor's demo data is stored in that visitor's browser, not shared with other users or persisted to a central database. Use a secured shared backend and appropriate access controls before using this prototype for real patient-care operations.

## Stock planning model

- Daily consumption is the entered recent average. Estimated days remaining are current on-hand units divided by average daily consumption.
- Risk considers current cover, the configurable safety-cover setting, and whether a scheduled delivery can arrive in time. Incoming quantity is included in projected stock at delivery.
- A recorded zero balance is labelled a confirmed stockout. Non-zero balances and future stockout dates are estimates, not confirmed shortages.
- Replenishment suggestions target at least 30 days of cover (or twice the minimum stock), less recorded incoming units.
- Redistribution only uses stock above the donor's greater of minimum stock and safety reserve. Recording a simulated transfer updates both centre balances.
- Demand projections use the eight saved weekly consumption observations, average daily consumption, a configurable seasonal adjustment, and an explicitly labelled 1.5% weekly trend assumption.
- Pulse is a transparent rule-based inventory assistant. It does not connect to an AI service and does not provide clinical or prescribing advice.
