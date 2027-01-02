# Setting up accounts

The app has sign-ins, memberships and card payments built in, but switched off. Until the steps below are done, everyone gets the app as it was: no sign-in, everything kept on their own device.

Allow an afternoon. Nothing here needs any programming: it is opening accounts, copying keys from one page to another, and pressing a button. Menus on these websites move about, so if something is not where this says, look for the same words nearby.

**Never put a secret key in a file, an email or a chat.** Each one goes only in the box named below.

## What each sign-in can do

| | Creator (you) | Engineer | Customer | Your employee |
|---|---|---|---|---|
| Costs | Nothing | £15 a month for the first in a company, £5 for each other one | £10 a month | Nothing |
| Draw, wire, test, certify, as many as they like | Yes | Yes | No | Only if you let them |
| Use the library, and keep things of their own in it for their whole company | Yes | Yes | No | Only if you let them |
| Offer one of those to everybody who uses the app | Gives it to them, and says yes or no to what others offer | Offers it, and you say yes or no | No | – |
| See what the app says looks wrong on a build, and say that it is fine | Yes | Yes | No, nor that there is any | Only if you let them |
| Their own badge and company details on certificates | Yes | Yes, one for the whole company | – | Yours, if you let them |
| See builds | Everyone's, with prices, and can change them | Their own company's | Only what is shared with them, without prices | The Certiphase jobs they are assigned to, without your prices |
| Send a build to a customer to look round | Yes, free or paying | Yes, the customer pays | No | No |
| Send a build to an engineer in another company | Yes | Yes, without prices. It waits until they add it | No | No |
| Who is in the list to send to | Everybody | Their own customers and clients, their company, and engineers they have sent to or been sent something by | – | – |
| Ask for new work, a fault to be looked at, or a test, on a day that suits | – | Answers with a day, several days or a quote | Free | – |
| Show in 3D what they would like, or explain it shot by shot, and send it | Gets them all, puts them on the drawing | Gets those sent to their company | Free | – |
| Share a note, or a job on a build, with an engineer in another company | Yes, and sees everybody's without being sent them | Yes, to look at and not change | – | – |
| Ask the AI, have it build a property from photos and a plan, make a job scene by scene, or make something for the library (step 10) | Yes | Only if you let them, and only what you leave switched on. They pay for what they use, or you do | Only if you let them, to ask and to show you a job: it never changes a build for them | Only if you let them, as an engineer of yours |
| Ask the AI in Certiphase, and have it put things in there: jobs, hours, receipts and the rest (step 10) | Yes | – | – | Only if you let them, and only for what is theirs. You pay for what they use |
| Fill in a certificate from a photo of the board (step 10) | Yes | The same | No | – |
| Learn from the lessons | Yes, and you say which of them anybody else can | Only those in your own company | No | Yes, under **Training** |
| Ask for other people's work to be added | – | Answers requests | £5 each time, with the certificate | – |
| Add people, remove them, let them in free, set prices and packages | Yes | Adds and removes engineers in their own company | No | No |
| Play and send the four films about the app, and open the finished build behind each | Yes | No | No | No |
| Try the app out as any of these people, all of them made up | Yes | No | No | No |
| The Certiphase section | Yes, all of it | No, unless you switch it on for them | No, unless you switch it on for them | Yes, their own records |

**EProject and Certiphase are given to people separately.** Being added to one never lets anybody into the other. **People → Access** has everybody, with a switch for each, and only you can change them. The same list is in Certiphase under **App access**.

You choose free or paying for every engineer and customer when you add them, and can switch it whenever you like: press their name in **People**, then **Pays** or **Free**.

## What it runs on, and what it costs

