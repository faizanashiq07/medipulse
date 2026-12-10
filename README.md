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
| Predictive stockout intelligence | `src/lib/stockout.ts`; `src/components/views/OverviewView.tsx`, `src/components/views/AlertsView.tsx` |
| Medicine expiry intelligence | `src/lib/expiry.ts`; `src/components/views/ExpiryView.tsx` |
| Smart redistribution | `src/lib/stockout.ts`, `src/lib/transport.ts`; `src/components/views/RedistributionView.tsx` |
| Procurement planning | `src/lib/procurement.ts`; `src/components/views/ProcurementView.tsx` |
| Operational decision assistant | `src/lib/assistant.ts`, `src/lib/insights.ts`; `src/components/views/AssistantView.tsx` |

## Architecture

- `src/app/`: Next.js routes and global styles; `src/proxy.ts` provides per-request nonce CSP.
- `src/components/layout/`: sidebar, topbar, and skip navigation.
- `src/components/views/`: overview, inventory, alerts, redistribution, forecasts, expiry, procurement, and assistant screens.
- `src/components/`: reusable inventory forms, statistics, status, empty-state, and transfer confirmation UI.
- `src/hooks/use-medipulse.tsx`: thin provider/controller composition.
- `src/hooks/use-derived-data.ts`: assessment, filtering, and forecast data.
- `src/hooks/use-inventory-actions.ts`, `src/hooks/use-transfer-actions.ts`, and `src/hooks/use-assistant.ts`: focused workspace actions.
- `src/hooks/medipulse-types.ts`: shared controller and view types.
- `src/hooks/use-workspace.ts`: validated, cross-tab localStorage state and batched persistence.
- `src/lib/`: domain logic for stockout, expiry, transport, procurement, approval, assistant, validation, dates, and formatting.
- `src/lib/seed.ts`: local demonstration inventory, including Facility A/B/C scenarios.
- `src/lib/test-utils.ts` and `src/lib/{stockout,expiry,transport,procurement,redistribution,assistant,approval,validation}.test.ts`: shared fixtures and focused domain tests.
- `.github/workflows/ci.yml`: Node 20 CI checks for lint, typecheck, test coverage, and production build.

## Assistant behaviour

The assistant is deterministic and rule-based; it uses current local inventory, stockout/expiry assessments, procurement plans, and feasible transfer proposals. It does not call an external AI service and does not provide clinical or prescribing advice.

## Realistic Example Walkthrough

The seeded demo includes Facility A, B, and C:

- Medicine X: 5 / 100 / 20 units respectively; Facility A consumes 1.25 units/day, giving four days of stock cover.
- Medicine Y: 80 / 10 / 15 units.
- Medicine Z: 20 / 15 / 120 units.

Facility A's Medicine X record predicts four-day cover and receives 40 units in a scheduled delivery in four days. Facility B has surplus Medicine X with a batch approaching expiry. The redistribution engine uses the seeded facility coordinates to calculate the route distance and transit time, checks expiry and transit feasibility, creates a partial or full proposal, and requires approval before stock balances move.

## Setup and Run

Requirements: Node.js 20.9+ and npm.

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

## Testing and CI

[![CI](https://github.com/faizanashiq07/medipulse/actions/workflows/ci.yml/badge.svg)](https://github.com/faizanashiq07/medipulse/actions/workflows/ci.yml)

```powershell
npm test
npm run test:coverage
npm run typecheck
npm run lint
npm run build
```

The CI workflow runs these checks on pushes and pull requests. Coverage is measured for `src/lib` domain logic with gates of 85% for lines, functions, and statements, and 75% for branches. The latest local run measured 97.11% lines, 100% functions, 94.90% statements, and 88.23% branches.

## Security

- Next.js security headers block framing, MIME sniffing, and deny camera, microphone, and geolocation.
- The nonce-based CSP retains `'unsafe-inline'` in `style-src` because Next.js and Tailwind require inline styles; scripts remain nonce-protected.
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
