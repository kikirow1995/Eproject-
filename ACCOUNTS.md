# Setting up accounts

The app has sign-ins, memberships and card payments built in, but switched off. Until the steps below are done, everyone gets the app as it was: no sign-in, everything kept on their own device.

Allow an afternoon. Nothing here needs any programming: it is opening accounts, copying keys from one page to another, and pressing a button. Menus on these websites move about, so if something is not where this says, look for the same words nearby.

**Never put a secret key in a file, an email or a chat.** Each one goes only in the box named below.

## What each sign-in can do

| | Creator (you) | Engineer | Customer |
|---|---|---|---|
| Costs | Nothing | £15 a month for the first in a company, £5 for each other one | £10 a month |
| Draw, wire, test, certify, as many as they like | Yes | Yes | No |
| Their own badge and company details on certificates | Yes | Yes, one for the whole company | – |
| See jobs | Everyone's, with prices, and can change them | Their own company's | Only what is shared with them, without prices |
| Share a build with a customer | Yes, free or paying | Yes, the customer pays | No |
| Ask for other people's work to be added | – | Answers requests | £5 each time, with the certificate |
| Add people, remove them, let them in free, set prices and packages | Yes | Adds and removes engineers in their own company | No |

You choose free or paying for every engineer and customer when you add them, and can switch it whenever you like: **People → Pays / Free**.

## What it runs on, and what it costs

