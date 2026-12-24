"use client";

import { useCallback, useEffect, useMemo, useState, FormEvent } from "react";
import {
  GraduationCap,
  Wallet,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Receipt,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
  Check,
  ChevronDown,
} from "lucide-react";
import Navigation from "../component/navigation";
import Header from "../component/header";

/* -------------------------------------------------------------------------- */
/*  Config                                                                    */
/* -------------------------------------------------------------------------- */
const BASE_URL = process.env.NEXT_PUBLIC_URL;

const FEES_URL = `${BASE_URL}/api/student-fees`;
const studentFeesUrl = (studentId: string) => `${FEES_URL}/${studentId}`; // GET
const selectTypeUrl = (studentId: string) => `${FEES_URL}/${studentId}/select-type`; // POST { studentType, term, session }
const initializeUrl = (id: string) => `${FEES_URL}/${id}/initialize`; // POST { studentId, amount, email }
const VERIFY_URL = `${FEES_URL}/verify`; // POST { studentId, reference }

const MIN_PAYMENT = 10000; // ₦ – must match MIN_FEE_PAYMENT on the server
const TERMS = ["First Term", "Second Term", "Third Term"];

// Nigerian school sessions start around September
const defaultSession = () => {
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
};
/* -------------------------------------------------------------------------- */

declare global {
  interface Window {
    PaystackPop?: any;
  }
}

type Student = {
  _id?: string;
  id?: string;
  fullname?: string;
  studentName?: string;
  studentId?: string;
  className?: string;
  email?: string;
  image?: { profileImage?: string };
};

type StudentType = "old" | "new";

type FeeRecord = {
  _id: string;
  term: string;
  session: string;
  className?: string;
  studentType?: string;
  totalFee: number;
  amountPaid: number;
};

type FeeStructure = { oldStudent: number; newStudent: number };

type HistoryItem = {
  id?: string;
  feeId?: string;
  term?: string;
  session?: string;
  amount: number;
  method?: string;
  reference?: string;
  paidAt?: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(value || 0);

const formatDate = (value?: string) => {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

const methodLabel = (method?: string) =>
  ({
    paystack: "Paystack",
    cash: "Cash",
    transfer: "Bank transfer",
    pos: "POS",
    other: "Other",
  } as Record<string, string>)[method || ""] || "—";

const getStatus = (fee: FeeRecord) => {
  if (fee.amountPaid >= fee.totalFee) return "Paid";
  if (fee.amountPaid > 0) return "Part payment";
  return "Unpaid";
};

const statusStyle: Record<string, string> = {
  Paid: "bg-emerald-50 text-emerald-700",
  "Part payment": "bg-amber-50 text-amber-700",
  Unpaid: "bg-red-50 text-red-600",
};

const typeLabel = (t?: string) => (t === "old" ? "Old student" : t === "new" ? "New student" : "");

function loadPaystack(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.PaystackPop) return resolve();

    const existing = document.getElementById("paystack-inline-v2");
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Script failed")));
      return;
    }

    const script = document.createElement("script");
    script.id = "paystack-inline-v2";
    script.src = "https://js.paystack.co/v2/inline.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Paystack"));
    document.body.appendChild(script);
  });
}

const readError = async (res: Response, fallback: string) => {
  try {
    const data = await res.json();
    return data?.message || fallback;
  } catch {
    return fallback;
  }
};

const inputCls =
  "mt-2 w-full border border-slate-200 bg-white rounded-xl px-4 py-3 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

