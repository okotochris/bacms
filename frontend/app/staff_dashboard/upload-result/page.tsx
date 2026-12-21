"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  FileText,
  CheckCircle,
  Clock,
  Trash2,
  EyeOff,
  ChevronDown,
  ChevronRight,
  X,
} from "lucide-react";
import Header from "../component/header";
import Navigation from "../component/navigation";

/* ----------------------------- Types & constants ----------------------------- */

type SubjectScore = {
  subjectName: string;
  firstTest: number;
  secondText: number;
  ca: number;
  exam: number;
};

type StudentResult = {
  _id: string;
  studentName: string;
  studentId: string;
  className: string;
  subject: SubjectScore[];
  session: string;
  term: string;
  position?: number;
  status: "Draft" | "Published";
};

type Notice = { type: "success" | "error"; text: string } | null;

type Confirm = {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => Promise<string>; // returns the success message
} | null;

const API = process.env.NEXT_PUBLIC_URL ?? "";

// Change these to match where you mounted your result router.
const ROUTES = {
  unpublish: "/api/result/unpublish-result",
  deleteResult: (id: string) => `/api/result/result/${id}`,
  deleteSubject: (id: string, subject: string) =>
    `/api/result/result/${id}/subject/${encodeURIComponent(subject)}`,
};

const sessions = ["2025/2026", "2026/2027"];
const terms = ["First Term", "Second Term", "Third Term"];
const classes = [
  "SS 3",
  "SS 2",
  "SS 1",
  "JSS 3",
  "JSS 2",
  "JSS 1",
  "BASIC 6",
  "BASIC 5",
  "BASIC 4",
  "BASIC 3",
  "BASIC 2",
  "BASIC 1",
  "NURSERY 3",
  "NURSERY 2",
  "NURSERY 1",
  "PRE-NURSERY",
];

/* --------------------------------- Helpers ---------------------------------- */

function entryTotal(e: SubjectScore) {
  return e.firstTest + e.secondText + e.ca + e.exam;
}

function averageOf(subjects: SubjectScore[]) {
  if (subjects.length === 0) return null;
  const sum = subjects.reduce((s, e) => s + entryTotal(e), 0);
  return sum / subjects.length;
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

async function sendJson(url: string, method: string, body?: unknown) {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const data = await res.json();
      if (data?.message) message = data.message;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }

  try {
    return (await res.json()) as { message?: string };
  } catch {
    return {};
  }
}

/* ------------------------------ Data loading -------------------------------- */

// Same hook as on your results page. Move it to a shared file
// (e.g. hooks/useClassData.ts) and import it in both pages.
function useClassResults(className: string, session: string, term: string) {
  const [results, setResults] = useState<StudentResult[]>([]);
  const [loading, setLoading] = useState(Boolean(className));
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(
    async (silent: boolean) => {
      const id = ++latest.current;

      if (!silent) {
        setLoading(true);
        setResults([]);
      }
      setError("");

      try {
        const query =
          `session=${encodeURIComponent(session)}` +
          `&term=${encodeURIComponent(term)}`;
        const res = await fetch(
          `${API}/api/studentClass/student/${encodeURIComponent(className)}?${query}`
        );
        if (!res.ok) throw new Error("Failed to load");
        const json = await res.json();
        console.log(json)
        if (id !== latest.current) return;

        setResults(
          (json.results ?? []).map((r: StudentResult) => ({
            ...r,
            subject: r.subject ?? [],
          }))
        );
      } catch (err) {
        if (id !== latest.current) return;
        console.error(err);
        setResults([]);
        setError("Could not load this class. Please try again.");
      } finally {
        if (id === latest.current) setLoading(false);
      }
    },
    [className, session, term]
  );

  useEffect(() => {
    load(false);
    return () => {
      latest.current++;
    };
  }, [load]);

  const refetch = useCallback(() => load(true), [load]);

  return { results, loading, error, refetch };
}

/* ---------------------------------- Page ------------------------------------ */

