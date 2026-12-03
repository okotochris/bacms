"use client";

import React, { useEffect, useRef, useState } from "react";

/* -------------------------------------------------------------------------- */
/*  Config                                                                    */
/* -------------------------------------------------------------------------- */
const LOGO_SRC = "/bacms_logo.png"; // file in /public
const SIGNATURE_SRC = "/headTeacherSign.jpg"; // file in /public
const A4_WIDTH = 794; // 210mm @ 96dpi
const A4_HEIGHT = 1123; // 297mm @ 96dpi

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */
type SubjectScore = {
  subjectName: string;
  firstTest: number;
  secondText: number;
  ca: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
};

type ResultDoc = {
  _id: string;
  subject: SubjectScore[];
  passport: string;
  average: string;
  studentName: string;
  studentId: string;
  className: string;
  session: string;
  term: string;
  No_subj: string;
  score_obtain: string;
  score_obtainable: string;
  position: string;
  present: number;
  absent: number;
  Treport: string;
  status: string;
  publishedAt: string;
};

/* -------------------------------------------------------------------------- */
/*  Print + sheet styles                                                      */
/* -------------------------------------------------------------------------- */
function A4PrintStyles() {
  return (
    <style>{`
      .a4-sheet {
        position: relative;
        background: #fff;
        overflow: hidden;
        box-shadow: 0 4px 24px rgba(15, 23, 42, 0.15);
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      @page { size: A4 portrait; margin: 0; }
      @media print {
        html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
        .a4-scaler { width: 210mm !important; }
        .a4-frame {
          width: 210mm !important;
          height: 297mm !important;
          margin: 0 !important;
          break-after: page;
          page-break-after: always;
        }
        .a4-scaler:last-child .a4-frame { break-after: auto; page-break-after: auto; }
        .a4-sheet {
          width: 210mm !important;
          height: 297mm !important;
          transform: none !important;
          box-shadow: none !important;
        }
      }
    `}</style>
  );
}

