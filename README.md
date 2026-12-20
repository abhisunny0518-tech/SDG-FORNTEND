# SDG Knowledge Hub – India

A modern, responsive, full-stack knowledge platform where **Sustainable Development Goal (SDG) solutions and
successful initiatives from different Indian states** can be stored, searched, compared and reused.

> **Discover. Compare. Reuse. Transform India.**

Government departments, students, researchers, NGOs and social organisations can learn from proven projects
implemented in other states instead of starting from scratch.

---

## 1. Features

| Area | What is included |
|---|---|
| **Homepage** | Hero with search bar, live statistics (solutions, states, SDG goals, case studies, beneficiaries, investment), recently added solutions, popular initiatives, interactive India map, SDG coverage chart, featured case studies |
| **Solution records** | Title, description, state, district, department, SDG goal (1–17), sector, implementation year & duration, target beneficiaries, challenges, methodology, technologies, project cost (₹), outcomes, images, supporting documents, tags |
| **Search & filters** | Keyword, state/UT, district, SDG goal, sector, year range, cost range, minimum beneficiaries, project status, sorting, pagination, active-filter chips, result count |
| **Compare** | Select 2–4 solutions → side-by-side table (state, SDG, cost, duration, beneficiaries, approach, challenges, results, lessons) + bar/doughnut charts, print button |
| **Case studies** | All 12 required sections (overview → recommendations), images, at-a-glance sidebar, PDF download, comments, related case studies |
| **Interactive India map** | All states & UTs from an SVG map, colour-coded by solution count / beneficiaries / cost, hover tooltips, click to filter, state leaderboard |
| **Authentication** | Register, login, logout, session cookies (HttpOnly), scrypt password hashing, role-based access control |
| **Roles** | **Administrator** – add/edit/delete/approve/publish/feature, manage users & roles, moderation queue · **Contributor** – submit solutions for review · **General User** – browse, compare, bookmark, comment |
| **Dashboard** | KPIs, state-wise, SDG-wise, sector-wise and year-wise charts, cost-band analysis, impact chart, pipeline status, state ranking table with CSV export |
| **Admin panel** | Review queue, approve/publish/reject/back-to-queue, feature flag, delete, user role management, all records, comments |
| **Extra features** | PDF download per solution, share, bookmark, comments, Excel/CSV export of search results, related-solution recommendations, responsive design, admin moderation |
| **Forms** | Client-side *and* server-side validation with clear inline error messages |

### Tech stack

* **Frontend:** HTML5, CSS3, vanilla JavaScript, Bootstrap 5, Chart.js (all vendored locally — works offline)
* **Backend:** Node.js (no external dependencies, `node:http` REST API)
* **Database:** SQLite via Node's built-in `node:sqlite`
* **Map:** Interactive SVG map of India (`@svg-maps/india`, CC-BY-4.0)

---

## 2. Requirements

* **Node.js 22.13 or newer** (uses the built-in `node:sqlite` module)
  Check with `node --version`.
* Run `npm install` once — it installs `pg` (the PostgreSQL driver, used only
  when a `DATABASE_URL` is configured) and the dev-only test tooling.
  With no configuration the app runs on a local SQLite file and needs nothing else.

---

## 3. How to run locally

```bash
cd sdg-knowledge-hub
npm install

# start the server (first run automatically creates + seeds the database)
node server.js
```

Then open **http://localhost:3000** in your browser.

> Windows PowerShell note: if `npm` is blocked by execution policy, use
> `npm.cmd install` / `npm.cmd run dev`, or just run `node server.js` directly.

### Optional commands

```bash
npm start          # same as node server.js
npm run dev        # auto-restart on file changes
npm run seed       # re-seed the demo data (deletes nothing; only runs when the DB is empty)
npm test           # API smoke suite: runs against SQLite AND PostgreSQL (51 checks each)
DATABASE_URL=postgresql://... npm run test:neon   # same suite against the real Neon DB
                       # (cleans up its own test user afterwards)
PORT=8080 node server.js   # run on another port
```

### Reset the demo data

Delete `database/sdg_hub.db` and restart the server — the schema and sample records are recreated automatically.

### Production database (Neon) — making data permanent

