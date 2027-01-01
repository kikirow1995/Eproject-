# New jobs on a build: half written

**This is not in the app.** It is kept here so that it is not lost. Nothing in this folder is built, tested or put live, and
the app is the same with it or without it. Take the folder away in the commit that finishes the work.

`new-jobs.patch` is everything written so far, on top of `7cf4528`: 17 files changed and 6 new ones.

## Taking it up again

```
git apply --index unfinished/new-jobs.patch
```

If those files have been changed since, `git apply --3way unfinished/new-jobs.patch`.

## How far it has got

Types are clean and lint has no errors. No tests have been written for it or run on it, and it has not been looked at in a
browser. **It must not go live as it is**: a tap with the Explain tool already makes a scene in the new way, and there is
nowhere yet to write its words.

What it is for: a job on a build, told in any number of scenes from the plan, a wall, 3D or on foot. Each has things lit up in it
(an accessory, a board, a piece of equipment, one leg of a cable between two points, a reading, a place where something is to go) and a panel
of words that can be moved and resized. Whoever the job is for goes from one scene to the next and back. `Explain` and `explains` stay the names in
the code; on the screen they are jobs.

### Written

- `src/model/types.ts`, `scenes.ts`, `explain.ts`: what a scene holds (`Lit`, `PanelAt`, `ScenePhoto`, `shows`), turning things on and off, the leg
  between two points, what is lit and what is left faint, where the panel goes on any screen, folders, who and when.
- `src/elec/readingsAt.ts`: every reading there is at a thing, in words.
- `src/model/store.ts`: `through.edit`, `lighting`, `legFrom`, `only`; `quietly(fn)`, a change that Undo does not go through.
- `src/features/spotlight.ts`, `src/plan/LitMarks.tsx`, and the plan, wall and 3D views: drawing what is lit, and keeping it clear of the words.
- `src/features/camera.ts`: where the drawing is looked at from, and taking its picture. `src/features/scene.ts`: the state of the scene that is up.
- `src/features/explaining.ts`: making a job, the next scene, taps, going from scene to scene, pictures that take themselves, finishing.

### Known to be wrong

1. `PlanView.tsx` brings in `LitLine` and does not draw it, so a lit cable is not drawn over on the plan. After the cables:
   `<LitLine d={voidView ? c.dIn : c.d} />` for each one in `lights.cables`. (On a wall it is done.)
2. 3D does not mark the two ends of a leg (`lights.ends`). The plan and a wall do.
3. `snap()` in `camera.ts` cuts every picture by what `spare()` gives. 3D and on foot are drawn without the lean, so theirs are to be cut
   round the middle: `x: (w - wide) / 2 / w, y: (h - high) / 2 / h`.
4. Loose ends of cable are still drawn on the plan and a wall when only some things are to be shown.
5. Photos added to a scene are not counted by `pictureIds` in `model/photos.ts`, so they could be cleared away as unused; nor are they
   sent by `account/told.ts`, `account/sync.ts` or `features/ShareNote.tsx`. All go by `s.pic`; they should go by `picturesOf` in `explain.ts`.
   (`src/startup.test.ts` keeps `explain.ts` out of the first page: see where `photos.ts` is fetched first.)
6. `useScene` is not put away when a demo begins: `src/tour/world.ts`, and `world.test.ts`.
7. `platform/back.ts` knows nothing of a scene that is up: Back and Escape should give up a leg half pointed out first, then finish.

### Still to be written

1. **The panel** (`ScenePanel`, in place of `ThroughBar`), the same for whoever makes it and whoever reads it. Its head: the build's name, the job's name, fold,
   change, close. Then the words, typed straight into it; what is lit, each with a way to take it off; "Only these"; photos. Its foot: Back, "Scene 2 of 5"
   (opens the job's sheet), Next. Moved by its head and resized from its edges and corners, by `panelBox` and `panelFrom`. Where its maker puts it is
   kept with the scene (`putPanel`); anybody else moves it for themselves only. Words are written after a pause, and on leaving.
2. **The bar** (`SceneBar`, in place of `ExplainBar`), where the tools are: Item, Leg, Reading, Place, then New scene and Finish. The tools are hidden while a
   scene is up. Small sheets for choosing readings, and for what is to go in a place. "Back to this scene" and "Use this view" once the view has been moved
   (`keepScene` is to be called about every 300 ms).
3. **A Jobs page** on the build: cards with the first scene, folders, who it is for, wanted by, urgent, done. Open ones first. Notes stays for information only.
4. **"New job"** on the drawing, in the tools (in place of Explain), on the Jobs page, and from Home for a new place or a build that is there.
5. **"Show only this"** on a cable, an accessory and a piece of equipment, and one leg between two points, with "Show all" to go back.
6. Customers: several jobs not sent yet, each sent by itself (`sendExplain(id)`). A new migration, dated after `20270117120000`, to raise the limit on
   `requests.explain` from 60 scenes and 300,000 letters to about 1,000 and 1,500,000.
7. Sharing and the PDF: always the build's name, what is pointed out, and the photos.
8. The AI making jobs with scenes, behind its own switch in `SKILLS`; for customers through `ask_for_job`. And jobs going over to the Certiphase section for
   those who have both.
9. The lesson, the demos, the tasks in Try it out, the guides, and tests for all of it. `StepSheet` and `MarkPad` stay for jobs with nothing drawn.