| | What for | Cost |
|---|---|---|
| [Supabase](https://supabase.com/pricing) | Sign-ins, builds, photos | Free to try. The free one stops after a week with nobody using it and has no backups, so move to the paid one (from $25 a month) before real customers |
| [Stripe](https://stripe.com/gb/pricing) | Card payments: memberships, requests, and what others use of the AI | No monthly fee. They keep a percentage and a few pence of each payment, and a little more of monthly ones |
| [Fly.io](https://docs.fly.io/about/pricing) | The website the app is on | About $2 a month if it never slept, and it sleeps when nobody is opening it. On an older personal account [a whole bill under $5 is let off](https://docs.fly.io/about/free-waiver); at $5 or more all of it is charged |
| A web address | The one your website has now, or a new one | About £10 a year |
| An email sender (Resend, Brevo, Postmark or your own email company) | Sign-up and password emails | Often free for small numbers |
| [Claude, from Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) | The AI: the chat, building a property from photos, making things for the library, writing lessons, and reading a board from a photo. You can leave this out | Nothing until it is used, then for what is used. The app says what each request came to, and has other people pay for theirs by card, with something on top for you |
| GitHub | The code, kept private | Free |

GitHub itself cannot be the website for this, even on a paid plan: it [does not allow Pages to be used for an online business or for passwords and card details](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Where the keys go

All of them go in one place, in this repository on GitHub: **Settings → Secrets and variables → Actions → New repository secret**. The **Name** has to be exactly as it is here. Once saved, nobody can read them back, not even you.

| Name | What goes in it | From step |
|---|---|---|
| `FLY_API_TOKEN` | the token from Fly, all of it, with the `FlyV1` at the start | 1 |
| `FLY_APP` | a **new** name for the app on Fly, in letters, numbers and dashes | 1 |
| `SUPABASE_PROJECT` | the project ID | 2 |
| `SUPABASE_ACCESS_TOKEN` | the access token. It starts `sbp_` | 2 |
| `CONTACT` | who runs the app and how to reach them, such as your trading name, address and email. Everybody can see it, in the terms | 2 |
| `STRIPE_SECRET_KEY` | Stripe's secret key. It starts `sk_test_` while you try it, and `sk_live_` for real money | 5 |
| `ANTHROPIC_API_KEY` | the key from Anthropic. It starts `sk-ant-` | 10 |
| `APP_URL` | the app's own address, with `https://`. Leave it out until step 7: without it the app is at its `.fly.dev` one | 7 |

## 1. The website, on Fly

Your old website is not touched by this. The app goes up beside it under a new name, and takes over its address only at step 7.

1. Sign in at fly.io. Under the same account as your old website, open **Tokens** and make an **organization** token. Set it to run out in, say, a year. It can change anything in that Fly account, so treat it like a password.
2. Think of a new name, such as `yourname-app`. It must not be the name your old website has on Fly.
3. Add `FLY_API_TOKEN` and `FLY_APP` on GitHub.
4. **Actions → Put the app on Fly → Run workflow**. After a green tick the app is at `https://` the name `.fly.dev`, without sign-ins for now.

It stops by itself if there is already another website under that name. From then on the app updates whenever the code changes. If your Fly account is not a personal one, ask whoever looks after the code to set `FLY_ORG` in `.github/workflows/fly.yml`.

## 2. Supabase, for the sign-ins

1. Sign up at supabase.com, with the email address that you will use in the app, and press **New project**. Choose the **London** region. Keep the database password it asks for somewhere safe.
2. In the project's settings, copy the **project ID**: twenty letters.
3. From your own account menu, not the project's, open **Access tokens** and make one with **full access**. Copy it: it is shown once. It can change anything in that Supabase account, so treat it like a password.
4. Add `SUPABASE_PROJECT`, `SUPABASE_ACCESS_TOKEN` and `CONTACT` on GitHub.
5. **Actions → Set up accounts → Run workflow**. It puts in the database, the server and the sign-in settings. After a green tick, **Put the app on Fly** runs by itself, and the app then opens on the sign-in page. A red cross says what is wrong.

Nobody can pay until step 5, but you can sign in, and let people in free.

## 3. Make yourself the creator

1. Open the app and sign up as an engineer, with your own email. Press the link in the email.
2. In Supabase open **SQL Editor**, paste this with your email in it, and run it:

   ```sql
   select private.make_creator('you@example.com');
   ```

3. Open the app again. You now have **People** in the menu, and nothing to pay.

Nobody can do this from inside the app, so nobody else can make themselves the creator.

## 4. Letting other people in

**With a link that you send yourself.** This needs nothing else setting up.

1. **People → Add someone**. Put in their name and email, choose **Free** or **They pay**, and press **Make their link**.
2. Send it to them by text, WhatsApp or your own email. They open it, choose a password, and they are in. If they pay, they are asked for a card first, which needs step 5.

A link is only for the person it was made for, and lasts two weeks. **Send their link**, on their page in **People**, makes another and stops the one before. Once they have joined the button says **New password**: that is for when they have forgotten theirs. It works once, and lasts a day. Only the creator can make links.

If one of your engineers sends a build to somebody who has no account, they are under **People → Customers → Waiting for a link**, for you to make them one.

**With emails that the app sends.** You need this only if you want people to sign themselves up, to get their own new password, or to be asked by your engineers. Until it is done Supabase only sends a few emails an hour, and [only to people in your own Supabase team](https://supabase.com/docs/guides/auth/auth-smtp).

Open an account with an email sender, then in Supabase under **Authentication → Emails → SMTP settings** put in the details that it gives you.

## The Certiphase section, for your own company

This is the section for you and your employees: jobs, calendars, timesheets, leave and bonuses. It comes with step 2, needs nothing else, and does not need Stripe. If your accounts were set up before it was added, or something has been added to its part of the database since, run **Actions → Set up accounts** once more. Until that is done, it says so.

1. Press **Certiphase** on the bar along the top. **EProject**, beside it, brings you back to the page you left. Under **Settings** there, set your company details, the format of your job numbers and the next one, your working hours, and the holiday allowance.
2. **Employees → Add employee**. Enter their name, email and job title, and send them the link it gives you. They choose a password and can then sign in.
3. They open the app at its usual address, or add it to their phone's home screen. On the sign-in page they choose **Certiphase employee sign-in**. After the first time it opens there by itself.

- **Who can get in.** You and your employees. Nobody else can, whatever they pay, and the rule is in the database as well as on the screen. Only you can add an employee, change their pay, or remove them.
- **What they can see.** Their own jobs, calendar, timesheets, leave, bonus and documents. Not your prices, nor what anybody else is paid, nor what you or a colleague paid for materials, unless you switch that on under **Settings → Company**. **Private notes** on a client are only for you. They can see their colleagues' names and phone numbers, but not their timesheets or leave.
- **With no signal** what they add is kept on their own device, and goes by itself later. A line at the top says how much is still to upload. If a job has been deleted by then, or they are no longer on it, what they had added to it stays there under **Not added**, to copy, send or save.
- **Training.** The lessons that you have said yes to are in their menu under **Training** (see **Learning**, further down). One that they have been through is down as completed, with the day. **Employee records**, on the same page, has who has completed which. It says that they have been through it, and is no proof that they can do the work.
- **Receipts and invoices.** They photograph them from the dashboard, a job or the **+** button, and say how it was paid for. What is on a supplier's account waits for you under **Supplier invoices**; what they paid for themselves waits under **Expenses**.
- **Bonuses.** Under **Bonuses → New bonus scheme** you choose what is measured, the targets, how much each pays and how it is paid. Only you can set or change them. A scheme can have one measure with targets, or several measures, including ones you make yourself. Your employees say whether each of those is completed, with photos and a note; only you can tick it off, and nothing counts until you have. When a period ends, award what has been earned under **Payouts**, and mark it as paid there once it has been.
- **Daily measures.** Beside each measure in a scheme, choose **Daily** and the days of the week, or start from the **Daily measures** template. Your employees have them on their dashboard each day. You can sign days off whenever it suits you, under **Bonuses → Progress**: one day, all of a person's days, or everything that is waiting. **All days** shows every day of the period, and you can sign off a day that they forgot. Days on leave, bank holidays and closures are left out.
- **Targets for yourself.** Under **Who is it for?** choose **Myself**. Only you can see it. Your own measures count as soon as you mark them as completed, and what you earn is under **Payouts** with everybody else's.
- **Tasks.** **Tasks → New task**, for everybody or only some, once or as often as you say. You choose whether it needs photos, and whether it has anything to do with a bonus: nothing, required before a scheme pays, or an amount of its own. Whoever does it says what was done, in words, with photos or both. Who did it and when is kept with it, and then you sign it off, or return it with a message. **End task** stops one that repeats, and keeps what has been done.
- **Private tasks.** You and every employee can make a task that nobody else can see: choose **Private** under **Who is it for?**. That goes both ways: you cannot see an employee's private task, here or in the database, unless they share it with you. **Share**, on the task, lets in whoever its maker chooses, and who that is can be changed or stopped at any time. Once it is shared, whoever completes it says what was done, and whoever made it signs it off. One that is kept private is finished when its maker says so.
- **Who reports to whom.** Under **Employees**, **Who reports to whom** shows you at the top and everybody else under somebody. Press a name to change it. Whoever has people below them, however far down, can send those people tasks and sign them off. You see those tasks too, and can sign any of them off. It gives nobody anything else: not their hours, their pay or their leave.
- **Equipment they have been given.** **Vehicles & equipment → Employee equipment lists**, or **Equipment** on their own page. List what they have, and they are asked to check it and sign for it on their phone, or can sign on yours. You can change it whenever you like. If it has been signed already, that makes a new version for them to sign, and the signed one is kept. The wording that they sign is under **Settings → Lists**.
- **What a job comes to.** A job has an agreed price, or an hourly rate plus materials: choose under **Pricing** as you make it, or at the top of the job later. The hourly rate, the mark-up on materials and the VAT are the ones from **Settings → Prices and payment** here, and can be changed for that job alone. **Where this job stands**, at the top of each job, has what it comes to so far, what has been invoiced and paid, and **To charge now**. Time is counted when somebody clocks out, or you add it yourself; materials are counted from the receipts, supplier invoices and items on the job. **Record invoice** after each visit, or once at the end: what has not been invoiced stays for the next. Your employees see none of this.
- **Invoices.** **Send invoice**, under **Financials** on a job, makes the invoice as a PDF, to look at, download or send from your phone. It has what the work was, the VAT, what has been paid already, your bank details and the day it is due. Put those in once, under **Settings → Company**: the account, your VAT number and how many days people have to pay. What you have typed in EProject is there already. Each invoice keeps its own due date, which can be changed on it, and so can what it is for. One for a job by the hour can list the dates, hours and materials. Those that are overdue are on your dashboard, in **Jobs** under **Awaiting payment** and on the job, with **Remind** beside them. **Awaiting payment** has every job that you have not marked as paid, and says why each is there: not invoiced yet, invoiced and when it is due, part paid, or not finished but with hours or materials on it to charge for. Nothing is sent by itself. An accountant should look at the first one, as with anything about VAT.
- **A job that is done already.** **Jobs → Already completed**, or **Job already completed** under **New**, is for one that was never put in. Say what was done, who for, the day, the hours, the materials and the price, as much of it as you know. It gets a job number and is completed from the start, with nothing in the calendar, and **Save and invoice** goes straight on to its invoice.
- **Quotes, invoices and reports with no build.** **New document**, on the dashboard, in **Jobs**, on a client and under **Documents**, makes a quote, an invoice or a job report, for a client you choose or one you put in there and then. A quote is made into a PDF and sent like an invoice. Once the client says yes, **Accepted** makes it a job at that price. Quotes here are numbered CQ-, so that they are never mistaken for the ones you make in EProject. Each can be changed, copied or deleted.
- **Documents.** In the menu of both apps, with every quote, invoice, certificate, report and drawing there is, each in its own section. It is one list: what is made in either app is in both, and nothing has to be sent across. A job report is kept there each time that one is sent or saved. Type a job number to see everything for that job. What an engineer makes is in your list as well, and you are told of it.
- **One job number.** Each job, each new quote and each build in EProject is given a number out of one series, the one under **Settings → Job numbers**, and no number is given twice. A quote keeps its number when it becomes a job, and a job for a build has the number of that build. Quotes and invoices have numbers of their own as well, and the job number is printed on all of them. **Send list**, under **Materials**, puts it in the subject and asks the supplier to put it on the delivery note and the invoice. The builds and quotes that you had before this are given one too: a build that already has a reference typed on it keeps that.
- **What passes over by itself.** Where a build is one job in Certiphase, the price that is accepted for it in EProject becomes the agreed price of the job, and the invoice that is sent becomes its invoice, with its number, its VAT and its dates. This is done on your own device, when you have a signal. What you have put on the job by hand is never written over, and what you take off is not put back. Where a build is several jobs, or is charged by the hour, you choose, under **Quotes and invoices in EProject** on the job. A payment is always yours to record.
- **Who can make quotes and invoices.** You, and everybody you have given both apps. They see the quotes that they have made or that are for their own jobs, and what has been invoiced and paid on those, and not costs, wages, profit or your notes on the money. They can invoice at an agreed price, and not by the hour. Your VAT and bank details are put on what they make. To stop somebody, switch off **Quotes and invoices** beside their name under **Employees → App access**.
- **Save to Files.** The button at the top of **Documents**, in both apps. It saves every document in a folder of its own kind, **Quotes**, **Invoices**, **Certificates**, **Reports**, **Drawings**, **Other documents** and **Builds**, inside your **certiphase** folder. Each file is called what it is, its job number and a number of its own, such as **CERT-CP-27-0042-1**, and the next certificate for that job is **-2**. A document keeps its name, so saving the latest of it replaces the one before. It is called the same wherever it is saved or sent from. An iPhone does not let a website put things in Files by itself, so it is done with a shortcut: press **Set up the shortcut** once and follow the steps. From then on press **Prepare**, **Save** and, on the Share sheet, **Save to certiphase**. Any folder that is missing is made. Without the shortcut, **One ZIP file** does the same with one more press in Files. A computer with Chrome or Edge saves straight into the folder. Drafts are left out, and only what is new or has changed is offered next time.
- **Messages to your customers.** **Message**, next to **Directions** and **Call** on a job, and on a client's page, has the words written for you: appointment confirmed or changed, on my way, running late, work completed, the invoice, a payment reminder, payment received. They have the day, the time and the job number in them, and can be changed before they go. Choose text message, WhatsApp or email, and it opens on your own phone or computer with the words in it, so it comes from you. Your employees have the ones about the visit, and none about money.
- **Materials still to buy.** **Materials**, in the menu, has everything that is required, on order or to return, for every job in one list, the soonest visit first. Look at it by job or by item, and **Send list** writes it out for the supplier, with the job numbers on it. Tick what you have ordered or picked up and press **Mark as ordered** or **Mark as received**. The dashboard says when something is still required for a visit by the next working day. Your employees have the list for their own jobs. Put things on it with **Add material**, there or on the job, as **Required**.
- **Certificates that are due again.** The dashboard shows those due within two months, and **Certificates → Next due** has all of them. **Message** asks the client, and the certificate says when they were asked. **Create job** makes the job, with the client, the address and the date filled in. From then on the certificate says which job it is, and is not asked about again.
- **Materials, and the receipts for them.** Put a price on each item under **Materials**, and the receipt can be kept beside it without being added as well: **Job cost → Record only**, on the receipt. A receipt put on a job that has priced materials already starts that way. **Cost of materials**, on the same page of the job, shows what the prices come to, what the receipts come to and which of them count, and changes them all with one press.
- **Changing a job that is finished.** **Edit hours and costs**, at the top of the job, has everybody's hours, the materials, the receipts and the price on one page. Hours put in there take the place of the ones that were there. Nothing is added twice, and **Undo** puts it all back. An invoice that has been recorded stays as it was unless you tick to change that too.
- **What is still to come in.** **Expected income**, on your dashboard, adds up every job that has not been paid for: not started, in progress, ready to invoice and awaiting payment. Press any of the four for its list of jobs.
- **Jobs that are in EProject as well.** **Jobs → Import** brings in the ones that you have there, with their clients: tick those that you want. On a job, **Design and testing** says what has been drawn and certified for it and how many things there are to look at, and opens it. **Quotes and invoices in EProject** lists what you have made for it there. The accepted price and the invoice are put on the job by themselves. For anything else press **Use as agreed price**, **Record invoice** or **Record payment** to have it here too. One quote is only ever on one job: if it is recorded on another already, it says which, and can be moved. When you change the job or its client, **Update the EProject project as well** is ticked for you, and puts right the same things there.
- **Jobs that you make on a build.** A job made with **New job** in EProject, by you or by an engineer of yours who has both apps, is a job in Certiphase a few seconds after **Finish** is pressed. It has a number of its own, the client and the address of the build, the day it is wanted by, and its **Scenes**, each with its picture, its words and its photos. Press an employee’s name under **Who is to do it** and they are assigned to it, and told. Schedule it, price it and invoice it like any other. Whoever is on it presses **View scenes** to go through them one at a time and ticks each as completed, with or without EProject: **Open in EProject**, for those who have it, goes to the same scene on the drawing. A scene ticked in either app is ticked in both, usually within half a minute, and so is a job that is completed. On the page of the job in EProject, **In Certiphase** says which one it is and how it stands. Choose there to have it as part of another job for that build, or not in Certiphase at all. If you delete it from the build, it is cancelled in Certiphase, unless it has been completed or anything has been added to it. **Job report** has a tick for the scenes, and the file that you download for a job has their pictures in it. Jobs made before this was added stay where they were until you choose **A job of its own**.
- **Ask AI.** With step 10 done it is at the top of every page. It reads what is there, and puts in what you tell it: *Mrs Hill rang, she wants two sockets in the kitchen, book Sam for Thursday morning. I worked six hours on my last job, not ten. What are we owed?* Press the plus to send it photos or a receipt. What it did is listed in the chat, each with a button to open it, and **Undo it all** takes it back. Where something is in the way, such as somebody who is booked already, it says what it is and waits for you to say so. It never deletes a job or a client, pays anybody, or sends anything to a customer: for that it writes you the words. What somebody is paid, their personal details, a private note and why somebody is off are kept from it. Your employees have one of their own once you let them: it knows their jobs, hours, leave and tasks, does only what they can do themselves, and never tells them a price or anything of anybody else's. **AI for employees**, in the menu and on the **Employees** page, has a switch for each of them and one for all. It never tells you of a private task of somebody else's.
- **When a job is complete.** Open it and press **Archive job**. It shows what is still missing, and you can attach certificates there. The job is then kept under **Job archive** with everything on it, by date, client, address and type, and with a search. **Download job file** saves everything on it in one ZIP, or as a PDF record. It can be brought back if there is more to do.
- **Certificates done elsewhere.** **Certificates → Add certificate → Upload PDF or photo**. What can be read of a PDF is filled in for you to check: what it is, its number, dates, result and client. It goes under a job or a client, who can be added there and then, and is saved as it is. Press **View** to read any PDF in the app, and save or send it from there.
- **Certificates from EasyCert.** A certificate completed in Tysoft EasyCert, whatever kind it is, becomes one of your own in both apps, whichever you upload or convert it in. The original PDF is kept: **View original**, on the certificate. What needs correcting is corrected in EProject, and Certiphase follows. **Convert**, at the top of **Certificates**, lists every certificate that is filed as a PDF only, and you tick which to make your own. The ones from EasyCert are ticked already. **Keep only the original**, on the certificate, goes back. One that an employee uploads is converted the next time you have the app open. One that cannot be converted stays on the list, with the reason under it. Whichever copy of its PDF can be found is used, in either app; where there is none on this device or in your account, **Choose the PDF** lets you choose it yourself. If you took one off here and it is still in Certiphase as a PDF, it can be converted there, and is put on a build here again. If you import it here again, it takes the place of the one in Certiphase.
- **Customers and certificates.** They are kept the same here and in the rest of the app by themselves, while you have it open and are signed in. Where both have been changed since, what Certiphase says is kept. One that you delete in Certiphase is not copied again. **Settings → EProject link** says how many there are and whether anything needs you, such as a certificate with no customer's name on it. Your employees cannot see a certificate that is only filed under a customer. The testers on your equipment list are offered on certificates, under the box for the tester, with their serial numbers. One whose calibration was due before the day of the test is said to be, there and in **Notes**.
- **EProject is separate.** An employee cannot open it unless you switch it on: as you add them, on their own page, or under **App access**. They can then draw, test and certify under your company's name, on every job of yours, at no charge. It works the other way as well: somebody added in EProject cannot open Certiphase until you switch it on for them. If you add an employee whose address already has an account in EProject, you are shown whose it is, and nothing happens until you say yes. They keep that account as it is, and do not see your projects there.
- **When somebody leaves.** **Employees → their name → Details → Remove access to both apps**, or switch off only one of them. They lose it from that moment. Their timesheets, notes and photos are kept, and either can be switched on again.
- **What somebody is paid.** **Employees → their name → Details → New rate**, and the day that it is from. Payroll and what each job makes go by the rate on the day the hours were worked, so a rise changes nothing from before it. **Timesheets → Payroll export** adds up what everybody is due for a week or a month, with their expenses and bonuses, and saves it as a spreadsheet. Pay for days off is listed there and not worked out.
- **App feedback.** Employees can send an idea, an improvement or a bug, with photos, from the **Feedback** button at the top of any page, the line at the foot of it, or their dashboard. You are told, can answer, and say where it has got to. It is kept with what is said on the **Feedback** page in EProject, so it can be seen in either. Nobody but you sees what others have sent.
- **What it holds about them**, such as their phone number, pay, sickness and fit notes, is only for you and for them. Tell them what you keep and why: the terms in the app have a part about it, to be checked with the rest.

## 5. Stripe, for the payments

There is one key to give the app. It sets up everything else that it needs at Stripe by itself: the prices, the receipts, the pages where a card is given, and being told of each payment.

1. Sign up at stripe.com. Stay in its **test mode** (it may say *sandbox*) for now: nothing is really charged.
2. On its page of **API keys**, copy the **secret key**. It starts `sk_test_`.
3. Add it on GitHub as `STRIPE_SECRET_KEY`, and run **Set up accounts** again.
4. In the app, under **People → Prices**, **Card payments** now says *Trying it, with pretend cards*. The same steps are there, and it says so if something is not right with the key.
5. In Stripe's billing settings, find what happens when a card keeps failing, and choose **cancel the subscription**. Somebody whose card fails keeps their access while Stripe tries again, and loses it when Stripe cancels.

If you put in a `STRIPE_WEBHOOK_SECRET` before, it can stay or go: it is not needed any more.

## 6. Try it, then take real money

1. Add an engineer and a customer with other email addresses of your own, one free and one paying. Stripe's test card is `4242 4242 4242 4242`, with any future date and any three numbers. To see a payment refused, give `4000 0000 0000 0341` instead.
2. When you are happy, finish Stripe's own checks (your business details, and the bank account that the money is to go to) and switch it to live. Do the last step above there as well.
3. Copy the live secret key, which starts `sk_live_`. Put it in `STRIPE_SECRET_KEY` on GitHub in place of the other, and run **Set up accounts** again. **Card payments** then says *On*.

What was paid with pretend cards stops counting at that moment, and whoever paid with one is asked for a real one. There is nothing to clear out.

**Everybody pays by one card**, for their membership and for the AI. It is given on Stripe's own page and is only kept there. On their **Account** page they see what kind it is, its last four numbers and when it runs out, and can change it. A new one is used from then on, and for anything that the one before did not pay. The receipts are there too, and the way to stop.

## 7. Take over your old website's address

Do this when everything above works.

1. **Save a copy of the old website first**: its words, pictures, and anything people have sent in through it.
2. In Fly open the **new** app, then **Certificates**, and add your web address. Add it again with `www.` in front if you use both. Fly shows the records to put in.
3. Where you bought the address, change the website's records (`A`, `AAAA`, and `CNAME` for `www`) to the ones Fly showed. **Leave every `MX` and `TXT` record alone**: those are your email.
4. When Fly says that the certificate is ready, open your address and check that it is the app. It can take from a few minutes to a day.
5. Add `APP_URL` on GitHub with your address in it, and run **Set up accounts**. It changes the sign-in settings and the app to match.
6. Sign in again at the new address. Your jobs are in your account, so they come with you.
7. In Fly, take the address off the old website and stop it. Leave it a week in case you need something, then delete it, with any volume or database that it had. Deleting cannot be undone.

## 8. Bring your builds across

Builds made at the old address stay on the device they were made on. There, press **Back up all builds**. At the new address, signed in, press **Bring in files** and choose the file. They then go into your account and on to every device you sign in on.

## 9. Make it private

Do this last, when the new address works:

1. On GitHub: **Settings → General → Danger zone → Change visibility → Private**.
2. The old public address stops working at that moment. Until you do this, anybody can go on using the old free version there, and read the code.

Making it private does not take back copies that somebody may have made while it was public.

## 10. The AI, if you want it

**Ask AI**, in the menu, is a chat with Claude, which Anthropic makes. It answers questions about the build, the regulations and the app, and works on the build that is open: it can build a property from photos, a floor plan and what it is told, wire it, change it, make a job on it scene by scene, and start a certificate or a quote. It makes what the library has not got, from a few words or a photo: furniture, an appliance, a brick or a carpet, a door, a conservatory. For you and those who work for you it writes lessons as well, which wait under **Learning** until you say yes to them. On a certificate, **Fill in from a photo** has it read a board. All of it is one key and one bill. Anthropic charge for what is used, on an account of its own: a Claude plan that you have for yourself cannot be used for an app that other people sign in to.

1. Go to [platform.claude.com](https://platform.claude.com), make an account and add some credit. **Set the most it may spend in a month there** as well: nothing in the app can go over that.
2. Under **API keys** make a key, and copy it.
3. On GitHub add it as `ANTHROPIC_API_KEY`, then run **Actions → Set up accounts**.

It works straight away for you and whoever is in your company, and for nobody else until you say so.

**What it comes to.** Something made for the library is about 5 to 30 cents, a lesson about 70, and a whole house a dollar or two. The chat says what each one came to.

**Who can have it, and what they pay.** All of this is under **People → Prices → The AI**, and can be changed at any time:

- A switch each for engineers in your own company (you pay), everybody who works in Certiphase (you pay for what they use there), engineers at other companies (they pay) and customers (they pay).
- **Which Claude, and how hard it can think**, in EProject and in Certiphase apart: switch off any that they are not to choose, or only the hardest thinking of one. You always have all of them.
- **What you make** is a percentage on top of what Anthropic charge, 20% to begin with. What Stripe keep of each payment goes on top of that, so that all of your share is still there after they have had theirs. When somebody uses £10 of it at what Anthropic charge, they pay about £12.44: £10 to Anthropic, £2 for you, and about 44p to Stripe. It is all in the one price, since [the law does not let you add a charge for paying by card](https://www.gov.uk/government/publications/payment-surcharges). VAT, and any change in what a dollar costs you, come out of your share.
- **Limits**: the most that one request can cost, the most that each person you pay for can use in a month, and how many boards each can have read. Your own requests stop at $20 each, and are only counted.
- What was used this month, person by person, what it cost you, what they were charged, and who pays by card. Put in what credit you have at Anthropic and it says about how much is left.

**One person at a time.** Under **People → Access**, and on their own page in **People**, is **What the AI does** beside each name: on or off for them whatever it is for everybody, a switch for each thing that it does (build a property, change a build, make jobs, fill in certificates and so on), which Claude they can choose and how hard it can think, whether you pay for what they use, and the most that they can use in a month if you do. It is so for them within a few seconds, even in the middle of a chat, and they are told when it is switched on or off for them. What is switched off cannot be had from it by asking some other way. Somebody who has both apps has a switch for the AI in each. All of it is in Certiphase as well, under **AI for employees**, **App access** and on each person's own page, with settings for how it is there for everybody.

**How they pay.** On their **Account** page they say yes to it once, and give a card or use the one that pays for their membership. £10 is taken each time that they have used £10, at the price that they pay, and Stripe email the receipt. Nothing is taken beforehand, and nothing if they do not use it. Each of them chooses the most that can be used in a week, which is £10 until they change it: the AI then stops until Monday, or until they put more in the box. They are told when £10 has been taken, and when they have reached what they set. If a card is refused, the AI stops and says so, the rest of the app carries on, and it starts again once they have paid. In a company it is whoever set up its account who pays and says how much, for all of them together. You can also give somebody credit, for nothing or because they have paid you some other way: that goes first.

**What you have spent** is on your front page and on your Dashboard in Certiphase, under **The AI this week**, and on your **Account** page for the last two weeks or twelve. It is what Anthropic charge you, with nothing on top and no limit. What others used is shown beside it, with what they were charged. Those who pay see their own on the same card, against the most that they have set.

**What it can and cannot do.** What it does in Certiphase is under [Ask AI](#the-certiphase-section-for-your-own-company) above. In EProject it works through the app, as whoever is asking, on their own builds and nobody else's. What it does goes on in one step, with **Undo it all** beside it. It cannot get at other people's builds, who has an account, your prices for the app, payments or settings, sign or issue a certificate, say that something the app has pointed out is fine, or send anything to anyone but you. What it sends you, when it is asked to, is a lesson or something for everybody's library, for you to say yes or no to. Nobody can use it to change the app itself, you included: it has nothing to do that with, whatever it is asked. A customer's can look things up and take them to a place in 3D. It never changes the build, tells them a price, or says whether anything on it looks wrong or right: that is for their electrician to say.

**Doing without it.** Nothing in the app needs it, and anything in the library can be copied and changed by hand with **Make one like it**. Only a new lesson cannot be written without it. Anybody can switch it off for themselves on their **Account** page, and the button goes.

**What is sent.** What they type and attach, and what it looks up on the build or, in Certiphase, of the jobs, clients, hours and money that whoever is asking can see. It is told to look at who the build is for only when what was asked needs it. Only whoever had a chat can see it: not their company, and not you. Chats are kept at Anthropic so that they can be carried on with, and are deleted there when they are deleted in the app, or when they have not been used for two months. A board that is read is deleted as soon as it is done. Anthropic may keep what they were sent for up to 30 days after that. They run the chat on their own computers, in a part of their service that is still being tried out, so it may change; there is a small charge for the time it is at work, on top of the words.

To stop it for everybody, delete the key at Anthropic.

## Before you open it to the public

- **Terms and privacy.** The ones in the app (`src/account/Terms.tsx`) are a starting point in plain words. Have them checked. They tell engineers that you can see their builds, and those hold their customers' names and addresses.
- **Data protection fee.** Holding people's details for a business usually means paying [the ICO](https://ico.org.uk/fee), £52 a year for a small one.
- **VAT.** The prices are what is charged. If you are registered for VAT, decide whether they include it, and set it up in Stripe.
- **Supabase's paid plan**, for daily backups and so that it never goes to sleep.

## When there is a new version

The app brings itself up to date. The database behind the accounts does not: on GitHub, press **Actions → Set up accounts → Run workflow**, and it is done when there is a green tick. It puts in only what is new, nothing that is there is lost, and it can be run again at any time. Until it has been, whatever needs it says so or stays as it was, and the rest goes on.

The newest things it puts in are for:

- **invoices that keep their own due date**, and when somebody was last reminded or asked, in Certiphase;
- **the AI in Certiphase**, for you, and for each employee that you switch it on for;
- **the AI, one person at a time**: who has it, what it does for each of them, and which Claude they can choose;
- **paying by card**: the card that each of them pays by, £10 taken each time that they have used £10 of the AI, and the most that they have said for a week;
- **receipts kept apart from what materials cost**, in your own company's section;
- **the library and Learning**: what each company has made of its own, what everybody has been given, and the lessons that you have said yes to.

One more thing there never starts by itself, and you need it only if you are curious: **Actions → Try the AI for real**, to see how Claude itself gets on. It works in a copy of the app, touches nothing of yours, and costs a few dollars of your credit for all of it.

## How it behaves

- **Prices** are changed under **People → Prices**, and are for whoever joins from then on. Anybody paying already keeps the price that they joined at.
- **Somebody's page.** Press a name in **People** for everything about them: the builds they can see, what they have been sent, what they pay, and buttons to send them a build, a certificate or a quote, or start a build for them with their details already in.
- **Packages.** On a customer's page press **Offer one** beside **Package**: what it covers, how much a month, how often the test is and when the next is due. It can take the place of their £10 or go on top. They see it and choose to take it. Tests coming up show on your home screen, and in **People** under **Tests due**. Once one is done and its certificate issued, one press puts the next date in.
- **What customers ask for** comes under **Requests** and on the home screen. New work goes to you unless the customer chooses the company that did the work, and you can see everybody's.
- **What a customer shows in 3D.** They press **Propose work**, tap where they would like a socket, a light or anything else, and send it. **Show it in 3D** on the request opens your own drawing with each one marked at its spot: **Put it on** makes it real and wires it, **Leave it out** takes it off, and **Undo** takes either back. **Make a quote** makes a line for each.
- **Days.** A customer says which days would suit, morning or afternoon, and whether it is a priority: those come first in your list. Press **Yes** beside one of their days and it is in your calendar. If none will do, **Offer other days** sends them as many as you like to choose from, and the one they choose goes in the calendar by itself. Either of you can ask to move it. A request can go in EProject's calendar or in Certiphase's, and shows in both.
- **A job that a customer shows you.** On their build, or on **Request a job**, they press **New job** and go round the place scene by scene: tap what they mean, put a letter where something is to go, add a photo, and say what they want. They can make several, and send each by itself. It comes under **Requests**, and **Open the build** takes you through the same scenes on your own drawing before you answer. Say yes and it is under **Jobs** on that build, with the day you agreed. Tick it off there, or on the request, and it is done in both. A request that is only in words becomes a job on the build as well.
- **Shared jobs and notes.** **Share**, on a job or on a note, sends it to an engineer with a copy of the drawing to look at. It says which build it is for, and has the address with it if you leave that switched on. They go through it scene by scene and cannot change anything, and it shows on their home screen until they have seen it. **Shared jobs and notes**, on your own home screen and menu, has every one that anybody has written under **Everybody’s**, with who wrote it and where it is.
- **Answering.** Answer with a day, a quote or a few words, and start a build from it with their name, address and what they said already in. They see how it is getting on, on their own page.
- **Films and builds**, in your menu and nobody else's, has a film about the app for each sort of person: customers at home, engineers, site developers and commercial customers. **Play** one yourself, or **Send** it by text, WhatsApp, email, a link, or as the film itself. Whoever has the link can watch it, with no account, and pass it on; search engines are asked not to list it. **Show it under the films** puts your company's name, logo, phone number, email, website and registration under all four, for whoever watches, and never your address. It is off until you switch it on. The engineers' film shows a board being read from a photo, so set the AI up (step 10) and let engineers at other companies have it before you send that one out. Under each film is the build that is in it, finished, with its circuits, readings, certificates and papers. **Open the build** to walk round it, or **As they see it** to show somebody what a customer like them would have. The people in it are made up, and nothing you do to one is kept: press **Keep a copy** if you want one to try things on.
- **Try it out**, in your menu and nobody else's, has one of each sort of person the app is for, and you can be any of them: every kind of membership, somebody who has not paid, somebody who has only just been asked to join, an employee. They are all made up. Nothing you do as one of them reaches a real person, a real build, your account or any money, and nothing of yours is touched: **Stop**, on the strip along the top, puts you back where you were. A file that you save as one of them has **Made up** at the start of its name, and is not taken in as yours. What one of them does is there for the next, so ask for work as a customer, answer it as yourself, then be the customer again and see the answer. **What to try** lists every function for whoever you are and takes you to it. A tick comes by itself where the app can see that it went through, and you press the ring for the rest. If something does not work, press **It does not work** and say what happened: it is kept, and once you have stopped you can send all of it as feedback. **Check them all** goes through everything that can be done without pressing anything, in about a minute, and says what did not go through. You can stop it part way, and your own ticks stay as they are. What goes through here shows that the app works. Real cards, real emails, signing in and the real accounts cannot be tried here: paying is tried in step 6, and the rest is tested each time the app is changed.
- **Learning**, in your menu, comes with 94 short lessons in the trade and in using the app. Nobody else can see one until you have said yes to it, and it is you who says that what is in it is right. They wait under **To approve**: go through one and press **Yes, use it**, or **No** with a few words if you like. **Yes to all of these** does every one of a sort. The ones you have said yes to are there for the engineers in your own company, and for your employees under **Training**. Nobody else is told that there are any. Ask the AI for another whenever you want one. Your engineers can as well: it comes to you when they send it, and the number on **Learning** in your menu is how many have been sent. When one is changed, the one you said yes to stays in use until you have said yes to the new one. **Take it away** stops one being used.
- **The library.** Under **Mine** is what you or your company have made of your own. When an engineer at any company presses **Offer it to everybody**, it comes to you under **To look at**, and nobody outside their company has it until you say yes. Their name is not on it. If you say no, they see what you wrote. You can take one away from everybody later: whoever made it is told, and a build that has it keeps its own copy. A finish made from somebody's own photo cannot be offered.
- **What looks wrong.** The app lists it for each build under **Notes → Faults**: on the drawing, in the readings and on the certificates. None of it stops anybody. You or an engineer can put it right, write it up as an observation, or press **It is fine**, which keeps the name, the day and the reason with it. Customers see none of it, nor that there is any.
- **Money from every customer comes to you**, whichever engineer they belong to. A visit to check somebody else's work is paid to the engineer direct: the app only passes on the price.
- **Changing somebody.** **Change details**, on their page in **People**, puts right a name, a phone number, a company, an email typed wrongly (until they have joined), or whether they are an engineer or a customer. The words and dates of a package can be changed too. Its price cannot, as they said yes to it: end it and offer another.
- **Quotes and invoices.** On **Send**, a customer who has an account can be chosen from the list and it goes into their account. They can open it and answer it without paying for a membership. Whoever sent it sees the answer under **Documents**, and can take it back.
- **A certificate a customer sent in** goes on the build from **Requests**: accept the request, then press **Put the certificate on the build**.
- **Answers to requests** can be changed or taken back, and the customer can put a request right, or add a certificate they have found, until it is answered.
- **A £5 request** pays for it to be looked at, so it is not given back by itself if the answer is no. You can refund it in Stripe, or let somebody off paying it under **Requests**.
- **When a membership stops**, an engineer can still open and print everything, but not change it. A customer cannot look round their builds until they start it again. Nothing is deleted.
- **Feedback.** Anybody signed in can say that something is wrong with the app, or has an idea for it, under **Feedback** in the menu. It says whether it is about EProject or Certiphase, and your page can show one or the other. It comes to you, and the number on **Feedback** in your menu is how many have something on them that you have not seen. Answer it there, set how far it has got, or delete it: they see the answer and how far it has got on their own Feedback page. Only you and whoever sent it can see it. It comes with the page they were on, the kind of phone or computer, and any trouble the app noticed, but nothing from their jobs.
- **Let Claude read and mark the feedback.** The switch at the top of your **Feedback** page, off until you turn it on. It gives you a key, once, to paste into the secure box that Claude brings up (never into a chat), and Claude can then read what has been said without you copying it across. With the key it sees what people wrote, their pictures, the page and the phone it was about, how far it has got, and whether it came from a customer, an engineer or an employee. It does not see names or email addresses, unless somebody's name is in what they wrote or in a picture. It can say how far each has got, such as **Done**, and whoever sent it sees that, as they do when you say it. One that you have not opened still shows as new to you. It cannot change what was said, answer it or delete it, and the key opens nothing else in the account. The page says when it was last read. **New key** stops the one before, and switching it off stops it at once. If the switch is not there, run **Actions → Set up accounts** once more.
- **Folders** are each person's own. How you keep your builds is on all your devices, and does not move anything for anybody else in your company.
- **No signal.** Everybody can carry on with no signal, for up to three weeks since they were last online. It all catches up afterwards. If the same build was changed on two devices meanwhile, both are kept and the second is named so.
- **Emails** go out when somebody is asked to join, signs up or forgets their password. Nobody is emailed when a request is answered or another build is sent: it shows in the app.

## For whoever works on the code

Accounts are compiled in only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are set. The app side is `src/account/`, the database `supabase/migrations/`, the server `supabase/functions/`. Every rule about who can see what is in the database, not the app.

A push puts up a new copy of the app, but does not touch the database. Whoever opens the app or loads it again has it: the first time it may take a moment to come down, and then goes over to it by itself. Anybody who is using it at the time sees that there is a newer version, and has it when they press **Load it**. When something under `supabase/` has changed, **Actions → Set up accounts** has to be run as well.

**The Certiphase section** is in `src/certiphase/`, its database in the migrations with `_certiphase` in their names (every table starts `cp_`), and what lets it in is `src/account/Certiphase.tsx`, `CertiphaseDoor.tsx`, `Sides.tsx` and `side.ts`. Customers and certificates are kept the same on both sides by `certiphasePlan.ts`, which works out what to do, and `certiphaseLink.ts`, which does it. `certiphaseOwn.ts` keeps the PDF there of a certificate that was copied from another app as the certificate is here. The section, its migrations and its checks are written in the `certiphase-employ` repository, where it can be run by itself with made-up people, and copied here by `node scripts/join.mjs <this folder> --only` there. So change it there, not here. What has been changed here all the same is taken home with `node scripts/join.mjs <this folder> --back` there, before anything is copied again. It asks the rest of the app for things only through `src/certiphase/host.ts`, and a test in `src/account/certiphase.test.ts` makes sure that neither one's styles reach the other. Who has which of the two apps is in the database: `cp_staff.active` for Certiphase, and for EProject a `role` in `profiles` of engineer or customer (an `employee` has only Certiphase). `give_access` is the one way it is changed, by the `people` function, for the creator.

To run all of it on one computer (needs Docker):

```bash
cat > supabase/functions/.env <<'END'
STRIPE_SECRET_KEY=sk_test_local
STRIPE_WEBHOOK_SECRET=whsec_local
STRIPE_API=http://host.docker.internal:5199
APP_URL=http://localhost:5190
ANTHROPIC_API=http://host.docker.internal:5198
END
node supabase/board/kit.mjs          # packs what the server functions talk to Claude with
npx supabase@3.8.0 start             # prints the keys; emails arrive at http://127.0.0.1:54324
node supabase/tests/cards.mjs &      # stands in for Stripe
node supabase/tests/claude.mjs &     # stands in for Claude
ANTHROPIC_API=http://127.0.0.1:5198 ANTHROPIC_API_KEY=a-test-key node supabase/board/setup.mjs board.env
cat board.env >> supabase/functions/.env && rm board.env
npx supabase@3.8.0 functions serve & # again, now that they have all they need to know
# these four in this order, on a database with nothing in it (npx supabase@3.8.0 db reset --local --no-seed)
ANON=… SERVICE=… node supabase/tests/rules.mjs   # who can see and do what: the publishable and secret keys printed above
ANON=… SERVICE=… node supabase/tests/ai.mjs      # the AI: who can have it, what it costs them, and what it does when it is stopped or runs out
ANON=… SERVICE=… node supabase/tests/tab.mjs     # the card, £10 taken as it is owed, cards that are refused, and what is switched off for one person
ANON=… SERVICE=… node supabase/tests/certiphase.mjs   # the same as the first for the Certiphase section
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_KEY=… npx vite --port 5190
```

All of that is with a stand-in for Claude, which costs nothing and says next to nothing. To see how Claude itself gets on, run **Actions → Try the AI for real**. It puts up a copy of the whole app, with assistants of its own, and has `supabase/tests/real.mjs` ask for things in it: questions about a build, some paperwork (two certificates and a quote), furniture and finishes that the app has not got, a lesson to write, a made-up house built from photos (`supabase/tests/house/`) and again from a floor plan, a customer’s questions, and a fuse board to read. Nothing of the live app is touched. It uses the `ANTHROPIC_API_KEY` in the repository’s secrets, so it costs a few dollars each time for all of it, and less for one part. `node supabase/tests/real.mjs read <run> <folder>` brings back everything that was said and built.
