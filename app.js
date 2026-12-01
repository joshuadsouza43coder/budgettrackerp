import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import firebaseConfig from "./firebase-config.js";

const CURRENCY = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2
});

const CATEGORY_COLORS = [
  "#2563eb", "#e11d48", "#059669", "#f59e0b", "#7c3aed",
  "#0891b2", "#ea580c", "#4f46e5", "#65a30d", "#db2777"
];

const state = {
  user: null,
  db: null,
  transactions: [],
  editingId: null,
  unsubscribe: null
};

const elements = {
  form: document.querySelector("#transactionForm"),
  formTitle: document.querySelector("#formTitle"),
  formMessage: document.querySelector("#formMessage"),
  date: document.querySelector("#date"),
  amount: document.querySelector("#amount"),
  type: document.querySelector("#type"),
  category: document.querySelector("#category"),
  categoryField: document.querySelector("#categoryField"),
  saveButton: document.querySelector("#saveButton"),
  cancelEditButton: document.querySelector("#cancelEditButton"),
  historyFilter: document.querySelector("#historyFilter"),
  transactionList: document.querySelector("#transactionList"),
  emptyState: document.querySelector("#emptyState"),
  totalIncome: document.querySelector("#totalIncome"),
  totalExpenses: document.querySelector("#totalExpenses"),
  currentBalance: document.querySelector("#currentBalance"),
  analysisIncome: document.querySelector("#analysisIncome"),
  analysisExpenses: document.querySelector("#analysisExpenses"),
  savingsRate: document.querySelector("#savingsRate"),
  analysisEmptyState: document.querySelector("#analysisEmptyState"),
  chartContent: document.querySelector("#chartContent"),
  expenseChart: document.querySelector("#expenseChart"),
  chartTotal: document.querySelector("#chartTotal"),
  chartLegend: document.querySelector("#chartLegend"),
  topCategory: document.querySelector("#topCategory"),
  connectionStatus: document.querySelector("#connectionStatus"),
  setupNotice: document.querySelector("#setupNotice")
};

function configIsReady() {
  return firebaseConfig.apiKey &&
    !Object.values(firebaseConfig).some(value => String(value).includes("YOUR_"));
}

function setToday() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  elements.date.value = localDate;
}

function setConnectionStatus(message, kind = "waiting") {
  elements.connectionStatus.textContent = message;
  elements.connectionStatus.className = `status status-${kind}`;
}

function showMessage(message = "", kind = "") {
  elements.formMessage.textContent = message;
  elements.formMessage.className = `form-message ${kind}`.trim();
}

function showCategoryForType() {
  const isExpense = elements.type.value === "expense";
  elements.categoryField.classList.toggle("hidden", !isExpense);
  elements.category.required = isExpense;
}