export default function ManageResultsPage() {
  const router = useRouter();

  const [active, setActive] = useState("Results");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [userId, setUserId] = useState("");
  const [authorised, setAuthorised] = useState(false);

  const [sessionFilter, setSessionFilter] = useState("2025/2026");
  const [termFilter, setTermFilter] = useState("First Term");
  const [classFilter, setClassFilter] = useState("JSS 1");
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");

  const [expanded, setExpanded] = useState("");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const { results, loading, error, refetch } = useClassResults(
    classFilter,
    sessionFilter,
    termFilter
  );

  /* Admin only */
  useEffect(() => {
    const saved = sessionStorage.getItem("user");
    if (!saved) {
      router.push("/login");
      return;
    }

    try {
      const user = JSON.parse(saved);
      if (user.role !== "admin") {
        router.push("/staff_dashboard");
        return;
      }
      setUserId(user._id ?? user.id ?? "");
      setAuthorised(true);
    } catch {
      router.push("/login");
    }
  }, [router]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  /* ------------------------------ Derived data -------------------------------- */

  const docs = useMemo(
    () =>
      results.filter(
        (r) =>
          r.className === classFilter &&
          r.session === sessionFilter &&
          r.term === termFilter
      ),
    [results, classFilter, sessionFilter, termFilter]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return docs.filter(
      (r) =>
        (statusFilter === "All" || r.status === statusFilter) &&
        (r.studentName.toLowerCase().includes(q) ||
          r.studentId.toLowerCase().includes(q))
    );
  }, [docs, search, statusFilter]);

  const publishedCount = docs.filter((r) => r.status === "Published").length;
  const draftCount = docs.length - publishedCount;

  /* -------------------------------- Actions ----------------------------------- */

  function unpublishStudent(doc: StudentResult) {
    setConfirm({
      title: "Unpublish this result?",
      message: `${doc.studentName}'s result will be hidden from students and parents and can be edited again. Publish it again when you are done.`,
      confirmLabel: "Unpublish",
      action: async () => {
        const data = await sendJson(ROUTES.unpublish, "PATCH", {
          userId,
          className: classFilter,
          session: sessionFilter,
          term: termFilter,
          studentId: doc.studentId,
        });
        return data.message ?? "Result unpublished.";
      },
    });
  }

  function unpublishClass() {
    setConfirm({
      title: `Unpublish all ${classFilter} results?`,
      message: `${publishedCount} published result(s) for ${termFilter}, ${sessionFilter} will be hidden from students and parents and can be edited again.`,
      confirmLabel: `Unpublish ${publishedCount}`,
      action: async () => {
        const data = await sendJson(ROUTES.unpublish, "PATCH", {
          userId,
          className: classFilter,
          session: sessionFilter,
          term: termFilter,
        });
        return data.message ?? "Results unpublished.";
      },
    });
  }

  function deleteResult(doc: StudentResult) {
    setConfirm({
      title: "Delete this result?",
      message: `All ${doc.subject.length} subject score(s) for ${doc.studentName} in ${termFilter} will be permanently deleted. This cannot be undone.`,
      confirmLabel: "Delete result",
      action: async () => {
        const data = await sendJson(ROUTES.deleteResult(doc._id), "DELETE");
        return data.message ?? "Result deleted.";
      },
    });
  }

  function deleteSubject(doc: StudentResult, subjectName: string) {
    setConfirm({
      title: `Delete ${subjectName}?`,
      message: `${subjectName} scores for ${doc.studentName} will be permanently deleted. This cannot be undone.`,
      confirmLabel: "Delete subject",
      action: async () => {
        const data = await sendJson(
          ROUTES.deleteSubject(doc._id, subjectName),
          "DELETE"
        );
        return data.message ?? "Subject deleted.";
      },
    });
  }

  async function runConfirmed() {
    if (!confirm) return;
    setBusy(true);

    try {
      const text = await confirm.action();
      await refetch();
      setNotice({ type: "success", text });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Something went wrong.",
      });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  function changeClass(value: string) {
    setExpanded("");
    setClassFilter(value);
  }

  /* --------------------------------- Render ----------------------------------- */

  if (!authorised) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation
        active={active}
        setActive={setActive}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
      />

      <div className="lg:ml-64">
        <Header active={active} setSidebarOpen={setSidebarOpen} />

        <main className="p-4 md:p-8 space-y-6">
          {notice && (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                notice.type === "success"
                  ? "bg-green-50 border-green-100 text-green-700"
                  : "bg-red-50 border-red-100 text-red-700"
              }`}
            >
              <span>{notice.text}</span>
              <button
                onClick={() => setNotice(null)}
                aria-label="Dismiss"
                className="shrink-0"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Heading */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-800">
                Manage Published Results
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Unpublish results to make corrections, or delete results that
                were entered by mistake.
              </p>
            </div>

            <button
              onClick={unpublishClass}
              disabled={publishedCount === 0}
              className="flex items-center gap-2 px-4 py-3 border border-orange-200 rounded-xl text-orange-700 bg-orange-50 hover:bg-orange-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              <EyeOff size={18} />
              Unpublish whole class
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <StatCard
              title="Results in Class"
              value={docs.length}
              icon={<FileText size={22} />}
              color="bg-indigo-100 text-indigo-600"
            />
            <StatCard
              title="Published"
              value={publishedCount}
              icon={<CheckCircle size={22} />}
              color="bg-green-100 text-green-600"
            />
            <StatCard
              title="Drafts"
              value={draftCount}
              icon={<Clock size={22} />}
              color="bg-orange-100 text-orange-600"
            />
          </div>

          {/* Filters */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <h3 className="font-semibold text-gray-800">Select Results</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FilterSelect
                label="Academic Session"
                value={sessionFilter}
                onChange={setSessionFilter}
                options={sessions}
              />
              <FilterSelect
                label="Term"
                value={termFilter}
                onChange={setTermFilter}
                options={terms}
              />
              <FilterSelect
                label="Class"
                value={classFilter}
                onChange={changeClass}
                options={classes}
              />
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-gray-800">Student Results</h3>
                <p className="text-sm text-gray-500 mt-1">
                  {classFilter} · {termFilter} · {sessionFilter}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-64">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search student..."
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="border border-gray-200 rounded-xl px-3 py-3 text-sm outline-none bg-white"
                >
                  <option value="All">All Status</option>
                  <option value="Published">Published</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                  <tr>
                    <th className="px-6 py-4">Student</th>
                    <th className="px-4 py-4">Subjects</th>
                    <th className="px-4 py-4">Average</th>
                    <th className="px-4 py-4">Position</th>
                    <th className="px-4 py-4">Status</th>
                    <th className="px-4 py-4 text-right">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {loading && (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-gray-500">
                        Loading {classFilter}...
                      </td>
                    </tr>
                  )}

                  {!loading && error && (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-red-600">
                        {error}{" "}
                        <button onClick={() => refetch()} className="underline">
                          Retry
                        </button>
                      </td>
                    </tr>
                  )}

                  {!loading &&
                    !error &&
                    filtered.map((doc) => {
                      const avg = averageOf(doc.subject);
                      const isPublished = doc.status === "Published";
                      const isOpen = expanded === doc._id;

                      return (
                        <ResultRow
                          key={doc._id}
                          doc={doc}
                          average={avg}
                          isPublished={isPublished}
                          isOpen={isOpen}
                          onToggle={() => setExpanded(isOpen ? "" : doc._id)}
                          onUnpublish={() => unpublishStudent(doc)}
                          onDelete={() => deleteResult(doc)}
                          onDeleteSubject={(name) => deleteSubject(doc, name)}
                        />
                      );
                    })}

                  {!loading && !error && filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-gray-500">
                        {docs.length === 0
                          ? "No results have been entered for this class, term and session."
                          : "No results match your search."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-5 border-t border-gray-100 text-sm text-gray-500">
              Showing {filtered.length} result(s)
            </div>
          </div>
        </main>
      </div>

      {confirm && (
        <ConfirmModal
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={runConfirmed}
        />
      )}
    </div>
  );
}

/* ------------------------------ Table row ----------------------------------- */

function ResultRow({
  doc,
  average,
  isPublished,
  isOpen,
  onToggle,
  onUnpublish,
  onDelete,
  onDeleteSubject,
}: {
  doc: StudentResult;
  average: number | null;
  isPublished: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onUnpublish: () => void;
  onDelete: () => void;
  onDeleteSubject: (subjectName: string) => void;
}) {
  return (
    <>
      <tr className="hover:bg-gray-50 transition">
        <td className="px-6 py-4">
          <button
            onClick={onToggle}
            className="flex items-center gap-2 text-left"
            aria-expanded={isOpen}
          >
            {isOpen ? (
              <ChevronDown size={16} className="text-gray-400" />
            ) : (
              <ChevronRight size={16} className="text-gray-400" />
            )}
            <span>
              <span className="block font-semibold text-sm text-gray-800">
                {doc.studentName}
              </span>
              <span className="block text-xs text-gray-500 mt-1">
                {doc.studentId}
              </span>
            </span>
          </button>
        </td>

        <td className="px-4 py-4 text-sm text-gray-700">{doc.subject.length}</td>

        <td className="px-4 py-4 text-sm font-semibold text-gray-800">
          {average === null ? "-" : `${average.toFixed(1)}%`}
        </td>

        <td className="px-4 py-4 text-sm text-gray-700">
          {isPublished && doc.position ? ordinal(doc.position) : "-"}
        </td>

        <td className="px-4 py-4">
          <StatusBadge published={isPublished} />
        </td>

        <td className="px-4 py-4">
          <div className="flex justify-end">
            {isPublished ? (
              <button
                onClick={onUnpublish}
                className="flex items-center gap-2 px-3 py-2 border border-orange-200 rounded-lg text-orange-700 bg-orange-50 hover:bg-orange-100 text-xs font-medium"
              >
                <EyeOff size={14} />
                Unpublish
              </button>
            ) : (
              <button
                onClick={onDelete}
                className="flex items-center gap-2 px-3 py-2 border border-red-200 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 text-xs font-medium"
              >
                <Trash2 size={14} />
                Delete
              </button>
            )}
          </div>
        </td>
      </tr>

      {isOpen && (
        <tr className="bg-gray-50/60">
          <td colSpan={6} className="px-6 py-4">
            {doc.subject.length === 0 ? (
              <p className="text-sm text-gray-500">No subjects recorded yet.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {doc.subject.map((s) => (
                    <span
                      key={s.subjectName}
                      className="inline-flex items-center gap-2 pl-3 pr-2 py-1 rounded-full text-xs font-medium border bg-white text-gray-700 border-gray-200"
                    >
                      {s.subjectName} · {entryTotal(s)}
                      {!isPublished && (
                        <button
                          onClick={() => onDeleteSubject(s.subjectName)}
                          aria-label={`Delete ${s.subjectName}`}
                          className="p-1 rounded-full text-red-500 hover:bg-red-50"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                {isPublished && (
                  <p className="text-xs text-gray-500">
                    Published results are locked. Unpublish to edit or delete
                    individual subjects.
                  </p>
                )}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/* ------------------------------ Small components ----------------------------- */

function ConfirmModal({
  title,
  message,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onCancel, busy]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-2xl shadow-xl p-6 space-y-4"
      >
        <div>
          <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
          <p className="text-sm text-gray-500 mt-2">{message}</p>
        </div>

        <div className="flex justify-end gap-3">
          <button
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-3 border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="px-4 py-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-xl text-sm"
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ published }: { published: boolean }) {
  return (
    <span
      className={`px-3 py-1 rounded-full text-xs font-medium ${
        published
          ? "bg-green-100 text-green-700"
          : "bg-orange-100 text-orange-700"
      }`}
    >
      {published ? "Published" : "Draft"}
    </span>
  );
}

function StatCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <h3 className="text-2xl font-bold text-gray-800 mt-2">{value}</h3>
        </div>
        <div className={`p-3 rounded-xl ${color}`}>{icon}</div>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full p-3 border border-gray-200 rounded-xl bg-white text-sm outline-none focus:border-indigo-500"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}