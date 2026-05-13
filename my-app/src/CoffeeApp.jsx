import React, { useEffect, useState } from "react";
import "./index.css";

const API_URL = "https://crm.skch.cz/ajax0/procedure.php";
const CMD_GET_USERS = "getPeopleList";
const CMD_GET_DRINKS = "getTypesList";
const CMD_SAVE_DATA = "saveDrinks";
const OFFLINE_STORAGE_KEY = "coffee_sync_queue";

export default function CoffeeApp() {
  const [view, setView] = useState("form");
  const [users, setUsers] = useState([]);
  const [drinks, setDrinks] = useState([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [drinkCounts, setDrinkCounts] = useState({});
  const [notification, setNotification] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [apiOnline, setApiOnline] = useState(true);

  useEffect(() => {
    loadUsers();
    loadDrinks();

    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineData();
    };

    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    syncOfflineData();

    checkApi();
    const interval = setInterval(checkApi, 10000);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      clearInterval(interval);
    };
  }, []);

  const notify = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(""), 2500);
  };

  // 🔹 API CHECK
  const checkApi = async () => {
    try {
      const res = await fetch(`${API_URL}?cmd=${CMD_GET_USERS}`);
      setApiOnline(res.ok);
    } catch {
      setApiOnline(false);
    }
  };

  // 🔹 OFFLINE SYNC
  const syncOfflineData = async () => {
    const queue = JSON.parse(localStorage.getItem(OFFLINE_STORAGE_KEY) || "[]");
    if (!queue.length) return;

    const remaining = [];

    for (const payload of queue) {
      try {
        const res = await fetch(`${API_URL}?cmd=${CMD_SAVE_DATA}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error();
      } catch {
        remaining.push(payload);
      }
    }

    localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(remaining));

    if (queue.length && remaining.length === 0) {
      notify("✅ Offline data synchronizována");
    }
  };

  const loadUsers = async () => {
    try {
      const res = await fetch(`${API_URL}?cmd=${CMD_GET_USERS}`);
      const data = await res.json();
      setUsers(Object.values(data));
    } catch {}
  };

  const loadDrinks = async () => {
    try {
      const res = await fetch(`${API_URL}?cmd=${CMD_GET_DRINKS}`);
      const data = await res.json();
      const arr = Object.values(data);

      setDrinks(arr);

      const init = {};
      arr.forEach((d) => (init[d.typ] = 0));
      setDrinkCounts(init);
    } catch {}
  };

  const updateCount = (name, change) => {
    setDrinkCounts((prev) => ({
      ...prev,
      [name]: Math.max(0, prev[name] + change),
    }));
  };

  const resetForm = () => {
    const reset = {};
    Object.keys(drinkCounts).forEach((k) => (reset[k] = 0));
    setDrinkCounts(reset);
    setSelectedUser("");
  };

  const submitData = async () => {
    if (!selectedUser) {
      notify("⚠️ Vyber uživatele");
      return;
    }

    setIsSubmitting(true);

    const payload = {
      user: selectedUser,
      drinks: Object.keys(drinkCounts).map((type) => ({
        type,
        value: drinkCounts[type],
      })),
      timestamp: new Date().toISOString(),
    };

    try {
      const res = await fetch(`${API_URL}?cmd=${CMD_SAVE_DATA}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        notify("✅ Uloženo");
        resetForm();
      } else {
        throw new Error();
      }
    } catch {
      const queue = JSON.parse(localStorage.getItem(OFFLINE_STORAGE_KEY) || "[]");
      queue.push(payload);
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(queue));

      notify("📡 Uloženo offline");
      resetForm();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container">
      {!isOnline && (
        <div style={{ background: "#d9534f", color: "#fff", textAlign: "center", fontSize: "12px", padding: "5px", borderRadius: "4px", marginBottom: "10px" }}>
          Offline režim
        </div>
      )}

      <header className="topbar">
        <div className="title-wrapper">
          <h1 className="title">Evidence Kávy</h1>

          <span
            className={`status-indicator ${isOnline && apiOnline ? "online" : "offline"}`}
            title={!apiOnline ? "API není dostupné" : ""}
          >
            {isOnline && apiOnline ? "ONLINE" : "OFFLINE"}
          </span>
        </div>

        <div className="menu">
          <button className={`menu-btn ${view === "form" ? "active" : ""}`} onClick={() => setView("form")}>
            📥 Záznam
          </button>
          <button className={`menu-btn ${view === "table" ? "active" : ""}`} onClick={() => setView("table")}>
            📊 Přehled
          </button>
        </div>
      </header>

      {view === "form" && (
        <main>
          <section className="user-selection">
            <label>Kdo pije?</label>
            <select
              id="userSelect"
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
            >
              <option value="">Vyberte uživatele...</option>
              {users.map((u) => (
                <option key={u.ID} value={u.ID}>
                  {u.name}
                </option>
              ))}
            </select>
          </section>

          <section className="drinks-list">
            {drinks.map((d) => (
              <div key={d.typ} className="drink-item">
                <span className="drink-name">{d.typ}</span>
                <div className="controls">
                  <button className="btn-circle" onClick={() => updateCount(d.typ, -1)}>-</button>
                  <span className="drink-count">{drinkCounts[d.typ]}</span>
                  <button className="btn-circle" onClick={() => updateCount(d.typ, 1)}>+</button>
                </div>
              </div>
            ))}
          </section>

          <button className="btn-primary" onClick={submitData} disabled={isSubmitting}>
            {isSubmitting ? "Odesílám..." : "Odeslat"}
          </button>
        </main>
      )}

      {view === "table" && <Dashboard users={users} />}

      {notification && <div id="notification">{notification}</div>}
    </div>
  );
}

