# Income & Expense Tracker — Firebase Edition

A responsive personal finance tracker built with plain HTML, CSS and JavaScript. Transaction data is stored in **Cloud Firestore** and protected per anonymous Firebase user.

## Features

- Add income and expenses with date, amount, transaction type and category
- Separate **Transactions** and **Analysis** tabs
- Edit, delete and filter transactions
- Total income, total expenses, balance and savings rate
- Expense pie chart with category percentages and highest-spending category
- Live Firestore synchronization
- Anonymous Firebase Authentication so each browser user has a private Firestore path
- Responsive design with no build step and no third-party chart library

## Project files

```text
.
├── index.html                 # App interface
├── styles.css                # Responsive styling
├── app.js                    # App and Firebase logic
├── firebase-config.js        # Your Firebase web configuration
├── firestore.rules           # Per-user database security
├── firestore.indexes.json    # Firestore indexes
├── firebase.json             # Firebase Hosting/Firestore configuration
├── .firebaserc.example       # Firebase project alias template
├── .gitignore
├── LICENSE
└── README.md
```

## 1. Create the Firebase project

1. Go to [Firebase Console](https://console.firebase.google.com/) and select **Add project**.
2. Open **Build → Firestore Database**, select **Create database**, and choose a region close to your users.
3. Open **Build → Authentication → Sign-in method** and enable **Anonymous**.
4. Open **Project settings → General → Your apps** and add a **Web app**.
5. Copy the Firebase configuration values shown by the console.

## 2. Add your Firebase configuration

Open `firebase-config.js` and replace every placeholder:

```js
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};
```

The Firebase web configuration is not a password and can be committed to GitHub. Access control comes from Authentication and the supplied `firestore.rules`. Do not put Admin SDK private keys or service-account JSON files in this repository.

## 3. Test locally

ES modules do not work correctly when `index.html` is opened as a `file://` URL. Run a local web server from the project folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## 4. Upload to GitHub

Create an empty GitHub repository, then run inside this folder:

```bash
git init
git add .
git commit -m "Add Firebase expense tracker"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

### Optional: host with GitHub Pages

In the GitHub repository, open **Settings → Pages** and select:

- Source: **Deploy from a branch**
- Branch: **main**
- Folder: **/(root)**

Add the generated GitHub Pages domain to **Firebase Console → Authentication → Settings → Authorized domains** if Firebase rejects sign-in from that domain.

## 5. Deploy Firestore rules and Firebase Hosting

Install the Firebase CLI and sign in:

```bash
npm install -g firebase-tools
firebase login
```

Copy the project alias template and replace `YOUR_PROJECT_ID`:

```bash
cp .firebaserc.example .firebaserc
```

Deploy the rules, indexes and website:

```bash
firebase deploy
```

Or deploy only Firestore security:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

## Data model

Each anonymous user writes only to their own collection:

```text
users/{firebaseAuthUid}/transactions/{transactionId}
```

A transaction contains:

```js
{
  date: "2026-12-01",
  amount: 1250,
  type: "expense",
  category: "Food",
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

## Important behavior

Anonymous Authentication keeps a user signed in on the same browser. Clearing browser storage, using private browsing, or switching devices creates a different anonymous user and therefore a different transaction list. For cross-device access, add email/password or Google sign-in and link the anonymous account before it is lost.

## License

MIT
