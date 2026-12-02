"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Ban,
  Search,
  UserX,
  AlertCircle,
  RefreshCw,
  Trash2,
  X,
  CheckCircle2,
  Plus,
  ChevronDown,
} from "lucide-react";
import Navigation from "../component/navigation";
import Header from "../component/header";

/* -------------------------------------------------------------------------- */
/*  Config – change these to match your backend                               */
/* -------------------------------------------------------------------------- */
const BASE_URL = process.env.NEXT_PUBLIC_URL;

// GET    API_URL                          -> blocked students
// DELETE API_URL/:id                      -> delete a student
// POST   API_URL        { studentId, reason } -> add a student to the blacklist
const API_URL = `${BASE_URL}/api/blacklist`;

// GET CLASS_STUDENTS_URL?className=Primary 1 -> all students in that class


// Classes shown in the "Select class" dropdown. Edit to match your school.
const CLASSES = [
   "SS 3", "SS 2", "SS 1",
  "JSS 3", "JSS 2", "JSS 1",
  'BASIC 6', 'BASIC 5', 'BASIC 4', 'BASIC 3', 'BASIC 2', 'BASIC 1',
  'NURSERY 3', 'NURSERY 2', 'NURSERY 1', 'PRE NURSERY'
];
/* -------------------------------------------------------------------------- */

type BlockedStudent = {
  _id?: string;
  fullname?: string;
  studentName?: string;
  studentId?: string;
  className?: string;

  blacklist:{
    reason:string,
    status:boolean
  }

  updatedAt?: string;
  image?: {
    profileImage?: string;
  };
};

const getName = (s: BlockedStudent) =>
  s.fullname || s.studentName || "Unnamed student";

const isBlocked = (s: BlockedStudent) =>
  (s.blacklist.status || "") === true;

const formatDate = (value?: string) => {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};

