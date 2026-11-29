"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Me = { email: string; role: "admin" | "staff" };
type Case = {
  booking_reference: string;
  arrival: string;
  kind: string;
  status: string;
  owner: string;
  next_action: string;
  due?: string | null;
  balance_due?: string;
  currency?: string;
  round_date?: string;
};
type StaffUser = { email: string; role: string; active: boolean; last_login_at?: string | null };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed."), { status: res.status });
  return data as T;
}

const input = "w-full rounded border border-gray-300 px-3 py-2 text-sm";
const button = "rounded bg-emerald-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

function Login({ onDone }: { onDone: (me: Me) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onDone(await api<Me>("/api/staff/login", { method: "POST", body: JSON.stringify({ email, password }) }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPassword("");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto mt-16 max-w-sm space-y-4 rounded-lg border bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">Staff sign in</h1>
      <input className={input} type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className={input} type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className={button} disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
    </form>
  );
}

function Report() {
  const [cases, setCases] = useState<Case[]>([]);
  const [filters, setFilters] = useState({ kind: "", status: "", arrival_from: "", arrival_to: "" });
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState("");
  const load = useCallback(async () => {
    setError("");
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    try {
      const data = await api<{ cases: Case[]; generated_at: string }>(`/api/staff/report?${q}`);
      setCases(data.cases);
      setLoadedAt(data.generated_at);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [filters]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Pre-arrival follow-up</h2>
      <div className="flex flex-wrap gap-2 text-sm">
        <select className="rounded border px-2 py-1" value={filters.kind} onChange={(e) => setFilters({ ...filters, kind: e.target.value })}>
          <option value="">All types</option>
          <option value="balance">Balance</option>
          <option value="rooming">Rooming list</option>
          <option value="caddy">Caddy</option>
          <option value="late_booking">Late booking</option>
        </select>
        <select className="rounded border px-2 py-1" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All states</option>
          {["overdue", "unpaid", "missing", "pending_review", "pending", "failed", "unknown", "blocked", "reconciliation_required", "late_booking"].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
          ))}
        </select>
        <label>Arrival from <input type="date" className="rounded border px-2 py-1" value={filters.arrival_from} onChange={(e) => setFilters({ ...filters, arrival_from: e.target.value })} /></label>
        <label>to <input type="date" className="rounded border px-2 py-1" value={filters.arrival_to} onChange={(e) => setFilters({ ...filters, arrival_to: e.target.value })} /></label>
        <button className={button} onClick={load} type="button">Refresh</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {loadedAt && <p className="text-xs text-gray-500">Data from the live booking records at {new Date(loadedAt).toLocaleString()}</p>}
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b bg-gray-50">
            <tr>{["Booking", "Arrival", "Type", "State", "Due", "Amount", "Owner", "Next action"].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {cases.map((c, i) => (
              <tr key={`${c.booking_reference}-${c.kind}-${i}`} className="border-b">
                <td className="px-2 py-2 font-mono">{c.booking_reference}</td>
                <td className="px-2 py-2">{c.arrival}</td>
                <td className="px-2 py-2">{c.kind.replace(/_/g, " ")}{c.round_date ? ` (${c.round_date})` : ""}</td>
                <td className="px-2 py-2">{c.status.replace(/_/g, " ")}</td>
                <td className="px-2 py-2">{c.due || "-"}</td>
                <td className="px-2 py-2">{c.balance_due ? `${c.currency} ${c.balance_due}` : "-"}</td>
                <td className="px-2 py-2">{c.owner}</td>
                <td className="px-2 py-2">{c.next_action}</td>
              </tr>
            ))}
            {!cases.length && !error && <tr><td colSpan={8} className="px-2 py-4 text-gray-500">No follow-up needed for these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StaffAdmin({ me }: { me: Me }) {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [form, setForm] = useState({ email: "", password: "", role: "staff" });
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    try {
      setUsers((await api<{ users: StaffUser[] }>("/api/staff/users")).users);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function create(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await api("/api/staff/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ email: "", password: "", role: "staff" });
      setMsg("Account created. Give the password to the person in a safe way.");
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }
  async function act(email: string, body: object) {
    setMsg("");
    try {
      await api(`/api/staff/users/${encodeURIComponent(email)}`, { method: "POST", body: JSON.stringify(body) });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Staff accounts</h2>
      <form onSubmit={create} className="flex flex-wrap items-end gap-2">
        <input className={`${input} max-w-xs`} type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input className={`${input} max-w-xs`} type="password" autoComplete="new-password" placeholder="Password (12+ characters)" minLength={12} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <select className="rounded border px-2 py-2 text-sm" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
        <button className={button}>Create account</button>
      </form>
      {msg && <p role="status" className="text-sm">{msg}</p>}
      <table className="min-w-full text-left text-sm">
        <thead className="border-b bg-gray-50"><tr><th className="px-2 py-2">Email</th><th className="px-2 py-2">Role</th><th className="px-2 py-2">Active</th><th className="px-2 py-2">Actions</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.email} className="border-b">
              <td className="px-2 py-2">{u.email}</td>
              <td className="px-2 py-2">{u.role}</td>
              <td className="px-2 py-2">{u.active ? "Yes" : "No"}</td>
              <td className="space-x-2 px-2 py-2">
                {u.email !== me.email && (
                  <button type="button" className="underline" onClick={() => act(u.email, { action: u.active ? "deactivate" : "activate" })}>
                    {u.active ? "Disable" : "Enable"}
                  </button>
                )}
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    const pw = window.prompt("New password (12+ characters)");
                    if (pw) act(u.email, { action: "reset_password", new_password: pw });
                  }}
                >
                  Reset password
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function StaffConsole() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    api<Me>("/api/staff/me").then(setMe).catch(() => setMe(null)).finally(() => setChecked(true));
  }, []);
  async function signOut() {
    await api("/api/staff/logout", { method: "POST", body: "{}" }).catch(() => undefined);
    setMe(null);
  }
  if (!checked) return <p className="p-8 text-sm">Loading...</p>;
  if (!me) return <main className="min-h-screen bg-gray-50 p-4"><Login onDone={setMe} /></main>;
  return (
    <main className="min-h-screen space-y-8 bg-gray-50 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Rosapenna staff console</h1>
        <div className="text-sm">
          {me.email} ({me.role}) · <button className="underline" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <Report />
      {me.role === "admin" && <StaffAdmin me={me} />}
    </main>
  );
}
