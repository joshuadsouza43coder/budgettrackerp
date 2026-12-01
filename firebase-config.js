// firebase-config.js
// Firebase Web App configuration for the Expense Tracker.
// Find the remaining values in Firebase Console:
// Project settings (gear icon) > General > Your apps > SDK setup and configuration > Config

const firebaseConfig = {
  apiKey: "AIzaSyDtLlP8ZFeEDKw66XNQPj4F-S5TzMv9tdM",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",      // replace YOUR_PROJECT_ID
  projectId: "YOUR_PROJECT_ID",                        // replace
  storageBucket: "YOUR_PROJECT_ID.appspot.com",        // copy exactly as shown in Firebase
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",       // replace
  appId: "YOUR_APP_ID"                                 // replace
};

export { firebaseConfig };
export default firebaseConfig;