function formatDate(dateString) {
  if (!dateString) return "No date";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${dateString}T00:00:00`));
}

function totals() {
  return state.transactions.reduce((result, transaction) => {
    const amount = Number(transaction.amount) || 0;
    if (transaction.type === "income") result.income += amount;
    if (transaction.type === "expense") result.expenses += amount;
    return result;
  }, { income: 0, expenses: 0 });
}

function renderSummary() {
  const { income, expenses } = totals();
  const balance = income - expenses;
  const savingsRate = income > 0 ? ((balance / income) * 100) : 0;

  elements.totalIncome.textContent = CURRENCY.format(income);
  elements.totalExpenses.textContent = CURRENCY.format(expenses);
  elements.currentBalance.textContent = CURRENCY.format(balance);
  elements.analysisIncome.textContent = CURRENCY.format(income);
  elements.analysisExpenses.textContent = CURRENCY.format(expenses);
  elements.savingsRate.textContent = `${savingsRate.toFixed(1)}%`;
}

function makeButton(label, className, action, id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `icon-button ${className}`.trim();
  button.textContent = label;
  button.dataset.action = action;
  button.dataset.id = id;
  return button;
}

function renderTransactions() {
  const filter = elements.historyFilter.value;
  const transactions = state.transactions.filter(item => filter === "all" || item.type === filter);

  elements.transactionList.replaceChildren();
  elements.emptyState.classList.toggle("hidden", transactions.length > 0);

  transactions.forEach(transaction => {
    const row = document.createElement("article");
    row.className = "transaction-item";

    const main = document.createElement("div");
    main.className = "transaction-main";
    const title = document.createElement("strong");
    title.textContent = transaction.type === "income" ? "Income" : (transaction.category || "Other");
    const meta = document.createElement("div");
    meta.className = "transaction-meta";
    meta.textContent = `${formatDate(transaction.date)} · ${transaction.type === "income" ? "Income" : "Expense"}`;
    main.append(title, meta);

    const amount = document.createElement("div");
    amount.className = `transaction-amount ${transaction.type}`;
    amount.textContent = `${transaction.type === "income" ? "+" : "−"}${CURRENCY.format(Number(transaction.amount) || 0)}`;

    const actions = document.createElement("div");
    actions.className = "transaction-actions";
    actions.append(
      makeButton("Edit", "", "edit", transaction.id),
      makeButton("Delete", "delete", "delete", transaction.id)
    );

    row.append(main, amount, actions);
    elements.transactionList.append(row);
  });
}

function renderAnalysis() {
  const categoryTotals = new Map();
  let expenseTotal = 0;

  state.transactions
    .filter(item => item.type === "expense")
    .forEach(item => {
      const amount = Number(item.amount) || 0;
      const category = item.category || "Other";
      expenseTotal += amount;
      categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
    });

  const entries = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1]);
  const hasExpenses = expenseTotal > 0 && entries.length > 0;
  elements.analysisEmptyState.classList.toggle("hidden", hasExpenses);
  elements.chartContent.classList.toggle("hidden", !hasExpenses);
  elements.chartLegend.replaceChildren();

  if (!hasExpenses) {
    elements.expenseChart.style.background = "#e2e8f0";
    elements.chartTotal.textContent = CURRENCY.format(0);
    elements.topCategory.textContent = "—";
    return;
  }

  let cursor = 0;
  const segments = entries.map(([category, amount], index) => {
    const start = cursor;
    const percentage = (amount / expenseTotal) * 100;
    cursor += percentage;
    return `${CATEGORY_COLORS[index % CATEGORY_COLORS.length]} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
  });

  elements.expenseChart.style.background = `conic-gradient(${segments.join(", ")})`;
  elements.chartTotal.textContent = CURRENCY.format(expenseTotal);
  elements.topCategory.textContent = `${entries[0][0]} (${((entries[0][1] / expenseTotal) * 100).toFixed(1)}%)`;
  elements.expenseChart.setAttribute(
    "aria-label",
    `Expense pie chart. ${entries.map(([category, amount]) => `${category}: ${CURRENCY.format(amount)}`).join(", ")}`
  );

  entries.forEach(([category, amount], index) => {
    const item = document.createElement("div");
    item.className = "legend-item";

    const color = document.createElement("span");
    color.className = "legend-color";
    color.style.backgroundColor = CATEGORY_COLORS[index % CATEGORY_COLORS.length];

    const name = document.createElement("span");
    name.className = "legend-name";
    name.textContent = category;

    const value = document.createElement("div");
    value.className = "legend-value";
    const amountText = document.createElement("strong");
    amountText.textContent = CURRENCY.format(amount);
    const percentText = document.createElement("span");
    percentText.textContent = `${((amount / expenseTotal) * 100).toFixed(1)}%`;
    value.append(amountText, percentText);

    item.append(color, name, value);
    elements.chartLegend.append(item);
  });
}

function render() {
  renderSummary();
  renderTransactions();
  renderAnalysis();
}

function resetForm() {
  state.editingId = null;
  elements.form.reset();
  setToday();
  elements.type.value = "expense";
  showCategoryForType();
  elements.formTitle.textContent = "Add transaction";
  elements.saveButton.textContent = "Save transaction";
  elements.cancelEditButton.classList.add("hidden");
  showMessage();
}

