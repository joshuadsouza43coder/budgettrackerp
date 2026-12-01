import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInAnonymously,
  onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  onSnapshot, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const CATEGORIES = {
  income: ["Salary", "Business", "Freelance", "Bonus", "Interest", "Dividend", "Rental income", "Gift", "Refund", "Other income"],
  expense: ["Housing", "Groceries", "Utilities", "Transport", "Healthcare", "Insurance", "Education", "Dining", "Shopping", "Entertainment", "Travel", "Family", "Taxes", "Subscriptions", "Other expense"],
  investment: ["Mutual fund", "SIP", "Stocks", "Fixed deposit", "PPF", "NPS", "Gold", "Bonds", "Crypto", "Emergency fund", "Other investment"]
};

const ICONS = {
  Salary: "💼", Business: "🏪", Freelance: "💻", Bonus: "🎁", Interest: "🏦", Dividend: "📈", "Rental income": "🏠", Gift: "🎁", Refund: "↩️",
  Housing: "🏠", Groceries: "🛒", Utilities: "💡", Transport: "🚕", Healthcare: "🩺", Insurance: "🛡️", Education: "🎓", Dining: "🍽️", Shopping: "🛍️", Entertainment: "🎬", Travel: "✈️", Family: "👨‍👩‍👧", Taxes: "🧾", Subscriptions: "🔁",
  "Mutual fund": "📊", SIP: "📅", Stocks: "📈", "Fixed deposit": "🏦", PPF: "🔒", NPS: "🧓", Gold: "🪙", Bonds: "📜", Crypto: "◈", "Emergency fund": "☂️"
};

const COLORS = ["#635bff", "#16a085", "#ff6b6b", "#e4a11b", "#2f80ed", "#9b51e0", "#27ae60", "#f2994a", "#eb5757", "#56ccf2", "#8d99ae", "#bc6c25"];
const state = {
  user: null,
  profile: { displayName: "", currency: "INR", incomeTarget: 0, spendingLimit: 0 },
  transactions: [],
  events: [],
  recurring: [],
  selectedMonth: currentMonth(),
  analysisType: "expense",
  selectedEvent: "all",
  importRows: [],
  importErrors: [],
  charts: {},
  unsubscribers: [],
  processingRecurring: false
};

function today() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}
function currentMonth() { return today().slice(0, 7); }
function previousMonth(month) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function advanceDate(isoDate, frequency) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const d = new Date(year, month - 1, day, 12);
  if (frequency === "weekly") d.setDate(d.getDate() + 7);
  else if (frequency === "yearly") d.setFullYear(d.getFullYear() + 1);
  else {
    const originalDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(originalDay, last));
  }
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}
function monthLabel(month) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
}
function shortMonth(month) {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(new Date(y, m - 1, 1));
}
function formatDate(value) {
  if (!value) return "—";
  const [y, m, d] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(y, m - 1, d));
}
function formatMoney(value, compact = false) {
  const currency = state.profile.currency || "INR";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: compact ? 0 : 2, notation: compact ? "compact" : "standard" }).format(Number(value || 0));
}
function currencySymbol() {
  return ({ INR: "₹", USD: "$", EUR: "€", GBP: "£" })[state.profile.currency] || "₹";
}
function escapeHTML(value = "") {
  return String(value).replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[c]);
}
function sum(items, type = null) {
  return items.reduce((total, item) => total + (!type || item.type === type ? Number(item.amount || 0) : 0), 0);
}
function byMonth(month) { return state.transactions.filter(t => String(t.date || "").slice(0, 7) === month); }
function groupByCategory(items, type) {
  return items.filter(t => t.type === type).reduce((out, t) => {
    const key = t.category || "Uncategorized";
    out[key] = (out[key] || 0) + Number(t.amount || 0);
    return out;
  }, {});
}
function iconFor(item) { return ICONS[item.category] || (item.type === "income" ? "↗" : item.type === "investment" ? "◆" : "↘"); }
function toast(message, type = "") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  $("#toastRegion").append(el);
  setTimeout(() => el.remove(), 3600);
}
function friendlyError(error) {
  const code = error?.code || "";
  if (code.includes("popup-closed")) return "Sign-in window was closed.";
  if (code.includes("unauthorized-domain")) return "Add this website domain in Firebase Authentication → Authorized domains.";
  if (code.includes("operation-not-allowed")) return "Enable this sign-in method in Firebase Authentication.";
  if (code.includes("permission-denied")) return "Firestore denied access. Deploy the included security rules.";
  return error?.message || "Something went wrong. Please try again.";
}

function avatarHTML(user, profile = state.profile) {
  const name = profile.displayName || user?.displayName || "Guest";
  const image = user?.photoURL;
  return `<div class="avatar">${image ? `<img src="${escapeHTML(image)}" alt="">` : escapeHTML(name.charAt(0).toUpperCase())}</div>`;
}

async function loginWithGoogle() {
  try { await signInWithPopup(auth, googleProvider); }
  catch (error) { toast(friendlyError(error), "error"); }
}
async function loginAsGuest() {
  try { await signInAnonymously(auth); }
  catch (error) { toast(friendlyError(error), "error"); }
}

onAuthStateChanged(auth, user => {
  state.unsubscribers.forEach(fn => fn());
  state.unsubscribers = [];
  state.user = user;
  if (!user) {
    $("#authScreen").classList.remove("hidden");
    $("#appShell").classList.add("hidden");
    return;
  }
  $("#authScreen").classList.add("hidden");
  $("#appShell").classList.remove("hidden");
  subscribeToUserData(user);
});

