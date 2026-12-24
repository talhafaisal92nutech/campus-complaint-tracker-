# Campus Complaint & Facility Issue Tracker

**Report it. Track it. Know when it is resolved.**

A web application for reporting and tracking campus facility problems at
NUTECH. Students submit complaints (title, category, location, priority,
photo), the admin assigns each one to a staff member, staff update progress,
and the student confirms the fix by closing the complaint — or reopens it if
the problem is still there. Every step is recorded in a permanent history,
and everyone involved is notified in the app when something changes.

Each priority carries a response target (SLA): Urgent 8 hours, High 24 hours,
Medium 72 hours, Low 7 days. Complaints show a live countdown chip, the
dashboard flags overdue and due-soon work, and the admin sees what percentage
of complaints were resolved within target.

Computer Engineering · NUTECH

Student: Muhammad Talha · Computer Engineering

## Roles

| Role | What they can do |
|---|---|
| **Student** | Register, submit complaints, track their own, comment, close or reopen, cancel |
| **Maintenance staff** | See only tasks assigned to them, start work, mark resolved |
| **Admin** | Dashboard with counts, assign/reassign staff, manage categories and users |

Complaint lifecycle (enforced in code, each change has one allowed actor):

```
Submitted → Assigned → In Progress → Resolved → Closed
    │            (admin)    (staff)      (staff)    (student)
    └→ Cancelled (student)        Resolved → Reopened (student) → In Progress (staff)
```

## Run it locally

No build step and no dependencies. From the project folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly in a browser also works.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Student | student@nutech.edu.pk | student123 |
| Staff | imran@nutech.edu.pk | staff123 |
| Admin | admin@nutech.edu.pk | admin123 |

The app starts with ten campus complaints (hostel water, lab internet, a loose
stair railing and more) so every screen has realistic data.
Data is saved in the browser (localStorage), so complaints, comments and
history survive page reloads on the same browser.

## Project structure

```
index.html          page shell
css/style.css       all styling
js/core.js          business rules: state machine, validation, filters,
                    dashboard stats, seed data (shared with tests)
js/app.js           screens and interaction (login, dashboard, list,
                    new complaint, detail, categories, users)
assets/logo.svg     project logo (campus building + resolved check)
assets/favicon.png  app icon / touch icon
tests/run-tests.js  automated test suite
screenshots/        screenshots of the running app
```

## Tests

```bash
node tests/run-tests.js
```

26 automated test cases cover registration and complaint validation, SLA
targets and overdue detection,
password hashing, the state machine (including illegal jumps such as
Assigned → Resolved), role-based visibility, search/filters and dashboard
counts. The full user flow (student submits → admin assigns → staff resolves
→ student reopens) was also tested end-to-end in a real browser with zero
console errors.

## Design note

This build keeps data in the browser so it runs anywhere with zero setup —
ideal for a classroom demo. The rules in `js/core.js` (role visibility =
row-level security equivalent, one-actor state transitions) are written to
carry over unchanged to the planned production stack: React + Vite frontend,
Supabase Auth/REST/Storage, PostgreSQL with row-level security, deployed on
Vercel. Deploying/publishing is done only on the owner's instruction.

## Copyright

© 2026 Muhammad Talha · Signature: CCT-MT-2026-001 · All rights reserved.
