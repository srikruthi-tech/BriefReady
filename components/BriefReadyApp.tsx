"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AuditApiResponse } from "../app/api/audit/handler";
import { inactiveConfirmations, targetKey } from "../stage3/confirmations";
import { decisionLabel } from "../lib/format";
import type { ConfirmationTarget } from "../stage3/types";
import type { MarkRef } from "../lib/highlight";
import {
  computeAudit, fullText, makeTitle, newId, orphanedEdits, threadParts, todayLabel, type Session,
} from "../lib/session";
import { clearAllData, forgetCurrent, loadCurrentSession, loadSessions, saveSession } from "../lib/storage";
import { AuditBoard } from "./AuditBoard";
import { BriefView } from "./BriefView";
import { ConversationThread, Legend, MAX_CHARS, MessageInput, ReplyDrawer } from "./EvidencePane";
import { HeaderBar } from "./HeaderBar";
import { QuestionsView } from "./QuestionsView";
import { SummaryCard } from "./SummaryCard";
import { Button, Icon, Toast, useToast, type IconName } from "./ui";

type Tab = "found" | "brief" | "questions";

async function callApi(text: string, maskPII: boolean): Promise<AuditApiResponse> {
  try {
    const res = await fetch("/api/audit", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, maskPII }),
    });
    const data: unknown = await res.json();
    if (typeof data === "object" && data !== null && "ok" in data) return data as AuditApiResponse;
    return { ok: false, error: "The server sent an unexpected answer. Try again.", status: res.status };
  } catch {
    return { ok: false, error: "We couldn't reach the BriefReady server. Check that it's still running, then try again.", status: 0 };
  }
}

// ---------------------------------------------------------------------------
// First screen pieces
// ---------------------------------------------------------------------------
const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "doc", title: "Paste the message", text: "An email, Slack thread or WhatsApp chat, exactly as written." },
  { icon: "shield", title: "We check every point", text: "The AI reads it; our code keeps only what the client really wrote." },
  { icon: "message", title: "Send questions, keep the brief", text: "Ready-made questions, and a brief with only confirmed details." },
];

