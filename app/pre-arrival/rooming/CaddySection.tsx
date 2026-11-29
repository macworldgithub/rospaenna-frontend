"use client";

import { useEffect, useState } from "react";

type CaddyRequest = { golfers: string[]; notes: string; status: string } | null;
type Round = { id: string; course: string; date: string; golfers: string[]; request: CaddyRequest };
type CaddyData = { version: number; notice: string; rounds: Round[] };

async function call<T>(url: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(url, {
    method, cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "The caddy request failed.");
  return data;
}

// Caddies are requests only. They are not charged online and are payable on the day.
export default function CaddySection({ guestName }: { guestName: (id: string) => string }) {
  const [data, setData] = useState<CaddyData | null>(null);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  async function load() {
    const fresh = await call<CaddyData>("/api/pre-arrival/rooming?caddy=1");
    setData(fresh);
    setPicked(Object.fromEntries(fresh.rounds.map((r) => [r.id, r.request?.golfers ?? []])));
    setNotes(Object.fromEntries(fresh.rounds.map((r) => [r.id, r.request?.notes ?? ""])));
  }

  useEffect(() => {
    load().catch((err: Error) => setMessage(err.message));
  }, []);

  if (!data || data.rounds.length === 0) return message ? <p role="alert">{message}</p> : null;
  return (
    <section aria-labelledby="caddy-title" className="space-y-4 rounded border border-slate-400 p-4">
      <h2 id="caddy-title" className="text-xl font-semibold">Caddy requests</h2>
      <p>{data.notice}</p>
      {data.rounds.map((round) => (
        <fieldset key={round.id} className="space-y-2 border-t pt-3">
          <legend className="font-medium">{round.course}, {round.date}</legend>
          {round.golfers.map((golfer) => (
            <label key={golfer} className="block">
              <input
                type="checkbox"
                checked={(picked[round.id] ?? []).includes(golfer)}
                onChange={(e) => setPicked({
                  ...picked,
                  [round.id]: e.target.checked
                    ? [...(picked[round.id] ?? []), golfer]
                    : (picked[round.id] ?? []).filter((g) => g !== golfer),
                })}
              />{" "}
              Caddy for {guestName(golfer)}
            </label>
          ))}
          <input
            className="w-full rounded border border-slate-400 p-2"
            maxLength={200}
            placeholder="Notes for the caddie master (optional)"
            value={notes[round.id] ?? ""}
            onChange={(e) => setNotes({ ...notes, [round.id]: e.target.value })}
          />
          <button
            type="button"
            className="rounded bg-slate-900 px-4 py-2 font-medium text-white"
            onClick={() => void call(`/api/pre-arrival/rooming?round=${encodeURIComponent(round.id)}`, "PUT", {
              version: data.version,
              request_id: crypto.randomUUID().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64),
              golfers: picked[round.id] ?? [],
              notes: (picked[round.id] ?? []).length ? (notes[round.id] ?? "") : "",
            }).then(() => { setMessage("Caddy request saved. Golf operations will confirm it."); return load(); })
              .catch((err: Error) => setMessage(err.message))}
          >
            Save caddy request
          </button>
        </fieldset>
      ))}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
