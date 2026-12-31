import React, { useState, useEffect, useCallback } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
const SLOTS = {
  fasting: "Morning (fasting)",
  breakfast: "After breakfast",
  lunch: "After lunch",
  dinner: "After dinner",
};
const periods = {
  daily: "Daily",
  mtd: "Month to date",
  monthly: "Previous month",
};
const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const TIMEZONE = import.meta.env.VITE_APP_TIMEZONE || "Asia/Kolkata";
const dateToday = () => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return [p.year, p.month, p.day].join("-");
};
const fmt = (date) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));
async function api(path, { token, ...opts } = {}) {
  const response = await fetch(BASE + path, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
  });
  if (response.status === 204) return;
  const body = await response.json().catch(() => null);
  if (!body) {
    const error = new Error("The server did not return a valid response.");
    error.status = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(body.message || "Request failed.");
    error.status = response.status;
    throw error;
  }
  return body;
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        S
      </span>
      <div>
        Sweety<small>GLUCOSE JOURNAL</small>
      </div>
    </div>
  );
}
function Auth({ onLogin }) {
  const [mode, setMode] = useState("login"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      onLogin(
        await api("/auth/" + mode, {
          method: "POST",
          body: JSON.stringify(values),
        }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <section className="auth-intro">
        <Brand />
        <div>
          <p className="eyebrow">A LITTLE BETTER EVERY DAY</p>
          <h1>Make sense of your daily readings.</h1>
          <p>
            Keep your glucose readings organised, see your trends and build a
            simple daily record.
          </p>
        </div>
        <div className="auth-note">
          Private by account · Four daily time slots · Clear reports
        </div>
      </section>
      <section className="auth-form">
        <p className="eyebrow">YOUR JOURNAL</p>
        <h2>{mode === "login" ? "Welcome back" : "Create an account"}</h2>
        <p className="muted">
          {mode === "login"
            ? "Sign in to see your glucose journal."
            : "Start tracking your daily readings."}
        </p>
        <form onSubmit={submit} key={mode}>
          {mode === "register" && (
            <label>
              Name
              <input name="name" required maxLength="100" autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={mode === "register" ? 8 : undefined}
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary full" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : "Create account"}
          </button>
        </form>
        <button
          className="text-btn"
          disabled={busy}
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login"
            ? "New to Sweety? Create an account"
            : "Already have an account? Sign in"}
        </button>
        <p className="muted small">
          Local demo only. Do not enter sensitive real health data.
        </p>
      </section>
    </main>
  );
}
function Chart({ rows }) {
  if (!rows.length) return null;
  const values = Object.entries(
    rows.reduce((a, r) => {
      (a[r.date] ??= []).push(r.value);
      return a;
    }, {}),
  ).map(([date, v]) => ({
    date,
    avg: v.reduce((x, y) => x + y, 0) / v.length,
  }));
  const min = Math.min(...values.map((v) => v.avg)) - 10,
    max = Math.max(...values.map((v) => v.avg)) + 10;
  const points = values.map((v, i) => [
    values.length === 1 ? 250 : 35 + (i * 430) / (values.length - 1),
    140 - ((v.avg - min) / (max - min)) * 105,
  ]);
  return (
    <div className="chart">
      <p className="eyebrow">DAILY AVERAGE · MG/DL</p>
      <svg
        viewBox="0 0 500 165"
        role="img"
        aria-label="Daily average glucose trend"
      >
        <path
          d="M35 30H465 M35 85H465 M35 140H465"
          stroke="#dce9e4"
          strokeDasharray="4 6"
          fill="none"
        />
        <polyline
          points={points.map((p) => p.join(",")).join(" ")}
          stroke="#0b8167"
          strokeWidth="3"
          strokeLinejoin="round"
          fill="none"
        />
        {points.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4" fill="#0b8167">
            <title>
              {fmt(values[i].date)}: {values[i].avg.toFixed(1)} mg/dL
            </title>
          </circle>
        ))}
      </svg>
      <div className="chart-labels">
        <span>{fmt(values[0].date)}</span>
        <span>{fmt(values.at(-1).date)}</span>
      </div>
    </div>
  );
}
function App() {
  const [session, setSession] = useState(null);
  const [revision, setRevision] = useState(0);
  const [date, setDate] = useState(dateToday),
    [period, setPeriod] = useState("daily"),
    [daily, setDaily] = useState(null),
    [report, setReport] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [edit, setEdit] = useState(null),
    [form, setForm] = useState({
      date: dateToday(),
      slot: "fasting",
      value: "",
    }),
    [busy, setBusy] = useState(false);
  const logout = () => {
    setSession(null);
    setDaily(null);
    setReport(null);
    setEdit(null);
    setError("");
    setNotice("");
    setForm({ date: dateToday(), slot: "fasting", value: "" });
  };
  const request = useCallback(
    async (path, opts = {}) => {
      try {
        return await api(path, { ...opts, token: session?.token });
      } catch (e) {
        if (e.status === 401) {
          setSession((current) =>
            current?.token === session?.token ? null : current,
          );
        }
        throw e;
      }
    },
    [session],
  );
  useEffect(() => {
    let active = true;
    if (!session) return;
    setLoading(true);
    setError("");
    setDaily(null);
    setReport(null);
    Promise.all([
      request("/readings?date=" + date),
      request("/reports?date=" + date + "&period=" + period),
    ])
      .then(([d, r]) => {
        if (active) {
          setDaily(d);
          setReport(r);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session, date, period, request, revision]);
  function resetForm(d = date) {
    setEdit(null);
    setForm({ date: d, slot: "fasting", value: "" });
  }
  function selectDate(d) {
    if (d) {
      setDate(d);
      resetForm(d);
      setNotice("");
    }
  }
  async function save(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (form.value.trim() === "") {
      setError("Please enter a glucose value.");
      return;
    }
    const value = Number(form.value);
    if (!Number.isInteger(value) || value < 40 || value > 600) {
      setError("Value must be a whole number between 40 and 600 mg/dl.");
      return;
    }
    setBusy(true);
    try {
      await request("/readings" + (edit ? "/" + edit : ""), {
        method: edit ? "PUT" : "POST",
        body: JSON.stringify({ ...form, value }),
      });
      setNotice(edit ? "Reading updated." : "Reading saved.");
      resetForm(form.date);
      if (date !== form.date) setDate(form.date);
      else setRevision((v) => v + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(row) {
    if (!window.confirm("Delete this reading?")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/readings/" + row.id, { method: "DELETE" });
      if (edit === row.id) resetForm();
      setNotice("Reading deleted.");
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!session)
    return (
      <Auth
        onLogin={(s) => {
          setSession(s);
          setDate(dateToday());
          setPeriod("daily");
          resetForm(dateToday());
        }}
      />
    );
  const rows = daily?.readings || [];
  return (
    <>
      <header>
        <Brand />
        <div className="user-info">
          <span className="avatar">
            {session.user.name.charAt(0).toUpperCase()}
          </span>
          <span className="user-name">{session.user.name}</span>
          <button className="secondary" disabled={busy} onClick={logout}>
            Sign out
          </button>
        </div>
      </header>
      <main className="dashboard">
        <section className="welcome">
          <div>
            <p className="eyebrow">YOUR HEALTH JOURNAL</p>
            <h1>Hello, {session.user.name.split(" ")[0]}.</h1>
            <p className="muted">
              Record your readings and review your glucose history.
            </p>
          </div>
          <label className="date-select">
            Journal date
            <input
              type="date"
              value={date}
              disabled={busy}
              max={dateToday()}
              onChange={(e) => selectDate(e.target.value)}
            />
          </label>
        </section>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="success" role="status">
            {notice}
          </div>
        )}
        <section className="grid">
          <div className="panel daily">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">DAILY LOG</p>
                <h2>{fmt(date)}</h2>
              </div>
              <span className="badge">
                {loading
                  ? "Loading…"
                  : daily
                    ? rows.length + " / 4 logged"
                    : "Unavailable"}
              </span>
            </div>
            <div className="slots">
              {daily &&
                Object.entries(SLOTS).map(([slot, label]) => {
                  const row = rows.find((r) => r.slot === slot);
                  return (
                    <article className="slot" key={slot}>
                      <div>
                        <span className="slot-icon" aria-hidden="true">
                          {["fasting", "breakfast"].includes(slot) ? "☀" : "◷"}
                        </span>
                        <strong>{label}</strong>
                      </div>
                      <div>
                        {row ? (
                          <>
                            <b>{row.value}</b>
                            <small> mg/dL</small>
                          </>
                        ) : (
                          <span className="muted">Not recorded</span>
                        )}
                      </div>
                      <div className="slot-actions">
                        {row ? (
                          <>
                            <button
                              className="text-btn"
                              disabled={busy || loading}
                              onClick={() => {
                                setEdit(row.id);
                                setForm({
                                  date: row.date,
                                  slot: row.slot,
                                  value: String(row.value),
                                });
                                document
                                  .getElementById("reading-form")
                                  ?.scrollIntoView({ behavior: "smooth" });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="text-btn danger"
                              disabled={busy || loading}
                              onClick={() => remove(row)}
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <button
                            className="text-btn"
                            disabled={busy || loading}
                            onClick={() => {
                              setEdit(null);
                              setForm({ date, slot, value: "" });
                              document
                                .getElementById("reading-form")
                                ?.scrollIntoView({ behavior: "smooth" });
                            }}
                          >
                            Add
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
            {loading && (
              <p className="muted" role="status">
                Loading journal…
              </p>
            )}
            {!loading && !daily && (
              <button
                className="secondary"
                onClick={() => setRevision((v) => v + 1)}
              >
                Retry loading journal
              </button>
            )}
          </div>
          <div className="panel form-panel" id="reading-form">
            <p className="eyebrow">QUICK ENTRY</p>
            <h2>{edit ? "Edit reading" : "Log a reading"}</h2>
            <p className="muted">Enter the value from your glucose meter.</p>
            <form onSubmit={save} noValidate>
              <label>
                Date
                <input
                  type="date"
                  value={form.date}
                  disabled={busy}
                  max={dateToday()}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
              </label>
              <label>
                Time slot
                <select
                  disabled={busy}
                  value={form.slot}
                  onChange={(e) => setForm({ ...form, slot: e.target.value })}
                >
                  {Object.entries(SLOTS).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Glucose value (mg/dL)
                <input
                  type="number"
                  min="40"
                  max="600"
                  step="1"
                  placeholder="e.g. 110"
                  value={form.value}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, value: e.target.value })}
                />
              </label>
              <button className="primary full" disabled={busy || loading}>
                {busy ? "Saving…" : edit ? "Update reading" : "Save reading"}
              </button>
              {edit && (
                <button
                  className="secondary full"
                  type="button"
                  disabled={busy}
                  onClick={() => resetForm()}
                >
                  Cancel edit
                </button>
              )}
            </form>
          </div>
        </section>
        <section className="panel reports">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">INSIGHTS</p>
              <h2>Glucose summary</h2>
            </div>
            <div className="tabs" role="group" aria-label="Report period">
              {Object.entries(periods).map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={period === id}
                  disabled={busy}
                  className={period === id ? "selected" : ""}
                  onClick={() => setPeriod(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {report && (
            <p className="muted">
              {fmt(report.start)}
              {report.start !== report.end ? " – " + fmt(report.end) : ""}
            </p>
          )}
          {!report ? (
            <p className="empty">
              {loading ? "Loading report…" : "No report loaded."}
            </p>
          ) : report.count === 0 ? (
            <div className="empty">
              <strong>No readings in this period.</strong>
              <p>Add a reading to start your journal.</p>
            </div>
          ) : (
            <>
              <div className="stats">
                {[
                  ["Highest", report.highest],
                  ["Lowest", report.lowest],
                  ["Average", Number(report.average).toFixed(1)],
                  ["Readings", report.count],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p>{label}</p>
                    <strong>{value}</strong>
                    <small>
                      {label === "Readings" ? " entries" : " mg/dL"}
                    </small>
                  </div>
                ))}
              </div>
              {period === "daily" ? (
                <div className="report-list">
                  {report.readings.map((r) => (
                    <div key={r.id}>
                      <span>{SLOTS[r.slot]}</span>
                      <strong>{r.value} mg/dL</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <Chart rows={report.readings} />
              )}
            </>
          )}
        </section>
        <footer>
          Sweety is a journal, not a medical diagnosis or treatment tool. Use
          demo data only.
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
