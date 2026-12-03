"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen, GraduationCap, TrendingUp, Award, Target, FileText, BarChart3, ChevronDown, Trophy, AlertCircle, Eye,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
} from "recharts";
import Navigation from "../component/navigation";
import Header from "../component/header";

const PASS_MARK = 40;

type Student = {
  fullname?: string;
  studentName?: string;
  studentId?: string;
  className?: string;
  image?: { profileImage?: string };
};

/* Shape returned by the API (matches the Result schema) */
type RawSubject = {
  subjectName: string;
  firstTest?: number;
  secondText?: number; // spelling kept from the schema
  ca?: number;
  exam?: number;
  total?: number;
  grade?: string;
  remark?: string;
};

type RawResult = {
  _id?: string;
  studentId: string;
  studentName?: string;
  className?: string;
  session: string;
  term: string;
  passport?: string;
  subject?: RawSubject[];
  No_subj?: string;
  score_obtain?: string;
  score_obtainable?: string;
  average?: string;
  position?: number;
  present?: number;
  absent?: number;
  Treport?: string;
  status?: "Draft" | "Published";
  publishedAt?: string;
};

/* Shape the page works with */
type Subject = {
  name: string;
  firstTest: number;
  secondTest: number;
  ca: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
};

type ResultView = {
  key: string;

  label: string;
  shortLabel: string;
  term: string;
  session: string;
  className: string;
  subjects: Subject[];
  totalScore: number;
  obtainable: number;
  average: number;
  position?: number;
  present: number;
  absent: number;
  report: string;
};

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const termRank = (term: string) => {
  if (/first|1st/i.test(term)) return 1;
  if (/second|2nd/i.test(term)) return 2;
  if (/third|3rd/i.test(term)) return 3;
  return 9;
};

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

// Turns one database document into what the page displays
function toView(r: RawResult): ResultView {
  const subjects: Subject[] = (r.subject || []).map((s) => ({
    name: s.subjectName,
    firstTest: num(s.firstTest),
    secondTest: num(s.secondText),
    ca: num(s.ca),
    exam: num(s.exam),
    total: num(s.total),
    grade: s.grade || "",
    remark: s.remark || "",
  }));

  const computedTotal = subjects.reduce((sum, s) => sum + s.total, 0);
  const computedAverage = subjects.length ? computedTotal / subjects.length : 0;

  // Use the figures saved when the school published, fall back to computed ones
  const storedTotal = num(r.score_obtain);
  const storedObtainable = num(r.score_obtainable);
  const storedAverage = num(r.average);

  const term = r.term || "";
  return {
    key: r._id || `${r.term}-${r.session}-${r.className}`,
    label: `${term} - ${r.session}`,
    shortLabel: `${term.replace(/\s*term/i, "")} ${r.session}`.trim(),
    term,
    session: r.session,
    className: r.className || "",
    subjects,
    totalScore: storedTotal > 0 ? storedTotal : computedTotal,
    obtainable: storedObtainable > 0 ? storedObtainable : subjects.length * 100,
    average: storedAverage > 0 ? storedAverage : computedAverage,
    position: r.position || undefined,
    present: num(r.present),
    absent: num(r.absent),
    report: r.Treport || "",
  };
}

type InfoCardProps = {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  color: string;
};

function InfoCard({ title, value, description, icon: Icon, color }: InfoCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-sm text-slate-500">{title}</p>
          <h3 className="text-2xl font-bold text-slate-900 mt-2">{value}</h3>
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
          <Icon size={23} />
        </div>
      </div>
      <p className="text-xs text-slate-500">{description}</p>
    </div>
  );
}

