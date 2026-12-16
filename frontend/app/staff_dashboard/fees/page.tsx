"use client";

import { useEffect, useMemo, useState, FormEvent } from "react";
import {
  Search,
  Plus,
  Wallet,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Settings2,
  X,
} from "lucide-react";
import Navigation from "../component/navigation";
import Header from "../component/header";

/* -------------------------------------------------------------------------- */
/*  Config                                                                    */
/* -------------------------------------------------------------------------- */
const BASE_URL = process.env.NEXT_PUBLIC_URL;

const OVERVIEW_URL = `${BASE_URL}/api/payment-history-feestructure`; // GET
const FEE_STRUCTURE_URL = `${BASE_URL}/api/fee-structure`; // PUT { feeStructure: FeeStructure[] }
const FEES_URL = `${BASE_URL}/api/fees`; // POST create, POST /:id/payment
const classStudentsUrl = (className: string) =>
  `${BASE_URL}/api/all-studentClass/${encodeURIComponent(className)}`; // GET
/* -------------------------------------------------------------------------- */

type FeeRecord = {
  id: string | number;
  studentName: string;
  studentId: string;
  className: string;
  term: string;
  session: string;
  totalFee: number;
  amountPaid: number;
};

type StudentOption = {
  _id?: string;
  fullname: string;
  studentId?: string;
};

// One entry per class group. className here is the GROUP name:
// "Nursery" | "Basic" | "Junior" | "Senior"
type FeeStructure = {
  className: string;
  oldStudent: number;
  newStudent: number;
};

type StudentType = "" | "old" | "new";

const FEE_GROUPS = ["Nursery", "Basic", "Junior", "Senior"] as const;
type FeeGroup = (typeof FEE_GROUPS)[number];

const GROUP_DESCRIPTION: Record<FeeGroup, string> = {
  Nursery: "Pre Nursery, Nursery 1 - 3",
  Basic: "Basic 1 - 6",
  Junior: "JSS 1 - 3",
  Senior: "SS 1 - 3",
};

// Maps a class like "JSS 2" to its fee group ("Junior")
const getClassGroup = (className: string): FeeGroup | null => {
  const name = className.trim().toUpperCase();
  if (!name) return null;
  if (name.includes("NURSERY")) return "Nursery"; // PRE NURSERY, NURSERY 1-3
  if (name.startsWith("BASIC")) return "Basic";
  if (name.startsWith("JSS")) return "Junior";
  if (name.startsWith("SS")) return "Senior";
  return null;
};

const studentClass = [
  "PRE NURSERY",
  "NURSERY 1",
  "NURSERY 2",
  "NURSERY 3",
  "BASIC 1",
  "BASIC 2",
  "BASIC 3",
  "BASIC 4",
  "BASIC 5",
  "BASIC 6",
  "JSS 1",
  "JSS 2",
  "JSS 3",
  "SS 1",
  "SS 2",
  "SS 3",
];
const session = [
  "2025/2026",
  "2026/2027",
  "2027/2028",
  "2028/2029",
  "2029/2030",
  "2030/2031",
  "2031/2032",
  "2032/2033",
  "2033/2034",
  "2034/2035",

]
const TERMS = ["First Term", "Second Term", "Third Term"];

const METHODS = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Bank Transfer" },
  { value: "pos", label: "POS" },
  { value: "other", label: "Other" },
];

const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);

const getStatus = (record: FeeRecord) => {
  if (record.amountPaid >= record.totalFee) return "Paid";
  if (record.amountPaid > 0) return "Part Payment";
  return "Unpaid";
};

// Turns what the backend sends into a FeeRecord
const mapFee = (raw: any, index = 0): FeeRecord => ({
  id: raw._id ?? raw.id ?? `${raw.studentId || "fee"}-${index}`,
  studentName: raw.studentName || raw.fullname || "",
  studentId: raw.studentId || "",
  className: raw.className || "",
  term: raw.term || "",
  session: raw.session || "",
  totalFee: Number(raw.totalFee || 0),
  amountPaid: Number(raw.amountPaid || 0),
});

// Turns what the backend sends into a clean FeeStructure[]
const mapStructure = (raw: any): FeeStructure[] => {
  if (!Array.isArray(raw)) return [];
  return raw.map((item: any) => ({
    className: String(item?.className || ""),
    oldStudent: Number(item?.oldStudent || 0),
    newStudent: Number(item?.newStudent || 0),
  }));
};