function beginEdit(id) {
  const transaction = state.transactions.find(item => item.id === id);
  if (!transaction) return;

  state.editingId = id;
  elements.date.value = transaction.date;
  elements.amount.value = transaction.amount;
  elements.type.value = transaction.type;
  elements.category.value = transaction.category || "Other";
  showCategoryForType();
  elements.formTitle.textContent = "Edit transaction";
  elements.saveButton.textContent = "Update transaction";
  elements.cancelEditButton.classList.remove("hidden");
  document.querySelector(".form-panel").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function handleDelete(id) {
  if (!state.user || !window.confirm("Delete this transaction?")) return;
  try {
    await deleteDoc(doc(state.db, state.userTransactionsPath, id));
    if (state.editingId === id) resetForm();
  } catch (error) {
    console.error(error);
    showMessage("Could not delete the transaction. Please try again.", "error");
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  if (!state.user) {
    showMessage("Firebase is not connected yet.", "error");
    return;
  }

  const amount = Number(elements.amount.value);
  const type = elements.type.value;
  const transaction = {
    date: elements.date.value,
    amount,
    type,
    category: type === "expense" ? elements.category.value : "Income",
    updatedAt: serverTimestamp()
  };

  if (!transaction.date || !Number.isFinite(amount) || amount <= 0) {
    showMessage("Enter a valid date and an amount greater than zero.", "error");
    return;
  }

  elements.saveButton.disabled = true;
  showMessage(state.editingId ? "Updating…" : "Saving…");

  try {
    if (state.editingId) {
      await updateDoc(doc(state.db, state.userTransactionsPath, state.editingId), transaction);
      resetForm();
      showMessage("Transaction updated.", "success");
    } else {
      await addDoc(collection(state.db, state.userTransactionsPath), {
        ...transaction,
        createdAt: serverTimestamp()
      });
      resetForm();
      showMessage("Transaction saved.", "success");
    }
  } catch (error) {
    console.error(error);
    showMessage("Could not save. Check your Firebase setup and Firestore rules.", "error");
  } finally {
    elements.saveButton.disabled = false;
  }
}

function subscribeToTransactions() {
  if (state.unsubscribe) state.unsubscribe();
  state.userTransactionsPath = `users/${state.user.uid}/transactions`;

  state.unsubscribe = onSnapshot(
    collection(state.db, state.userTransactionsPath),
    snapshot => {
      state.transactions = snapshot.docs
        .map(item => ({ id: item.id, ...item.data() }))
        .sort((a, b) => {
          const dateDifference = String(b.date || "").localeCompare(String(a.date || ""));
          if (dateDifference !== 0) return dateDifference;
          return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        });
      render();
      setConnectionStatus("Firebase connected", "online");
    },
    error => {
      console.error(error);
      setConnectionStatus("Firestore error", "error");
      showMessage("Unable to load transactions. Deploy the supplied Firestore rules.", "error");
    }
  );
}

function setupTabs() {
  document.querySelectorAll(".tab-button").forEach(button => {
    button.addEventListener("click", () => {
      const selected = button.dataset.tab;
      document.querySelectorAll(".tab-button").forEach(item => {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll(".tab-panel").forEach(panel => {
        const active = panel.id === `${selected}Tab`;
        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });
    });
  });
}

function setupEvents() {
  elements.form.addEventListener("submit", handleSubmit);
  elements.type.addEventListener("change", showCategoryForType);
  elements.historyFilter.addEventListener("change", renderTransactions);
  elements.cancelEditButton.addEventListener("click", resetForm);
  elements.transactionList.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    if (button.dataset.action === "edit") beginEdit(button.dataset.id);
    if (button.dataset.action === "delete") handleDelete(button.dataset.id);
  });
}

async function initializeFirebase() {
  if (!configIsReady()) {
    elements.setupNotice.classList.remove("hidden");
    setConnectionStatus("Setup required", "error");
    elements.saveButton.disabled = true;
    return;
  }

  try {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    state.db = getFirestore(app);
    await setPersistence(auth, browserLocalPersistence);

    onAuthStateChanged(auth, async user => {
      if (user) {
        state.user = user;
        subscribeToTransactions();
      } else {
        setConnectionStatus("Signing in…", "waiting");
        await signInAnonymously(auth);
      }
    });
  } catch (error) {
    console.error(error);
    setConnectionStatus("Connection failed", "error");
    elements.setupNotice.classList.remove("hidden");
  }
}

setToday();
showCategoryForType();
setupTabs();
setupEvents();
render();
initializeFirebase();