export default function Results() {
  const [student, setStudent] = useState<Student | null>(null);
  const [results, setResults] = useState<ResultView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState("");
  const router = useRouter();

  // Opens the school result template for this term
  const handleView = (result: ResultView) => {
 
    sessionStorage.setItem('searchDetails', JSON.stringify({
      studentClass: result.className ,
      term: result.term,
      session: result.session,
       resultId: result.key
    }))

    router.push(`/staff_dashboard/print-result/view-results`);
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadData = async () => {
      try {
        const stored = localStorage.getItem("student");
        if (!stored) return;

        const parsed: Student = JSON.parse(stored);
        setStudent(parsed);

        if (!parsed.studentId) throw new Error("Student ID not found. Please log in again.");

        const res = await fetch(
          `${process.env.NEXT_PUBLIC_URL}/api/student-result-data/${encodeURIComponent(parsed.studentId)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);

        const { data } = await res.json();
        const list: RawResult[] = Array.isArray(data) ? data : [];

        const views = list
          .filter((r) => r.status !== "Draft") // never show unpublished results
          .map(toView)
          .sort(
            (a, b) =>
              a.session.localeCompare(b.session) || termRank(a.term) - termRank(b.term)
          );

        setResults(views);
        // Open on the latest published term
        if (views.length) setSelectedKey(views[views.length - 1].key);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          console.error("Unable to load student results", err);
          setError("We could not load your results. Check your connection and try again.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadData();
    return () => controller.abort();
  }, []);

  const fullname = student?.fullname || student?.studentName || "Student";
  const firstName = fullname.trim().split(/\s+/)[0] || "Student";

  const current = useMemo(
    () => results.find((r) => r.key === selectedKey),
    [results, selectedKey]
  );

  const subjects = current?.subjects || [];
  const totalSubjects = subjects.length;
  const totals = subjects.map((s) => s.total);

  const highest = totalSubjects ? subjects.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  const lowest = totalSubjects ? subjects.reduce((a, b) => (b.total < a.total ? b : a)) : null;
  const passedSubjects = totals.filter((t) => t >= PASS_MARK).length;
  const average = current?.average || 0;

  const performanceData = subjects.map((s) => ({ subject: s.name, score: s.total }));

  const trendData = useMemo(
    () =>
      results.map((r) => ({
        key: r.key,
        label: r.shortLabel,
        average: Number(r.average.toFixed(1)),
      })),
    [results]
  );

  const attendanceDays = current ? current.present + current.absent : 0;

  if (loading) {
    return (
      <div className="light min-h-screen flex items-center justify-center bg-slate-50 [color-scheme:light]">
        <div className="text-center">
          <div className="w-9 h-9 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-500">Loading your results...</p>
        </div>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="light min-h-screen flex items-center justify-center bg-slate-50 [color-scheme:light]">
        <div className="text-center">
          <GraduationCap size={40} className="mx-auto text-indigo-500 mb-3" />
          <h2 className="font-bold text-slate-800">Student information not found</h2>
          <p className="text-sm text-slate-500 mt-2">Log in again to continue.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="light min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-50 dark:text-slate-800 [color-scheme:light]">
      {menuOpen && (
        <div onClick={() => setMenuOpen(false)} className="fixed inset-0 bg-black/40 z-40 lg:hidden" />
      )}

      <Navigation menuOpen={menuOpen} setMenuOpen={setMenuOpen} firstName={firstName} fullname={fullname} />

      <main className="lg:ml-64 min-h-screen">
        <Header
          firstName={firstName}
          profileImage={student.image?.profileImage || ""}
          setMenuOpen={setMenuOpen}
        />

        <div className="max-w-7xl mx-auto p-5 sm:p-8 space-y-7">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">My results</h1>
              <p className="text-sm text-slate-500 mt-1">Track your academic performance and progress.</p>
            </div>

            {results.length > 0 && (
              <div className="relative">
                <label htmlFor="term-select" className="sr-only">
                  Choose term
                </label>
                <select
                  id="term-select"
                  value={selectedKey}
                  onChange={(e) => setSelectedKey(e.target.value)}
                  className="appearance-none w-full sm:w-auto min-w-[200px] bg-white border border-slate-200 rounded-xl px-4 py-3 pr-10 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100"
                >
                  {results.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={17}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
              </div>
            )}
          </div>

          {error ? (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl p-5 text-sm">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              {error}
            </div>
          ) : !current ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 sm:p-16 text-center">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 flex items-center justify-center mb-5">
                <BookOpen size={30} className="text-indigo-600" />
              </div>
              <h2 className="text-lg font-bold text-slate-800">No results published yet</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-2 leading-relaxed">
                Your results will appear here once your school publishes them.
              </p>
            </div>
          ) : (
            <>
              {/* All results */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-100">
                  <h2 className="font-bold text-slate-900">Published results</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {results.length} result{results.length > 1 ? "s" : ""} available
                  </p>
                </div>

                <ul className="divide-y divide-slate-100">
                  {[...results].reverse().map((r) => {
                    return (
                      <li
                        key={r.key}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 sm:px-6 py-4"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{r.term}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {[r.session, r.className].filter(Boolean).join(", ")}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-6">
                          <div className="text-left sm:text-right">
                            <p className="text-sm font-bold text-slate-800">{r.average.toFixed(1)}%</p>
                            <p className="text-xs text-slate-500">
                              {r.position ? `${ordinal(r.position)} position` : "Average"}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleView(r)}
                            aria-label={`View ${r.term} ${r.session} result`}
                            className="inline-flex items-center gap-2 text-sm font-semibold rounded-xl px-4 py-2.5 transition bg-indigo-600 hover:bg-indigo-700 text-white"
                          >
                            <Eye size={16} />
                            View
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Overview */}
              <section className="relative overflow-hidden bg-gradient-to-r from-indigo-700 to-blue-600 rounded-2xl p-6 sm:p-8 text-white">
                <div className="relative z-10">
                  <div className="flex items-center gap-2 text-indigo-100 text-sm mb-3">
                    <GraduationCap size={18} />
                    {current.className || student.className || "Academic performance"}
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-bold">{current.term}</h2>
                  <p className="text-indigo-100 text-sm mt-1">Session {current.session}</p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 mt-8">
                    <div>
                      <p className="text-xs text-indigo-200">Average score</p>
                      <h3 className="text-2xl font-bold mt-1">{average.toFixed(1)}%</h3>
                    </div>
                    <div>
                      <p className="text-xs text-indigo-200">Position in class</p>
                      <h3 className="text-2xl font-bold mt-1">
                        {current.position ? ordinal(current.position) : "N/A"}
                      </h3>
                    </div>
                    <div>
                      <p className="text-xs text-indigo-200">Subjects</p>
                      <h3 className="text-2xl font-bold mt-1">{totalSubjects}</h3>
                    </div>
                    <div>
                      <p className="text-xs text-indigo-200">Days present</p>
                      <h3 className="text-2xl font-bold mt-1">
                        {attendanceDays > 0 ? `${current.present}/${attendanceDays}` : "N/A"}
                      </h3>
                    </div>
                  </div>
                </div>

                <GraduationCap size={190} className="absolute -right-8 -bottom-12 text-white/10" />
              </section>

              {/* Stats */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <InfoCard
                  title="Average score"
                  value={`${average.toFixed(1)}%`}
                  description="Your average across all subjects"
                  icon={TrendingUp}
                  color="bg-blue-50 text-blue-600"
                />
                <InfoCard
                  title="Highest score"
                  value={highest ? `${highest.total}%` : "—"}
                  description={highest ? `Best subject: ${highest.name}` : "No subjects yet"}
                  icon={Trophy}
                  color="bg-emerald-50 text-emerald-600"
                />
                <InfoCard
                  title="Lowest score"
                  value={lowest ? `${lowest.total}%` : "—"}
                  description={lowest ? `Needs attention: ${lowest.name}` : "No subjects yet"}
                  icon={Target}
                  color="bg-amber-50 text-amber-600"
                />
                <InfoCard
                  title="Subjects passed"
                  value={`${passedSubjects}/${totalSubjects}`}
                  description={`Based on a ${PASS_MARK}% pass mark`}
                  icon={Award}
                  color="bg-purple-50 text-purple-600"
                />
              </section>

              {/* Subject chart */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-7">
                  <div>
                    <h2 className="font-bold text-slate-900">Subject performance</h2>
                    <p className="text-xs text-slate-500 mt-1">Your total score in each subject</p>
                  </div>
                  <span className="self-start text-xs font-medium text-indigo-600 bg-indigo-50 px-3 py-2 rounded-lg">
                    {current.label}
                  </span>
                </div>

                <div className="w-full h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={performanceData} margin={{ top: 10, right: 10, left: -20, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                      <XAxis
                        dataKey="subject"
                        tick={{ fill: "#64748B", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                        height={65}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: "#94A3B8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value) => [`${value}%`, "Score"]}
                        contentStyle={{ borderRadius: "12px", border: "1px solid #E2E8F0", fontSize: "12px" }}
                      />
                      <Bar dataKey="score" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Trend */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7">
                <div className="mb-7">
                  <h2 className="font-bold text-slate-900">Academic progress</h2>
                  <p className="text-xs text-slate-500 mt-1">Your average across published terms</p>
                </div>

                {trendData.length > 1 ? (
                  <div className="w-full h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendData} margin={{ top: 10, right: 15, left: -20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: "#64748B", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: "#94A3B8", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(value) => [`${value}%`, "Average"]}
                          contentStyle={{ borderRadius: "12px", border: "1px solid #E2E8F0", fontSize: "12px" }}
                        />
                        <Line
                          type="monotone"
                          dataKey="average"
                          stroke="#4F46E5"
                          strokeWidth={3}
                          dot={{ r: 5, fill: "#4F46E5", strokeWidth: 2, stroke: "#fff" }}
                          activeDot={{ r: 7 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-48 flex flex-col items-center justify-center text-center">
                    <BarChart3 size={32} className="text-slate-300 mb-3" />
                    <p className="text-sm font-medium text-slate-600">Not enough history yet</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Your progress graph appears once two or more terms are published.
                    </p>
                  </div>
                )}
              </section>

              {/* Subject table */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-7 border-b border-slate-100 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <FileText size={21} />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900">Subject results</h2>
                    <p className="text-xs text-slate-500 mt-1">Tests, CA, exam and total for each subject</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[760px]">
                    <thead className="bg-slate-50">
                      <tr className="text-xs text-slate-500">
                        <th className="px-5 py-4 font-semibold">Subject</th>
                        <th className="px-3 py-4 font-semibold text-center">1st test</th>
                        <th className="px-3 py-4 font-semibold text-center">2nd test</th>
                        <th className="px-3 py-4 font-semibold text-center">CA</th>
                        <th className="px-3 py-4 font-semibold text-center">Exam</th>
                        <th className="px-3 py-4 font-semibold text-center">Total</th>
                        <th className="px-3 py-4 font-semibold">Grade</th>
                        <th className="px-5 py-4 font-semibold">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjects.map((s, i) => (
                        <tr
                          key={`${s.name}-${i}`}
                          className="border-t border-slate-100 hover:bg-slate-50/70 transition"
                        >
                          <td className="px-5 py-4 text-sm font-semibold text-slate-800">{s.name}</td>
                          <td className="px-3 py-4 text-sm text-slate-600 text-center">{s.firstTest}</td>
                          <td className="px-3 py-4 text-sm text-slate-600 text-center">{s.secondTest}</td>
                          <td className="px-3 py-4 text-sm text-slate-600 text-center">{s.ca}</td>
                          <td className="px-3 py-4 text-sm text-slate-600 text-center">{s.exam}</td>
                          <td
                            className={`px-3 py-4 text-sm font-bold text-center ${
                              s.total >= PASS_MARK ? "text-slate-800" : "text-red-600"
                            }`}
                          >
                            {s.total}
                          </td>
                          <td className="px-3 py-4">
                            <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-600">
                              {s.grade || "N/A"}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-slate-500">{s.remark || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Summary */}
                <div className="border-t border-slate-100 p-5 sm:p-6 bg-slate-50">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
                    <div>
                      <p className="text-xs text-slate-500">Total score</p>
                      <p className="text-lg font-bold text-slate-800 mt-1">
                        {current.totalScore}
                        <span className="text-sm font-medium text-slate-500"> / {current.obtainable}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Average</p>
                      <p className="text-lg font-bold text-indigo-600 mt-1">{average.toFixed(1)}%</p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-xs text-slate-500">Teacher&apos;s report</p>
                      <p className="text-sm font-semibold text-slate-800 mt-2">
                        {current.report || "Not provided"}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          <footer className="text-center text-xs text-slate-400 pt-3 pb-5">
            Your academic progress matters.
            <p className="mt-1">Powered by MySchoolResult</p>
          </footer>
        </div>
      </main>
    </div>
  );
}