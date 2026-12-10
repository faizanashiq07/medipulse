# MediPulse

MediPulse is a local-first medicine supply intelligence workspace for a healthcare supply chain.

## Chosen Vertical

Healthcare supply chain and last-mile medicine stockouts.

## Problem Understanding

Facilities need to detect shortages before patients are affected, prevent expiry wastage, safely rebalance surplus, plan procurement from demand and lead times, and explain operational decisions. Transfers require authorised human approval.

## Approach and Decision Logic

```mermaid
flowchart LR
  A[Consumption history] --> B[Stockout prediction]
  B --> C[Expiry assessment]
  C --> D[Redistribution feasibility]
  D --> E[Procurement lead-time plan]
  E --> F[Risk explanation]
  F --> G[Human approve or reject]
```

The system uses FEFO expiry reasoning, stock cover, supplier lead time, a safety buffer, distance/transit estimates, and per-trip capacity. It records transfers as proposals; stock balances change only after approval.

## Efficiency

Stockout and expiry assessments are calculated once per inventory item and reused for redistribution. Inventory search uses React's deferred value to keep typing responsive, while local changes are persisted in a short debounced batch and flushed when the page is hidden. Overview and forecast chart views are dynamically loaded so the charting library is not part of the initial view bundle.

## Five Core Features

| Feature | Implementation |
|---|---|
| Predictive stockout intelligence | `src/lib/stockout.ts` |
| Medicine expiry intelligence | `src/lib/expiry.ts` |
| Smart redistribution | `src/lib/stockout.ts`, `src/lib/transport.ts` |
| Intelligent procurement planning | `src/lib/procurement.ts` |
| AI decision intelligence | `src/lib/insights.ts`, `src/lib/assistant.ts` |

## Architecture

- `src/app/`: Next.js routes, layout, and global styles.
- `src/components/medipulse-app.tsx`: workspace UI and state actions.
- `src/lib/stockout.ts`: stockout and redistribution logic.
- `src/lib/expiry.ts`: FEFO expiry analysis.
- `src/lib/transport.ts`: distance and transfer feasibility.
- `src/lib/procurement.ts`: reorder dates and quantities.
- `src/lib/approval.ts`: one-time transfer approval/rejection.
- `src/lib/validation.ts`: persisted data validation.
- `src/lib/seed.ts`: local demo data.

## Realistic Example Walkthrough

The seeded demo includes Facility A, B, and C:

- Medicine X: 5 / 100 / 20 units respectively.
- Medicine Y: 80 / 10 / 15 units.
- Medicine Z: 20 / 15 / 120 units.

Facility A's Medicine X record predicts four-day cover and receives a scheduled delivery. Facility B has surplus Medicine X with a batch approaching expiry. The redistribution engine ranks the B donor batch, checks expiry and transit feasibility, creates a partial or full proposal, and requires approval before stock balances move.

## Setup and Run

Requirements: Node.js 20.9+ and npm.

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

## Testing

```powershell
npm test
npm run test:coverage
npm run typecheck
npm run lint
npm run build
```

## Security

- Next.js security headers block framing, MIME sniffing, and deny camera, microphone, and geolocation.
- Persisted JSON is size-capped and schema-validated; invalid data falls back safely.
- Form and chat input lengths and numeric bounds are validated.
- Chat input is sanitised and history is capped.
- IDs use `crypto.randomUUID()` where available.
- Demo data stays in browser localStorage; no user data is sent to an external service.

## Accessibility

The app provides skip navigation, labelled controls, current navigation state, table captions and column scope, live chat updates, visible status labels, and reduced-motion support.

## Assumptions

- Consumption forecasts use the existing weekly history and a transparent planning trend.
- Distances use seeded facility coordinates and Haversine calculation.
- All inventory, users, and approvals are simulated in the browser.

## Limitations and Future Work

This prototype uses simulated data and localStorage. A production deployment requires a backend, authenticated users, role-based approval, server-side validation, audit logging, real supplier and inventory integrations, and operational policy review.