| | What for | Cost |
|---|---|---|
| [Supabase](https://supabase.com/pricing) | Sign-ins, jobs, photos | Free to try. The free one stops after a week with nobody using it and has no backups, so move to the paid one (from $25 a month) before real customers |
| [Stripe](https://stripe.com/gb/pricing) | Card payments | No monthly fee. A percentage and a few pence of each payment, and a little more for monthly ones |
| [Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) | The website the app is on | Free |
| A web address | `app.yourname.co.uk` | About £10 a year |
| An email sender (Resend, Brevo, Postmark or your own email company) | Sign-up and password emails | Often free for small numbers |
| GitHub | The code, kept private | Free |

GitHub itself cannot be the website for this, even on a paid plan: it [does not allow Pages to be used for an online business or for passwords and card details](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## 1. A web address

Buy one if you have not got one (Cloudflare sells them, as do many others), and decide what the app's address will be, such as `https://app.yourname.co.uk`. It is called **the app's address** from here on.

## 2. Supabase

1. Sign up at supabase.com and press **New project**. Choose the **London** region. Keep the database password it asks for somewhere safe.
2. From the project's settings, note three things:
   - the **project ID**: about twenty letters
   - the **project URL**: `https://` then the project ID then `.supabase.co`
   - the **publishable key** (or "anon" key on an older project). This one is not a secret.
3. From your own account menu, not the project's, go to **Access tokens** and make one. Copy it: it is shown once.

## 3. Stripe

1. Sign up at stripe.com. Stay in its **test mode** (it may say *sandbox*) for now: nothing is really charged.
2. **Developers → API keys**: note the **secret key**. It starts `sk_test_`.
3. **Developers → Webhooks → Add**: this is how Stripe tells the app that somebody has paid.
   - Address: your Supabase project URL followed by `/functions/v1/stripe`
   - Events: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `checkout.session.completed`, `checkout.session.async_payment_succeeded`
   - Note its **signing secret**. It starts `whsec_`.
4. In the billing settings, find what happens when a card keeps failing, and choose **cancel the subscription**. Somebody whose card fails keeps their access while Stripe tries again, and loses it when Stripe cancels.

## 4. Send it all to Supabase

1. In this repository on GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Add these five, spelled exactly so:

   | Name | What goes in it |
   |---|---|
   | `SUPABASE_ACCESS_TOKEN` | the access token |
   | `SUPABASE_PROJECT` | the project ID |
   | `STRIPE_SECRET_KEY` | `sk_test_…` |
   | `STRIPE_WEBHOOK_SECRET` | `whsec_…` |
   | `APP_URL` | the app's address, with `https://` |

2. **Actions → Set up accounts → Run workflow**. A green tick means that the database and server are ready. A red cross says what is missing.

## 5. Sign-in settings, in Supabase

Under **Authentication**:

- **URL configuration**: put the app's address as the **Site URL**, and the app's address followed by `/**` under **Redirect URLs**.
- **Email** sign-in: leave **Confirm email** switched **on**. It is what stops somebody signing up with an address that is not theirs. Set the shortest password to 8, and the time a link lasts to 86400 seconds (a day).
- **Emails → SMTP settings**: put in the details from your email sender. Without this Supabase only sends a few test emails an hour, and [only to people in your own Supabase team](https://supabase.com/docs/guides/auth/auth-smtp).

## 6. The website

1. Sign up at cloudflare.com. Go to **Workers & Pages**, make a new **Pages** project, connect it to GitHub and choose this repository. It works with a private one.
2. Build command: `npm run build`. Output folder: `dist`.
3. Add these as environment variables:

   | Name | What goes in it |
   |---|---|
   | `NODE_VERSION` | `22` |
   | `VITE_SUPABASE_URL` | the project URL |
   | `VITE_SUPABASE_KEY` | the publishable key. **Not** a secret one |
   | `VITE_APP_URL` | the app's address |
   | `VITE_CONTACT` | who runs the app and how to reach them, such as your trading name, address and email. It is shown in the terms |

4. Deploy it, then add the app's address under **Custom domains**.

From then on the website updates by itself whenever the code changes.

## 7. Make yourself the creator

1. Open the app at its new address and sign up as an engineer, with your own email. Press the link in the email.
2. In Supabase open **SQL Editor**, paste this with your email in it, and run it:

   ```sql
   select private.make_creator('you@example.com');
   ```

3. Open the app again. You now have **People** in the menu, and nothing to pay.

Nobody can do this from inside the app, so nobody else can make themselves the creator.

## 8. Try it, then take real money

1. Add an engineer and a customer with other email addresses of your own, one free and one paying. Stripe's test card is `4242 4242 4242 4242`, with any future date and any three numbers.
2. When you are happy, finish Stripe's own checks (your bank and business details) and switch it to live. Do step 3 again there, because the live key, webhook and signing secret are different ones.
3. Change `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` on GitHub to the live ones, and run **Set up accounts** again.
4. Clear out the pretend memberships, in the SQL Editor:

   ```sql
   delete from public.memberships;
   ```

   Only do this once, before anybody real has paid.

## 9. Bring your jobs across

Jobs made at the old address stay on the device they were made on. There, press **Back up all builds**. At the new address, signed in, press **Restore or import** and choose the file. They then go into your account and on to every device you sign in on.

## 10. Make it private

Do this last, when the new address works:

1. On GitHub: **Settings → General → Danger zone → Change visibility → Private**.
2. The old public address stops working at that moment. Until you do this, anybody can go on using the old free version there, and read the code.

Making it private does not take back copies that somebody may have made while it was public.

## Before you open it to the public

- **Terms and privacy.** The ones in the app (`src/account/Terms.tsx`) are a starting point in plain words. Have them checked. They tell engineers that you can see their jobs, and those hold their customers' names and addresses.
- **Data protection fee.** Holding people's details for a business usually means paying [the ICO](https://ico.org.uk/fee), £52 a year for a small one.
- **VAT.** The prices are what is charged. If you are registered for VAT, decide whether they include it, and set it up in Stripe.
- **Supabase's paid plan**, for daily backups and so that it never goes to sleep.

## How it behaves

- **Prices** are changed under **People → Prices**, and are for whoever joins from then on. Anybody paying already keeps the price that they joined at.
- **Packages.** On a customer in **People**, press **Offer a package**: what it covers, how much a month, how often the test is and when the next is due. It can take the place of their £10 or go on top. They see it and choose to take it. Tests coming up show at the top of People.
- **Money from every customer comes to you**, whichever engineer they belong to. A visit to check somebody else's work is paid to the engineer direct: the app only passes on the price.
- **A £5 request** pays for it to be looked at, so it is not given back by itself if the answer is no. You can refund it in Stripe, or let somebody off paying it under **Requests**.
- **When a membership stops**, an engineer can still open and print everything, but not change it. A customer cannot see their builds until they start it again. Nothing is deleted.
- **No signal.** Everybody can carry on with no signal, for up to three weeks since they were last online. It all catches up afterwards. If the same job was changed on two devices meanwhile, both are kept and the second is named so.
- **Emails** go out when somebody is asked to join, signs up or forgets their password. Nobody is emailed when a request is answered or another build is shared: it shows in the app.

## For whoever works on the code

Accounts are compiled in only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are set. The app side is `src/account/`, the database `supabase/migrations/`, the server `supabase/functions/`. Every rule about who can see what is in the database, not the app.

To run all of it on one computer (needs Docker):

```bash
cat > supabase/functions/.env <<'END'
STRIPE_SECRET_KEY=sk_test_local
STRIPE_WEBHOOK_SECRET=whsec_local
STRIPE_API=http://host.docker.internal:5199
APP_URL=http://localhost:5190
END
npx supabase@3.8.0 start             # prints the keys; emails arrive at http://127.0.0.1:54324
node supabase/tests/cards.mjs &      # stands in for Stripe
ANON=… SERVICE=… node supabase/tests/rules.mjs   # who can see and do what: the publishable and secret keys printed above
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_KEY=… npx vite --port 5190
```