Render's free plan has an **ephemeral disk**: the SQLite file — including every
registered user — is wiped on each deploy or restart. For permanent data the app
can run on **[Neon](https://neon.tech)** (free-tier PostgreSQL):

1. Create a free account at <https://neon.tech>, create a project, and copy the
   connection string. It looks like:
   `postgresql://user:password@ep-xxx.aws.neon.tech/neondb?sslmode=require`
2. Render dashboard → your service → **Environment** → add a variable
   `DATABASE_URL` = that connection string → Save (the service redeploys).
3. On the first request the app creates the schema in Neon and seeds the demo
   data automatically. Registrations, submissions and comments now persist.

The same switch works locally:

```bash
# macOS / Linux — embedded PostgreSQL, no account needed (used by npm test)
DATABASE_URL=pglite:// node server.js

# Windows PowerShell
$env:DATABASE_URL="pglite://"; node server.js
```

> **Never commit a real `DATABASE_URL`** — it contains a database password.
> Keep it in the Render dashboard (or an untracked local env file).

### Google Search Console (appear in Google search)

The site already ships with `robots.txt` and `sitemap.xml` (listing every public
page and case study). To hand them to Google:

1. **Get the site live first** — set `DATABASE_URL` (Neon) on Render, then open
   your site URL (e.g. `https://sdg-backend-cqty.onrender.com`) and confirm the
   homepage loads.
2. Go to <https://search.google.com/search-console> → **Add property** →
   **URL prefix** → enter your site URL → Continue.
3. Choose the **HTML tag** verification method and copy only the `content`
   value (a long string like `AbC123xyz...`).
4. Render dashboard → your service → **Environment** → add a variable
   `GOOGLE_SITE_VERIFICATION` = that value → Save (the service redeploys and
   injects the tag into every page automatically).
5. Back in Search Console press **Verify**.
6. Left menu → **Sitemaps** → enter `sitemap.xml` → **Submit**.
7. **URL Inspection** on your homepage → **Request indexing** to kick-start
   crawling.

Notes:

* Submit **one** property only — do not add the old Vercel URL (it is broken).
* Render's free plan sleeps after ~15 minutes without traffic, so the first
  Googlebot visit may take 30-60 s to wake the service. Google retries, but a
  custom domain on a warm instance will index faster.
* If you add case studies later, append their URLs to `public/sitemap.xml`.

---

## 4. Demo accounts

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@sdghub.in` | `Admin@123` |
| Contributor | `contributor@sdghub.in` | `Contrib@123` |
| General user | `researcher@sdghub.in` | `User@1234` |

---

## 5. Project structure

```
sdg-knowledge-hub/
├── server.js                 # HTTP server, routing, REST API, auth, uploads, PDF & CSV export
├── package.json              # scripts (zero dependencies)
├── server/
│   ├── db.js                 # SQLite connection, schema, password hashing, session helpers
│   ├── seed.js               # 42 sample solution records + 8 case studies + demo users
│   └── constants.js          # 36 states/UTs, 17 SDG goals, sectors, map ids
├── public/                   # FRONTEND
│   ├── index.html            # homepage
│   ├── explore.html          # search, filters, map view + solution detail page
│   ├── compare.html          # comparison table & charts
│   ├── case-studies.html     # case study listing
│   ├── case-study.html       # single case study (12 sections)
│   ├── map.html              # full interactive India map + leaderboard
│   ├── add-solution.html     # submission form (validated, with uploads)
│   ├── dashboard.html        # analytics dashboard
│   ├── admin.html            # administration & moderation
│   ├── login.html / register.html / profile.html
│   ├── about.html / 404.html
│   ├── css/style.css         # design system (green / white / blue)
│   ├── js/app.js             # shared nav, API client, cards, compare tray, toasts
│   ├── vendor/               # bootstrap, chart.js, india-states.svg (local copies)
│   └── uploads/              # uploaded images & documents
└── database/
    └── sdg_hub.db            # SQLite database (auto-created)
```

---

## 6. REST API

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/meta` | – | states, SDGs, sectors, statuses |
| GET | `/api/stats` | – | homepage statistics |
| GET | `/api/dashboard` | – | analytics for charts |
| GET | `/api/solutions` | – | search & filter (`q,state,district,sdg,sector,yearFrom,yearTo,costMin,costMax,benefMin,status,sort,page,limit`) |
| GET | `/api/solutions/:id` | – | single record (+ related, comments, documents) |
| POST | `/api/solutions` | contributor/admin | create record |
| PUT | `/api/solutions/:id` | owner/admin | update record |
| DELETE | `/api/solutions/:id` | admin | delete record |
| POST | `/api/solutions/:id/moderate` | admin | approve / publish / reject / pending |
| POST | `/api/solutions/:id/feature` | admin | toggle featured flag |
| POST | `/api/solutions/:id/upload` | owner/admin | image + document upload (multipart) |
| DELETE | `/api/documents/:id` | owner/admin | remove document |
| GET | `/api/solutions/:id/pdf` | – | generated PDF brief |
| GET | `/api/export/csv` | – | export search results (Excel-compatible CSV) |
| GET/POST | `/api/bookmarks` | user | list / toggle bookmarks |
| GET | `/api/compare?ids=1,2` | – | 2–4 solutions for comparison |
| GET | `/api/case-studies` · `/api/case-studies/:slug` | – | case studies |
| POST | `/api/solutions/:id/comments` | – | post comment |
| POST | `/api/auth/register` · `/login` · `/logout` | – | authentication |
| GET | `/api/auth/me` | – | current user |
| PUT | `/api/auth/profile` | user | update profile / password |
| GET | `/api/my/solutions` | user | own submissions |
| GET | `/api/admin/queue` · `/api/admin/users` | admin | moderation & users |
| POST | `/api/admin/users/:id/role` | admin | change role |

---

## 7. Important note on data

**All solution records, case studies, costs, beneficiary numbers and outcomes in this build are
DEMONSTRATION / SAMPLE data** created to demonstrate the platform. They are clearly labelled as such
on every page (banner on the homepage, page headers, case studies and generated PDFs) and must **not**
be cited as official government statistics.

---

## 8. Licence & map attribution

* Code: MIT
* India SVG map: [@svg-maps/india](https://github.com/VictorCazanave/svg-maps) (CC-BY-4.0)
* Bootstrap (MIT), Chart.js (MIT)