function Dashboard({ users }) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [rangeMode, setRangeMode] = useState("month");

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());

  const months = [
    "Leden", "Únor", "Březen", "Duben", "Květen", "Červen",
    "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"
  ];

  const years = [];
  for (let y = 2024; y <= now.getFullYear(); y++) {
    years.push(y);
  }

  useEffect(() => {
    if (users.length) load();
  }, [users, rangeMode, selectedMonth, selectedYear]);

  const load = async () => {
    setLoading(true);
    const results = [];

    const fetchDataForUser = async (userId, name) => {
      try {
        const params = new URLSearchParams();
        params.append("cmd", "getSummaryOfDrinks");
        params.append("userId", userId);

        if (rangeMode === "month") {
          params.append("month", selectedMonth);
          params.append("year", selectedYear);
        } else if (rangeMode === "year") {
          params.append("year", selectedYear);
        }

        const res = await fetch(`${API_URL}?${params.toString()}`);
        const json = await res.json();

        if (!Array.isArray(json)) return null;

        const total = json.reduce(
          (sum, [, val]) => sum + parseInt(val || 0),
          0
        );

        return {
          name: name.toString(),
          drinks: json,
          total
        };
      } catch (e) {
        console.error("Chyba:", e);
      }
      return null;
    };

    const globalRes = await fetchDataForUser(0, "0");
    if (globalRes) results.push(globalRes);

    for (let u of users) {
      const userRes = await fetchDataForUser(u.ID, u.name);
      if (userRes) results.push(userRes);
    }

    setData(results);
    setLoading(false);
  };

  const hasData = data.length > 0;

  return (
    <main>

      {/* FILTER BAR */}
      <div className="filter-bar">
        <button
          className={`filter-btn ${rangeMode === "month" ? "active" : ""}`}
          onClick={() => setRangeMode("month")}
        >
          Měsíc
        </button>

        <button
          className={`filter-btn ${rangeMode === "year" ? "active" : ""}`}
          onClick={() => setRangeMode("year")}
        >
          Rok
        </button>

        <button
          className={`filter-btn ${rangeMode === "all" ? "active" : ""}`}
          onClick={() => setRangeMode("all")}
        >
          All-time
        </button>
      </div>

      {/* DATE SELECTORY */}
      {rangeMode !== "all" && (
        <div
          className="user-selection"
          style={{ marginBottom: 15, display: "flex", gap: "10px" }}
        >
          {rangeMode === "month" && (
            <select
              id="userSelect"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {months.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          )}

          <select
            id="userSelect"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* CONTENT */}
      {loading ? (
        <p style={{ textAlign: "center", padding: 20 }}>
          Načítám data...
        </p>
      ) : !hasData ? (
        <div
          style={{
            textAlign: "center",
            padding: 30,
            background: "#fff",
            borderRadius: 4,
            border: "1px dashed #ccc",
            color: "#666"
          }}
        >
          <p>📭 Pro toto období nebyly nalezeny žádné záznamy.</p>
        </div>
      ) : (
        <>
          {data.map((u) => (
            <div
              key={u.name}
              className={u.name === "0" ? "" : "drink-item"}
              style={
                u.name === "0"
                  ? {
                      background: "var(--primary-color)",
                      color: "white",
                      padding: 16,
                      borderRadius: 4,
                      marginBottom: 15,
                      textAlign: "center"
                    }
                  : {
                      flexDirection: "column",
                      alignItems: "stretch",
                      marginBottom: 10,
                      gap: 5
                    }
              }
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderBottom:
                    u.name === "0" ? "none" : "1px solid #eee",
                  paddingBottom: 5
                }}
              >
                <strong>
                  {u.name === "0"
                    ? "CELKEM ZA SKUPINU"
                    : u.name}
                </strong>
                <span style={{ fontWeight: "bold" }}>
                  {u.total} ks
                </span>
              </div>

              {u.name !== "0" && (
                <div
                  style={{
                    fontSize: "13px",
                    color: "#666"
                  }}
                >
                  {u.drinks.map(([name, val]) => (
                    <div
                      key={name}
                      style={{
                        display: "flex",
                        justifyContent: "space-between"
                      }}
                    >
                      <span>{name}</span>
                      <span>{val}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </main>
  );
}