# Round 3: staff side (Engineer and Chief Engineer)

Status: draft for Pravin to approve before building. Build on a `round3` branch, not `main`.

## Why build it
Judges will ask "what happens after I file?" Today our answer is a demo button that moves the status forward. A real staff side closes the loop: an engineer does the work, the citizen checks it, and the chief engineer steps in when work is late or redone.

Keep it small: **one staff page with a role switch**, not two separate apps.

## Roles (all mock, prototype only)
| Role | Who (config) | Sees |
|---|---|---|
| Citizen | anyone | own complaints (current Track and Status screens) |
| Engineer | `Engineer 1 (mock)`, `Engineer 2 (mock)` in `config/<state>.json` → `staff` | tickets assigned to them |
| Chief Engineer | `Chief Engineer (mock)` | **Needs attention** queue + all tickets |

No real login in the prototype. The staff page shows a role picker and a banner: "Demo roles, no sign-in. A real deployment needs staff login." Optional later: `STAFF_PIN` env (missing = demo mode, never crashes).

## Status flow
```
Filed ──auto──► Assigned ──Start──► In Progress ──Done (note + ≥1 photo)──► Done
                                                                            │
                         citizen: "Resolved" ◄──────────────────────────────┤──► Closed
                         citizen: "Still not resolved" (reason + photos) ───┘──► Reopened
Reopened ──Start──► In Progress ──► Done ──► ... (max 3 reopens)
```
- **Filed → Assigned**: automatic on create. Rule: the engineer with the fewest open tickets (tie → Engineer 1). Recorded in history.
- **Start**: engineer only, from Assigned or Reopened.
- **Update**: engineer adds a comment and up to 5 photos at any time while In Progress. Voice works here too (mic fills the comment).
- **Done**: needs a comment **and at least one photo**. Stops the SLA timer. Citizen sees "Work done, please check".
- **Resolved** (citizen) → Closed. Final.
- **Still not resolved** (citizen, only from Done): needs a reason; photos optional (up to 5). Goes back to the **same engineer** as Reopened and appears on the chief's queue.
- Every action adds a history entry: status, time, role, note, photos. Citizen sees the full history.

## When a ticket shows on the Chief Engineer page
Computed on read (not stored), shown as tags:
1. **Reopened**: reopen count ≥ 1 (first reopen and every one after).
2. **Overdue**: not Done within the SLA since assignment (or since the last reopen).
   - SLA from urgency: high = 24 h, medium/low = 48 h (config `sla_hours`).
   - "Due soon" warning at 75 % of the SLA.
3. **Locked**: reopened 3 times; only the chief can act.

Chief actions: **reassign** to another engineer, **add a note**, **raise urgency**. The chief can also Start/Update/Done like an engineer.

## Reopen limit (decide)
Proposed: a citizen can reopen a ticket **at most 3 times**. After the 3rd reopen:
- the citizen's "Still not resolved" button is hidden, with the message "Escalated to the Chief Engineer" and the helpline;
- the ticket is Locked to the chief.

TODO Pravin: confirm this is what "should not allow more than three times" means.

## Demo clock
Real SLAs are hours long. For the live demo, env `SLA_DEMO_MINUTES=1` makes 1 SLA hour = 1 minute, so judges can watch a ticket turn Overdue. Unset = real hours. Shown on the staff page as "Demo clock".

## API (zero dependencies, same server.js)
| Method + path | Who | Notes |
|---|---|---|
| GET `/api/staff` | staff page | staff list from config |
| GET `/api/queue?role=engineer&id=e1` | engineer | their tickets |
| GET `/api/queue?role=chief` | chief | `attention` list + all |
| POST `/api/complaints/:ref/start` | engineer/chief | 409 if not Assigned/Reopened |
| POST `/api/complaints/:ref/update` | engineer/chief | `{by, note, photos}` |
| POST `/api/complaints/:ref/done` | engineer/chief | 400 without note and photo |
| POST `/api/complaints/:ref/resolve` | citizen | only from Done → Closed |
| POST `/api/complaints/:ref/reopen` | citizen | change: only from Done; 409 after 3 |
| POST `/api/complaints/:ref/assign` | chief | `{to}` must be a known engineer |

All rules are enforced in `lib/store.js`, not only in the UI. The old "advance" demo button is removed from the citizen page.

## Screens
- **Staff page** (`/staff`): role picker; ticket list with tabs (New, In progress, Reopened, Done waiting for citizen); ticket detail with citizen's words, photos, history, and action buttons; masked phone (last 4 digits).
- **Chief view**: same page with a red **Needs attention** tab first (Reopened / Overdue / Locked tags with time overdue), a filter by engineer, and Reassign.
- **Citizen**: Status screen shows Resolved / Still not resolved when status is **Done** (today: Closed).

## Test cases
State machine (`test/flow.test.js`):
1. New complaint is Assigned automatically to an engineer; history has Filed then Assigned.
2. Auto-assign picks the engineer with fewer open tickets.
3. Start works from Assigned; Start from Filed/Done/Closed returns 409.
4. Update without In Progress returns 409.
5. Done without a photo returns 400; without a note returns 400.
6. Done with note + photo sets Done and stops the SLA.
7. Resolve works only from Done; Resolve from In Progress returns 409.
8. Reopen works only from Done; Reopen from Closed returns 409.
9. Reopen without a reason returns 400.
10. Reopen goes back to the same engineer with status Reopened and reopen count 1.
11. Reopen 1 → ticket is on the chief queue with tag Reopened.
12. Reopen 2 → still on the chief queue; count 2.
13. Reopen 3 → tag Locked; a 4th reopen returns 409.
14. Locked ticket: engineer actions return 403; chief actions work.
15. Photo limits: more than 5 or a non-image is dropped (existing `cleanPhotos`).

SLA and escalation:
16. High urgency, not Done after 24 h → Overdue on chief queue.
17. Medium urgency at 30 h → not Overdue, but Due soon (≥ 36 h).
18. Medium at 49 h → Overdue.
19. Done before the SLA → never Overdue, even later.
20. Reopen restarts the SLA from the reopen time.
21. `SLA_DEMO_MINUTES=1` scales the clock (use an injectable `now` in tests, no sleeping).
22. Chief raises urgency medium → high: the SLA shrinks to 24 h.

Roles and assignment:
23. Engineer 1 queue never shows Engineer 2's tickets.
24. Chief reassigns to Engineer 2: it leaves Engineer 1's queue and appears in Engineer 2's; history notes it.
25. Reassign to an unknown engineer returns 400.
26. Chief queue lists each ticket once, even with several tags.

Citizen view and honesty:
27. Citizen history shows every staff action with role and time, and staff photos.
28. Status labels exist in ta and en for every new status (Done) in each state config.
29. No response ever says the complaint was sent to a government system.
30. Missing `STAFF_PIN` / `SLA_DEMO_MINUTES` → app still starts (keyless rule).

UI checks (headless browser, like Round 2): role switch, Start → Update → Done with a photo, citizen sees Done, reopens with a photo, chief sees it under Needs attention, reassign works; no console errors at 390 px and 1440 px.

## Order for tomorrow
1. Store state machine + SLA logic + tests 1–26 (do these first; they define the rules).
2. API routes.
3. Staff page (engineer, then chief tab).
4. Citizen Status tweak (Done instead of Closed) + remove the advance button.
5. UI run-through, then update README "What works" with the new test count.
