# How complaints are identified

| Field | Example | Who sees it | Purpose |
|---|---|---|---|
| `reference` | `CV-0012` | Citizen **and** engineer (same number) | The number people say and type. Found by voice ("CV 12"), in the find box, and on the engineer's card. |
| `id` | `8497c01d-63b6-4886-…` (UUID) | Engineer detail ("System ID"), the system | Hidden unique key. Never changes, never reused, safe across servers and databases. API routes also accept it (`store.find`). |
| `user_id` | Supabase user UUID | Only the server (removed from staff responses) | Who filed it. Used to show citizens only their own complaints. `null` in open demo mode. |
| `reporter` | `U-7F3C` | Engineer detail ("Reporter code") | Short code made from `user_id` (first 4 hex of SHA-256). Shows repeat reporters ("3 complaints from this reporter") without revealing who. "Guest" in demo mode. |
| `status` / `status_code` | `In Progress` / `IN_PROGRESS` | Screens use `status` (labels in Tamil and English); systems use the code | Fixed set: FILED, ASSIGNED, IN_PROGRESS, DONE, CLOSED, REOPENED. |
| `history[].id`, `seq`, `from` | `#3 In progress (from Assigned)` | Engineer timeline shows `#seq` | Every status change is a separate record with its own ID, order, previous status, who and when. |

## Example: one complaint, two people
1. Citizen U-7F3C files a pothole complaint and gets **CV-0012**.
2. The Roads engineer sees **CV-0012**, "Reporter code U-7F3C · first complaint", and the masked phone.
3. The citizen later asks by voice "CV 12 status": the same complaint, the same number.

## Many users at the same time
- **One server (today):** Node handles one request at a time and writes the file before replying, so two people filing at the same moment get different numbers. A test files two complaints at once and checks this.
- **Several servers (future):** the "highest number + 1" rule is not safe there. Move complaints to a database (Supabase Postgres):
  - `id uuid default gen_random_uuid()`
  - a per-state, per-year sequence for the number, for example `CV-TN-26-00123-7`, where the last digit is a check digit that catches a misheard digit in voice input
  - a `complaint_events` table
  - row-level security (citizen: `user_id = auth.uid()`; engineer: their department).
- **Existing data:** the server gives old complaints and history entries their IDs on first start. Complaint numbers are not changed.
