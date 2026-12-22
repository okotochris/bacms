'use client'
import { useState } from "react";
import Header from "../component/header";
import Navigation from "../component/navigation";
import { useRouter } from "next/navigation";

const ResultSetup = () => {
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");
  const [selectedSession, setSelectedSession] = useState("");
  const [active, setActive] = useState("Print Result");
  const [sidebarOpen, setSidebarOpen] = useState(false);
    const router = useRouter()

    const studentClass = [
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
  "PRE NURSERY",
];
    const session = ['2024/2025', '2025/2026', '2026/2027']
    const handleViewResults = () => {
        if (!selectedClass || !selectedTerm || !selectedSession) {
        alert("Please select class, term and academic session.");
        return;
        }
      
    sessionStorage.setItem('searchDetails', JSON.stringify({
        studentClass: selectedClass,
        session: selectedSession,
        term: selectedTerm,
    }))
    router.push(`print-result/view-results`);
    };

  return (
    <div className="w-full p-4 md:p-8 bg-gray-50 min-h-screen">
        <Navigation
            active={active}
            setActive={setActive}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
        />
        <div className="min-h-screen lg:ml-[260px]">

            <Header
                active={active}
                setSidebarOpen={setSidebarOpen}
            />

            {/* Page Header */}
            <div className="mb-8">
                <p className="text-gray-500 mt-2">
                Select the class, academic term and session to view and manage
                student&apos;s academic results.
                </p>
            </div>

            {/* Setup Card */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 max-w-5xl">

                {/* Card Header */}
                <div className="p-5 md:p-6 border-b border-gray-100">
                <div className="flex items-center gap-3">
                    <div className="bg-blue-100 text-blue-600 p-3 rounded-lg">
                    <span className="text-xl">📋</span>
                    </div>

                    <div>
                    <h2 className="text-lg font-semibold text-gray-800">
                        Result Setup
                    </h2>
                    <p className="text-sm text-gray-500">
                        Choose your preferred result category below.
                    </p>
                    </div>
                </div>
                </div>

                {/* Selection Form */}
                <div className="p-5 md:p-6">

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

                    {/* Class */}
                    <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Class <span className="text-red-500">*</span>
                    </label>

                    <select
                        value={selectedClass}
                        onChange={(e) => setSelectedClass(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    >
                        <option value="">Select class</option>
                        {studentClass.map((item, i) => (
                        <option key={i} value={item}>{item}</option>
                        ))}
                    </select>
                    </div>

                    {/* Term */}
                    <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Academic Term <span className="text-red-500">*</span>
                    </label>

                    <select
                        value={selectedTerm}
                        onChange={(e) => setSelectedTerm(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    >
                        <option value="">Select term</option>
                        <option value="First Term">FIRST TERM</option>
                        <option value="Second Term">SECOND TERM</option>
                        <option value="Third Term">THIRD TERM</option>
                    </select>
                    </div>

                    {/* Session */}
                    <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Academic Session <span className="text-red-500">*</span>
                    </label>

                    <select
                        value={selectedSession}
                        onChange={(e) => setSelectedSession(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    >
                        <option value="">Select session</option>
                        {session.map((item, i) => (
                        <option key={i} value={item}>{item}</option>
                        ))}
                    </select>
                    </div>

                </div>

                {/* Information */}
                <div className="mt-6 bg-blue-50 border border-blue-100 rounded-lg p-4 flex gap-3">
                    <span className="text-blue-600 text-lg">ℹ️</span>
                    <div>
                    <h3 className="text-sm font-semibold text-blue-800">
                        Before viewing results
                    </h3>
                    <p className="text-sm text-blue-700 mt-1">
                        Ensure you select the correct class, academic term and session.
                        The system will display the results that match your selection.
                    </p>
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="mt-7 flex flex-col sm:flex-row justify-end gap-3">
                    <button
                    type="button"
                    onClick={() => {
                        setSelectedClass("");
                        setSelectedTerm("");
                        setSelectedSession("");
                    }}
                    className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition"
                    >
                    Reset Selection
                    </button>

                    <button
                    type="button"
                    onClick={handleViewResults}
                    disabled={!selectedClass || !selectedTerm || !selectedSession}
                    className="px-7 py-3 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
                    >
                    <span>View Results</span>
                    <span>→</span>
                    </button>
                </div>

                </div>
            </div>

            {/* Footer Note */}
            <div className="mt-6 text-sm text-gray-500">
                <p>
                <strong>Note:</strong> Only results available for the selected
                class, term and academic session will be displayed.
                </p>
            </div>
        </div>
    </div>
  );
};

export default ResultSetup;
