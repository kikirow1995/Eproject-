# Still to do

Everything on the earlier lists was finished in December 2026. What the app does now is in `README.md`. This is what is left.

## Switching accounts on

- Follow `ACCOUNTS.md`: it needs accounts opening with Supabase, Fly and Stripe, in your own name. An email sender is only needed for people to sign themselves up: you can send them a link yourself.
- **Not tried on the real services yet.** It has been tested against Supabase running on a computer and stand-ins for Stripe, so go through step 6 of `ACCOUNTS.md` with pretend cards before opening it to anybody.
- The terms and privacy notice are a draft to be checked. They now have a part about the people who work for you.
- The Certiphase section comes with accounts. If they were set up before it was added, run **Set up accounts** once more, then add your employees: see "The Certiphase section" in `ACCOUNTS.md`.

## Could come later

- An email when a request is answered or another build is sent. At the moment it only shows in the app.
- Refunding a £5 request from inside the app. At the moment it is done in Stripe.
- Your prices and bank details for the other engineers in your company. At the moment each puts in their own.
- When a tester is next due calibration, for engineers at other companies: **Settings** keeps its serial number only. Yours has it, from the equipment list in the Certiphase section.
- Things for the library that have not been drawn yet: a pushchair, a playpen, a cat flap, a mop and bucket, a stairlift. Until then the AI can make them, or anybody can out of whatever is nearest with **Make one like it**.
- Bringing clients and jobs into the Certiphase section from a spreadsheet, and what each trainee is to have learnt by when.

## Needs a real phone or tablet

These were tested in a browser set to phone and tablet sizes with touch switched on, not on a device in the hand:

- The Share sheet when backing up all builds, and saving to Files or a cloud drive.
- **Save to Files** under Documents, with the **Save to certiphase** shortcut. One that was put together by hand has been on an iPhone: it opened the ZIP file and saved what was in it, and needed **Get Details of Files** to get at the name. The file that `node shortcut/make.mjs <folder>` makes has not: it has to be signed first (see the top of `shortcut/make.mjs`). To look at once it is on one: that it asks for the folder, makes the folders that are not there, puts the latest in place of the one before, and is in the Share sheet for a ZIP file. When there is an iCloud link to it, put that in `SHORTCUT_LINK` in `src/certiphase/data/filing.ts`, and the app gives people the link in place of the steps.
- The install prompts on Android and iPhone.
- A two-finger tap, a palm resting on the screen while using a pen, and a touch interrupted by a call or a swipe.
- The app inside the Claude app on a phone.
- Safari itself. The app was tried in the engine that Safari is built on, not on an Apple device.
- An iPhone Duo in the hand: the outside screen held sideways, the inside one, and opening it out part way through something. It was tested at sizes worked out from its measurements.
- Every menu and dialog with the phone's own keyboard up, and with the browser's bar along the bottom coming and going. Each was opened one by one at seven screen sizes, and typed in at five of them with a pretend keyboard over the bottom.
- Dragging and sizing the panels over the drawing with a finger, and pinching to zoom into a PDF.
- Sending a certificate, quote or invoice from the phone's Share sheet, and adding due dates to the phone's calendar.
- Taking photos with the camera from inside the app, and tracing over a photo of a drawing.
- How smoothly Walk runs at night on an older phone with many lights on.

## Before relying on it

- Set your own hourly rate, mark-up and fitting times in **More → Materials and prices**. The ones there to start with are only placeholders, and material prices start blank.
- Check the tabulated values and the certificate wording against your own copy of BS 7671:2018+A4:2026 and the current model forms. See "A note on the standard" in `README.md`.
- Have somebody with the books read these through once, as none of the originals could be opened while they were written: the clause numbers of BS 5839-1:2025 (fire alarms) and BS 5266-1:2025 (emergency lighting), the PAT limits and fuses, what a landlord must do and by when, the days and names for G98 and G99, and the lessons, before anybody learns from them.
