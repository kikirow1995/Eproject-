# Still to do

Everything on the earlier lists (certificates, calculations, plan and 3D, attics, screens, working diagrams, and what was carried over from round 9) was finished in rounds 12 to 20, December 2026. What the app does now is in `README.md`.

These are what is left. None of it can be done from the code alone.

## Switching accounts on

- Follow `ACCOUNTS.md`: it needs accounts opening with Supabase, Fly and Stripe, in your own name. An email sender is only needed for people to sign themselves up: you can send them a link yourself.
- **Not tried on the real services yet.** It has been tested against Supabase running on a computer and stand-ins for Stripe, so go through step 6 of `ACCOUNTS.md` with pretend cards before opening it to anybody.
- The terms and privacy notice are a draft to be checked. They now have a part about the people who work for you.
- The Certiphase section comes with accounts. If they were set up before it was added, run **Set up accounts** once more, then add your employees: see "The Certiphase section" in `ACCOUNTS.md`.

## Could come later

- An email when a request is answered or another job is sent. At the moment it only shows in the app.
- Refunding a £5 request from inside the app. At the moment it is done in Stripe.
- Your prices and bank details for the other engineers in your company. At the moment each puts in their own.
- Whose each test instrument is, and when it is next due calibration.

## Needs a real phone or tablet

These were tested in a browser set to phone and tablet sizes with touch switched on, not on a device in the hand:

- The Share sheet when backing up all jobs, and saving to Files or a cloud drive.
- The install prompts on Android and iPhone.
- A two-finger tap, a palm resting on the screen while using a pen, and a touch interrupted by a call or a swipe.
- The app inside the Claude app on a phone.
- An iPhone Duo in the hand: the outside screen held sideways, the inside one, and opening it out part way through something. It was tested at sizes worked out from its measurements.
- Every menu and dialog with the phone's own keyboard up, and with the browser's bar along the bottom coming and going. Each was opened one by one at seven screen sizes, and typed in at five of them with a pretend keyboard over the bottom.
- Dragging and sizing the panels over the drawing with a finger, and pinching to zoom into a PDF.
- Sending a certificate, quote or invoice from the phone's Share sheet, and adding due dates to the phone's calendar.
- Taking photos with the camera from inside the app, and tracing over a photo of a drawing.
- How smoothly Walk runs at night on an older phone with many lights on.

## Before relying on it

- Set your own hourly rate, mark-up and fitting times in **More → Materials and prices**. The ones there to start with are only placeholders, and material prices start blank.
- Check the tabulated values and the certificate wording against your own copy of BS 7671:2018+A4:2026 and the current model forms. See "A note on the standard" in `README.md`.
