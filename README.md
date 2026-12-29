# MediDesk

Multi-tenant clinic management for private practices in Pakistan. Accounts, staff, patients, appointments, the waiting room, consultations, prescriptions, billing, online booking, the patient portal, note templates, reports, subscriptions, support and data export are built. **It is not ready for real patient data yet**: see the production audit.

- [Setup](docs/SETUP.md)
- [Implementation plan and status](docs/IMPLEMENTATION_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Runbooks](docs/RUNBOOKS.md): outages, leaks, restore
- [Production audit](docs/PRODUCTION_AUDIT.md): what must happen before real patients

```
npm install
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

None of these need a database or secrets. Running the app does: see Setup.
