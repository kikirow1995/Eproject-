# Still to do

Written at the end of round 10 (17 December 2026), added to in round 11 (22 December 2026). Most important first.

## Where things stand

- **Working and published:** Find anything (search and jump to it), notes on everything with a Notes screen, read-only client copies and share packs, readings and faults at every leg, and working diagrams: lighting and control circuits you can switch on and watch, including the build's own lighting circuits.
- **Certificates are as they were at the end of round 9.** A large piece of certificate work was started this round but stopped part-way when the usage limit was reached. It is saved, unfinished and not yet checked, in `wip/certificates-round10.patch`. To pick it up: `git apply wip/certificates-round10.patch`, then review and test it before relying on it. Two small parts of it are already in the app: today's date now uses local time rather than UTC, and new jobs no longer start with water/gas bonding and polarity ticked as confirmed.
- **Sharing with a client is by file** (a share pack the client opens in the app). There is no live online sharing or client login; that needs a hosted service with accounts.
- **Installing on a phone:** done in the app (install prompts, back up all builds / restore). It is live on GitHub Pages. Not yet tried on a real phone: the Share sheet for backups and the install prompts.
- **Company logo:** add it in Settings → Company. It is kept on your device, not in this public repository.

- **Added in round 11:** each cable with its own type, size and cores, and a joint for each conductor; wiring kept exactly as drawn, with opinions off unless asked for; ceiling fans; attics as real rooms.
- **Attics cover the main roof** over the top storey. The lower roof of an extension, porch or garage that is part of the same building does not get one, and there are no dormers or roof windows yet.

## 1. Certificates (top priority)

Bugs found in review:

- Pulling a circuit's figures into a schedule overwrites values typed in by hand.
- Assumed figures (supply defaults, board main-switch details) can print as if they were measured.
- The EICR overall result does not always follow the observation codes (any C1, C2 or FI should make it unsatisfactory).
- The signature pad can lose a signature when it redraws.
- An issued certificate can still be edited. It should lock, with "Amend" making a new revision (Rev A, B …) and the issuer's details kept as they were on the day.
- Schedules go stale when circuits or readings change after filling; insulation resistance values are rounded wrongly; old ring and RCD values stay after a circuit changes.
- 398 V shows instead of 400 V on three-phase; Copy carries the old signatures over; two certificates can get the same number.
- Schedule cells don't handle LIM, N/A and >999 everywhere; PAT next-due date; column widths; inspection items that must stay can be deleted; text overlaps on some PDF pages.
- The "needs attention" count, the CSV export, and client copies (nothing should change when a client opens one; the PDF header should show who it came from).

Features asked for:

- A check before issue that lists anything missing or failing.
- Certificates for additions: "whole installation", "circuits added since the last certificate" or chosen circuits, and a prompt when circuits aren't on any certificate.
- New certificate from a previous one; saved wording; a library of coded observations.
- Quick scheduling: fill down, one-tap ✓ / N/A / LIM / >999, Enter moves down, remembered values, "pull from project" that never overwrites, a flag when the project has newer readings.
- Logo on the PDFs and the editor header; next inspection date and a register; better phone layout; client copies show issued certificates only, locked.

## 2. Electrical calculations

- A circuit with no cable back to its board still passes the checks.
- Voltage drop ignores the sub-main feeding a sub-board.
- Lighting: the switch-drop length isn't added to a lamp's R1+R2, Zs and volt drop, so some lights show false "high resistance" faults.
- Three-phase boards: demand is added across phases instead of taking the busiest phase, and the feeder isn't marked three-phase.
- A board set as fed from itself (a loop) crashes the calculations.
- Board Zdb: the hot/cold correction, and which length is used.
- A ring end-to-end test with a BS 3036 fuse uses the wrong factor.
- Site lighting volt-drop limit (3 %).
- Buried cables should use a 20 °C ground temperature.
- Maximum Zs when relying on an RCD.
- Diversity should take the largest socket circuit first.
- Deleting a circuit leaves its points and cables still pointing at it; connecting needs checks; undo should clear a half-drawn cable.
- Restarting progress loses the start and due dates.
- Speed: every circuit is recalculated on every edit (about 0.3–0.5 s on a very large job). The groundwork is in `src/elec/network.ts` but isn't used yet.
- An edit that changes nothing still makes an undo step and a save.

## 3. Plan and 3D

- Site tool: the selected building can't be dragged by its floor.
- A Find jump is re-applied every time the plan opens.
- Corner and wall-end handles have no dead zone; tapping a middle handle adds a corner.
- A second tap on a hand-drawn room doesn't open its name.
- Dragging walls or rooms re-routes every cable on every move (slow on big jobs); pinch and wheel zoom and mouse hover redraw more than they need to.
- Dragging a room's edge leaves its doors and sockets behind.
- With a pen, palm touches aren't ignored.
- Walking with the mouse wheel can pass through walls.
- Try on a real phone or tablet: a cancelled touch counted as a tap, a two-finger tap, keys sticking after Cmd shortcuts. These were changed but only type-checked.
- Check where "Go" lands for items in a hall or stairwell. Landing spots were changed so you always stand on a floor.

## 4. Screens in general

- Dialogs: only the top one should close on Escape; tapping outside shouldn't lose what was typed; keyboard focus should stay inside.
- "You can undo this" messages need an Undo button.
- Deleting a circuit that is shown on its own ("Solo") leaves the plan filtered.
- Test tab: the buttons in the schedule should open the readings view.
- Saving: retry a failed save, and save when the page is closed.
- Warn about duplicate way numbers on a board.
- The wiring-diagram panel overlaps the tool dock on a laptop; the client-copy banner is too long on phones.
- Load the guided demo only when it is opened.

## 5. Working diagrams: next steps

- Work the building's own switches in the plan and 3D view, with the lights coming on in the model.
- Guided demo steps for Find, Notes, Share, readings per leg, faults and working diagrams; update the README; tests for search, notes, sharing and readings.

## 6. Carried over from round 9

- A bollard in a house garden starts a second garden lighting circuit.
- Roads and paths don't follow raised ground.
- A fan isolator isn't wired automatically by the lighting planner.
- The demo is cramped on a phone held sideways.
- Not yet tried inside the Claude app on a real phone.