function subscribeToUserData(user) {
  const userRef = doc(db, "users", user.uid);
  state.unsubscribers.push(onSnapshot(userRef, snapshot => {
    const data = snapshot.data() || {};
    state.profile = {
      displayName: data.displayName || user.displayName || (user.isAnonymous ? "Guest" : "User"),
      currency: data.currency || "INR",
      incomeTarget: Number(data.incomeTarget || 0),
      spendingLimit: Number(data.spendingLimit || 0)
    };
    if (!snapshot.exists()) {
      setDoc(userRef, { ...state.profile, email: user.email || "", createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    renderAll();
  }, error => toast(friendlyError(error), "error")));

  state.unsubscribers.push(onSnapshot(collection(db, "users", user.uid, "transactions"), snapshot => {
    state.transactions = snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.createdAt?.seconds || 0).localeCompare(String(a.createdAt?.seconds || 0)));
    renderAll();
  }, error => toast(friendlyError(error), "error")));

  state.unsubscribers.push(onSnapshot(collection(db, "users", user.uid, "events"), snapshot => {
    state.events = snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.startDate || "9999").localeCompare(String(b.startDate || "9999")));
    updateEventOptions();
    renderEvents();
  }, error => toast(friendlyError(error), "error")));

  state.unsubscribers.push(onSnapshot(collection(db, "users", user.uid, "recurring"), snapshot => {
    state.recurring = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderRecurring();
    processDueRecurring();
  }, error => toast(friendlyError(error), "error")));
}

