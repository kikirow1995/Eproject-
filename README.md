# EProject — Build it. Wire it. Certify it.

An electrical installation app for phones, tablets and laptops. Model a building or a whole site, wire it circuit by circuit with live BS 7671 design checks, walk through it in 3D with the wiring diagram in your hand, find faults from point-to-point readings, keep an asset register, and write up the certificates.

Everything runs in the browser and is saved on the device. There is no server and no account, and the app keeps working offline once it has been opened.

## What it does

**Build**
- 2D floor plans, drawn the way that suits the job: draw walls from corner to corner and every area they close in becomes a space, or drag out whole rooms that snap together and share walls. The two mix freely — a wall drawn across a room splits it.
- Walls stay editable: drag one to move it, drag an end to stretch or swing it. Corners stay joined, and doors, windows and anything mounted on the wall go with it.
- Label any space with a tap (common names are one tap, anything else can be typed), or drag a box to label an open area that has no walls.
- Stairs of any everyday shape that link one level to the next: straight, a quarter turn or a U-turn, to the left or right, with a landing or winders at each turn. Pick the shape, tap where the bottom step is, then set how many steps come before each turn. Every step is drawn and numbered on the plan, built in 3D and can be climbed in the walk-through. The floor above is opened up over the whole flight whichever rooms it comes up under, with a guard rail round the opening; put stairs on the top storey and the next one is added for them to lead to.
- A roof for each building from the Roof button: gable, hip, lean-to or flat, with the pitch and overhang set by plus and minus buttons and the ridge turned either way. Lower parts with nothing built over them get a flat roof of their own. Outside walls can be faced in brick, render, stone, timber or metal.
- Doors and windows, buildings with any number of levels (a new level can start with the walls of the one below), and several buildings on one site, each positioned, rotated and named.
- 3D orbit view (cut away to the level you are on) and a first-person walk-through with a joystick on touch screens, a minimap and level up/down.
- An outside: sky above and grass underfoot. Walk out of a door, round the building and into the next one, or use Step outside to stand back and look at it. The Whole building button shows every storey with the roof on; Layers has switches for roofs and for the sky and grass.

**Wire**
- **Electrics** opens a tray of the everyday items — double socket, ceiling light, downlight, switch, fused spur, cooker switch, smoke alarm and more — with every other item one tap away behind a search. Pick one and tap where it goes: it snaps to the wall at its usual height, or onto the ceiling.
- Items wire themselves. Sockets join a ring for their storey (and the ring stays closed), lights loop on from the nearest light, a switch drops from the light in its room, and a cooker, shower or car charger gets a circuit of its own. The tray says which circuit the next item will join before you tap.
- No consumer unit yet? Place items anyway — they wait, and the moment the consumer unit goes on the wall everything is wired to it.
- The same tray works in 3D and while walking: press Add, then tap a wall, the floor or the ceiling.
- From a room's panel, lay out a whole grid of downlights or lights in one press.
- Prefer to do it by hand? Choose a circuit in the tray instead of "Wire automatically" to chain items in the order you tap, spur off any point, and close rings yourself. Boards and sub-boards, and circuits from templates (rings, radials, lighting, cooker, shower, EV, fire, sub-mains…), are all still there.
- Cable routes are worked out through ceiling voids, floors, walls or underground, with every installation reference method from Appendix 4 (A, B, C, D1/D2, E, F, G and the insulation methods 100–103).
- Live checks on every circuit: Ib ≤ In ≤ Iz with correction factors, voltage drop, earth fault loop impedance against the device, adiabatic check on the cpc, RCD and AFDD requirements — with the working shown.
- Show, hide or solo any circuit; cable runs on or off; a wiring diagram for each circuit that you can keep open while you walk round.

**Test and fault-find**
- Expected R1+R2 and Zs at every point, ring end-to-end and cross-connected values, and the resistance between any two points on a circuit.
- Type in what you measure: the fault finder compares your readings along the run with the model and highlights the stretch of cable where they part company — then shows it on the plan or walks you to it.

**Certify**
- Electrical Installation Certificate, Electrical Installation Condition Report and Minor Electrical Installation Works Certificate laid out for BS 7671:2018+A4:2026, plus fire alarm (BS 5839-1 and -6), emergency lighting (BS 5266-1), EV charge point, solar PV, danger notice, isolation record, risk assessment, job sheet and in-service equipment (PAT) records.
- Each certificate starts filled in from the project: client, supply and earthing, boards, circuits and the test results you recorded. Inspection schedules tick through quickly and coded items become observations automatically.
- Sign on screen, export to PDF, and find any certificate from any project in the library.

**Assets and the site menu**
- Place boilers, fire panels, EV chargers, plant and appliances on the plan with make, serial, service dates and test history.
- One menu lists every building, level, room and everything in each room. Tap to show it on the plan, or teleport straight to it in 3D.

Also: observations pinned to the plan, a materials take-off with cable lengths, calculators (cable size, maximum Zs, R1+R2, adiabatic, kW↔A), undo/redo, project backup and import, light and dark themes.

## Running it

```bash
npm install
npm run dev        # development server
npm run build      # production build in dist/
npm run build:embed  # copy for a hosted viewer frame (no service worker), in dist-embed/
npm run preview    # serve the production build
npm test           # unit tests for the calculation engine and the plan geometry
```

The production build uses relative paths, so the contents of `dist/` can be hosted from any folder on any static web host. On a phone or tablet, open it in the browser and choose **Add to Home Screen** to install it as an app.

`.github/workflows/pages.yml` builds and publishes to GitHub Pages when changes reach `main`. It does nothing until Pages is switched on for the repository with GitHub Actions as the source.

## Where the data lives

Projects, certificates and settings are stored in the browser's IndexedDB on the device you are using. Use **More → Data → Download backup** to keep a copy or move a project to another device. Clearing the browser's site data removes everything that has not been backed up.

## A note on the standard

The app is an aid to a competent person, not a replacement for one. The tabulated values (current ratings, voltage drop, maximum Zs, correction factors) and the wording and numbering of the inspection schedules are built into the app and should be checked against your own copy of BS 7671:2018+A4:2026 and the current IET model forms before you rely on them. Reference method D2 uses the D1 ratings as a cautious stand-in. Maximum demand figures use simple diversity and are estimates. The person who signs a certificate remains responsible for the design, inspection and testing it records.

## How it is put together

| Folder | What is in it |
| --- | --- |
| `src/model` | Data model, project operations, the store (with undo/redo and autosave) and the example house |
| `src/elec` | BS 7671 tables, cable routing, the resistance network and all circuit calculations |
| `src/plan` | The 2D plan editor |
| `src/three` | The 3D viewer and walk-through |
| `src/features` | Screens: model, circuits, test, assets, site menu, settings, calculators |
| `src/certs` | Certificate definitions, autofill from the project, editor, library and PDF export |
| `src/ui`, `src/platform` | Shared interface pieces and device storage |

Built with React, TypeScript, Vite, three.js, Zustand and jsPDF.