function HowItWorks() {
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {STEPS.map((s, i) => (
        <li key={s.title} className="rounded-2xl border border-line bg-white/70 p-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon name={s.icon} /></span>
          <p className="mt-3 text-sm font-semibold text-ink">{i + 1}. {s.title}</p>
          <p className="mt-0.5 text-sm text-soft">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

function RecentList({ recent, onOpen }: { recent: Session[]; onOpen: (s: Session) => void }) {
  if (recent.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-ink">Your recent briefs</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {recent.slice(0, 5).map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onOpen(s)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-bubble">
              <span className="truncate text-sm text-ink">{s.title}</span>
              <span className="shrink-0 text-xs text-faint">{new Date(s.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const LOADING_STEPS = ["Reading the message", "Checking every point against the client's words", "Building your brief and questions"];

function Loading() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1)), 2500);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center py-10 text-center">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-line border-t-accent" aria-hidden="true" />
      <p className="mt-4 text-lg font-semibold text-ink">Checking the request…</p>
      <ol className="mt-4 space-y-2 text-left text-sm">
        {LOADING_STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-2 ${i < step ? "text-ok-fg" : i === step ? "text-ink" : "text-faint"}`}>
            <Icon name={i < step ? "check" : "minus"} className="h-4 w-4" /> {s}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-faint">This usually takes 5 to 15 seconds.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The app
// ---------------------------------------------------------------------------
export default function BriefReadyApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [recent, setRecent] = useState<Session[]>([]);
  const [view, setView] = useState<"input" | "results">("input");
  const [editingFrom, setEditingFrom] = useState<Session | null>(null);
  const [draft, setDraft] = useState("");
  const [maskPII, setMaskPII] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("found");
  const [selected, setSelected] = useState<MarkRef | null>(null);
  const [scrollTranscript, setScrollTranscript] = useState(0);
  const [scrollBoard, setScrollBoard] = useState(0);
  const { toast, show } = useToast();
  const resultsPane = useRef<HTMLElement | null>(null);
  const openTab = (t: Tab) => { setTab(t); resultsPane.current?.scrollTo({ top: 0 }); };

  const audit = useMemo(() => (session ? computeAudit(session) : null), [session]);
  const text = session ? fullText(session) : "";

  useEffect(() => {
    setRecent(loadSessions());
    const current = loadCurrentSession();
    if (current) { setSession(current); setMaskPII(current.maskPII); setView("results"); }
  }, []);

  const persist = (next: Session) => {
    setSession(next);
    if (!saveSession(next)) show("Couldn't save in this browser. Your work is still on screen.");
    setRecent(loadSessions());
  };
  const update = (fn: (s: Session) => Session) => { if (session) persist({ ...fn(session), updatedAt: Date.now() }); };

  // ---- checking -----------------------------------------------------------
  async function check() {
    setBusy(true); setError(null);
    const res = await callApi(draft, maskPII);
    setBusy(false);
    if (!res.ok) { setError(res.error); return; }
    const now = Date.now();
    const prev = editingFrom;
    persist({
      version: 1, id: prev?.id ?? newId(), title: makeTitle(draft), createdAt: prev?.createdAt ?? now, updatedAt: now,
      message: draft, replies: [], maskPII, mode: res.mode, notice: res.notice, hidden: res.hidden,
      extraction: res.extraction, preScan: res.preScan,
      confirmations: prev?.confirmations ?? [], briefEdits: prev?.briefEdits ?? {},
      checklistDone: prev?.checklistDone ?? {}, excludedQuestions: prev?.excludedQuestions ?? [],
    });
    setEditingFrom(null); setView("results"); setTab("found"); setSelected(null);
  }

  /** Re-run the model on the same session, e.g. with a new reply or after a failure. */
  async function rerun(replies: Session["replies"], successMessage: (before: number, after: number) => string) {
    if (!session || !audit) return;
    const joined = fullText({ message: session.message, replies });
    if (joined.length > MAX_CHARS) { show("The message and replies are too long together. Start a new request with the latest part."); return; }
    setBusy(true);
    const res = await callApi(joined, session.maskPII);
    setBusy(false);
    if (!res.ok) { show(res.error); return; }
    const next: Session = {
      ...session, replies, updatedAt: Date.now(), mode: res.mode, notice: res.notice, hidden: res.hidden,
      extraction: res.extraction, preScan: res.preScan,
    };
    persist(next);
    const after = computeAudit(next);
    const orphans = orphanedEdits(next, after);
    const wasInactive = new Set(inactiveConfirmations(session.confirmations, audit.items).map((c) => targetKey(c.target)));
    const replaced = inactiveConfirmations(next.confirmations, after.items)
      .filter((c) => !wasInactive.has(targetKey(c.target)) && c.target.kind === "decision")
      .map((c) => (c.target.kind === "decision" ? decisionLabel(c.target.decisionId) : ""));
    setSelected(null);
    show(successMessage(audit.readiness.score, after.readiness.score)
      + (replaced.length > 0 ? ` The client now states ${replaced.join(" and ")} in writing, so that replaces your earlier note.` : "")
      + (orphans > 0 ? ` ${orphans} of your edits no longer match a point and were set aside.` : ""));
  }

  const addReply = (reply: string) => session && rerun(
    [...session.replies, { label: todayLabel(), text: reply }],
    (a, b) => `Reply added. Ready-to-quote score: ${a} → ${b}.`,
  );
  const retry = () => session && rerun(session.replies, (_a, b) => `Checked again. Ready-to-quote score: ${b}.`);

  // ---- navigation ---------------------------------------------------------
  const startNew = (prefill = "") => {
    setSession(null); setEditingFrom(null); setDraft(prefill); setError(null); setView("input"); setSelected(null); forgetCurrent();
  };
  const openSession = (s: Session) => {
    setSession(s); setMaskPII(s.maskPII); setEditingFrom(null); setError(null); setView("results"); setTab("found"); setSelected(null); saveSession(s);
  };
  const editMessage = () => {
    if (!session) return;
    setEditingFrom(session); setDraft(fullText(session)); setMaskPII(session.maskPII); setView("input"); setError(null);
  };
  const clearData = () => {
    if (!window.confirm("Delete all saved briefs from this browser? This can't be undone.")) return;
    clearAllData(); setRecent([]); startNew(); show("All saved data cleared.");
  };

  // ---- selection (both directions) ----------------------------------------
  const selectFromMessage = (ref: MarkRef) => { setSelected(ref); setTab("found"); setScrollBoard((k) => k + 1); };
  const showInMessage = (ref: MarkRef) => { setSelected(ref); setScrollTranscript((k) => k + 1); };

  // ---- the user's own work ------------------------------------------------
  const confirm = (t: ConfirmationTarget, note: string) => {
    update((s) => ({ ...s, confirmations: [...s.confirmations.filter((c) => targetKey(c.target) !== targetKey(t)), { target: t, note }] }));
    show("Confirmed. The brief and score are updated.");
  };
  const undo = (t: ConfirmationTarget) => {
    update((s) => ({ ...s, confirmations: s.confirmations.filter((c) => targetKey(c.target) !== targetKey(t)) }));
    show("Confirmation removed.");
  };
  const editLine = (key: string, value: string | null) => update((s) => {
    const briefEdits = { ...s.briefEdits };
    if (value === null) delete briefEdits[key]; else briefEdits[key] = value;
    return { ...s, briefEdits };
  });
  const toggleDone = (key: string) => update((s) => ({ ...s, checklistDone: { ...s.checklistDone, [key]: !s.checklistDone[key] } }));
  const toggleQuestion = (key: string) => update((s) => ({
    ...s, excludedQuestions: s.excludedQuestions.includes(key) ? s.excludedQuestions.filter((k) => k !== key) : [...s.excludedQuestions, key],
  }));

  const showResults = view === "results" && session !== null && audit !== null;
  const hiddenNote = session && (session.hidden.emails + session.hidden.phones > 0)
    ? `Hidden from the AI: ${[session.hidden.emails ? `${session.hidden.emails} email${session.hidden.emails > 1 ? "s" : ""}` : "", session.hidden.phones ? `${session.hidden.phones} phone number${session.hidden.phones > 1 ? "s" : ""}` : ""].filter(Boolean).join(" and ")}.`
    : null;

  const TABS: { id: Tab; label: string; badge?: number }[] = [
    { id: "found", label: "Overview" },
    { id: "brief", label: "Brief" },
    { id: "questions", label: "Questions", badge: audit?.questions.length },
  ];

  return (
    <div className="min-h-screen">
      <HeaderBar recent={recent} currentId={session?.id ?? null}
        onExample={(t) => startNew(t)} onNew={() => startNew()} onOpen={openSession} onClear={clearData} />

      {!showResults ? (
        /* ---------------- First screen: one centred card ---------------- */
        <main className="mx-auto max-w-3xl space-y-8 px-4 pb-16 pt-6 sm:pt-10">
          {!editingFrom && (
            <div className="text-center">
              <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Know what&apos;s agreed before you quote</h1>
              <p className="mx-auto mt-3 max-w-xl text-[15px] text-soft">
                Paste a client&apos;s message. See what they clearly asked for, what&apos;s vague, and what they haven&apos;t mentioned yet.
              </p>
            </div>
          )}
          <div className="rounded-3xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(31,36,48,0.04)] sm:p-7">
            {busy ? <Loading /> : (
              <MessageInput value={draft} onChange={setDraft} maskPII={maskPII} onMaskPII={setMaskPII} onSubmit={check}
                busy={busy} error={error} onCancelEdit={editingFrom ? () => { setView("results"); setEditingFrom(null); } : undefined} />
            )}
          </div>
          {!editingFrom && !busy && (
            <>
              <HowItWorks />
              <RecentList recent={recent} onOpen={openSession} />
            </>
          )}
        </main>
      ) : (
        /* ---------------- Results: conversation | summary + tabs ---------------- */
        <main className="mx-auto grid max-w-[1500px] grid-cols-1 gap-4 px-4 pb-4 sm:px-6 lg:h-[calc(100vh-4rem)] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <section aria-label="Conversation with the client" className="flex flex-col rounded-3xl border border-line bg-white p-5 lg:overflow-y-auto">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-[15px] text-soft">Conversation with the client</h2>
              <Button size="sm" variant="ghost" icon="edit" onClick={editMessage} disabled={busy}>Edit</Button>
            </div>
            <Legend />
            <p className="mb-3 mt-1 text-xs text-faint">Click a highlight to see what we found.</p>
            <div className="flex-1">
              <ConversationThread text={text} parts={threadParts(session)} audit={audit} selected={selected}
                scrollKey={scrollTranscript} onSelect={selectFromMessage} />
            </div>
            {hiddenNote && <p className="mt-4 flex items-center gap-1.5 text-xs text-faint"><Icon name="lock" className="h-3.5 w-3.5" /> {hiddenNote}</p>}
            <div className="sticky bottom-0 mt-4 bg-white pt-2"><ReplyDrawer onSubmit={addReply} busy={busy} /></div>
          </section>

          <section ref={resultsPane} aria-label="Results" className="space-y-4 lg:overflow-y-auto lg:pr-1">
            <SummaryCard readiness={audit.readiness} questionCount={audit.questions.length}
              onSend={() => openTab("questions")} onBrief={() => openTab("brief")} />

            {busy && (
              <p role="status" className="flex items-center gap-2 rounded-2xl bg-bubble p-3 text-sm text-ink">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden="true" /> Checking again with the latest text…
              </p>
            )}
            {session.mode === "degraded" && (
              <div role="alert" className="rounded-3xl border border-ask-line bg-ask-bg p-5">
                <p className="flex items-start gap-2 font-semibold text-ask-fg"><Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> The AI couldn&apos;t help this time</p>
                <p className="mt-1 text-sm text-ask-fg">{session.notice ?? "Something went wrong with the AI."} Below is what our own scanner found. Everything is marked to be confirmed.</p>
                <Button size="sm" className="mt-3" icon="clock" onClick={retry} disabled={busy}>Try again</Button>
              </div>
            )}

            <div role="tablist" aria-label="Results" className="sticky top-16 z-20 flex gap-6 border-b border-line bg-paper px-1 lg:top-0">
              {TABS.map((t) => (
                <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => openTab(t.id)}
                  className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[15px] transition-colors ${tab === t.id ? "border-ink font-medium text-ink" : "border-transparent text-faint hover:text-ink"}`}>
                  {t.label}
                  {t.badge !== undefined && t.badge > 0 && <span className="ml-1.5 text-faint">{t.badge}</span>}
                </button>
              ))}
            </div>

            {tab === "found" && (
              <AuditBoard audit={audit} selected={selected} scrollKey={scrollBoard}
                onShowItem={(id) => showInMessage({ type: "item", id })} onShowVague={(index) => showInMessage({ type: "vague", index })}
                onConfirm={confirm} onUndo={undo} />
            )}
            {tab === "brief" && (
              <BriefView audit={audit} title={session.title} edits={session.briefEdits} done={session.checklistDone}
                onEdit={editLine} onToggleDone={toggleDone} onConfirm={confirm} onNotify={show} />
            )}
            {tab === "questions" && (
              <QuestionsView questions={audit.questions} excluded={session.excludedQuestions} onToggle={toggleQuestion}
                onNotify={show} title={session.title} />
            )}
          </section>
        </main>
      )}
      <Toast message={toast} />
    </div>
  );
}