async function processDueRecurring() {
  if (state.processingRecurring || !state.user) return;
  const due = state.recurring.filter(r => r.active && r.nextDate && r.nextDate <= today());
  if (!due.length) return;
  state.processingRecurring = true;
  try {
    for (const template of due) {
      let nextDate = template.nextDate;
      let generated = 0;
      const batch = writeBatch(db);
      while (nextDate <= today() && generated < 120) {
        const ref = doc(db, "users", state.user.uid, "transactions", `${template.id}_${nextDate}`);
        batch.set(ref, { ...template.transaction, date: nextDate, source: "recurring", recurringTemplateId: template.id, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        nextDate = advanceDate(nextDate, template.frequency || "monthly");
        generated += 1;
      }
      batch.update(doc(db, "users", state.user.uid, "recurring", template.id), { nextDate, lastGeneratedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await batch.commit();
    }
    toast("Recurring entries are up to date.", "success");
  } catch (error) {
    toast(friendlyError(error), "error");
  } finally {
    state.processingRecurring = false;
  }
}

function navigate(page) {
  $$(".page").forEach(el => el.classList.toggle("active", el.id === `page-${page}`));
  $$('[data-page]').forEach(el => el.classList.toggle("active", el.dataset.page === page));
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (page === "analysis") renderAnalysis();
  if (page === "transactions") renderTransactions();
  if (page === "events") renderEvents();
  if (page === "profile") renderProfile();
}

function renderAll() {
  if (!state.user) return;
  const displayName = state.profile.displayName || state.user.displayName || "there";
  $("#welcomeTitle").textContent = `Hello, ${displayName.split(" ")[0]}`;
  $("#dashboardSubtitle").textContent = `${monthLabel(state.selectedMonth)} compared with ${monthLabel(previousMonth(state.selectedMonth))}.`;
  $("#currencyPrefix").textContent = currencySymbol();
  $("#sidebarUser").innerHTML = `${avatarHTML(state.user)}<div><strong>${escapeHTML(displayName)}</strong><small>${state.user.isAnonymous ? "Guest session" : escapeHTML(state.user.email || "Google account")}</small></div>`;
  renderDashboard();
  renderTransactions();
  renderAnalysis();
  renderEvents();
  renderRecurring();
  renderProfile();
}

function deltaHTML(current, previous, positiveIsGood = true) {
  if (!previous && !current) return `<span class="delta neutral">No change</span>`;
  if (!previous) return `<span class="delta up ${positiveIsGood ? "good" : "bad"}">New this month</span>`;
  const percent = ((current - previous) / Math.abs(previous)) * 100;
  const up = percent >= 0;
  const good = up ? positiveIsGood : !positiveIsGood;
  return `<span class="delta ${up ? "up" : "down"} ${good ? "good" : "bad"}">${up ? "↑" : "↓"} ${Math.abs(percent).toFixed(1)}% vs last month</span>`;
}

function renderDashboard() {
  const current = byMonth(state.selectedMonth);
  const previous = byMonth(previousMonth(state.selectedMonth));
  const values = {
    income: sum(current, "income"), expense: sum(current, "expense"), investment: sum(current, "investment")
  };
  const prev = {
    income: sum(previous, "income"), expense: sum(previous, "expense"), investment: sum(previous, "investment")
  };
  values.balance = values.income - values.expense - values.investment;
  prev.balance = prev.income - prev.expense - prev.investment;

  const kpis = [
    { label: "Income", value: values.income, previous: prev.income, icon: "↗", tint: "var(--mint-soft)", good: true },
    { label: "Expenses", value: values.expense, previous: prev.expense, icon: "↘", tint: "var(--coral-soft)", good: false },
    { label: "Investments", value: values.investment, previous: prev.investment, icon: "◆", tint: "var(--violet-soft)", good: true },
    { label: "Available cash", value: values.balance, previous: prev.balance, icon: "₹", tint: "var(--gold-soft)", good: true }
  ];
  $("#kpiGrid").innerHTML = kpis.map(k => `<article class="kpi" style="--tint:${k.tint}"><div class="kpi-top"><span>${k.label}</span><span class="kpi-icon">${k.icon}</span></div><strong>${formatMoney(k.value, true)}</strong>${deltaHTML(k.value, k.previous, k.good)}</article>`).join("");

  renderCashflowChart();
  renderExpenseDonut(current);
  renderRule(current, values.income);
  renderRecent();
}

function baseChartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: "index" },
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: "#101827", padding: 11, displayColors: true, callbacks: { label: ctx => `${ctx.dataset.label}: ${formatMoney(ctx.raw)}` } }
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: "#7f899d", font: { size: 10 } } },
      y: { beginAtZero: true, grid: { color: "#edf0f5" }, ticks: { color: "#7f899d", font: { size: 10 }, callback: value => formatMoney(value, true) } }
    }
  };
}
function replaceChart(name, canvasId, config) {
  state.charts[name]?.destroy();
  const canvas = $(`#${canvasId}`);
  if (!canvas || typeof Chart === "undefined") return;
  state.charts[name] = new Chart(canvas, config);
}
function lastMonths(endMonth, count) {
  const months = [];
  let cursor = endMonth;
  for (let i = 0; i < count; i += 1) { months.unshift(cursor); cursor = previousMonth(cursor); }
  return months;
}
function renderCashflowChart() {
  const months = lastMonths(state.selectedMonth, 6);
  replaceChart("cashflow", "cashflowChart", {
    type: "line",
    data: {
      labels: months.map(shortMonth),
      datasets: [
        { label: "Income", data: months.map(m => sum(byMonth(m), "income")), borderColor: "#16a085", backgroundColor: "rgba(22,160,133,.09)", fill: true, tension: .36, pointRadius: 3, borderWidth: 2.5 },
        { label: "Expenses", data: months.map(m => sum(byMonth(m), "expense")), borderColor: "#ff6b6b", backgroundColor: "rgba(255,107,107,.06)", fill: true, tension: .36, pointRadius: 3, borderWidth: 2.5 },
        { label: "Investments", data: months.map(m => sum(byMonth(m), "investment")), borderColor: "#635bff", tension: .36, pointRadius: 3, borderDash: [5, 5], borderWidth: 2 }
      ]
    }, options: baseChartOptions()
  });
}
function renderExpenseDonut(items) {
  const grouped = groupByCategory(items, "expense");
  const entries = Object.entries(grouped).sort((a, b) => b[1] - a[1]);
  const labels = entries.length ? entries.map(e => e[0]) : ["No expenses"];
  const data = entries.length ? entries.map(e => e[1]) : [1];
  const colors = entries.length ? entries.map((_, i) => COLORS[i % COLORS.length]) : ["#e8ebf2"];
  replaceChart("expenseDonut", "expenseDonut", { type: "doughnut", data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 5 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: "72%", plugins: { legend: { display: false }, tooltip: { enabled: !!entries.length, callbacks: { label: ctx => `${ctx.label}: ${formatMoney(ctx.raw)}` } } } } });
  $("#donutCenter").innerHTML = `<strong>${formatMoney(sum(items, "expense"), true)}</strong><small>Total expenses</small>`;
  $("#expenseLegend").innerHTML = entries.slice(0, 5).map(([name, value], i) => `<div class="legend-row"><i style="background:${colors[i]}"></i><span>${escapeHTML(name)}</span><strong>${formatMoney(value, true)}</strong></div>`).join("") || `<div class="empty" style="padding:10px">No expense data</div>`;
}
function renderRule(items, income) {
  const needs = items.filter(t => t.type === "expense" && t.bucket === "needs").reduce((s, t) => s + Number(t.amount), 0);
  const wants = items.filter(t => t.type === "expense" && t.bucket === "wants").reduce((s, t) => s + Number(t.amount), 0);
  const savings = sum(items, "investment");
  const parts = [
    { name: "Needs", icon: "🏠", value: needs, target: 50, color: "#16a085", mode: "max" },
    { name: "Wants", icon: "✨", value: wants, target: 30, color: "#e4a11b", mode: "max" },
    { name: "Savings", icon: "🌱", value: savings, target: 20, color: "#635bff", mode: "min" }
  ];
  $("#ruleGrid").innerHTML = parts.map(p => {
    const percentage = income ? (p.value / income) * 100 : 0;
    return `<div class="rule-item"><div class="rule-title"><span>${p.icon} ${p.name}</span><span class="rule-target">Target ${p.mode === "max" ? "≤" : "≥"}${p.target}%</span></div><div class="progress"><i style="--bar:${p.color};width:${Math.min(percentage, 100)}%"></i></div><div class="rule-values"><strong>${percentage.toFixed(1)}% • ${formatMoney(p.value, true)}</strong><span>${p.target}% target</span></div></div>`;
  }).join("");
  let advice = "Add income for this month to calculate your 50/30/20 position.";
  if (income > 0) {
    const np = needs / income * 100, wp = wants / income * 100, sp = savings / income * 100;
    if (np <= 50 && wp <= 30 && sp >= 20) advice = "✓ Strong balance: all three 50/30/20 guideposts are on track.";
    else if (sp < 20) advice = `💡 Savings are ${Math.max(0, 20 - sp).toFixed(1)} percentage points below the 20% guidepost. Consider moving part of available cash to investments.`;
    else if (np > 50) advice = `💡 Needs are ${Math.max(0, np - 50).toFixed(1)} percentage points above the guidepost. Review large essentials before cutting savings.`;
    else advice = `💡 Wants are ${Math.max(0, wp - 30).toFixed(1)} percentage points above the guidepost. Dining, shopping and entertainment are good places to review.`;
  }
  $("#ruleAdvice").textContent = advice;
}
function renderRecent() {
  const items = [...state.transactions].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
  $("#recentTransactions").innerHTML = items.map(t => `<div class="tx-mini"><div class="tx-icon">${iconFor(t)}</div><div class="tx-copy"><strong>${escapeHTML(t.description || t.category)}</strong><small>${escapeHTML(t.category)} • ${formatDate(t.date)}</small></div><span class="tx-amount amount-${t.type}">${t.type === "income" ? "+" : "−"}${formatMoney(t.amount)}</span></div>`).join("") || emptyHTML("↔", "No transactions yet");
}

