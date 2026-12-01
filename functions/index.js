const { onSchedule } = require("firebase-functions/v2/scheduler");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

function advanceDate(isoDate, frequency) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  if (frequency === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  else if (frequency === "yearly") date.setUTCFullYear(date.getUTCFullYear() + 1);
  else date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

// Optional true background automation. Requires Firebase Blaze plan because scheduled
// functions use Cloud Scheduler. The web app also performs a safe catch-up at login,
// so recurring entries work without this function whenever the app is opened.
exports.createRecurringTransactions = onSchedule(
  { schedule: "every day 00:05", timeZone: "Asia/Kolkata", region: "asia-south1" },
  async () => {
    const today = new Date().toISOString().slice(0, 10);
    const templates = await db.collectionGroup("recurring").where("active", "==", true).get();

    for (const templateDoc of templates.docs) {
      const data = templateDoc.data();
      let nextDate = data.nextDate;
      if (!nextDate || nextDate > today) continue;

      const userRef = templateDoc.ref.parent.parent;
      if (!userRef) continue;
      let generated = 0;
      const batch = db.batch();

      while (nextDate <= today && generated < 120) {
        const transactionRef = userRef.collection("transactions").doc(`${templateDoc.id}_${nextDate}`);
        batch.set(transactionRef, {
          ...data.transaction,
          date: nextDate,
          recurringTemplateId: templateDoc.id,
          source: "recurring",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        }, { merge: false });
        nextDate = advanceDate(nextDate, data.frequency);
        generated += 1;
      }

      batch.update(templateDoc.ref, {
        nextDate,
        lastGeneratedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
      await batch.commit();
    }
  }
);