export default function StudentFees() {
  const [student, setStudent] = useState<Student | null>(null);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [feeStructure, setFeeStructure] = useState<FeeStructure | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Fee selection (old / new student)
  const [selectedType, setSelectedType] = useState<StudentType | null>(null);
  const [term, setTerm] = useState(TERMS[0]);
  const [session, setSession] = useState(defaultSession());
  const [selecting, setSelecting] = useState(false);
  const [selectError, setSelectError] = useState("");

  // Pay modal
  const [payingFee, setPayingFee] = useState<FeeRecord | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [email, setEmail] = useState("");
  const [payError, setPayError] = useState("");
  const [paying, setPaying] = useState(false);


  const loadData = useCallback(async (studentId: string, signal?: AbortSignal) => {
    const res = await fetch(studentFeesUrl(studentId), { signal, credentials: "include" });
    if (!res.ok) throw new Error(await readError(res, "Unable to load your fee records"));

    const data = await res.json();
    setFees(Array.isArray(data.fees) ? data.fees : []);
    setHistory(Array.isArray(data.history) ? data.history : []);

    if (data.feeStructure) {
      setFeeStructure({
        oldStudent: Number(data.feeStructure.oldStudent || 0),
        newStudent: Number(data.feeStructure.newStudent || 0),
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const init = async () => {
      try {
        const stored = localStorage.getItem("student");
        if (!stored) return;

        const parsed: Student = JSON.parse(stored);
        setStudent(parsed);
        if (parsed.email) setEmail(parsed.email);

        const id = parsed._id || parsed.id;
        if (!id) throw new Error("Student id not found. Please log in again.");

        await loadData(id, controller.signal);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") setLoadError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    init();
    loadPaystack().catch(() => {});
    return () => controller.abort();
  }, [loadData]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  const fullname = student?.fullname || student?.studentName || "Student";
  const firstName = fullname.trim().split(/\s+/)[0] || "Student";
  const studentKey = student?._id || student?.id || "";

  const totals = useMemo(() => {
    const total = fees.reduce((sum, f) => sum + f.totalFee, 0);
    const paid = fees.reduce((sum, f) => sum + f.amountPaid, 0);
    return { total, paid, balance: Math.max(total - paid, 0) };
  }, [fees]);

  const myType = fees.find((f) => f.studentType)?.studentType;

  const priceOf = (t: StudentType) =>
    feeStructure ? (t === "old" ? feeStructure.oldStudent : feeStructure.newStudent) : 0;

  const balanceOf = (fee: FeeRecord) => Math.max(fee.totalFee - fee.amountPaid, 0);

  /* ------------------------------ Selection ------------------------------ */
  const canSelect =
    !!selectedType && priceOf(selectedType) > 0 && !!term && session.trim().length >= 4 && !selecting;

  const handleSelect = async () => {
    if (!selectedType || !canSelect) return;
    try {
      setSelecting(true);
      setSelectError("");

      const res = await fetch(selectTypeUrl(studentKey), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentType: selectedType, term, session: session.trim() }),
      });
      if (!res.ok) throw new Error(await readError(res, "Unable to save your selection"));

      const { fee } = await res.json();
      await loadData(studentKey).catch(() => {});

      if (fee && balanceOf(fee) > 0) openPay(fee);
      else setNotice({ type: "success", text: "This fee is already fully paid." });
    } catch (err) {
      setSelectError(err instanceof Error ? err.message : "Unable to save your selection");
    } finally {
      setSelecting(false);
    }
  };

  /* -------------------------------- Payment ------------------------------- */
  const openPay = (fee: FeeRecord) => {
    setPayingFee(fee);
    setAmountInput("");
    setPayError("");
    if (!email && student?.email) setEmail(student.email);
  };

  const closePay = () => {
    if (paying) return;
    setPayingFee(null);
  };

  const amount = Number(amountInput.replace(/,/g, "")) || 0;
  const payBalance = payingFee ? balanceOf(payingFee) : 0;

  const amountError = (() => {
    if (!payingFee || !amountInput) return "";
    if (amount > payBalance) return `Amount is more than your balance of ${money(payBalance)}.`;
    if (amount < MIN_PAYMENT && amount !== payBalance)
      return `Minimum payment is ${money(MIN_PAYMENT)} (or your remaining balance).`;
    return "";
  })();

  const emailValid = /^\S+@\S+\.\S+$/.test(email.trim());
  const canPay = !!payingFee && amount > 0 && !amountError && emailValid && !paying;

  const confirmPayment = async (reference: string) => {
    try {
      const res = await fetch(VERIFY_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, studentId: studentKey }),
      });
      if (!res.ok) throw new Error(await readError(res, "Could not confirm payment"));

      await loadData(studentKey).catch(() => {});
      setNotice({ type: "success", text: `Payment confirmed. Reference: ${reference}` });
    } catch (err) {
      setNotice({
        type: "error",
        text: `${
          err instanceof Error ? err.message : "Could not confirm payment"
        }. If you were charged, your balance will update shortly. Keep this reference: ${reference}`,
      });
    }
  };

  const handlePay = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!payingFee || !canPay) return;
    const fee = payingFee;

    try {
      setPaying(true);
      setPayError("");

      const res = await fetch(initializeUrl(fee._id), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        // Uses the email typed in the form (it was hard-coded before)
        body: JSON.stringify({ studentId: studentKey, amount, email: email.trim() }),
      });
      if (!res.ok) throw new Error(await readError(res, "Unable to start payment"));

      const { accessCode, reference } = await res.json();

      await loadPaystack();
      const popup = new window.PaystackPop();
      setPayingFee(null);

      popup.resumeTransaction(accessCode, {
        onSuccess: (transaction: { reference?: string }) => {
          confirmPayment(transaction?.reference || reference);
        },
        onCancel: () => setNotice({ type: "error", text: "Payment cancelled. You were not charged." }),
        onError: () => setNotice({ type: "error", text: "Something went wrong with the payment window." }),
      });
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Unable to start payment");
    } finally {
      setPaying(false);
    }
  };

  /* --------------------------------- Views -------------------------------- */
  if (loading) {
    return (
      <div className="light min-h-screen flex items-center justify-center bg-slate-50 [color-scheme:light]">
        <div className="text-center">
          <div className="w-9 h-9 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-500">Loading your fees...</p>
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

  const summary = [
    { title: "Total fees", value: money(totals.total), icon: Wallet, color: "bg-blue-50 text-blue-600" },
    { title: "Amount paid", value: money(totals.paid), icon: TrendingUp, color: "bg-emerald-50 text-emerald-600" },
    { title: "Outstanding balance", value: money(totals.balance), icon: AlertCircle, color: "bg-amber-50 text-amber-600" },
  ];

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

        <div className="max-w-5xl mx-auto p-5 sm:p-8 space-y-7">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">School fees</h1>
            <p className="text-sm text-slate-500 mt-1">
              Choose your fee, pay in full or in parts, and see every payment you have made.
            </p>
          </div>

          {notice && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-xl p-4 text-sm ${
                notice.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                  : "bg-red-50 border border-red-200 text-red-600"
              }`}
            >
              {notice.type === "success" ? (
                <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={17} className="shrink-0 mt-0.5" />
              )}
              <span className="break-words">{notice.text}</span>
            </div>
          )}

          {loadError ? (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl p-5 text-sm">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              {loadError}
            </div>
          ) : (
            <>
              {/* ---------------- Choose fee ---------------- */}
              {feeStructure && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-5 sm:p-7">
                    <h2 className="font-bold text-slate-900">Choose your fee</h2>
                    <p className="text-sm text-slate-500 mt-1">
                      Pick the option that matches you, then the term you are paying for.
                    </p>

                    <div
                      role="radiogroup"
                      aria-label="Student type"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5"
                    >
                      {(["old", "new"] as const).map((type) => {
                        const active = selectedType === type;
                        const value = priceOf(type);
                        const Icon = type === "old" ? UserCheck : UserPlus;
                        const unavailable = value <= 0;

                        return (
                          <button
                            key={type}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={unavailable}
                            onClick={() => {
                              setSelectedType(type);
                              setSelectError("");
                            }}
                            className={`relative text-left rounded-2xl border-2 p-5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                              active
                                ? "border-indigo-600 bg-indigo-50"
                                : "border-slate-200 bg-white hover:border-indigo-300"
                            } ${unavailable ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                          >
                            <div className="flex items-start justify-between">
                              <div
                                className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                                  active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                <Icon size={21} />
                              </div>
                              <span
                                className={`w-6 h-6 rounded-full flex items-center justify-center border-2 ${
                                  active
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "border-slate-300 text-transparent"
                                }`}
                              >
                                <Check size={14} strokeWidth={3} />
                              </span>
                            </div>

                            <p className="font-bold text-slate-900 mt-4">
                              {type === "old" ? "Old student" : "New student"}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {type === "old"
                                ? "Already enrolled in a previous session"
                                : "Joining the school this session"}
                            </p>
                            <p className="text-2xl font-bold text-slate-900 mt-3">
                              {unavailable ? "Not set yet" : money(value)}
                            </p>
                            {myType === type && (
                              <p className="text-xs font-semibold text-indigo-600 mt-2">
                                Your previous selection
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
                      <div>
                        <label htmlFor="term" className="text-xs font-semibold text-slate-600">
                          Term
                        </label>
                        <div className="relative">
                          <select
                            id="term"
                            value={term}
                            onChange={(e) => setTerm(e.target.value)}
                            className={`${inputCls} appearance-none pr-10`}
                          >
                            {TERMS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            size={16}
                            className="absolute right-4 top-1/2 mt-1 -translate-y-1/2 text-slate-400 pointer-events-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="session" className="text-xs font-semibold text-slate-600">
                          Session
                        </label>
                        <input
                          id="session"
                          value={session}
                          onChange={(e) => setSession(e.target.value)}
                          placeholder="2026/2027"
                          className={inputCls}
                        />
                      </div>
                    </div>

                    {selectError && (
                      <p className="flex items-start gap-2 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 mt-4">
                        <AlertCircle size={14} className="shrink-0 mt-0.5" />
                        {selectError}
                      </p>
                    )}
                  </div>

                  <div className="border-t border-slate-100 bg-slate-50 px-5 sm:px-7 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-sm text-slate-600">
                      {selectedType ? (
                        <>
                          {typeLabel(selectedType)} · {term} · {session || "—"}
                          <span className="font-bold text-slate-900"> · {money(priceOf(selectedType))}</span>
                        </>
                      ) : (
                        "Select old or new student to continue."
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={handleSelect}
                      disabled={!canSelect}
                      className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl px-6 py-3 transition"
                    >
                      {selecting ? "Saving..." : "Continue to payment"}
                    </button>
                  </div>
                </section>
              )}

              {fees.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center">
                  <Wallet size={26} className="mx-auto text-slate-400 mb-3" />
                  <p className="text-sm font-semibold text-slate-700">You have no fee records yet</p>
                  <p className="text-sm text-slate-500 mt-1">
                    Choose old or new student above to create one and start paying.
                  </p>
                </div>
              ) : (
                <>
                  <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {summary.map((card) => (
                      <div key={card.title} className="bg-white border border-slate-200 rounded-2xl p-5">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-slate-500">{card.title}</p>
                            <h3 className="text-2xl font-bold text-slate-900 mt-2">{card.value}</h3>
                          </div>
                          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${card.color}`}>
                            <card.icon size={23} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </section>

                  {/* Fee records */}
                  <section className="space-y-4">
                    <h2 className="font-bold text-slate-900">Your fee records</h2>
                    {fees.map((fee) => {
                      const balance = balanceOf(fee);
                      const status = getStatus(fee);
                      const percent = fee.totalFee
                        ? Math.min(100, Math.round((fee.amountPaid / fee.totalFee) * 100))
                        : 0;

                      return (
                        <div key={fee._id} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div>
                              <h3 className="font-bold text-slate-900">
                                {fee.term}, {fee.session}
                              </h3>
                              <p className="text-xs text-slate-500 mt-1">
                                {[fee.className || student.className, typeLabel(fee.studentType)]
                                  .filter(Boolean)
                                  .join(", ")}
                              </p>
                            </div>
                            <span
                              className={`self-start inline-flex px-3 py-1 rounded-full text-xs font-bold ${statusStyle[status]}`}
                            >
                              {status}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-4 mt-5">
                            <div>
                              <p className="text-xs text-slate-500">Total fee</p>
                              <p className="text-base sm:text-lg font-bold text-slate-800 mt-1">{money(fee.totalFee)}</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">Paid</p>
                              <p className="text-base sm:text-lg font-bold text-emerald-600 mt-1">{money(fee.amountPaid)}</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">Balance</p>
                              <p className="text-base sm:text-lg font-bold text-amber-600 mt-1">{money(balance)}</p>
                            </div>
                          </div>

                          <div className="mt-5">
                            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-indigo-600 transition-all"
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                            <p className="text-xs text-slate-500 mt-2">{percent}% paid</p>
                          </div>

                          <div className="mt-5">
                            {balance > 0 ? (
                              <button
                                type="button"
                                onClick={() => openPay(fee)}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl px-6 py-3 transition"
                              >
                                Pay balance
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600">
                                <CheckCircle2 size={18} />
                                Fully paid
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </section>

                  {/* Payment history */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <Receipt size={21} />
                      </div>
                      <div>
                        <h2 className="font-bold text-slate-900">Payment history</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {history.length > 0
                            ? `${history.length} payment${history.length > 1 ? "s" : ""} made`
                            : "Your payments will appear here"}
                        </p>
                      </div>
                    </div>

                    {history.length === 0 ? (
                      <div className="py-12 text-center">
                        <p className="text-sm font-medium text-slate-600">No payments yet</p>
                        <p className="text-xs text-slate-500 mt-1">Make your first payment to see it here.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left min-w-[640px]">
                          <thead className="bg-slate-50">
                            <tr className="text-xs text-slate-500">
                              <th className="px-6 py-3 font-semibold">Date</th>
                              <th className="px-6 py-3 font-semibold">Term</th>
                              <th className="px-6 py-3 font-semibold">Method</th>
                              <th className="px-6 py-3 font-semibold">Reference</th>
                              <th className="px-6 py-3 font-semibold text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {history.map((p, i) => (
                              <tr key={p.id || p.reference || i} className="border-t border-slate-100">
                                <td className="px-6 py-4 text-sm text-slate-700 whitespace-nowrap">{formatDate(p.paidAt)}</td>
                                <td className="px-6 py-4 text-sm text-slate-600 whitespace-nowrap">
                                  {p.term ? `${p.term}, ${p.session}` : "—"}
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-600">{methodLabel(p.method)}</td>
                                <td className="px-6 py-4 text-xs text-slate-500 break-all">{p.reference || "—"}</td>
                                <td className="px-6 py-4 text-sm font-bold text-slate-800 text-right whitespace-nowrap">
                                  {money(p.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {history.length > 0 && (
                      <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 flex items-center justify-between text-sm">
                        <span className="text-slate-500">Total paid</span>
                        <span className="font-bold text-emerald-600">
                          {money(history.reduce((sum, p) => sum + p.amount, 0))}
                        </span>
                      </div>
                    )}
                  </section>
                </>
              )}
            </>
          )}

          <footer className="text-center text-xs text-slate-400 pt-3 pb-5">
            Your academic progress matters.
            <p className="mt-1">Powered by MySchoolResult</p>
          </footer>
        </div>
      </main>

      {/* Pay modal */}
      {payingFee && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={closePay}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pay school fees"
            className="bg-white rounded-2xl w-full max-w-md shadow-xl max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-slate-900">Pay school fees</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {[typeLabel(payingFee.studentType), payingFee.term, payingFee.session]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <button
                type="button"
                onClick={closePay}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handlePay} className="p-6 space-y-5">
              <div className="rounded-xl bg-slate-50 p-4 text-sm space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total fee</span>
                  <span className="font-medium text-slate-800">{money(payingFee.totalFee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Already paid</span>
                  <span className="font-medium text-emerald-600">{money(payingFee.amountPaid)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2">
                  <span className="text-slate-500">Balance</span>
                  <span className="font-bold text-amber-600">{money(payBalance)}</span>
                </div>
              </div>

              <div>
                <label htmlFor="amount" className="text-xs font-semibold text-slate-600">
                  Amount to pay (₦)
                </label>
                <input
                  id="amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, "");
                    setAmountInput(digits ? Number(digits).toLocaleString("en-NG") : "");
                    setPayError("");
                  }}
                  placeholder="Enter any amount"
                  className={`${inputCls} text-lg font-bold`}
                />

                <div className="flex flex-wrap gap-2 mt-3">
                  {[
                    { label: "Full balance", value: payBalance },
                    { label: "Half", value: Math.ceil(payBalance / 2) },
                  ]
                    .filter((p) => p.value > 0)
                    .map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setAmountInput(preset.value.toLocaleString("en-NG"));
                          setPayError("");
                        }}
                        className="text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 rounded-lg transition"
                      >
                        {preset.label}: {money(preset.value)}
                      </button>
                    ))}
                </div>

                <p className="text-[11px] text-slate-500 mt-2">
                  Pay part now and the rest later. Minimum {money(MIN_PAYMENT)}.
                </p>
                {amountError && <p className="text-xs text-red-500 mt-2">{amountError}</p>}
              </div>

              <div>
                <label htmlFor="email" className="text-xs font-semibold text-slate-600">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputCls}
                />
                <p className="text-[11px] text-slate-500 mt-1">Paystack sends your receipt here.</p>
              </div>

              {payError && (
                <p className="flex items-start gap-2 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  {payError}
                </p>
              )}

              <button
                type="submit"
                disabled={!canPay}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl py-3.5 transition"
              >
                {paying
                  ? "Starting payment..."
                  : amount > 0 && !amountError
                  ? `Pay ${money(amount)} with Paystack`
                  : "Enter an amount to pay"}
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
                <ShieldCheck size={14} />
                Secured by Paystack
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}