function filteredTransactions() {
  const query = ($("#searchFilter")?.value || "").trim().toLowerCase();
  const month = $("#transactionMonth")?.value || "";
  const type = $("#typeFilter")?.value || "all";
  const event = $("#eventFilter")?.value || "all";
  return state.transactions.filter(t => {
    const text = `${t.description || ""} ${t.category || ""} ${(t.tags || []).join(" ")}`.toLowerCase();
    return (!query || text.includes(query)) && (!month || String(t.date).startsWith(month)) && (type === "all" || t.type === type) && (event === "all" || t.eventId === event);
  });
}
function renderTransactions() {
  const target = $("#transactionTable");
  if (!target) return;
  const items = filteredTransactions();
  if (!items.length) { target.innerHTML = emptyHTML("🧾", "No matching transactions"); return; }
  target.innerHTML = `<div class="table-header"><span>Date</span><span>Description</span><span>Category</span><span>Event</span><span>Amount</span><span>Actions</span></div>${items.map(t => {
    const event = state.events.find(e => e.id === t.eventId);
    return `<div class="table-row"><span>${formatDate(t.date)}</span><div class="table-description"><div class="tx-icon">${iconFor(t)}</div><div><strong>${escapeHTML(t.description || t.category)}</strong><small>${escapeHTML(t.paymentMethod || "Other")} ${t.source === "recurring" ? "• Recurring" : ""}</small></div></div><span class="pill">${escapeHTML(t.category || "Uncategorized")}</span><span>${event ? `${escapeHTML(event.icon || "★")} ${escapeHTML(event.name)}` : "—"}</span><strong class="amount-${t.type}">${t.type === "income" ? "+" : "−"}${formatMoney(t.amount)}</strong><div class="row-actions"><button class="icon-btn" data-edit-tx="${escapeHTML(t.id)}" title="Edit">✎</button><button class="icon-btn" data-delete-tx="${escapeHTML(t.id)}" title="Delete">×</button></div></div>`;
  }).join("")}`;
}
function emptyHTML(icon, text) { return `<div class="empty"><span>${icon}</span><strong>${escapeHTML(text)}</strong></div>`; }

function renderAnalysis() {
  const type = state.analysisType;
  const month = $("#analysisMonth")?.value || state.selectedMonth;
  const prevMonth = previousMonth(month);
  const currentItems = byMonth(month);
  const prevItems = byMonth(prevMonth);
  const currentValue = sum(currentItems, type);
  const prevValue = sum(prevItems, type);
  const diff = currentValue - prevValue;
  const categoryCurrent = groupByCategory(currentItems, type);
  const top = Object.entries(categoryCurrent).sort((a, b) => b[1] - a[1])[0];
  const average = currentItems.filter(t => t.type === type).length ? currentValue / currentItems.filter(t => t.type === type).length : 0;
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  $("#compareChartTitle").textContent = `${label}: ${monthLabel(month)} vs ${monthLabel(prevMonth)}`;
  $("#analysisDonutTitle").textContent = type === "expense" ? "Where it went" : type === "income" ? "Where it came from" : "Where you invested";
  $("#analysisHero").innerHTML = `<article class="analysis-stat primary"><span>${label} in ${monthLabel(month)}</span><strong>${formatMoney(currentValue)}</strong>${deltaHTML(currentValue, prevValue, type !== "expense")}</article><article class="analysis-stat"><span>Largest category</span><strong>${top ? escapeHTML(top[0]) : "—"}</strong><small>${top ? formatMoney(top[1]) : "No data"}</small></article><article class="analysis-stat"><span>Average entry</span><strong>${formatMoney(average)}</strong><small>${currentItems.filter(t => t.type === type).length} transaction(s)</small></article>`;

  const categories = [...new Set([...Object.keys(categoryCurrent), ...Object.keys(groupByCategory(prevItems, type))])].sort((a, b) => (categoryCurrent[b] || 0) - (categoryCurrent[a] || 0)).slice(0, 8);
  const prevGrouped = groupByCategory(prevItems, type);
  replaceChart("compare", "compareChart", { type: "bar", data: { labels: categories.length ? categories : ["No data"], datasets: [{ label: monthLabel(prevMonth), data: categories.length ? categories.map(c => prevGrouped[c] || 0) : [0], backgroundColor: "#dfe3ec", borderRadius: 6 }, { label: monthLabel(month), data: categories.length ? categories.map(c => categoryCurrent[c] || 0) : [0], backgroundColor: type === "expense" ? "#ff6b6b" : type === "income" ? "#16a085" : "#635bff", borderRadius: 6 }] }, options: { ...baseChartOptions(), plugins: { ...baseChartOptions().plugins, legend: { display: true, position: "bottom", labels: { usePointStyle: true, boxWidth: 8, color: "#68738b", font: { size: 10 } } } } } });

  const entries = Object.entries(categoryCurrent).sort((a, b) => b[1] - a[1]);
  replaceChart("analysisDonut", "analysisDonut", { type: "doughnut", data: { labels: entries.length ? entries.map(e => e[0]) : ["No data"], datasets: [{ data: entries.length ? entries.map(e => e[1]) : [1], backgroundColor: entries.length ? entries.map((_, i) => COLORS[i % COLORS.length]) : ["#e8ebf2"], borderWidth: 0 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 7, font: { size: 9 } } }, tooltip: { enabled: !!entries.length, callbacks: { label: ctx => `${ctx.label}: ${formatMoney(ctx.raw)}` } } } } });

  const max = Math.max(...categories.map(c => Math.max(categoryCurrent[c] || 0, prevGrouped[c] || 0)), 1);
  $("#categoryMovement").innerHTML = categories.map(c => {
    const curr = categoryCurrent[c] || 0, prev = prevGrouped[c] || 0;
    const pct = prev ? ((curr - prev) / prev) * 100 : (curr ? 100 : 0);
    return `<div class="movement-row"><div><strong>${escapeHTML(c)}</strong><div class="bar"><i style="width:${curr / max * 100}%"></i></div></div><strong>${formatMoney(curr, true)}</strong><span class="delta ${pct > 0 ? "up" : "down"} ${(type === "expense" ? pct <= 0 : pct >= 0) ? "good" : "bad"}">${pct >= 0 ? "+" : ""}${pct.toFixed(0)}%</span></div>`;
  }).join("") || emptyHTML("◔", `No ${type} data in ${monthLabel(month)}`);
}

