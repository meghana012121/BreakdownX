# RoadFix

Run with Node.js 24 and npm. Install with `npm ci`, then run `npm run local` and open http://127.0.0.1:5180. This builds React and starts Express. Run `npm run build` and refresh after frontend edits. Restart for server edits.

## Try the roles

The local command always uses the embedded database. Local preview, development and mail checks read the same git-ignored .env file. With DATABASE_URL empty, the development server uses embedded PostgreSQL (PGlite) in .demo. Select Sign in, then Driver, Owner or Admin. All demo accounts and messages are shared locally. Use sample data only. Example shops, ratings, hours and numbers are fictional. Example calls are disabled.

- Drivers and guests can use GPS, drag the map and search an area, browse listings, save bookmarks on the device, get directions and dial approved shops. Sign in as a driver to chat. Location puts coordinates in a draft for review before sending.
- Owners use My shops to submit a listing or edit details. Availability is manually controlled independently of the hours description. Changes to the profile hide the listing until approval. Conversations appear under Messages.
- Admins review submissions and can approve, reject, suspend or restore a shop. Check shop details independently before approval.

## Messages and support

- Drivers and mechanics can select the photo icon beside the message box, preview one JPEG, PNG or WebP up to 16 MB, add an optional caption, then send. Tap a photo to enlarge it. The browser compresses the upload and the server validates and re-encodes it as a JPEG up to 1600 pixels on its longest side, stripping metadata. Images are stored in PostgreSQL with the message and served only to the two participants. Translation can process captions. Photos are never sent to Gemini. Demo logins are shared, so only use sample images with those accounts.

Use separate browser profiles for **Driver** and **Owner** so each keeps its own session. In the local demo, sample shops are assigned to Demo Owner.