/* -------------------------------------------------------------------------- */
/*  ScaledA4 – fixed A4 sheet, scaled to fit the screen                       */
/* -------------------------------------------------------------------------- */
function ScaledA4({ children }: { children: React.ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const update = () => {
      if (el.clientWidth > 0) setScale(Math.min(1, el.clientWidth / A4_WIDTH));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="a4-scaler w-full">
      <div className="a4-frame mx-auto" style={{ width: A4_WIDTH * scale, height: A4_HEIGHT * scale }}>
        <div
          className="a4-sheet"
          style={{
            width: A4_WIDTH,
            height: A4_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Watermark                                                                 */
/* -------------------------------------------------------------------------- */
function SheetWatermark({ opacity = 0.08, size = 460 }: { opacity?: number; size?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={LOGO_SRC}
        alt=""
        draggable={false}
        style={{
          width: size,
          height: size,
          objectFit: "contain",
          opacity,
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Report sheet (one student = one A4 page)                                  */
/*  No sm:/md:/lg: classes in here – it must look the same on every screen.   */
/* -------------------------------------------------------------------------- */
const Info = ({ label, value }: { label: string; value: string | number }) => (
  <div className="flex gap-2 border-b border-gray-200 pb-1">
    <span className="min-w-[130px] font-bold">{label}:</span>
    <span>{value ?? "-"}</span>
  </div>
);

type Row = { no: number; label: string; rating: string };

const RatingTable = ({ title, rows }: { title: string; rows: Row[] }) => (
  <table className="w-full border-collapse text-[10px]">
    <thead>
      <tr>
        <th className="w-5 border border-gray-500 p-1"></th>
        <th className="border border-gray-500 p-1 text-left">{title}</th>
        <th className="border border-gray-500 p-1">Rating</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.no}>
          <td className="border border-gray-500 p-1 text-center">{row.no}</td>
          <td className="border border-gray-500 p-1">{row.label}</td>
          <td className="border border-gray-500 p-1 text-center">{row.rating}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

// TODO: replace with real data from your result document
const WORK_HABITS: Row[] = [{ no: 1, label: "Works independently", rating: "EXCELLENT" }];
const BEHAVIOUR: Row[] = [{ no: 1, label: "Remains focused on the activity at hand", rating: "EXCELLENT" }];
const COMMUNICATION: Row[] = [
  { no: 1, label: "Chooses words with care", rating: "EXCELLENT" },
  { no: 2, label: "Eye contact", rating: "EXCELLENT" },
];

function ReportSheet({ result }: { result: ResultDoc }) {
  const subjects = result.subject || [];
  const total = subjects.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const average = Number(result.average) || (subjects.length ? total / subjects.length : 0);

  return (
    <div className="relative h-full w-full bg-white text-gray-800">
      <SheetWatermark />

      <div className="relative z-10 flex h-full flex-col p-[10mm]">
        {/* School header */}
        <div className="mb-4 flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_SRC} alt="School logo" className="h-24 w-20 object-contain" />

          <div className="flex-1 text-center">
            <h1 className="text-[18px] font-extrabold uppercase leading-tight">
              Bishop Ajayi Crowther Montessori Schools
            </h1>
            <p className="mt-1 text-[12px] font-bold">No 6 Ogie Street off Dumez road, Benin City</p>
            <h2 className="mt-2 text-[14px] font-bold uppercase">
              {(result.className || "").toLowerCase()} {(result.term || "").toLowerCase()} Report Card
            </h2>
          </div>

          {result.passport ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={result.passport} alt="Student passport" className="h-24 w-20 object-cover" />
          ) : (
            <div className="h-24 w-20 border border-gray-300" />
          )}
        </div>

        {/* Student information */}
        <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-2 text-[12px]">
          <Info label="Student Name" value={result.studentName} />
          <Info label="Student ID" value={result.studentId} />
          <Info label="Class" value={result.className} />
          <Info label="Session" value={result.session} />
          <Info label="Term" value={result.term} />
          <Info label="Number of Subjects" value={subjects.length || result.No_subj} />
          <Info label="Marks Obtained" value={result.score_obtain || total} />
          <Info label="Average Mark" value={`${average.toFixed(2)}%`} />
          <Info label="Total Marks" value={result.score_obtainable} />
          <Info label="Position" value={result.position || "-"} />
        </div>

        {/* Academic report */}
        <div className="bg-purple-800 py-1.5 text-center text-[12px] font-bold uppercase text-white">
          Academic Report
        </div>

        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-gray-100/80">
              {["Subject", "1st Test", "2nd Test", "CA", "Exam", "Total", "Grade", "Remark"].map((h) => (
                <th key={h} className="border border-gray-500 p-1.5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {subjects.map((item, i) => (
              <tr key={i} className="text-center">
                <td className="border border-gray-500 p-1.5 text-left font-semibold uppercase">{item.subjectName}</td>
                <td className="border border-gray-500 p-1.5">{item.firstTest}</td>
                <td className="border border-gray-500 p-1.5">{item.secondText}</td>
                <td className="border border-gray-500 p-1.5">{item.ca}</td>
                <td className="border border-gray-500 p-1.5">{item.exam}</td>
                <td className="border border-gray-500 p-1.5 font-bold">{item.total}</td>
                <td className="border border-gray-500 p-1.5 font-bold">{item.grade}</td>
                <td className="border border-gray-500 p-1.5">{item.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Cognitive key + ratings */}
        <div className="mt-3 grid grid-cols-[150px_1fr_1fr_1fr] items-start gap-2">
          <div className="border-2 border-gray-600 text-[11px]">
            <div className="bg-purple-800 p-1 font-bold text-white">COGNITIVE SCALE KEY:</div>
            <div className="p-1.5 leading-4">
              <p>5 = Excellent</p>
              <p>4 = Good</p>
              <p>3 = Fair</p>
              <p>2 = Poor</p>
              <p>1 = Very Poor</p>
            </div>
          </div>
          <RatingTable title="Work Habits" rows={WORK_HABITS} />
          <RatingTable title="Behaviour" rows={BEHAVIOUR} />
          <RatingTable title="Communication" rows={COMMUNICATION} />
        </div>

        {/* Teacher's remark */}
        <div className="relative mt-4 min-h-[44px] pr-24">
          <div className="flex items-start gap-3">
            <h3 className="shrink-0 text-[12px] font-bold uppercase">Class Teacher&apos;s Remark:</h3>
            <p className="text-[12px]">{result.Treport || "No remark available."}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SIGNATURE_SRC} alt="Signature" className="absolute bottom-0 right-2 h-10 w-16 object-contain" />
        </div>

        {/* Status + footer pinned to the bottom */}
        <div className="mt-auto">
          <div className="flex justify-between text-[11px]">
            <p>
              <strong>Status:</strong> {result.status}
            </p>
            <p>
              <strong>Published:</strong>{" "}
              {result.publishedAt ? new Date(result.publishedAt).toLocaleDateString() : "Not published"}
            </p>
          </div>
          <div className="mt-3 border-t pt-2 text-center text-[10px] text-gray-500">
            School Management System
            <p>Academic Result Report</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  The page: fetches the results and renders one A4 sheet per student        */
/* -------------------------------------------------------------------------- */
export default function ResultsPage() {
  const [results, setResults] = useState<ResultDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");
  const [session, setSession] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [resultId, setResultId] = useState(""); // present for students, absent for staff

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const raw = sessionStorage.getItem("searchDetails");

    // URL first (students and Puppeteer), then sessionStorage (staff)
    const details: Record<string, string> | null =
      urlParams.has("resultId") || urlParams.has("studentClass")
        ? Object.fromEntries(urlParams.entries())
        : raw
        ? JSON.parse(raw)
        : null;

    if (!details) {
      setLoading(false);
      return;
    }

    setTerm(details.term || "");
    setSession(details.session || "");
    setStudentClass(details.studentClass || "");
    setResultId(details.resultId || "");
    const controller = new AbortController();

    (async () => {
      try {
        setLoading(true);
        setError("");

        // resultId is sent automatically when it exists; empty values are skipped
        const params = new URLSearchParams(
          Object.entries(details).filter(([, v]) => v) as [string, string][]
        );
        const res = await fetch(`${process.env.NEXT_PUBLIC_URL}/api/results?${params}`, {
          signal: controller.signal,
          credentials: "include",
        });

        if (!res.ok) throw new Error("Unable to fetch student results");

        const data = await res.json();
        const list: ResultDoc[] = data.results || [];
        setResults(list);

        // When only resultId was given, fill the labels from the loaded result
        if (list[0]) {
          setTerm((t) => t || list[0].term);
          setSession((s) => s || list[0].session);
          setStudentClass((c) => c || list[0].className);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  const downloadPDF = async () => {
    try {
      setDownloading(true);

      // Use resultId when we have it, plus the normal parameters
      const params = new URLSearchParams();
      if (resultId) params.set("resultId", resultId);
      if (studentClass) params.set("studentClass", studentClass);
      if (term) params.set("term", term);
      if (session) params.set("session", session);

      const res = await fetch(`${process.env.NEXT_PUBLIC_URL}/api/results/pdf?${params}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Unable to generate PDF");

      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = resultId
        ? `result-${resultId}.pdf`
        : `${studentClass}-${term}-${session}-results.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.log(err);
      alert("PDF download failed");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-100 p-3 sm:p-6 print:bg-white print:p-0">
      <A4PrintStyles />

      {/* Marker Puppeteer waits for before it creates the PDF */}
      {!loading && <div id="pdf-ready" hidden />}

      <div className="mx-auto w-full max-w-[860px] print:max-w-none">
        {loading ? (
          <div className="rounded-xl bg-white p-10 text-center">
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
            <p className="text-gray-600">Loading student results...</p>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-lg rounded-lg border border-red-200 bg-red-50 p-5 text-red-700">{error}</div>
        ) : !results.length ? (
          <div className="flex min-h-[60vh] w-full items-center justify-center p-6">
            <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-blue-50">
                <span className="text-4xl">📄</span>
              </div>
              <h2 className="text-xl font-bold text-gray-800">No Results Found</h2>
              <p className="mt-3 text-sm leading-6 text-gray-500">
                We couldn&apos;t find any student results matching your selection. Please check the class, term and
                session.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Toolbar (hidden when printing) */}
            <div className="mb-6 flex flex-col justify-between gap-4 print:hidden md:flex-row">
              <div>
                <h2 className="text-xl font-bold text-gray-800">
                  {resultId ? "Student Result" : "Class Results"}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {[studentClass, term, session].filter(Boolean).join(" / ")}
                </p>
                {!resultId && (
                  <p className="mt-1 text-sm text-gray-500">{results.length} student(s) found</p>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => window.print()}
                  className="rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold hover:bg-gray-50"
                >
                  🖨️ Print Results
                </button>
                <button
                  onClick={downloadPDF}
                  disabled={downloading}
                  className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {downloading ? "Generating PDF..." : "↓ Download PDF"}
                </button>
              </div>
            </div>

            {/* One fixed A4 sheet per student */}
            <div className="flex flex-col gap-8 print:gap-0">
              {results.map((r, i) => (
                <ScaledA4 key={r._id || r.studentId || i}>
                  <ReportSheet result={r} />
                </ScaledA4>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