function updateEventOptions() {
  const options = state.events.map(e => `<option value="${escapeHTML(e.id)}">${escapeHTML(e.icon || "★")} ${escapeHTML(e.name)}</option>`).join("");
  $("#txEvent").innerHTML = `<option value="">No event</option>${options}`;
  const current = $("#eventFilter").value;
  $("#eventFilter").innerHTML = `<option value="all">All events</option>${options}`;
  if (state.events.some(e => e.id === current)) $("#eventFilter").value = current;
}
function renderEvents() {
  const tabs = $("#eventTabs"), grid = $("#eventsGrid"), detail = $("#eventDetail");
  if (!tabs || !grid || !detail) return;
  tabs.innerHTML = `<button class="${state.selectedEvent === "all" ? "active" : ""}" data-event-tab="all">All events</button>${state.events.map(e => `<button class="${state.selectedEvent === e.id ? "active" : ""}" data-event-tab="${escapeHTML(e.id)}">${escapeHTML(e.icon || "★")} ${escapeHTML(e.name)}</button>`).join("")}`;
  if (!state.events.length) { grid.innerHTML = emptyHTML("★", "Create an event for a trip, movie, celebration or goal"); detail.innerHTML = ""; return; }
  const eventsToShow = state.selectedEvent === "all" ? state.events : state.events.filter(e => e.id === state.selectedEvent);
  grid.innerHTML = eventsToShow.map(e => {
    const txs = state.transactions.filter(t => t.eventId === e.id);
    const spent = sum(txs, "expense");
    const invested = sum(txs, "investment");
    const budget = Number(e.budget || 0);
    const progress = budget ? Math.min((spent / budget) * 100, 100) : 0;
    return `<article class="event-card"><div class="event-card-top"><span class="event-emoji">${escapeHTML(e.icon || "★")}</span><button class="icon-btn" data-delete-event="${escapeHTML(e.id)}" title="Delete event">×</button></div><h3>${escapeHTML(e.name)}</h3><p>${e.startDate ? formatDate(e.startDate) : "No start date"}${e.endDate ? ` — ${formatDate(e.endDate)}` : ""}</p><div class="event-numbers"><span>Spent <strong>${formatMoney(spent, true)}</strong></span><span>Budget <strong>${budget ? formatMoney(budget, true) : "—"}</strong></span></div><div class="progress"><i style="width:${progress}%;--bar:${progress >= 100 ? "#ff6b6b" : "#635bff"}"></i></div><div class="event-numbers" style="margin-top:9px"><span>${txs.length} entries</span><span>${invested ? `${formatMoney(invested, true)} invested` : ""}</span></div></article>`;
  }).join("");

  if (state.selectedEvent !== "all") {
    const event = state.events.find(e => e.id === state.selectedEvent);
    const txs = state.transactions.filter(t => t.eventId === state.selectedEvent);
    detail.innerHTML = `<article class="card"><div class="card-head"><div><span class="card-kicker">${escapeHTML(event?.icon || "★")} EVENT LEDGER</span><h2>${escapeHTML(event?.name || "Event")} transactions</h2></div><button class="btn btn-secondary add-transaction-btn">＋ Add to event</button></div>${txs.length ? txs.map(t => `<div class="tx-mini"><div class="tx-icon">${iconFor(t)}</div><div class="tx-copy"><strong>${escapeHTML(t.description)}</strong><small>${escapeHTML(t.category)} • ${formatDate(t.date)}</small></div><span class="tx-amount amount-${t.type}">${t.type === "income" ? "+" : "−"}${formatMoney(t.amount)}</span></div>`).join("") : emptyHTML("↔", "No transactions assigned to this event")}</article>`;
  } else detail.innerHTML = "";
}

