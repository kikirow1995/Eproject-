# New jobs on a build: part written

**This is not in the app.** It is kept here so that it is not lost. Nothing in this folder is built, tested or put live, and
the app is the same with it or without it. Take the folder away in the commit that finishes the work.

`new-jobs.patch` is everything written so far, on top of `7cf4528`.

## Taking it up again

```
git apply --index unfinished/new-jobs.patch
```

If those files have been changed since, `git apply --3way unfinished/new-jobs.patch`.

## How far it has got

What it is for: a job on a build, told in any number of scenes from the plan, a wall, 3D or on foot. Each has things lit up in it
(an accessory, a board, a piece of equipment, one leg of a cable between two points, a reading, a place where something is to go) and a panel
of words that can be moved and resized. Whoever the job is for goes from one scene to the next and back. `Explain` and `explains` stay the names in
the code; on the screen they are jobs.

Types are clean and lint has no errors. Making a job, and going through one, has been tried in a browser on a phone, a phone on its side, a tablet and a
computer. No tests have been written for it yet, and those there are have not all been run on it.

### Written, and seen working

- `src/model/types.ts`, `scenes.ts`, `explain.ts`: what a scene holds (`Lit`, `PanelAt`, `ScenePhoto`, `shows`), turning things on and off, the leg
  between two points, what is lit and what is left faint, where the panel goes on any screen, folders, who and when.
- `src/elec/readingsAt.ts`: every reading there is at a thing, in words.
- `src/model/store.ts`: `through.edit`, `lighting`, `legFrom`, `only`; `quietly(fn)`, a change that Undo does not go through.
- `src/features/spotlight.ts`, `src/plan/LitMarks.tsx`, and the plan, wall and 3D views: drawing what is lit, and keeping it clear of the words.
- `src/features/camera.ts`: where the drawing is looked at from, and taking its picture. `src/features/scene.ts`: the state of the scene that is up.
- `src/features/explaining.ts`: making a job, the next scene, taps, going from scene to scene, pictures that take themselves, finishing.
- `src/features/ScenePanel.tsx`, `SceneSheets.tsx`, `SceneStrips.tsx`, `explain.css`: the panel, the bar of what can be pointed out, and what is said above the drawing.
- Back, Escape and the letters on the keyboard with a job up; the photos of a scene counted, kept and sent.

### Still to be written

1. **A Jobs page** on the build: cards with the first scene, folders, who it is for, wanted by, urgent, done. Open ones first. Notes stays for information only.
2. **"New job"** on the drawing, on the Jobs page, and from Home for a new place or a build that is there. (It is in the tools.)
3. **"Show only this"** on a cable, an accessory and a piece of equipment. (The strip over the drawing, and "Show all", are there.)
4. Customers: several jobs not sent yet, each sent by itself (`sendExplain(id)`). A new migration, dated after `20270117120000`, to raise the limit on
   `requests.explain` from 60 scenes and 300,000 letters to about 1,000 and 1,500,000.
5. Sharing and the PDF: always the build's name, what is pointed out, and the photos; a photo taken in a scene pinned on the build as well.
6. The AI making jobs with scenes, behind its own switch in `SKILLS`; for customers through `ask_for_job`. And jobs going over to the Certiphase section for
   those who have both.
7. The lesson, the demos, the tasks in Try it out, the guides, and tests for all of it. `StepSheet` and `MarkPad` stay for jobs with nothing drawn.
