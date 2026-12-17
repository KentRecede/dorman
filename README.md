# Dorm Manager

A web app for running a dormitory: keep track of your **rooms**, your **tenants** (past and present), and
**who has paid rent each month**, with reports for **tenants per month** and **total revenue**.

| Part | Technology | Folder |
| --- | --- | --- |
| Website you click around in | React (built with Vite) | `client/` |
| Server that holds the rules and talks to the database | Node.js + Express | `server/` |
| Database and sign-in | Firebase (Firestore + Authentication) | set up in the Firebase console |

## What it can do

- **Dashboard**: collected vs. expected rent this month, who owes, recent payments, beds taken.
- **Monthly payments**: pick any month, see every tenant's expected / paid / balance, record payments (partial payments are fine), export to CSV.
- **Tenants**: current and former tenants with search. Each tenant has a **payment history** (month by month) and a **history timeline** (moved in, room changes, rate changes, moved out, your own notes).
- **Rooms**: rooms with number of beds and rate; shows who lives where. A full room refuses new tenants.
- **Reports**: for any year, tenants per month, move-ins, move-outs, expected and collected revenue, with two charts, a table and CSV export.

## How the pieces fit together

```
Browser (React)  ──sign in──▶  Firebase Authentication
      │                               │ gives the browser a signed token
      │  every request carries the token
      ▼
Node server (Express)  ──checks the token + your email is allowed──▶  Firestore database
```

The browser never touches the database directly. It only signs in with Firebase, then asks the Node server for
everything. The server checks the sign-in token and your email on every request.

---

# Setup, step by step

Plan for about 20 to 30 minutes the first time. You need a Google account.

## Step 0. Install the tools