function renderRecurring() {
  const target = $("#recurringGrid");
  if (!target) return;
  target.innerHTML = state.recurring.map(r => {
    const t = r.transaction || {};
    return `<article class="recurring-card ${r.active ? "" : "inactive"}"><div class="recurring-card-top"><span class="tx-icon">${iconFor(t)}</span><button class="switch ${r.active ? "on" : ""}" data-toggle-recurring="${escapeHTML(r.id)}" aria-label="${r.active ? "Pause" : "Resume"} recurring entry"></button></div><h3>${escapeHTML(t.description || t.category || "Recurring entry")}</h3><p>${escapeHTML(t.category || "Uncategorized")} • ${escapeHTML(r.frequency || "monthly")}</p><div class="recurring-meta"><span>Amount<strong class="amount-${t.type}">${formatMoney(t.amount)}</strong></span><span>Next date<strong>${formatDate(r.nextDate)}</strong></span></div><button class="text-btn" data-delete-recurring="${escapeHTML(r.id)}">Delete schedule</button></article>`;
  }).join("") || emptyHTML("↻", "No recurring entries yet");
}

function renderProfile() {
  if (!state.user) return;
  const name = state.profile.displayName || state.user.displayName || "Guest";
  $("#profileIdentity").innerHTML = `${avatarHTML(state.user)}<div><h2>${escapeHTML(name)}</h2><p>${state.user.isAnonymous ? "Anonymous guest" : escapeHTML(state.user.email || "Google account")}</p></div>`;
  $("#profileName").value = name;
  $("#profileCurrency").value = state.profile.currency || "INR";
  $("#profileIncomeTarget").value = state.profile.incomeTarget || "";
  $("#profileBudget").value = state.profile.spendingLimit || "";
}