- Drivers can choose Chat with AI at the top of the Messages inbox. The conversation stays in the current browser tab until sign-out, tab closure or New chat. Talk to a mechanic opens a shop list and places your own messages in an editable draft. Only Send shares it.
- Choose **Read in** above a conversation to automatically translate past and incoming text on both sides. Each participant can choose independently. The preference is saved per account in this browser. Choose Original to turn it off or Show original to check one message. Eight built-in starters in English, Hindi, Kannada, Tamil, Telugu, Marathi and Spanish are translated on the device when the exact phrase matches. Other messages use Gemini when translation is enabled.
- Drivers can request a quote. Mechanics can send an itemized INR estimate, then use Invoice to review and reuse the latest estimate items. Both sides can print or save the resulting document as PDF. Invoices are records only. They do not process payments or calculate taxes.
- Use the status menu to mark a conversation In progress or Resolved. History lists resolved threads. Reopening returns them to Active and preserves earlier events.
- Select Support in Messages or Report an issue from your account to send a report. Admins can reply and update status in Tickets. Chat contents are not attached.
- Petrol and EV charging toggles show mapped locations within 2 km of the search center using [OpenFreeMap](https://openfreemap.org/) vector tiles. Data comes from OpenStreetMap contributors via OpenMapTiles and may be incomplete. Directions open in Maps. This does not check live charging availability.

### Optional Gemini setup

Use a git-ignored `.env` in the project root with your own [Google AI Studio API key](https://aistudio.google.com/apikey) and restart the local server with `npm run local`.

```env
GEMINI_API_KEY=replace_with_your_own_key
GEMINI_MODEL=gemini-3.8-flash
```

The key stays on the Node server. Chat with AI sends the new message and up to six prior exchanges to Gemini. With Read in enabled, text from opened conversations is sent in batches to Gemini, excluding generated location links, status updates and billing records. Get AI estimate uses up to ten recent text messages, excluding generated location links. Avoid personal details. AI estimates are provisional and separate from a mechanic's quote. When using the preview without a key, mechanic handoff, starter translations, quotes and invoicing work locally.

## PostgreSQL

Copy .env.example to .env and supply a dedicated empty PostgreSQL database URL, admin email and a unique admin password of at least 12 characters. The server creates tables at startup. Use `npm run dev` to load .env and connect to that database. This applies additive schema changes for message kinds, mechanic ownership, private photos, document details, conversation indexes and tickets. Existing messages are associated with the shop owner at migration time. Admin credentials only provision a new account on first use. Use a fresh email and verify admin login before opening registration. External databases start without demo accounts or sample shops. Restart after configuring .env.

Use `npm run build` then `npm start` behind HTTPS for production. Set DATABASE_URL and configure TLS for your provider. Production uses secure cookies. Keep secrets out of version control. Review public tile service capacity and use a suitable hosted provider before a public launch. Maps require internet access. Location permission works on localhost or HTTPS.

## Checks and limitations

`npm test` runs the moderation and messaging integration test against a temporary in-memory database. `npm run preview` uses installed Chrome with the local demo running and writes screenshots to /tmp.

Distances are straight-line estimates. Shop data refreshes every 30 seconds and the open inbox every 2 seconds. The MVP loads listings into the browser for filtering. For a larger deployment add server-side geographic queries, message pagination, notifications, account recovery and a retention policy for chat and location data.

## Admin workflow

On a configured PostgreSQL database, sign in using the initial admin email and password in the local .env. Open **Users** in the navigation or **Admin → Accounts**. Search by name, email or user ID, filter by role or account status, and select an account to see its last sign-in, assigned shops, bookmarks, ratings and tickets. Active means the account is enabled. Last sign-in is recorded from the first login after this update. Outstanding ticket counts include Open and In review. Admins can reply and update ticket status directly in the profile.

Create owners or drivers with **Add user**. Changing an enabled user's role signs them out and requires confirmation. If the account manages shops, those listings move to the acting admin as call-only listings until a mechanic is assigned. Chat history remains private to its original participants in the corresponding roles. Disabling a user signs them out and hides their shops until re-enabled. Admins cannot change their own access or disable an admin account.

Use **Admin → Add shop** to publish a listing directly. Assign an active mechanic under **Managed by** to enable chat. You can also assign a mechanic by editing an existing shop. Unassigned shops support calls only. A new owner cannot access earlier messages. Admins manage listings, accounts and tickets without reading conversations. Tap the map to set precise coordinates. Suspending or archiving a listing hides it. Restore archived shops to the review queue before approving them again.

Run `npm run seed` once for ten labeled examples managed by the configured admin. The command skips insertion if samples already exist. These are fictional shops with illustrative ratings. Assign a mechanic before testing chat with these examples. Dialing, directions, GPS sharing and rating are reserved for real listings. Archive samples before launching.

Signed-in users' bookmarks and ratings persist in PostgreSQL. Guest bookmarks and conversation read indicators are stored on the device. Message updates poll every 2 seconds inside chat and every 15 seconds elsewhere while the page is visible.

Run `npm run build` then `npm run flows` to check publishing, phone links, private chat and bookmarks with temporary accounts in isolated Chrome sessions. Requires OpenSSL for the temporary local SMTP test certificate. The test injects a simulated Gemini provider and does not use your real key. Requires Google Chrome. With the local demo running, `node check-map.js` checks live station layers at the initial sample location.

## Render deployment

Use the [Render dashboard](https://dashboard.render.com/) and select **New → Blueprint**. Authorize the private GitHub repository, connect the main branch and review render.yaml. It creates one free Node web service in Singapore. The service serves both the frontend and the API.

1. Set DATABASE_URL in Render to the pooled connection string from the existing Neon database. Rotate any previously shared database password before launch. Update your local .env too.
2. Keep the existing admin account. ADMIN_EMAIL and ADMIN_PASSWORD are unnecessary for this database. Render supplies PORT.
3. Set GEMINI_API_KEY and optionally GEMINI_MODEL for AI chat, free-form translation and estimates. For direct SOS email on the free plan set RESEND_API_KEY and SOS_FROM to a verified sender address on Resend. For paid compute, SMTP_USER and SMTP_PASS enable Gmail through Nodemailer. Keep secrets in the Render environment. Local .env values stay on your computer.
4. Select **Deploy Blueprint**. After deployment check /healthz, /api/shops and the home page on the assigned HTTPS domain. Verify sign-in and location permission. Production excludes fictional shops from listings. The live database is shared with local development.
5. Use the free instance for previews. Choose always-on compute before offering roadside assistance to drivers. Review the map provider's usage policy and capacity before launch.

Local verification runs with npm run build, npm test and npm run smoke. The smoke check starts the production server on loopback with the configured database and checks the public endpoints. It runs the same schema setup as normal startup.

### Emergency SOS

The header opens a confirmation for India's 112 dialer or an email review. Selecting an incident requests fresh GPS coordinates. A road or landmark can replace unavailable GPS. Guests outside the local preview and installations without email credentials use a mailto draft and must tap Send in their email app. The two configured addresses in src/sos.js are visible to users. Change these contacts before making a public deployment.

The loopback preview started by `npm run local` allows guests to send real SOS email through Nodemailer after confirmation. Development and deployed servers require sign-in. Both configured recipients must be accepted for the app to show success. Provider acceptance does not guarantee delivery. RoadFix does not dispatch responders.

1. Enable [Google 2-Step Verification](https://myaccount.google.com/security) for the sender and generate a [Google app password](https://myaccount.google.com/apppasswords) named RoadFix.
2. Set `SMTP_USER` to the full sender address and `SMTP_PASS` to the app password without spaces in the project root. Use `.env` for both `npm run local` and `npm run dev`, or secret environment variables on your host. Keep credentials out of Git and client code. Gmail defaults to smtp.gmail.com on port 465. Other providers can override `SMTP_HOST`, `SMTP_PORT` and `SOS_FROM`. Port 465 uses TLS immediately. Other ports require STARTTLS.
3. Run `npm run mail:check` to verify SMTP login without sending email. It loads .env, with existing shell variables taking precedence. Restart the app after editing your settings.
4. Sign in and open SOS. Review the email before confirming. Confirmation sends a real alert to both contacts. To test without a real alert, use `npm run build && npm run flows` with Chrome and OpenSSL installed. The test redirects mail to a temporary local SMTP server.

The included Render blueprint uses free compute. [Render blocks outbound SMTP on ports 465 and 587 for free web services](https://render.com/docs/outbound-connections). For Gmail SMTP on Render, use paid compute and configure the two secrets in the service environment. On Render Free, use [Resend over HTTPS](https://resend.com/docs/api-reference/emails/send-email) with RESEND_API_KEY and SOS_FROM set together. This pair takes priority over SMTP. An uncertain send never triggers an automatic retry with another provider. With no configured provider the app offers an email draft. The two addresses are fixed for all users and visible in the frontend. Confirm these recipients are appropriate before public deployment.

### Production regression test

Run `npm run test:production` on macOS or Linux with PostgreSQL server tools (initdb and pg_ctl), OpenSSL and Chrome installed. The test uses its own temporary, socket-only PostgreSQL cluster and ignores your configured database. It upgrades an older messages table, registers accounts, exercises the production browser flows with simulated Gemini and HTTPS email, restarts the app and checks stored records. The regular `npm run flows` tests SMTP against a temporary local mail server. Neither test delivers alerts. The production health endpoint queries the database and returns HTTP 503 if unavailable.