function Avatar({
  student,
  size = "w-10 h-10",
  text = "text-sm",
}: {
  student: BlockedStudent;
  size?: string;
  text?: string;
}) {
  const name = getName(student);
  const photo = student.image?.profileImage;

  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo}
      alt={name}
      className={`${size} rounded-full object-cover bg-slate-100`}
    />
  ) : (
    <div
      className={`${size} ${text} rounded-full bg-slate-100 text-slate-500 flex items-center justify-center font-bold`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export default function BlacklistPage() {
  const [students, setStudents] = useState<BlockedStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [active, setActive] = useState("Blacklist");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState("");

  // View / delete state
  const [viewing, setViewing] = useState<BlockedStudent | null>(null);
  const [deleting, setDeleting] = useState<BlockedStudent | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Add-to-blacklist state
  const [addOpen, setAddOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState("");
  const [classStudents, setClassStudents] = useState<BlockedStudent[]>([]);
  const [classLoading, setClassLoading] = useState(false);
  const [classError, setClassError] = useState("");
  const [classSearch, setClassSearch] = useState("");
  const [pickedStudent, setPickedStudent] = useState<BlockedStudent | null>(null);
  const [reason, setReason] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState("");

  // Request to the backend: Student.find({ status: "block" })
  useEffect(() => {
    const controller = new AbortController();

    const loadBlacklist = async () => {
      try {
        setLoading(true);
        setError("");

        const res = await fetch(API_URL, {
          signal: controller.signal,
          credentials: "include",
        });

        if (!res.ok) throw new Error("Unable to load blacklisted students");

        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : data.students || data.data || [];

        setStudents(Array.isArray(list) ? list : []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
          setStudents([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadBlacklist();
    return () => controller.abort();
  }, [reloadKey]);

  // When a class is selected, get the students in that class
  useEffect(() => {
    if (!addOpen || !selectedClass) {
      setClassStudents([]);
      return;
    }

    const controller = new AbortController();

    const loadClassStudents = async () => {
      try {
        setClassLoading(true);
        setClassError("");
        setClassStudents([]);

        const res = await fetch(
          `${process.env.NEXT_PUBLIC_URL}/api/all-studentClass/${encodeURIComponent(selectedClass)}`,
          { signal: controller.signal, credentials: "include" }
        );

        if (!res.ok) throw new Error("Unable to load students in this class");

        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : data.students || data.data || [];

        setClassStudents(Array.isArray(list) ? list : []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setClassError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setClassLoading(false);
      }
    };

    loadClassStudents();
    return () => controller.abort();
  }, [addOpen, selectedClass]);

  const closeAdd = () => {
    if (addLoading) return;
    setAddOpen(false);
    setSelectedClass("");
    setClassStudents([]);
    setClassSearch("");
    setPickedStudent(null);
    setReason("");
    setAddError("");
    setClassError("");
  };

  // Close modals with the Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!deleteLoading) {
        setViewing(null);
        setDeleting(null);
      }
      if (!addLoading) closeAdd();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleteLoading, addLoading]);

  // Hide the success message after a few seconds
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;

    return students.filter((s) =>
      [s.fullname, s.studentName, s.studentId, s.className]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    );
  }, [students, search]);

  const filteredClassStudents = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classStudents;

    return classStudents.filter((s) =>
      [s.fullname, s.studentName, s.studentId]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q))
    );
  }, [classStudents, classSearch]);

  const confirmAdd = async () => {
    if (!pickedStudent?._id) {
      setAddError("Select a student first.");
      return;
    }

    try {
      setAddLoading(true);
      setAddError("");

      const res = await fetch(API_URL, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: pickedStudent._id,
          reason: reason.trim(),
        }),
      });

      if (!res.ok) {
        let message = "Unable to add student to the blacklist";
        try {
          const data = await res.json();
          if (data?.message) message = data.message;
        } catch {}
        throw new Error(message);
      }

     const added: BlockedStudent = {
        ...pickedStudent,
        blacklist: {
            ...pickedStudent.blacklist,
            status: true,
            reason: reason.trim(),
        },
        updatedAt: new Date().toISOString(),
        };

      setStudents((prev) => [
        added,
        ...prev.filter((s) => s._id !== added._id),
      ]);
      setNotice(`${getName(pickedStudent)} was added to the blacklist.`);

      // reset and close
      setAddOpen(false);
      setSelectedClass("");
      setClassStudents([]);
      setClassSearch("");
      setPickedStudent(null);
      setReason("");
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setAddLoading(false);
    }
  };

  const openDelete = (student: BlockedStudent) => {
    setDeleteError("");
    setDeleting(student);
  };

  const confirmDelete = async () => {
    if (!deleting?._id) {
      setDeleteError("This student has no id and cannot be deleted.");
      return;
    }

    try {
      setDeleteLoading(true);
      setDeleteError("");

      const res = await fetch(`${API_URL}/${deleting._id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!res.ok) {
        let message = "Unable to delete student";
        try {
          const data = await res.json();
          if (data?.message) message = data.message;
        } catch {}
        throw new Error(message);
      }

      setStudents((prev) => prev.filter((s) => s._id !== deleting._id));
      setNotice(`${getName(deleting)} was deleted.`);
      setDeleting(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleteLoading(false);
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

        <main className="p-4 md:p-8 space-y-6">
          {/* Heading */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                <Ban size={23} />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Blacklist</h1>
                <p className="text-sm text-slate-500 mt-1">
                  Students who are currently blocked.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-red-600 bg-red-50 px-3 py-2 rounded-lg">
                {students.length} blocked
              </span>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                disabled={loading}
                className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 px-3 py-2 rounded-lg transition"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="flex items-center gap-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg transition"
              >
                <Plus size={15} />
                Add to Blacklist
              </button>
            </div>
          </div>

          {/* Success notice */}
          {notice && (
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm">
              <CheckCircle2 size={17} className="shrink-0" />
              {notice}
            </div>
          )}

          {/* Search */}
          <div className="relative max-w-md">
            <Search
              size={17}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, ID or class"
              className="w-full bg-white border border-slate-200 rounded-xl pl-11 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {/* Content */}
          {loading ? (
            <div className="bg-white border border-slate-100 rounded-2xl p-16 text-center">
              <div className="w-9 h-9 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-slate-500">Loading blacklist...</p>
            </div>
          ) : error ? (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 rounded-2xl p-5 text-sm">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white border border-slate-100 rounded-2xl p-10 sm:p-16 text-center">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center mb-5">
                <UserX size={30} className="text-slate-400" />
              </div>
              <h2 className="text-lg font-bold text-slate-800">
                {search ? "No matching students" : "No blocked students"}
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-2 leading-relaxed">
                {search
                  ? "Try a different name, ID or class."
                  : "Students you block will appear on this list."}
              </p>
              {!search && (
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="inline-flex items-center gap-2 mt-6 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 px-5 py-3 rounded-xl transition"
                >
                  <Plus size={16} />
                  Add to Blacklist
                </button>
              )}
            </div>
          ) : (
            <section className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[760px]">
                  <thead className="bg-slate-50">
                    <tr className="text-xs text-slate-500">
                      <th className="px-6 py-4 font-semibold">Student</th>
                      <th className="px-6 py-4 font-semibold">Class</th>
                      <th className="px-6 py-4 font-semibold">Reason</th>
                      <th className="px-6 py-4 font-semibold">Blocked on</th>
                      <th className="px-6 py-4 font-semibold">Status</th>
                      <th className="px-6 py-4 font-semibold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filtered.map((student, index) => (
                      <tr
                        key={student._id || student.studentId || index}
                        className="border-t border-slate-100 hover:bg-slate-50/70 transition"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar student={student} />
                            <span className="text-sm font-semibold text-slate-800">
                              {getName(student)}
                            </span>
                          </div>
                        </td>

                        
                        <td className="px-6 py-4 text-sm text-slate-600">
                          {student.className || "—"}
                        </td>

                        <td className="px-6 py-4 text-sm text-slate-500 max-w-[220px]">
                          {student.blacklist.reason || "—"}
                        </td>

                        <td className="px-6 py-4 text-sm text-slate-500 whitespace-nowrap">
                          {formatDate(student.updatedAt)}
                        </td>

                        <td className="px-6 py-4">
                          <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-red-50 text-red-600">
                            Blocked
                          </span>
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                        
                            <button
                              type="button"
                              onClick={() => openDelete(student)}
                              title="Delete"
                              aria-label={`Delete ${getName(student)}`}
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-red-600 bg-red-50 hover:bg-red-100 transition"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 text-xs text-slate-400">
                Showing {filtered.length} of {students.length} blocked student
                {students.length === 1 ? "" : "s"}
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Add to blacklist modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={closeAdd}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="font-bold text-slate-900">Add to Blacklist</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Choose a class, then pick the student.
                </p>
              </div>
              <button
                type="button"
                onClick={closeAdd}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Step 1: class */}
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  1. Select class
                </label>
                <div className="relative mt-2">
                  <select
                    value={selectedClass}
                    onChange={(e) => {
                      setSelectedClass(e.target.value);
                      setPickedStudent(null);
                      setClassSearch("");
                      setAddError("");
                    }}
                    className="appearance-none w-full bg-white border border-slate-200 rounded-xl px-4 py-3 pr-10 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="">Choose a class</option>
                    {CLASSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={17}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                </div>
              </div>

              {/* Step 2: student */}
              {selectedClass && (
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    2. Select student
                  </label>

                  {classLoading ? (
                    <div className="border border-slate-100 rounded-xl py-10 text-center mt-2">
                      <div className="w-7 h-7 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mx-auto mb-2" />
                      <p className="text-xs text-slate-500">
                        Loading students...
                      </p>
                    </div>
                  ) : classError ? (
                    <div className="flex items-start gap-2 bg-red-50 text-red-600 rounded-xl p-4 text-xs mt-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      {classError}
                    </div>
                  ) : classStudents.length === 0 ? (
                    <div className="border border-slate-100 rounded-xl py-10 text-center mt-2">
                      <UserX size={26} className="mx-auto text-slate-300 mb-2" />
                      <p className="text-xs text-slate-500">
                        No students found in {selectedClass}.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="relative mt-2">
                        <Search
                          size={15}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                          type="text"
                          value={classSearch}
                          onChange={(e) => setClassSearch(e.target.value)}
                          placeholder="Search name or ID"
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-100"
                        />
                      </div>

                      <div className="mt-3 max-h-60 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
                        {filteredClassStudents.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-6">
                            No matching students.
                          </p>
                        ) : (
                          filteredClassStudents.map((s, i) => {
                            const blocked = isBlocked(s);
                            const picked =
                              !!pickedStudent && pickedStudent._id === s._id;

                            return (
                              <button
                                key={s._id || s.studentId || i}
                                type="button"
                                disabled={blocked}
                                onClick={() => {
                                  setPickedStudent(s);
                                  setAddError("");
                                }}
                                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition ${
                                  picked
                                    ? "bg-indigo-50"
                                    : "bg-white hover:bg-slate-50"
                                } ${blocked ? "opacity-50 cursor-not-allowed" : ""}`}
                              >
                                <Avatar student={s} size="w-9 h-9" text="text-xs" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-slate-800 truncate">
                                    {getName(s)}
                                  </p>
                                  <p className="text-xs text-slate-400">
                                    {s.studentId || "No ID"}
                                  </p>
                                </div>
                                {blocked ? (
                                  <span className="text-[11px] font-bold text-red-600 bg-red-50 px-2.5 py-1 rounded-full">
                                    Already blocked
                                  </span>
                                ) : picked ? (
                                  <CheckCircle2
                                    size={18}
                                    className="text-indigo-600 shrink-0"
                                  />
                                ) : null}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Step 3: reason */}
              {pickedStudent && (
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    3. Reason{" "}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    maxLength={300}
                    placeholder={`Why is ${getName(pickedStudent)} being blocked?`}
                    className="mt-2 w-full border border-slate-200 rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-100 resize-none"
                  />
                </div>
              )}

              {addError && (
                <p className="flex items-start gap-2 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  {addError}
                </p>
              )}
            </div>

            <div className="flex gap-3 px-6 pb-6">
              <button
                type="button"
                disabled={addLoading}
                onClick={closeAdd}
                className="flex-1 border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 font-semibold text-sm rounded-xl py-3 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pickedStudent || addLoading}
                onClick={confirmAdd}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl py-3 transition"
              >
                {addLoading ? "Adding..." : "Add to Blacklist"}
              </button>
            </div>
          </div>
        </div>
      )}

    
      {/* Delete confirmation modal */}
      {deleting && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => !deleteLoading && setDeleting(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-4">
              <Trash2 size={26} />
            </div>

            <h2 className="font-bold text-slate-900">Delete this student?</h2>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
              <span className="font-semibold text-slate-700">
                {getName(deleting)}
              </span>{" "}
              will be removed from blacklist. 
            </p>

            {deleteError && (
              <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 mt-4">
                {deleteError}
              </p>
            )}

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeleting(null)}
                className="flex-1 border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 font-semibold text-sm rounded-xl py-3 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={confirmDelete}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-sm rounded-xl py-3 transition"
              >
                {deleteLoading ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}