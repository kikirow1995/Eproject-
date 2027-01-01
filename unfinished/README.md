# New jobs on a build: nearly finished

**This is not in the app.** It is kept here so that it is not lost. Nothing in this folder is built, tested or put live, and
the app is the same with it or without it. Take the folder away in the commit that finishes the work.

`new-jobs.patch` is everything written so far, on top of `7cf4528`.

## Taking it up again

```
git apply --index unfinished/new-jobs.patch
```

If those files have been changed since, `git apply --3way unfinished/new-jobs.patch`.

## What it is

A job on a build, told in any number of scenes from the plan, a wall, 3D or on foot. Each has things lit up in it (an accessory, a
board, a piece of equipment, one leg of a cable between two points, a reading, a place where something is to go) and a panel of words that
can be moved and resized. Whoever the job is for goes from one scene to the next and back. `Explain` and `explains` stay the names in the
code; on the screen they are jobs.

What is drawn and wired is a **build** everywhere on the screen now, and a **job** is the work that is to be done there.

Types are clean and lint has no errors. The tests pass, those for all this among them, and so do the database's from nothing with the new
migration in it.

### Written, and seen working

- Making a job and going through one, in every view: `src/model/scenes.ts`, `src/features/explaining.ts`, `ScenePanel.tsx`, `SceneSheets.tsx`,
  `SceneStrips.tsx`, `spotlight.ts`, `camera.ts`, `src/plan/LitMarks.tsx`.
- The Jobs page, each job's own sheet, folders, who and when (`JobsTab.tsx`, `Explained.tsx`); New job on the drawing, on that page and from the front
  page; "Show only this", and a leg from here (`ShowThis.tsx`).
- Customers show several jobs, and each goes by itself. What they ask for comes on to the build as a job, whether shown or in words, with its photos
  on the build as well (`src/account/arrived.ts`). Done is done at both ends.
- Sharing with another engineer: always the build's name, and its address where it is said to. The job sheet, as a PDF.
- `supabase/migrations/20270118120000_jobs_in_scenes.sql`: **not put in the live database yet**.
- The demos, the lesson, and the task in Try it out. What the AI is told about all this.

### Still to be written

1. A last look at the sizes and colours that have not been looked at.
2. The AI making jobs with scenes, behind its own switch in `SKILLS`; for customers through `ask_for_job`.
3. Jobs going over to the Certiphase section for those who have both.
4. `README.md` and `ACCOUNTS.md`.