function updateCategoryOptions() {
  const type = $("input[name='transactionType']:checked").value;
  $("#categoryOptions").innerHTML = CATEGORIES[type].map(c => `<option value="${escapeHTML(c)}"></option>`).join("");
  if (type === "income") $("#txBucket").value = "excluded";
  if (type === "investment") $("#txBucket").value = "savings";
  if (type === "expense" && !["needs", "wants"].includes($("#txBucket").value)) $("#txBucket").value = "needs";
}
function openTransactionDialog(transactionId = null) {
  const form = $("#transactionForm");
  form.reset();
  $("#transactionId").value = "";
  $("#txDate").value = today();
  $("#recurringFields").classList.add("hidden");
  $("#transactionDialogTitle").textContent = transactionId ? "Edit transaction" : "Add transaction";
  if (transactionId) {
    const t = state.transactions.find(x => x.id === transactionId);
    if (!t) return;
    $("#transactionId").value = t.id;
    $(`input[name='transactionType'][value='${t.type}']`).checked = true;
    $("#txDate").value = t.date;
    $("#txAmount").value = t.amount;
    $("#txCategory").value = t.category || "";
    $("#txBucket").value = t.bucket || (t.type === "investment" ? "savings" : t.type === "expense" ? "needs" : "excluded");
    $("#txPayment").value = t.paymentMethod || "Other";
    $("#txEvent").value = t.eventId || "";
    $("#txDescription").value = t.description || "";
    $("#txTags").value = (t.tags || []).join(", ");
    $("#txRecurring").disabled = true;
  } else {
    $("#txRecurring").disabled = false;
    if (state.selectedEvent !== "all") $("#txEvent").value = state.selectedEvent;
  }
  updateCategoryOptions();
  $("#transactionDialog").showModal();
}
async function saveTransaction(event) {
  event.preventDefault();
  if (!state.user) return;
  const id = $("#transactionId").value;
  const type = $("input[name='transactionType']:checked").value;
  const data = {
    date: $("#txDate").value,
    amount: Number($("#txAmount").value),
    type,
    category: $("#txCategory").value.trim(),
    bucket: type === "investment" ? "savings" : type === "income" ? "excluded" : $("#txBucket").value,
    paymentMethod: $("#txPayment").value,
    eventId: $("#txEvent").value || "",
    description: $("#txDescription").value.trim(),
    tags: $("#txTags").value.split(",").map(x => x.trim()).filter(Boolean),
    source: id ? (state.transactions.find(t => t.id === id)?.source || "manual") : "manual",
    updatedAt: serverTimestamp()
  };
  try {
    if (id) await updateDoc(doc(db, "users", state.user.uid, "transactions", id), data);
    else {
      const txRef = await addDoc(collection(db, "users", state.user.uid, "transactions"), { ...data, createdAt: serverTimestamp() });
      if ($("#txRecurring").checked) {
        const frequency = $("#txFrequency").value;
        const clean = { ...data };
        delete clean.updatedAt;
        await addDoc(collection(db, "users", state.user.uid, "recurring"), {
          transaction: clean,
          transactionId: txRef.id,
          frequency,
          nextDate: advanceDate(data.date, frequency),
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    }
    $("#transactionDialog").close();
    toast(id ? "Transaction updated." : "Transaction added.", "success");
  } catch (error) { toast(friendlyError(error), "error"); }
}

async function saveEvent(event) {
  event.preventDefault();
  try {
    await addDoc(collection(db, "users", state.user.uid, "events"), {
      icon: $("#eventIcon").value,
      name: $("#eventName").value.trim(),
      budget: Number($("#eventBudget").value || 0),
      startDate: $("#eventStart").value || "",
      endDate: $("#eventEnd").value || "",
      createdAt: serverTimestamp(), updatedAt: serverTimestamp()
    });
    $("#eventDialog").close();
    $("#eventForm").reset();
    toast("Event created.", "success");
  } catch (error) { toast(friendlyError(error), "error"); }
}

function normalizeExcelDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && window.XLSX) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const text = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}
function normalizeImportRow(raw, index) {
  const normalized = {};
  Object.entries(raw).forEach(([key, value]) => { normalized[String(key).toLowerCase().replace(/[^a-z0-9]/g, "")] = value; });
  const typeRaw = String(normalized.type || "").trim().toLowerCase();
  const type = ({ income: "income", expense: "expense", investment: "investment", investments: "investment" })[typeRaw];
  const date = normalizeExcelDate(normalized.date);
  const amount = Number(String(normalized.amount || "").replace(/[,₹$€£]/g, ""));
  const category = String(normalized.category || "").trim();
  const description = String(normalized.description || category).trim();
  const bucketRaw = String(normalized.budgetbucket || normalized.bucket || "").toLowerCase();
  const bucket = type === "investment" ? "savings" : type === "income" ? "excluded" : (["needs", "wants"].includes(bucketRaw) ? bucketRaw : "needs");
  const eventName = String(normalized.event || "").trim();
  const matchingEvent = state.events.find(e => e.name.toLowerCase() === eventName.toLowerCase());
  const recurring = ["yes", "true", "1", "y"].includes(String(normalized.recurring || "").toLowerCase());
  const frequency = ["weekly", "monthly", "yearly"].includes(String(normalized.frequency || "").toLowerCase()) ? String(normalized.frequency).toLowerCase() : "monthly";
  const errors = [];
  if (!date) errors.push("invalid date");
  if (!(amount > 0)) errors.push("amount must be positive");
  if (!type) errors.push("type must be Income, Expense or Investment");
  if (!category) errors.push("category is required");
  if (!description) errors.push("description is required");
  return {
    rowNumber: index + 2,
    errors,
    data: {
      date, amount, type, category, bucket, description,
      paymentMethod: String(normalized.paymentmethod || normalized.payment || "Other").trim() || "Other",
      eventId: matchingEvent?.id || "",
      tags: String(normalized.tags || "").split(",").map(x => x.trim()).filter(Boolean),
      source: "excel-import"
    },
    recurring,
    frequency
  };
}
async function previewImport(file) {
  if (!file || !window.XLSX) return;
  try {
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: "array", cellDates: true });
    const sheetName = workbook.SheetNames.includes("Transactions") ? "Transactions" : workbook.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "", raw: true });
    const parsed = rows.map(normalizeImportRow);
    state.importRows = parsed.filter(r => !r.errors.length);
    state.importErrors = parsed.filter(r => r.errors.length);
    $("#importPreview").innerHTML = `<div class="import-summary"><strong>${state.importRows.length} valid row(s)</strong><br>${state.importErrors.length ? `<span style="color:#b9323c">${state.importErrors.length} row(s) skipped: ${state.importErrors.slice(0, 4).map(r => `row ${r.rowNumber} (${r.errors.join(", ")})`).join("; ")}</span>` : "All rows look ready."}</div>`;
    $("#runImportBtn").disabled = !state.importRows.length;
  } catch (error) {
    state.importRows = [];
    $("#runImportBtn").disabled = true;
    $("#importPreview").innerHTML = `<div class="import-summary" style="color:#b9323c">Could not read this file.</div>`;
  }
}
async function runImport(event) {
  event.preventDefault();
  if (!state.importRows.length) return;
  try {
    const chunks = [];
    for (let i = 0; i < state.importRows.length; i += 180) chunks.push(state.importRows.slice(i, i + 180));
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      chunk.forEach(row => {
        const txRef = doc(collection(db, "users", state.user.uid, "transactions"));
        batch.set(txRef, { ...row.data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        if (row.recurring) {
          const recurringRef = doc(collection(db, "users", state.user.uid, "recurring"));
          batch.set(recurringRef, { transaction: row.data, transactionId: txRef.id, frequency: row.frequency, nextDate: advanceDate(row.data.date, row.frequency), active: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      await batch.commit();
    }
    $("#importDialog").close();
    $("#importForm").reset();
    const count = state.importRows.length;
    state.importRows = [];
    toast(`${count} transaction(s) imported.`, "success");
  } catch (error) { toast(friendlyError(error), "error"); }
}

function cleanForExport(t) {
  const event = state.events.find(e => e.id === t.eventId);
  return {
    Date: t.date,
    Amount: Number(t.amount || 0),
    Type: t.type,
    Category: t.category || "",
    "Budget Bucket": t.bucket || "",
    Description: t.description || "",
    "Payment Method": t.paymentMethod || "",
    Event: event?.name || "",
    Tags: (t.tags || []).join(", "),
    Source: t.source || "manual"
  };
}
function downloadBlob(content, fileName, mime) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function buildSummary() {
  const all = state.transactions;
  return {
    totalIncome: sum(all, "income"), totalExpenses: sum(all, "expense"), totalInvestments: sum(all, "investment"),
    availableCash: sum(all, "income") - sum(all, "expense") - sum(all, "investment"),
    transactionCount: all.length,
    expenseByCategory: groupByCategory(all, "expense"),
    incomeByCategory: groupByCategory(all, "income"),
    investmentByCategory: groupByCategory(all, "investment")
  };
}
function exportData(format) {
  const rows = state.transactions.map(cleanForExport);
  const stamp = today();
  if (format === "csv") {
    const sheet = XLSX.utils.json_to_sheet(rows);
    downloadBlob(XLSX.utils.sheet_to_csv(sheet), `finsight-transactions-${stamp}.csv`, "text/csv;charset=utf-8");
  } else if (format === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), "Transactions");
    const summaryRows = Object.entries(buildSummary()).filter(([, v]) => typeof v !== "object").map(([Metric, Value]) => ({ Metric, Value }));
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), "Summary");
    XLSX.writeFile(workbook, `finsight-data-${stamp}.xlsx`);
  } else {
    const payload = {
      exportFormat: "FinSight AI-ready personal finance data v1",
      generatedAt: new Date().toISOString(),
      currency: state.profile.currency,
      instructionsForAI: "Analyze income, expenses and investments separately. Investments are not expenses. Use the Budget Bucket field for 50/30/20 analysis: needs <= 50%, wants <= 30%, savings/investments >= 20% of income.",
      profile: { displayName: state.profile.displayName, incomeTarget: state.profile.incomeTarget, spendingLimit: state.profile.spendingLimit },
      summary: buildSummary(),
      events: state.events.map(e => ({ name: e.name, icon: e.icon, budget: e.budget, startDate: e.startDate, endDate: e.endDate })),
      transactions: rows
    };
    downloadBlob(JSON.stringify(payload, null, 2), `finsight-ai-analysis-${stamp}.json`, "application/json");
  }
  $("#exportMenu").classList.add("hidden");
  toast("Download prepared.", "success");
}

async function saveProfile(event) {
  event.preventDefault();
  try {
    await setDoc(doc(db, "users", state.user.uid), {
      displayName: $("#profileName").value.trim(),
      currency: $("#profileCurrency").value,
      incomeTarget: Number($("#profileIncomeTarget").value || 0),
      spendingLimit: Number($("#profileBudget").value || 0),
      email: state.user.email || "",
      updatedAt: serverTimestamp()
    }, { merge: true });
    toast("Profile saved.", "success");
  } catch (error) { toast(friendlyError(error), "error"); }
}

// Global interactions
$("#googleLoginBtn").addEventListener("click", loginWithGoogle);
$("#guestLoginBtn").addEventListener("click", loginAsGuest);
$("#signOutBtn").addEventListener("click", () => signOut(auth));
$$("[data-page]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.page)));
$$('[data-page-link]').forEach(link => link.addEventListener("click", event => { event.preventDefault(); navigate(link.dataset.pageLink); }));
$("#mobileAddBtn").addEventListener("click", () => openTransactionDialog());
document.addEventListener("click", event => {
  const add = event.target.closest(".add-transaction-btn");
  if (add) openTransactionDialog();
  const jump = event.target.closest("[data-page-jump]");
  if (jump) navigate(jump.dataset.pageJump);
  const edit = event.target.closest("[data-edit-tx]");
  if (edit) openTransactionDialog(edit.dataset.editTx);
  const del = event.target.closest("[data-delete-tx]");
  if (del && confirm("Delete this transaction?")) deleteDoc(doc(db, "users", state.user.uid, "transactions", del.dataset.deleteTx)).catch(e => toast(friendlyError(e), "error"));
  const eventTab = event.target.closest("[data-event-tab]");
  if (eventTab) { state.selectedEvent = eventTab.dataset.eventTab; renderEvents(); }
  const deleteEvent = event.target.closest("[data-delete-event]");
  if (deleteEvent && confirm("Delete this event view? Transactions will remain but will no longer show an event name.")) deleteDoc(doc(db, "users", state.user.uid, "events", deleteEvent.dataset.deleteEvent)).catch(e => toast(friendlyError(e), "error"));
  const toggle = event.target.closest("[data-toggle-recurring]");
  if (toggle) {
    const item = state.recurring.find(r => r.id === toggle.dataset.toggleRecurring);
    updateDoc(doc(db, "users", state.user.uid, "recurring", item.id), { active: !item.active, updatedAt: serverTimestamp() }).catch(e => toast(friendlyError(e), "error"));
  }
  const deleteRecurring = event.target.closest("[data-delete-recurring]");
  if (deleteRecurring && confirm("Delete this recurring schedule? Existing transactions will remain.")) deleteDoc(doc(db, "users", state.user.uid, "recurring", deleteRecurring.dataset.deleteRecurring)).catch(e => toast(friendlyError(e), "error"));
  const exportButton = event.target.closest("[data-export]");
  if (exportButton) exportData(exportButton.dataset.export);
});

$$(".close-dialog").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
$("#transactionForm").addEventListener("submit", saveTransaction);
$("#eventForm").addEventListener("submit", saveEvent);
$("#profileForm").addEventListener("submit", saveProfile);
$("#txRecurring").addEventListener("change", event => $("#recurringFields").classList.toggle("hidden", !event.target.checked));
$$("input[name='transactionType']").forEach(input => input.addEventListener("change", updateCategoryOptions));
$("#addEventBtn").addEventListener("click", () => $("#eventDialog").showModal());
$("#importBtn").addEventListener("click", () => { $("#importPreview").innerHTML = ""; $("#runImportBtn").disabled = true; $("#importDialog").showModal(); });
$("#importFile").addEventListener("change", event => previewImport(event.target.files[0]));
$("#importForm").addEventListener("submit", runImport);
$("#exportMenuBtn").addEventListener("click", () => $("#exportMenu").classList.toggle("hidden"));

["searchFilter", "transactionMonth", "typeFilter", "eventFilter"].forEach(id => $(`#${id}`).addEventListener(id === "searchFilter" ? "input" : "change", renderTransactions));
$("#dashboardMonth").value = state.selectedMonth;
$("#analysisMonth").value = state.selectedMonth;
$("#dashboardMonth").addEventListener("change", event => { state.selectedMonth = event.target.value || currentMonth(); $("#analysisMonth").value = state.selectedMonth; renderAll(); });
$("#analysisMonth").addEventListener("change", renderAnalysis);
$$('[data-analysis]').forEach(button => button.addEventListener("click", () => {
  state.analysisType = button.dataset.analysis;
  $$('[data-analysis]').forEach(b => b.classList.toggle("active", b === button));
  renderAnalysis();
}));

window.addEventListener("unhandledrejection", event => {
  if (event.reason?.code) toast(friendlyError(event.reason), "error");
});