1. Install **Node.js 20 or newer** (the "LTS" download from <https://nodejs.org>).
2. Open a terminal (on Windows: PowerShell; on Mac: Terminal) and check it worked:
   ```
   node -v
   npm -v
   ```
   `node -v` should print `v20` or higher.
3. Unzip this project somewhere, for example `Documents/dorm-manager`. A code editor such as VS Code helps, but is optional.

## Step 1. Create a Firebase project

1. Go to <https://console.firebase.google.com> and sign in.
2. Click **Create a project** (or **Add project**), name it something like `my-dorm`, and click through the options. You can switch Google Analytics off.

## Step 2. Create the database (Firestore)

1. In the left menu: **Build → Firestore Database → Create database**.
2. Choose a location close to you (for the Philippines, `asia-southeast1` Singapore is a good pick). You can't change this later.
3. Choose **Start in production mode** and finish.

## Step 3. Lock the database rules

This stops anyone from reading your data except through your server.

1. In Firestore, open the **Rules** tab.
2. Replace everything with the contents of the `firestore.rules` file from this project and click **Publish**.

## Step 4. Turn on sign-in and create your login

1. Left menu: **Build → Authentication → Get started**.
2. **Sign-in method** tab → **Email/Password** → switch **Enable** on → **Save**.
3. **Users** tab → **Add user**. Enter the email and password you will use to sign in to the app. **Remember this email**, you need it in Step 7.

## Step 5. Get the website's Firebase settings

1. Click the **gear icon** next to "Project Overview" → **Project settings** → **General** tab.
2. Scroll to **Your apps** and click the web icon **`</>`**.
3. Give it a nickname (e.g. `dorm-web`), leave "Firebase Hosting" unticked, click **Register app**.
4. You'll see a block of code called `firebaseConfig`. Keep this page open. You'll copy four values from it in Step 8: `apiKey`, `authDomain`, `projectId`, `appId`.

## Step 6. Download the server's key

1. Still in **Project settings**, open the **Service accounts** tab.
2. Click **Generate new private key** → **Generate key**. A `.json` file downloads.
3. Move that file into the `server` folder and rename it exactly **`serviceAccountKey.json`**.

> This file is like a master password for your database. Never share it, email it, or upload it to GitHub.
> The project's `.gitignore` already keeps it out of git.

## Step 7. Start the server (Node.js)

In your terminal:

```
cd dorm-manager/server
cp .env.example .env          # on Windows PowerShell use:  copy .env.example .env
```

Open `server/.env` in an editor and set **`ADMIN_EMAILS`** to the email you created in Step 4. Check `APP_TIMEZONE` too (it decides what counts as "this month").

```
npm install
npm run dev
```

You should see `Dorm manager API running at http://localhost:5000`. Open <http://localhost:5000/api/health> in a browser. It should show `{"ok":true}`.
Leave this terminal running.

## Step 8. Start the website (React)

Open a **second** terminal:

```
cd dorm-manager/client
cp .env.example .env          # on Windows PowerShell use:  copy .env.example .env
```

Open `client/.env` and paste the four values from Step 5:

```
VITE_FIREBASE_API_KEY=...        (apiKey)
VITE_FIREBASE_AUTH_DOMAIN=...    (authDomain)
VITE_FIREBASE_PROJECT_ID=...     (projectId)
VITE_FIREBASE_APP_ID=...         (appId)
```

Optional: change `VITE_CURRENCY_SYMBOL` if you don't use ₱.

```
npm install
npm run dev
```

Open <http://localhost:5173> and sign in with the email and password from Step 4. 🎉

## Step 9. Use it for the first time

1. **Rooms**: add each room with its number of beds and monthly rate.
2. **Tenants → Add tenant**: pick a room and a move-in date. The rate fills in from the room but you can change it.
3. **Monthly payments**: choose the month and click **Record payment** next to a tenant. Partial payments are fine; add another later for the rest.
4. **Reports**: see tenants per month and revenue per month.

Want to look around with sample data first? On an **empty** database run this in `server/`:

```
npm run seed
```

It adds 4 rooms, 7 tenants and a few months of payments. (It refuses to run if you already have rooms.)

---

# How the money works

- A tenant is billed their monthly rate for every month **from their move-in month through their move-out month** (or through the current month while they still live here). There's no pro-rating: a full month is billed.
- A payment is always recorded **for a month**. A month can have several payments. Status is **Paid** (paid ≥ expected), **Partial**, **Unpaid**, or **Upcoming** (a month that hasn't started).
- **Balance due** counts unpaid amounts up to the current month. Each month stands alone: paying extra for one month shows as a *credit* on that month and does not cancel what's owed for another.
- **Changing a tenant's rate** asks which month the new rate starts from, so earlier months keep the old rate.
- **Reports**: *Collected* counts a payment in the month it was **for**, not the day it was received. *Tenants* counts everyone who lived here at any point in that month. Months that haven't started show projections based on current tenants.
- A tenant who **returns** after moving out should be added as a new tenant record, otherwise the months they were away would be billed. ("Undo move-out" exists only to fix a mistake.)

# Where things are

```
dorm-manager/
├── firestore.rules            database lock (Step 3)
├── server/
│   ├── .env.example           settings for the server
│   ├── src/
│   │   ├── index.js           starts the server
│   │   ├── app.js             wires up routes, security, error handling
│   │   ├── firebase.js        connects to Firebase
│   │   ├── middleware/auth.js checks the sign-in token + ADMIN_EMAILS
│   │   ├── routes/            rooms.js, tenants.js, payments.js, reports.js
│   │   └── utils/ledger.js    ALL the billing math (start here to change rules)
│   ├── scripts/seed.js        demo data
│   └── tests/                 npm test (runs without Firebase)
└── client/
    ├── .env.example           Firebase settings for the website
    └── src/
        ├── pages/             Dashboard, MonthlyPayments, Tenants, TenantDetail, Rooms, Reports
        ├── components/        shared pieces and the pop-up forms
        ├── api.js             calls the server with your sign-in token
        └── styles.css         all the styling
```

**Firestore collections**

| Collection | Holds |
| --- | --- |
| `rooms` | name, capacity (beds), monthlyRate, notes |
| `tenants` | contact details, room, monthlyRate + `rates` history, moveInDate, moveOutDate, status (`active` / `moved_out`), deposit, notes |
| `tenants/{id}/events` | the history timeline: move_in, move_out, room_change, rate_change, note |
| `payments` | tenantId, period (`YYYY-MM`), amount, paidDate, method, reference, notes |

Dates are stored as plain text (`2026-03-15`, and months as `2026-03`), which keeps things simple and avoids time-zone surprises.

**API** (all need the sign-in token except `/api/health`): `GET/POST /api/rooms`, `PUT/DELETE /api/rooms/:id`,
`GET/POST /api/tenants`, `GET/PUT/DELETE /api/tenants/:id`, `POST /api/tenants/:id/move-out`, `/undo-move-out`, `/notes`,
`GET /api/payments/monthly?period=YYYY-MM`, `POST /api/payments`, `DELETE /api/payments/:id`,
`GET /api/reports/dashboard`, `GET /api/reports/yearly?year=YYYY`.

# Tests

```
cd server
npm test
```

These check the billing math and run the whole API against a small in-memory fake of Firestore, so they need no Firebase account.

# Something went wrong?

| What you see | What to do |
| --- | --- |
| Website says "Firebase isn't set up yet" | `client/.env` is missing values (Step 8). Restart `npm run dev` after editing it. |
| "Wrong email or password" | Use the exact email/password from Step 4. Check it exists under Authentication → Users. |
| `auth/operation-not-allowed` or `configuration-not-found` | Turn on **Email/Password** sign-in (Step 4). |
| "Your email isn't on the allowed list" (403) | Put your email in `ADMIN_EMAILS` in `server/.env`, then stop and restart the server. |
| "Can't reach the server" | The server terminal (Step 7) isn't running, or crashed. Look at its messages. |
| Server says "service account key not found" | The file must be `server/serviceAccountKey.json` (Step 6). |
| Server error `5 NOT_FOUND` | You haven't created the Firestore database yet (Step 2). |
| Server error mentioning "Cloud Firestore API has not been used" | Open the link in the message and click **Enable**, wait a minute, retry. |
| `EADDRINUSE` / port already in use | Something else uses that port. Change `PORT` in `server/.env` and the proxy address in `client/vite.config.js`. |
| Changed `.env` but nothing changed | Both servers read `.env` only when they start. Stop (Ctrl+C) and run `npm run dev` again. |

# Putting it online later (optional)

1. **Server**: deploy `server/` to a Node host (Render, Railway, Google Cloud Run…). Set the environment variables there: `ADMIN_EMAILS`, `CLIENT_ORIGIN` (your website's address), `APP_TIMEZONE`, and `FIREBASE_SERVICE_ACCOUNT_JSON` (paste the whole key file's contents) instead of uploading the key file. Start command: `npm start`.
2. **Website**: in `client/`, set `VITE_API_URL` in `.env` to your server's address, run `npm run build`, and upload the `dist/` folder to a static host (Firebase Hosting, Netlify, Vercel…). Configure the host to serve `index.html` for all paths.
3. In Firebase → Authentication → **Settings → Authorized domains**, add your website's domain.

# Good habits

- Use **Export CSV** (Monthly payments, Reports) now and then as a simple backup of your records.
- Keep `serviceAccountKey.json` and both `.env` files private.
- Anyone can create a Firebase account for your project, but only emails in `ADMIN_EMAILS` can use the app. Add a second person by putting their email there too (comma-separated) and creating their login in Firebase Authentication.
