(function () {
  var STORAGE_KEY = "kharcha-bahi-v1";
  var INSTALL_PROMPT = null;
  var DEFAULT_CATEGORIES = [
    "Food",
    "Transport",
    "Shopping",
    "Bills",
    "Health",
    "Entertainment",
    "Salary",
    "Freelance",
    "Travel",
    "Other"
  ];

  var state = loadState();
  var els = {
    balanceValue: document.getElementById("balanceValue"),
    balanceTrend: document.getElementById("balanceTrend"),
    incomeValue: document.getElementById("incomeValue"),
    expenseValue: document.getElementById("expenseValue"),
    budgetLeftValue: document.getElementById("budgetLeftValue"),
    budgetStatus: document.getElementById("budgetStatus"),
    budgetMeterFill: document.getElementById("budgetMeterFill"),
    heroMonthSpend: document.getElementById("heroMonthSpend"),
    insightText: document.getElementById("insightText"),
    categorySummary: document.getElementById("categorySummary"),
    moneyMoodTitle: document.getElementById("moneyMoodTitle"),
    moneyMoodText: document.getElementById("moneyMoodText"),
    categoryInput: document.getElementById("categoryInput"),
    categoryChips: document.getElementById("categoryChips"),
    transactionList: document.getElementById("transactionList"),
    transactionTemplate: document.getElementById("transactionTemplate"),
    installBtn: document.getElementById("installBtn"),
    typeInput: document.getElementById("typeInput"),
    amountInput: document.getElementById("amountInput"),
    dateInput: document.getElementById("dateInput"),
    notesInput: document.getElementById("notesInput"),
    searchInput: document.getElementById("searchInput"),
    filterInput: document.getElementById("filterInput"),
    budgetInput: document.getElementById("budgetInput"),
    newCategoryInput: document.getElementById("newCategoryInput"),
    importJsonInput: document.getElementById("importJsonInput"),
    resetEditBtn: document.getElementById("resetEditBtn")
  };

  bindEvents();
  render();
  resetTransactionForm();
  registerServiceWorker();

  function loadState() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.transactions) && Array.isArray(saved.categories)) {
        return {
          currency: "Rs",
          budget: Number(saved.budget) || 0,
          categories: uniqueStrings(saved.categories.concat(DEFAULT_CATEGORIES)),
          transactions: saved.transactions.map(normalizeTransaction),
          editingId: null
        };
      }
    } catch (error) {
      console.warn("Unable to load saved data.", error);
    }

    return {
      currency: "Rs",
      budget: 0,
      categories: DEFAULT_CATEGORIES.slice(),
      transactions: [],
      editingId: null
    };
  }

  function normalizeTransaction(tx) {
    return {
      id: tx.id || String(Date.now() + Math.random()),
      type: tx.type === "income" ? "income" : "expense",
      amount: Number(tx.amount) || 0,
      category: tx.category || "Other",
      date: tx.date || today(),
      notes: tx.notes || ""
    };
  }

  function saveState() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        budget: state.budget,
        categories: state.categories,
        transactions: state.transactions
      })
    );
  }

  function bindEvents() {
    document.getElementById("transactionForm").addEventListener("submit", onTransactionSubmit);
    document.getElementById("budgetForm").addEventListener("submit", onBudgetSubmit);
    document.getElementById("categoryForm").addEventListener("submit", onCategorySubmit);
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
    document.getElementById("exportJsonBtn").addEventListener("click", exportJson);
    els.importJsonInput.addEventListener("change", importJson);
    els.searchInput.addEventListener("input", renderTransactions);
    els.filterInput.addEventListener("change", renderTransactions);
    els.resetEditBtn.addEventListener("click", resetTransactionForm);
    els.installBtn.addEventListener("click", promptInstall);

    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      INSTALL_PROMPT = event;
      els.installBtn.classList.remove("hidden");
    });
  }

  function onTransactionSubmit(event) {
    event.preventDefault();
    var amount = Number(els.amountInput.value);
    if (!amount || amount <= 0) {
      alert("Please enter a valid amount.");
      return;
    }

    var nextTransaction = {
      id: state.editingId || String(Date.now()),
      type: els.typeInput.value,
      amount: amount,
      category: els.categoryInput.value,
      date: els.dateInput.value || today(),
      notes: els.notesInput.value.trim()
    };

    if (state.editingId) {
      state.transactions = state.transactions.map(function (tx) {
        return tx.id === state.editingId ? nextTransaction : tx;
      });
    } else {
      state.transactions.unshift(nextTransaction);
    }

    state.editingId = null;
    saveState();
    resetTransactionForm();
    render();
  }

  function onBudgetSubmit(event) {
    event.preventDefault();
    state.budget = Math.max(0, Number(els.budgetInput.value) || 0);
    saveState();
    renderSummary();
  }

  function onCategorySubmit(event) {
    event.preventDefault();
    var name = els.newCategoryInput.value.trim();
    if (!name) {
      return;
    }
    if (state.categories.indexOf(name) !== -1) {
      alert("Category already exists.");
      return;
    }
    state.categories.push(name);
    state.categories = uniqueStrings(state.categories);
    els.newCategoryInput.value = "";
    saveState();
    renderCategories();
    resetTransactionForm();
  }

  function render() {
    renderSummary();
    renderInsights();
    renderMoneyMood();
    renderCategories();
    renderTransactions();
  }

  function renderSummary() {
    var monthKey = today().slice(0, 7);
    var totals = state.transactions.reduce(
      function (acc, tx) {
        if (tx.type === "income") {
          acc.income += tx.amount;
        } else {
          acc.expense += tx.amount;
        }
        if (tx.type === "expense" && tx.date.slice(0, 7) === monthKey) {
          acc.monthExpense += tx.amount;
        }
        return acc;
      },
      { income: 0, expense: 0, monthExpense: 0 }
    );

    var balance = totals.income - totals.expense;
    var budgetLeft = state.budget - totals.monthExpense;

    els.balanceValue.textContent = formatMoney(balance);
    els.incomeValue.textContent = formatMoney(totals.income);
    els.expenseValue.textContent = formatMoney(totals.expense);
    els.budgetLeftValue.textContent = state.budget ? formatMoney(budgetLeft) : "Not set";
    els.heroMonthSpend.textContent = formatMoney(totals.monthExpense);
    els.budgetInput.value = state.budget || "";
    els.balanceTrend.textContent = balance >= 0 ? "You are above zero. Keep the momentum." : "Spending is ahead of earnings right now.";
    els.budgetMeterFill.style.width = budgetUsage(totals.monthExpense, state.budget) + "%";

    if (!state.budget) {
      els.budgetStatus.textContent = "Set a monthly budget to track this month's spending.";
    } else if (budgetLeft < 0) {
      els.budgetStatus.textContent = "You are over budget by " + formatMoney(Math.abs(budgetLeft)) + ".";
    } else {
      els.budgetStatus.textContent = formatMoney(budgetLeft) + " left for " + monthKey + ".";
    }
  }

  function renderInsights() {
    var monthKey = today().slice(0, 7);
    var monthlyExpenses = state.transactions.filter(function (tx) {
      return tx.type === "expense" && tx.date.slice(0, 7) === monthKey;
    });
    var monthlyIncome = state.transactions.filter(function (tx) {
      return tx.type === "income" && tx.date.slice(0, 7) === monthKey;
    });

    if (!state.transactions.length) {
      els.insightText.textContent = "Add a few transactions and this space will start highlighting your spending pattern.";
      els.categorySummary.innerHTML = '<div class="empty-state">No category activity yet.</div>';
      return;
    }

    var expenseTotal = monthlyExpenses.reduce(function (sum, tx) {
      return sum + tx.amount;
    }, 0);
    var incomeTotal = monthlyIncome.reduce(function (sum, tx) {
      return sum + tx.amount;
    }, 0);
    var topExpense = topCategory(monthlyExpenses);

    if (!monthlyExpenses.length) {
      els.insightText.textContent = "Nice start. You have no expenses logged for this month yet.";
    } else if (state.budget && expenseTotal > state.budget) {
      els.insightText.textContent = "This month is running above budget. Biggest pull right now is " + topExpense.name + " at " + formatMoney(topExpense.total) + ".";
    } else if (incomeTotal > 0 && expenseTotal > 0) {
      els.insightText.textContent = "This month you have spent " + formatMoney(expenseTotal) + " against income of " + formatMoney(incomeTotal) + ". Top category is " + topExpense.name + ".";
    } else {
      els.insightText.textContent = "Top category this month is " + topExpense.name + " at " + formatMoney(topExpense.total) + ".";
    }

    renderCategorySummary(monthlyExpenses);
  }

  function renderMoneyMood() {
    if (!state.transactions.length) {
      els.moneyMoodTitle.textContent = "Steady and clear";
      els.moneyMoodText.textContent = "As you log more entries, this card will reflect the tone of your spending habits.";
      return;
    }

    var monthKey = today().slice(0, 7);
    var income = 0;
    var expense = 0;

    state.transactions.forEach(function (tx) {
      if (tx.date.slice(0, 7) !== monthKey) {
        return;
      }
      if (tx.type === "income") {
        income += tx.amount;
      } else {
        expense += tx.amount;
      }
    });

    if (expense === 0) {
      els.moneyMoodTitle.textContent = "Quiet month";
      els.moneyMoodText.textContent = "No spending logged for this month yet. This is a good time to set your budget before expenses start coming in.";
    } else if (state.budget && expense > state.budget) {
      els.moneyMoodTitle.textContent = "Too warm";
      els.moneyMoodText.textContent = "Your spending has crossed the monthly budget. Pull back on non-essential categories for the rest of the month.";
    } else if (income > 0 && expense < income * 0.5) {
      els.moneyMoodTitle.textContent = "Comfortably balanced";
      els.moneyMoodText.textContent = "You are spending at a healthy pace compared with this month's income. The ledger looks disciplined.";
    } else if (income > 0 && expense >= income) {
      els.moneyMoodTitle.textContent = "High pressure";
      els.moneyMoodText.textContent = "This month's expenses are matching or exceeding income. Review your largest categories and trim the easy leaks.";
    } else {
      els.moneyMoodTitle.textContent = "In motion";
      els.moneyMoodText.textContent = "Your month is active. Keep an eye on the top category and update entries regularly so the picture stays accurate.";
    }
  }

  function renderCategorySummary(expenses) {
    els.categorySummary.innerHTML = "";
    if (!expenses.length) {
      els.categorySummary.innerHTML = '<div class="empty-state">No expense categories this month.</div>';
      return;
    }

    topCategories(expenses, 4).forEach(function (item) {
      var row = document.createElement("div");
      row.className = "summary-row";
      var left = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = item.name;
      var meta = document.createElement("span");
      meta.textContent = item.count + (item.count === 1 ? " entry" : " entries");
      left.appendChild(title);
      left.appendChild(meta);
      var value = document.createElement("strong");
      value.textContent = formatMoney(item.total);
      row.appendChild(left);
      row.appendChild(value);
      els.categorySummary.appendChild(row);
    });
  }

  function renderCategories() {
    els.categoryInput.innerHTML = "";
    state.categories.forEach(function (category) {
      var option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      els.categoryInput.appendChild(option);
    });

    els.categoryChips.innerHTML = "";
    state.categories.forEach(function (category) {
      var chip = document.createElement("span");
      chip.className = "chip";
      chip.appendChild(document.createTextNode(category));

      if (DEFAULT_CATEGORIES.indexOf(category) === -1) {
        var deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.textContent = "x";
        deleteBtn.setAttribute("aria-label", "Delete category " + category);
        deleteBtn.addEventListener("click", function () {
          deleteCategory(category);
        });
        chip.appendChild(deleteBtn);
      }

      els.categoryChips.appendChild(chip);
    });
  }

  function renderTransactions() {
    var searchText = els.searchInput.value.trim().toLowerCase();
    var filter = els.filterInput.value;
    var filtered = state.transactions
      .slice()
      .sort(function (a, b) {
        return b.date.localeCompare(a.date);
      })
      .filter(function (tx) {
        if (filter !== "all" && tx.type !== filter) {
          return false;
        }
        if (!searchText) {
          return true;
        }
        return tx.category.toLowerCase().indexOf(searchText) !== -1 || tx.notes.toLowerCase().indexOf(searchText) !== -1;
      });

    els.transactionList.innerHTML = "";
    if (!filtered.length) {
      var emptyState = document.createElement("div");
      emptyState.className = "empty-state";
      emptyState.textContent = "No transactions yet.";
      els.transactionList.appendChild(emptyState);
      return;
    }

    filtered.forEach(function (tx) {
      var card = els.transactionTemplate.content.firstElementChild.cloneNode(true);
      var pill = card.querySelector(".type-pill");
      pill.textContent = tx.type === "income" ? "Income" : "Expense";
      pill.className = "type-pill " + (tx.type === "income" ? "pill-income" : "pill-expense");
      card.querySelector(".transaction-title").textContent = tx.category;
      card.querySelector(".transaction-meta").textContent = readableDate(tx.date) + (tx.notes ? " • " + tx.notes : "");
      var amountEl = card.querySelector(".transaction-amount");
      amountEl.textContent = (tx.type === "income" ? "+" : "-") + formatMoney(tx.amount);
      amountEl.className = "transaction-amount " + (tx.type === "income" ? "amount-income" : "amount-expense");
      card.querySelector(".edit-btn").addEventListener("click", function () {
        editTransaction(tx.id);
      });
      card.querySelector(".delete-btn").addEventListener("click", function () {
        deleteTransaction(tx.id);
      });
      els.transactionList.appendChild(card);
    });
  }

  function editTransaction(id) {
    var tx = state.transactions.find(function (item) {
      return item.id === id;
    });
    if (!tx) {
      return;
    }
    state.editingId = id;
    els.typeInput.value = tx.type;
    els.amountInput.value = tx.amount;
    els.categoryInput.value = tx.category;
    els.dateInput.value = tx.date;
    els.notesInput.value = tx.notes;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function deleteTransaction(id) {
    if (!window.confirm("Delete this transaction?")) {
      return;
    }
    state.transactions = state.transactions.filter(function (tx) {
      return tx.id !== id;
    });
    if (state.editingId === id) {
      state.editingId = null;
      resetTransactionForm();
    }
    saveState();
    render();
  }

  function deleteCategory(category) {
    var isUsed = state.transactions.some(function (tx) {
      return tx.category === category;
    });
    if (isUsed) {
      alert("This category is already used in transactions. Edit or delete those transactions first.");
      return;
    }
    state.categories = state.categories.filter(function (item) {
      return item !== category;
    });
    saveState();
    renderCategories();
    resetTransactionForm();
  }

  function exportCsv() {
    var rows = [["Date", "Type", "Category", "Amount", "Notes"]];
    state.transactions
      .slice()
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      })
      .forEach(function (tx) {
        rows.push([tx.date, tx.type, tx.category, String(tx.amount), tx.notes]);
      });
    downloadFile(rows.map(csvLine).join("\n"), "text/csv", "kharcha-bahi.csv");
  }

  function exportJson() {
    downloadFile(
      JSON.stringify(
        {
          budget: state.budget,
          categories: state.categories,
          transactions: state.transactions
        },
        null,
        2
      ),
      "application/json",
      "kharcha-bahi-backup.json"
    );
  }

  function importJson(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(reader.result);
        state = {
          currency: "Rs",
          budget: Number(parsed.budget) || 0,
          categories: uniqueStrings((parsed.categories || []).concat(DEFAULT_CATEGORIES)),
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions.map(normalizeTransaction) : [],
          editingId: null
        };
        saveState();
        render();
        resetTransactionForm();
        alert("Backup restored.");
      } catch (error) {
        alert("Invalid backup file.");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  function downloadFile(content, mimeType, filename) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function promptInstall() {
    if (!INSTALL_PROMPT) {
      alert("On iPhone, open this app in Safari, tap Share, then tap Add to Home Screen.");
      return;
    }
    INSTALL_PROMPT.prompt();
    INSTALL_PROMPT.userChoice.finally(function () {
      INSTALL_PROMPT = null;
      els.installBtn.classList.add("hidden");
    });
  }

  function resetTransactionForm() {
    state.editingId = null;
    document.getElementById("transactionForm").reset();
    els.typeInput.value = "expense";
    els.categoryInput.value = state.categories[0] || "Other";
    els.dateInput.value = today();
  }

  function formatMoney(value) {
    return state.currency + " " + Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function readableDate(dateString) {
    var date = new Date(dateString + "T00:00:00");
    if (isNaN(date.getTime())) {
      return dateString;
    }
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function csvLine(columns) {
    return columns
      .map(function (value) {
        return '"' + String(value).replace(/"/g, '""') + '"';
      })
      .join(",");
  }

  function uniqueStrings(items) {
    return items.filter(function (item, index) {
      return item && items.indexOf(item) === index;
    });
  }

  function budgetUsage(expense, budget) {
    if (!budget || budget <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(100, (expense / budget) * 100));
  }

  function topCategory(expenses) {
    return topCategories(expenses, 1)[0] || { name: "Other", total: 0, count: 0 };
  }

  function topCategories(expenses, limit) {
    var map = {};
    expenses.forEach(function (tx) {
      if (!map[tx.category]) {
        map[tx.category] = { name: tx.category, total: 0, count: 0 };
      }
      map[tx.category].total += tx.amount;
      map[tx.category].count += 1;
    });
    return Object.keys(map)
      .map(function (key) {
        return map[key];
      })
      .sort(function (a, b) {
        return b.total - a.total;
      })
      .slice(0, limit);
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function () {
        console.warn("Service worker registration failed.");
      });
    }
  }
})();
