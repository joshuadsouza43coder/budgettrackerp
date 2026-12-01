# FinSight — Firebase Expense, Income & Investment Tracker

A GitHub-ready, responsive personal finance dashboard connected to **Firebase project `budget-tracker-28b68`**.

## What is included

- Separate **Income**, **Expense**, and **Investment** transaction types
- Dedicated categories for income, expenses, and investments, plus custom typed categories
- Investments are excluded from expense totals and handled as the **Savings** portion of 50/30/20
- Current-month vs previous-month comparisons
- Pictographic dashboard with KPI cards, line chart, bar chart, doughnut charts, category movement, and 50/30/20 visuals
- Two responsive layouts:
  - Laptop/desktop: fixed side navigation and multi-column analytical dashboard
  - Mobile: compact cards, sticky header, bottom navigation, and touch-friendly forms
- Excel/CSV bulk import with validation and a styled Excel template
- Excel, CSV, and **AI-ready JSON** downloads
- Recurring income, expenses, and investments with duplicate-safe automatic catch-up
- Optional daily scheduled Cloud Function for recurrence while the app is closed
- Google sign-in and anonymous guest mode
- Profile settings for display name, currency, income target, and spending limit
- Separate Income, Expense, and Investment analysis tabs
- Event views for trips, movies, celebrations, projects, and other purposes
- Firestore rules that isolate every user's data

## Project files

```text
expense-tracker-firebase-v2/
├── index.html
├── styles.css
├── app.js
├── firebase-config.js
├── expense-tracker-import-template.xlsx
├── firestore.rules
├── firestore.indexes.json
├── firebase.json
├── .firebaserc
├── .gitignore
├── functions/
│   ├── index.js
│   └── package.json
├── README.md
└── LICENSE
```

## Firebase setup

The included `firebase-config.js` already contains the latest web configuration supplied for:

```text
budget-tracker-28b68
```

### 1. Create Firestore

In Firebase Console:

1. Open **Build → Firestore Database**.
2. Click **Create database**.
3. Choose a location. For India, `asia-south1` is a practical option if available for your project.
4. Start in production mode.

Deploy the included rules and indexes:

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules,firestore:indexes
```

### 2. Enable authentication

In **Build → Authentication → Sign-in method**:

1. Enable **Google** and select a project support email.
2. Enable **Anonymous** if you want the “Try as guest” button.
3. Under **Authentication → Settings → Authorized domains**, add:
   - `localhost` for local testing
   - `YOUR-GITHUB-USERNAME.github.io` for GitHub Pages
   - Your custom domain, if used

Google sign-in will fail with `auth/unauthorized-domain` until the deployed domain is authorized.

## Run locally

ES modules and Firebase Auth should be served over HTTP rather than opened as a `file://` URL.

```bash
cd expense-tracker-firebase-v2
python3 -m http.server 8080
```

Open `http://localhost:8080`.

## Deploy to GitHub Pages

1. Create a GitHub repository.
2. Upload all project files except `functions/node_modules`.
3. In the repository, open **Settings → Pages**.
4. Set the source to the main branch and root folder.
5. Add `YOUR-GITHUB-USERNAME.github.io` to Firebase Authentication authorized domains.

The Firebase web API key is expected to be visible in a browser application. Data protection comes from Firebase Authentication, Firestore security rules, API restrictions, and App Check—not from hiding `firebase-config.js`. Never commit service-account JSON or Admin SDK private keys.

## Deploy to Firebase Hosting

```bash
firebase login
firebase use budget-tracker-28b68
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

## Recurring transactions

### Included no-cost behavior

Whenever a user signs in or opens the app, it checks active recurring templates. Every due occurrence is inserted with a deterministic document ID, preventing duplicate entries. If the app was not opened on the due date, it catches up all missed occurrences the next time it opens.

### Optional true background schedule

The included Cloud Function runs daily at 00:05 in `Asia/Kolkata`, even when the app is closed. Scheduled functions require a Firebase **Blaze** billing plan because they use Cloud Scheduler.

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

The Cloud Function and browser catch-up use the same deterministic IDs, so enabling both does not create duplicates.

## Excel bulk upload

Use `expense-tracker-import-template.xlsx`, or upload an `.xlsx`, `.xls`, or `.csv` file containing these columns:

| Column | Required | Accepted values / behavior |
|---|---:|---|
| Date | Yes | `YYYY-MM-DD` or a valid Excel date |
| Amount | Yes | Positive number |
| Type | Yes | `Income`, `Expense`, or `Investment` |
| Category | Yes | Any non-empty category; suggested values are in the template |
| Budget Bucket | Recommended | `Needs`, `Wants`, `Savings`, or `Excluded`. Investments become Savings; income becomes Excluded. |
| Description | Yes | Defaults to category if omitted by a custom file |
| Payment Method | No | UPI, card, bank, cash, etc. |
| Event | No | Matches an existing event by name |
| Tags | No | Comma-separated |
| Recurring | No | Yes/No, True/False, 1/0 |
| Frequency | If recurring | Weekly, Monthly, or Yearly |

Invalid rows are skipped and reported before import. Imports are committed in safe batches.

## 50/30/20 logic

For the selected month:

- **Needs:** expense transactions assigned to `Needs`, target at or below 50% of income
- **Wants:** expense transactions assigned to `Wants`, target at or below 30% of income
- **Savings:** investment transactions, target at or above 20% of income
- **Income:** excluded from the three spending buckets
- **Investments:** not included in expense totals
- **Available cash:** income − expenses − investments

The rule is a guide rather than financial advice. Users can select Needs or Wants for each expense.

## AI-ready export

Choose **Download → AI-ready data (.json)**. The file contains:

- A plain-language instruction explaining how to treat investments
- Currency and profile targets
- Overall totals
- Category summaries for income, expenses, and investments
- Events
- Clean transaction rows

The file can be uploaded to an AI tool for additional analysis. Review the file before sharing because it may contain personal financial information.

## Firestore data model

```text
users/{uid}                         profile settings
users/{uid}/transactions/{id}       ledger entries
users/{uid}/events/{id}             event views and budgets
users/{uid}/recurring/{id}          recurring templates
```

The supplied rules allow a signed-in user to access only their own path.

## Production hardening checklist

- Deploy the included Firestore rules before adding real data.
- Restrict the Firebase API key to the required Firebase APIs and approved web origins in Google Cloud Console.
- Enable Firebase App Check for Firestore and Authentication after testing.
- Keep the Firebase CLI and Functions dependencies updated.
- Use a custom domain with HTTPS for production.
- Export or back up important data periodically.
- Do not store bank passwords, card numbers, CVVs, tax IDs, or secret keys in transaction descriptions.

## Browser support

Current Chrome, Edge, Firefox, and Safari. The app requires JavaScript, ES modules, IndexedDB/local browser storage used by Firebase, and network access to Firebase plus the Chart.js and SheetJS CDNs.