const readError = async (res: Response, fallback: string) => {
  try {
    const data = await res.json();
    return data?.message || fallback;
  } catch {
    return fallback;
  }
};

type StructureForm = Record<FeeGroup, { oldStudent: string; newStudent: string }>;

const emptyStructureForm = (): StructureForm => ({
  Nursery: { oldStudent: "", newStudent: "" },
  Basic: { oldStudent: "", newStudent: "" },
  Junior: { oldStudent: "", newStudent: "" },
  Senior: { oldStudent: "", newStudent: "" },
});

const emptyForm = {
  className: "",
  studentIndex: "",
  studentType: "" as StudentType,
  amountPaid: "",
  term: "First Term",
  session: "2025/2026",
};

export default function FeesPage() {
  const [active, setActive] = useState("Fees");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [feeStructure, setFeeStructure] = useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("All Classes");
  const [statusFilter, setStatusFilter] = useState("All Status");

  // Fee structure modal
  const [showStructureModal, setShowStructureModal] = useState(false);
  const [structureForm, setStructureForm] = useState<StructureForm>(emptyStructureForm());
  const [structureError, setStructureError] = useState("");
  const [structureLoading, setStructureLoading] = useState(false);

  // Record payment modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedFee, setSelectedFee] = useState<FeeRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentError, setPaymentError] = useState("");
  const [paymentLoading, setPaymentLoading] = useState(false);

  // Add fee record modal
  const [showFeeModal, setShowFeeModal] = useState(false);
  const [newFee, setNewFee] = useState(emptyForm);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [feeError, setFeeError] = useState("");
  const [feeLoading, setFeeLoading] = useState(false);

  /* ------------------------ Fee structure lookups -------------------------- */
  // Finds the fee for a class (e.g. "JSS 2" -> Junior) and student type
  const getFee = (className: string, type: "old" | "new"): number => {
    const group = getClassGroup(className);
    if (!group) return 0;

    const entry = feeStructure.find(
      (item) => item.className.trim().toLowerCase() === group.toLowerCase()
    );
    if (!entry) return 0;

    return type === "old" ? entry.oldStudent : entry.newStudent;
  };

  // Groups that still have no old/new fee set
  const missingGroups = FEE_GROUPS.filter((group) => {
    const entry = feeStructure.find(
      (item) => item.className.trim().toLowerCase() === group.toLowerCase()
    );
    return !entry || !(entry.oldStudent > 0) || !(entry.newStudent > 0);
  });

  const structureSet = missingGroups.length === 0;

  /* ----------------------------- Load overview ----------------------------- */
  useEffect(() => {
    const controller = new AbortController();

    async function loadOverview() {
      try {
        setLoading(true);
        setMessage("");

        const res = await fetch(OVERVIEW_URL, {
          signal: controller.signal,
          credentials: "include",
        });

        if (!res.ok) throw new Error("Unable to load fee records");

        const data = await res.json();

        // Handles both { feeStructure: [...] } and { feeStructure: { feeStructure: [...] } }
        const structure = data?.feeStructure?.feeStructure ?? data?.feeStructure;
        setFeeStructure(mapStructure(structure));

        const history = Array.isArray(data?.history) ? data.history : [];
        setFees(history.map(mapFee));
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setMessage(err.message || "Something went wrong");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadOverview();
    return () => controller.abort();
  }, []);

  // Hide the success message after a few seconds
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  /* ------------- Load students whenever a class is picked in modal ---------- */
  useEffect(() => {
    if (!showFeeModal || !newFee.className) {
      setStudents([]);
      return;
    }

    const controller = new AbortController();

    async function loadStudents() {
      try {
        setStudentsLoading(true);
        setStudents([]);

        const res = await fetch(classStudentsUrl(newFee.className), {
          signal: controller.signal,
          credentials: "include",
        });

        if (!res.ok) throw new Error("Unable to load students for this class");

        const data = await res.json();
        const list = Array.isArray(data) ? data : data.students || data.data || [];
        setStudents(Array.isArray(list) ? list : []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setFeeError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setStudentsLoading(false);
      }
    }

    loadStudents();
    return () => controller.abort();
  }, [showFeeModal, newFee.className]);

  /* -------------------------------- Totals -------------------------------- */
  const totalExpected = fees.reduce((sum, fee) => sum + fee.totalFee, 0);
  const totalCollected = fees.reduce((sum, fee) => sum + fee.amountPaid, 0);
  const totalOutstanding = totalExpected - totalCollected;
  const fullyPaid = fees.filter((fee) => getStatus(fee) === "Paid").length;

  const filteredFees = useMemo(() => {
    const q = search.toLowerCase();

    return fees.filter((fee) => {
      const matchesSearch =
        fee.studentName.toLowerCase().includes(q) ||
        fee.studentId.toLowerCase().includes(q);

      const matchesClass =
        classFilter === "All Classes" || fee.className === classFilter;

      const matchesStatus =
        statusFilter === "All Status" || getStatus(fee) === statusFilter;

      return matchesSearch && matchesClass && matchesStatus;
    });
  }, [fees, search, classFilter, statusFilter]);

  /* --------------------------- Set fee structure --------------------------- */
  const openStructureModal = () => {
    const form = emptyStructureForm();

    FEE_GROUPS.forEach((group) => {
      const entry = feeStructure.find(
        (item) => item.className.trim().toLowerCase() === group.toLowerCase()
      );
      if (entry) {
        form[group] = {
          oldStudent: entry.oldStudent ? String(entry.oldStudent) : "",
          newStudent: entry.newStudent ? String(entry.newStudent) : "",
        };
      }
    });

    setStructureForm(form);
    setStructureError("");
    setShowStructureModal(true);
  };

  const updateStructureField = (
    group: FeeGroup,
    field: "oldStudent" | "newStudent",
    value: string
  ) => {
    setStructureError("");
    setStructureForm((previous) => ({
      ...previous,
      [group]: { ...previous[group], [field]: value },
    }));
  };

  const saveStructure = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const payload: FeeStructure[] = FEE_GROUPS.map((group) => ({
      className: group,
      oldStudent: Number(structureForm[group].oldStudent),
      newStudent: Number(structureForm[group].newStudent),
    }));

    const invalid = payload.find(
      (item) => !(item.oldStudent > 0) || !(item.newStudent > 0)
    );

    if (invalid) {
      setStructureError(
        `Enter a fee amount for both old and new students in ${invalid.className}.`
      );
      return;
    }

    try {
      setStructureLoading(true);
      setStructureError("");

      const res = await fetch(FEE_STRUCTURE_URL, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feeStructure: payload }),
      });

      if (!res.ok) throw new Error(await readError(res, "Unable to save fee structure"));

      setFeeStructure(payload);
      setShowStructureModal(false);
      setNotice("Fee structure saved. It applies to new fee records.");
    } catch (err) {
      setStructureError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setStructureLoading(false);
    }
  };

  /* ----------------------------- Record payment ---------------------------- */
  const openPaymentModal = (fee: FeeRecord) => {
    setSelectedFee(fee);
    setPaymentAmount("");
    setPaymentMethod("cash");
    setPaymentError("");
    setShowPaymentModal(true);
  };

  const closePaymentModal = () => {
    if (paymentLoading) return;
    setShowPaymentModal(false);
    setSelectedFee(null);
  };

  const handlePayment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedFee) return;

    const amount = Number(paymentAmount);
    const balance = selectedFee.totalFee - selectedFee.amountPaid;

    if (!amount || amount <= 0) {
      setPaymentError("Enter a valid payment amount.");
      return;
    }

    if (amount > balance) {
      setPaymentError(
        `Payment cannot exceed the outstanding balance of ${money(balance)}.`
      );
      return;
    }

    try {
      setPaymentLoading(true);
      setPaymentError("");

      const res = await fetch(`${FEES_URL}/${selectedFee.id}/payment`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, method: paymentMethod }),
      });

      if (!res.ok) throw new Error(await readError(res, "Unable to record payment"));

      // Use the amount saved by the server so the page always matches the database
      let newPaid = selectedFee.amountPaid + amount;
      try {
        const data = await res.json();
        if (data?.fee?.amountPaid !== undefined) newPaid = Number(data.fee.amountPaid);
      } catch {}

      setFees((previous) =>
        previous.map((fee) =>
          fee.id === selectedFee.id ? { ...fee, amountPaid: newPaid } : fee
        )
      );

      setNotice(`${money(amount)} recorded for ${selectedFee.studentName}.`);
      setShowPaymentModal(false);
      setSelectedFee(null);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setPaymentLoading(false);
    }
  };

  /* ------------------------------ Add fee record --------------------------- */
  const openFeeModal = () => {
    setNewFee(emptyForm);
    setStudents([]);
    setFeeError("");
    setShowFeeModal(true);
  };

  const closeFeeModal = () => {
    if (feeLoading) return;
    setShowFeeModal(false);
  };

  // The amount comes from the fee structure for the chosen class group + student type
  const selectedGroup = getClassGroup(newFee.className);
  const selectedAmount = newFee.studentType
    ? getFee(newFee.className, newFee.studentType)
    : 0;

  const handleAddFee = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const selected = students[Number(newFee.studentIndex)];
    const paid = Number(newFee.amountPaid || 0);

    if (!newFee.className) return setFeeError("Select a class.");
    if (!selected) return setFeeError("Select a student.");
    if (!newFee.studentType) return setFeeError("Choose Old Student or New Student.");
    if (!(selectedAmount > 0))
      return setFeeError(
        `No fee is set for ${selectedGroup || "this class"} ${newFee.studentType} students. Set the fee structure first.`
      );
    if (paid < 0 || paid > selectedAmount)
      return setFeeError("Initial payment cannot be more than the total fee.");

    try {
      setFeeLoading(true);
      setFeeError("");

      // The server works out the total fee itself from the fee structure
      const res = await fetch(FEES_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentRef: selected._id,
          studentType: newFee.studentType,
          term: newFee.term,
          session: newFee.session.trim(),
          amountPaid: paid,
        }),
      });

      if (!res.ok) throw new Error(await readError(res, "Unable to add fee record"));

      let record: FeeRecord | null = null;
      try {
        const data = await res.json();
        const raw = data?.fee || data?.record;
        if (raw) record = mapFee(raw);
      } catch {}

      setFees((previous) => [
        record || {
          id: Date.now(),
          studentName: selected.fullname,
          studentId: selected.studentId || "",
          className: newFee.className,
          term: newFee.term,
          session: newFee.session.trim(),
          totalFee: selectedAmount,
          amountPaid: paid,
        },
        ...previous,
      ]);

      setNotice(`Fee record added for ${selected.fullname}.`);
      setShowFeeModal(false);
    } catch (err) {
      setFeeError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setFeeLoading(false);
    }
  };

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

        <main className="p-4 md:p-8">
          {/* Page heading */}
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                School Fees Management
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Set fees for old and new students, record payments and monitor balances.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={openStructureModal}
                className="flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Settings2 size={18} />
                Fee Structure
              </button>

              <button
                onClick={openFeeModal}
                className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Plus size={18} />
                Add Fee Record
              </button>
            </div>
          </div>

          {message && (
            <div className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              {message}
            </div>
          )}

          {notice && (
            <div className="mb-6 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
              <CheckCircle size={17} className="shrink-0" />
              {notice}
            </div>
          )}

          {!loading && !structureSet && (
            <div className="mb-6 flex flex-col gap-3 rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-start gap-2">
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                {missingGroups.length === FEE_GROUPS.length
                  ? "The fees for old and new students have not been set yet."
                  : `Fees are not fully set for: ${missingGroups.join(", ")}.`}
              </span>
              <button
                onClick={openStructureModal}
                className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
              >
                Set fee structure
              </button>
            </div>
          )}

          {/* Summary cards */}
          <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Expected Fees"
              value={money(totalExpected)}
              icon={<Wallet size={21} />}
              color="bg-blue-50 text-blue-600"
            />
            <StatCard
              title="Total Collected"
              value={money(totalCollected)}
              icon={<TrendingUp size={21} />}
              color="bg-green-50 text-green-600"
            />
            <StatCard
              title="Outstanding Fees"
              value={money(totalOutstanding)}
              icon={<AlertCircle size={21} />}
              color="bg-orange-50 text-orange-600"
            />
            <StatCard
              title="Fully Paid Students"
              value={`${fullyPaid} / ${fees.length}`}
              icon={<CheckCircle size={21} />}
              color="bg-purple-50 text-purple-600"
            />
          </div>

          {/* Collection progress */}
          <div className="mb-8 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">
                  Fee Collection Progress
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Overall collection for the current records
                </p>
              </div>

              <span className="text-lg font-bold text-indigo-600">
                {totalExpected
                  ? Math.round((totalCollected / totalExpected) * 100)
                  : 0}
                %
              </span>
            </div>

            <div className="h-3 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{
                  width: `${
                    totalExpected ? (totalCollected / totalExpected) * 100 : 0
                  }%`,
                }}
              />
            </div>

            <div className="mt-3 flex justify-between text-xs text-gray-500">
              <span>Collected: {money(totalCollected)}</span>
              <span>Expected: {money(totalExpected)}</span>
            </div>
          </div>

          {/* Student fee records */}
          <div className="mb-8 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
            <div className="border-b border-gray-100 p-5">
              <div className="mb-5">
                <h2 className="font-semibold text-gray-900">
                  Student Fee Records
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  View student fee records and payment balances.
                </p>
              </div>

              <div className="flex flex-col gap-3 md:flex-row">
                <div className="relative flex-1">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search student name or admission number..."
                    className="w-full rounded-lg border border-gray-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
                >
                  <option>All Classes</option>
                  {studentClass.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
                >
                  <option>All Status</option>
                  <option>Paid</option>
                  <option>Part Payment</option>
                  <option>Unpaid</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-6 py-4">Student</th>
                    <th className="px-6 py-4">Class</th>
                    <th className="px-6 py-4">Total Fee</th>
                    <th className="px-6 py-4">Amount Paid</th>
                    <th className="px-6 py-4">Balance</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {loading && (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-gray-500">
                        Loading fee records...
                      </td>
                    </tr>
                  )}

                  {!loading &&
                    filteredFees.map((fee) => {
                      const balance = fee.totalFee - fee.amountPaid;
                      const status = getStatus(fee);

                      return (
                        <tr key={fee.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4">
                            <p className="font-medium text-gray-900">
                              {fee.studentName}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">
                              {fee.studentId}
                              {fee.term && ` · ${fee.term}`}
                              {fee.session && ` · ${fee.session}`}
                            </p>
                          </td>

                          <td className="px-6 py-4 text-gray-600">
                            {fee.className}
                          </td>

                          <td className="px-6 py-4 font-medium text-gray-800">
                            {money(fee.totalFee)}
                          </td>

                          <td className="px-6 py-4 text-green-600">
                            {money(fee.amountPaid)}
                          </td>

                          <td className="px-6 py-4 font-medium text-gray-800">
                            {money(balance)}
                          </td>

                          <td className="px-6 py-4">
                            <StatusBadge status={status} />
                          </td>

                          <td className="px-6 py-4">
                            {balance > 0 ? (
                              <button
                                onClick={() => openPaymentModal(fee)}
                                className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-100"
                              >
                                Record Payment
                              </button>
                            ) : (
                              <span className="text-xs font-medium text-green-600">
                                Completed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                  {!loading && filteredFees.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-gray-500">
                        No fee records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* Fee structure modal */}
      {showStructureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Fee Structure</h2>
              <button
                onClick={() => !structureLoading && setShowStructureModal(false)}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveStructure} className="space-y-5">
              {FEE_GROUPS.map((group) => (
                <div
                  key={group}
                  className="rounded-lg border border-gray-100 bg-gray-50 p-4"
                >
                  <div className="mb-3">
                    <p className="font-semibold text-gray-900">{group}</p>
                    <p className="text-xs text-gray-500">
                      {GROUP_DESCRIPTION[group]}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-700">
                        Old Student (₦)
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={structureForm[group].oldStudent}
                        onChange={(e) =>
                          updateStructureField(group, "oldStudent", e.target.value)
                        }
                        placeholder="Amount"
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-700">
                        New Student (₦)
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={structureForm[group].newStudent}
                        onChange={(e) =>
                          updateStructureField(group, "newStudent", e.target.value)
                        }
                        placeholder="Amount"
                        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <p className="text-xs text-gray-400">
                Changing these amounts only affects fee records you create afterwards.
                Existing records keep their original total.
              </p>

              {structureError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                  {structureError}
                </p>
              )}

              <button
                type="submit"
                disabled={structureLoading}
                className="flex w-full items-center justify-center rounded-lg bg-indigo-600 py-3 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {structureLoading ? "Saving..." : "Save Fee Structure"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Record payment modal */}
      {showPaymentModal && selectedFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Record Payment</h2>
              <button
                onClick={closePaymentModal}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mb-5 rounded-lg bg-gray-50 p-4">
              <p className="font-semibold text-gray-900">
                {selectedFee.studentName}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {selectedFee.studentId} · {selectedFee.className}
              </p>

              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Total fee</span>
                  <span className="font-medium text-gray-800">
                    {money(selectedFee.totalFee)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Paid so far</span>
                  <span className="font-medium text-green-600">
                    {money(selectedFee.amountPaid)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Outstanding balance</span>
                  <span className="font-bold text-orange-600">
                    {money(selectedFee.totalFee - selectedFee.amountPaid)}
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handlePayment} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Amount Paid (₦)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={paymentAmount}
                  onChange={(e) => {
                    setPaymentAmount(e.target.value);
                    setPaymentError("");
                  }}
                  placeholder="Part or full amount"
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPaymentAmount(
                      String(selectedFee.totalFee - selectedFee.amountPaid)
                    )
                  }
                  className="mt-2 text-xs font-medium text-indigo-600 hover:underline"
                >
                  Pay full balance
                </button>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500"
                >
                  {METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {paymentError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                  {paymentError}
                </p>
              )}

              <button
                type="submit"
                disabled={paymentLoading}
                className="flex w-full items-center justify-center rounded-lg bg-indigo-600 py-3 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {paymentLoading ? "Saving..." : "Save Payment"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add fee record modal */}
      {showFeeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                Add Student Fee Record
              </h2>
              <button
                onClick={closeFeeModal}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddFee} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Class
                </label>
                <select
                  value={newFee.className}
                  onChange={(e) => {
                    setFeeError("");
                    setNewFee({
                      ...newFee,
                      className: e.target.value,
                      studentIndex: "",
                    });
                  }}
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500"
                >
                  <option value="">Select Class</option>
                  {studentClass.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                {selectedGroup && (
                  <p className="mt-1.5 text-xs text-gray-400">
                    Fee group: {selectedGroup}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Student Name
                </label>
                <select
                  value={newFee.studentIndex}
                  onChange={(e) =>
                    setNewFee({ ...newFee, studentIndex: e.target.value })
                  }
                  disabled={!newFee.className || studentsLoading}
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-50 disabled:text-gray-400"
                >
                  <option value="">
                    {studentsLoading
                      ? "Loading students..."
                      : newFee.className
                      ? students.length
                        ? "Select Student"
                        : "No students in this class"
                      : "Select a class first"}
                  </option>
                  {students.map((item, i) => (
                    <option key={item._id || i} value={i}>
                      {item.fullname}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Student Type
                </label>
                <div className="flex items-center gap-3">
                  {(["old", "new"] as const).map((type) => {
                    const selected = newFee.studentType === type;
                    const amount = newFee.className
                      ? getFee(newFee.className, type)
                      : 0;

                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          setFeeError("");
                          setNewFee({ ...newFee, studentType: type });
                        }}
                        className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition ${
                          selected
                            ? "border-indigo-600 bg-indigo-600 text-white"
                            : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        {type === "old" ? "Old Student" : "New Student"}
                        <span
                          className={`mt-0.5 block text-xs ${
                            selected ? "text-indigo-100" : "text-gray-400"
                          }`}
                        >
                          {!newFee.className
                            ? "Select a class"
                            : amount > 0
                            ? money(amount)
                            : "Not set"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {newFee.studentType && (
                <div className="flex items-center justify-between rounded-lg bg-indigo-50 px-4 py-3 text-sm">
                  <span className="text-indigo-700">Total fee</span>
                  <span className="font-bold text-indigo-700">
                    {selectedAmount > 0 ? money(selectedAmount) : "Not set"}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Term
                  </label>
                  <select
                    value={newFee.term}
                    onChange={(e) =>
                      setNewFee({ ...newFee, term: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500"
                  >
                    {TERMS.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Session
                  </label>
                  <select
                    required
                    value={newFee.session}
                    onChange={(e) =>
                      setNewFee({ ...newFee, session: e.target.value })
                    }
                  
                    className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500"
                  >
                    <option value="">Select Session</option>
                    {session.map((item, i)=>(
                      <option key={i} value={item}>{item}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Initial Payment (₦){" "}
                  <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={newFee.amountPaid}
                  onChange={(e) =>
                    setNewFee({ ...newFee, amountPaid: e.target.value })
                  }
                  placeholder="0"
                  className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none focus:border-indigo-500"
                />
              </div>

              {feeError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                  {feeError}
                </p>
              )}

              <button
                type="submit"
                disabled={feeLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-3 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <Plus size={18} />
                {feeLoading ? "Saving..." : "Add Fee Record"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{title}</p>
        <div className={`rounded-lg p-3 ${color}`}>{icon}</div>
      </div>
      <h3 className="mt-4 text-xl font-bold text-gray-900">{value}</h3>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Paid: "bg-green-50 text-green-700",
    "Part Payment": "bg-orange-50 text-orange-700",
    Unpaid: "bg-red-50 text-red-700",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${styles[status]}`}
    >
      {status}
    </span>
  );
}