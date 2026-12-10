import { useContext, useEffect, useState } from "react";
import { Users, X } from "lucide-react";
import { Link } from "react-router-dom";
import AccentBadge from "../components/AccentBadge";
import { AdminDataContext } from "../contexts/AdminDataContext";
import api from "../api";

const emptyAssignment = {
  name: "",
  affiliate: "",
  employees: [],
  station_staff: [],
  is_active: true,
};

const inputClass =
  "mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const labelClass =
  "block text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400";

export default function Affiliates() {
  const { adminData } = useContext(AdminDataContext);
  const [assignments, setAssignments] = useState([]);
  const [assignmentForm, setAssignmentForm] = useState(emptyAssignment);
  const [editingAssignmentId, setEditingAssignmentId] = useState(null);
  const [assignmentError, setAssignmentError] = useState("");
  const [savingAssignment, setSavingAssignment] = useState(false);

  const affiliates = adminData.affiliates || [];
  const users = adminData.users || [];

  const loadAssignments = async () => {
    try {
      const response = await api.get("api/site_admin/affiliate-assignments/");
      setAssignments(response.data || []);
    } catch (requestError) {
      console.error("Failed to load affiliate assignments:", requestError);
      setAssignmentError("Could not load employee assignments.");
    }
  };

  useEffect(() => {
    loadAssignments();
  }, []);

  useEffect(() => {
    if (!assignmentForm.affiliate && affiliates.length) {
      setAssignmentForm((current) => ({ ...current, affiliate: String(affiliates[0].id) }));
    }
  }, [affiliates, assignmentForm.affiliate]);

  const eligibleEmployees = users.filter((user) => (
    String(user.affiliate) === String(assignmentForm.affiliate) &&
    ["affiliate", "tour_guide", "staff", "station_staff", "driver", "ranger"].includes(user.role) &&
    user.is_active !== false &&
    user.is_archived !== true
  ));
  const eligibleScanners = users.filter((user) => (
    user.role === "station_staff" &&
    user.is_active !== false &&
    user.is_archived !== true
  ));

  const resetAssignmentForm = () => {
    setAssignmentForm({
      ...emptyAssignment,
      affiliate: affiliates.length ? String(affiliates[0].id) : "",
    });
    setEditingAssignmentId(null);
    setAssignmentError("");
  };

  const editAssignment = (assignment) => {
    setEditingAssignmentId(assignment.id);
    setAssignmentForm({
      name: assignment.name,
      affiliate: String(assignment.affiliate),
      employees: assignment.employees.map(String),
      station_staff: assignment.station_staff.map(String),
      is_active: assignment.is_active,
    });
    setAssignmentError("");
  };

  const saveAssignment = async (event) => {
    event.preventDefault();
    setAssignmentError("");
    setSavingAssignment(true);
    const payload = {
      ...assignmentForm,
      affiliate: Number(assignmentForm.affiliate),
      employees: assignmentForm.employees.map(Number),
      station_staff: assignmentForm.station_staff.map(Number),
    };
    try {
      if (editingAssignmentId) {
        await api.patch(`api/site_admin/affiliate-assignments/${editingAssignmentId}/`, payload);
      } else {
        await api.post("api/site_admin/affiliate-assignments/", payload);
      }
      await loadAssignments();
      resetAssignmentForm();
    } catch (requestError) {
      console.error("Failed to save affiliate assignment:", requestError);
      const data = requestError.response?.data;
      setAssignmentError(data?.detail || Object.entries(data || {})
        .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(" ") : value}`)
        .join(" | ") || "Could not save this assignment.");
    } finally {
      setSavingAssignment(false);
    }
  };

  const toggleAssignment = async (assignment) => {
    try {
      await api.patch(`api/site_admin/affiliate-assignments/${assignment.id}/`, {
        is_active: !assignment.is_active,
      });
      await loadAssignments();
    } catch (requestError) {
      console.error("Failed to update affiliate assignment:", requestError);
      setAssignmentError("Could not update this assignment.");
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-gray-800">
        <AccentBadge icon={Users}>Affiliates & Assignments</AccentBadge>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Affiliate records are created automatically when you add an affiliate user.
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="flex h-fit flex-col items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div>
            <h2 className="text-lg font-black text-gray-900 dark:text-gray-50">Create affiliate accounts from Users</h2>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              Add a user with the Affiliate role in User Management. A linked affiliate record is created automatically, and you can assign its employees and scanners below.
            </p>
          </div>
          <Link to="/users" className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-white hover:opacity-90">
            Open User Management
          </Link>
        </section>

        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
            <h2 className="font-black text-gray-900 dark:text-gray-50">Affiliates</h2>
            <span className="rounded-full bg-[var(--accent)]/10 px-3 py-1 text-xs font-bold text-[var(--accent)]">
              {affiliates.length}
            </span>
          </div>

          {affiliates.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
              No affiliate accounts yet. Create one from User Management.
            </p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {affiliates.map((affiliate) => (
                <article key={affiliate.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-gray-900 dark:text-gray-50">{affiliate.name}</h3>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {[affiliate.email, affiliate.phone].filter(Boolean).join(" · ") || "No contact details"}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Default rate: {affiliate.default_commission_rate == null
                        ? "Not set"
                        : `${affiliate.default_commission_rate}%`}
                      {affiliate.notes ? ` · ${affiliate.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${
                      affiliate.is_active
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                    }`}>
                      {affiliate.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <form
          onSubmit={saveAssignment}
          className="h-fit space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-gray-900 dark:text-gray-50">
              {editingAssignmentId ? "Edit employee assignment" : "Create employee assignment"}
            </h2>
            {editingAssignmentId && (
              <button type="button" onClick={resetAssignmentForm} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700" aria-label="Cancel assignment edit">
                <X size={18} />
              </button>
            )}
          </div>

          {assignmentError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{assignmentError}</p>}

          <label className={labelClass}>
            Assignment name
            <input
              className={inputClass}
              value={assignmentForm.name}
              onChange={(event) => setAssignmentForm({ ...assignmentForm, name: event.target.value })}
              maxLength={150}
              required
            />
          </label>

          <label className={labelClass}>
            Affiliate
            <select
              className={inputClass}
              value={assignmentForm.affiliate}
              onChange={(event) => setAssignmentForm({
                ...assignmentForm,
                affiliate: event.target.value,
                employees: [],
              })}
              required
            >
              <option value="">Select an affiliate</option>
              {affiliates.filter((affiliate) => affiliate.is_active).map((affiliate) => (
                <option key={affiliate.id} value={affiliate.id}>{affiliate.name}</option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            Employees (Ctrl/Cmd-click to select multiple)
            <select
              multiple
              className={`${inputClass} min-h-32`}
              value={assignmentForm.employees}
              onChange={(event) => setAssignmentForm({
                ...assignmentForm,
                employees: Array.from(event.target.selectedOptions, (option) => option.value),
              })}
            >
              {eligibleEmployees.map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.username} · {employee.role.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            Assigned station staff (Ctrl/Cmd-click to select multiple)
            <select
              multiple
              className={`${inputClass} min-h-28`}
              value={assignmentForm.station_staff}
              onChange={(event) => setAssignmentForm({
                ...assignmentForm,
                station_staff: Array.from(event.target.selectedOptions, (option) => option.value),
              })}
            >
              {eligibleScanners.map((scanner) => (
                <option key={scanner.id} value={scanner.id}>{scanner.username}</option>
              ))}
            </select>
          </label>

          <button type="submit" disabled={savingAssignment || !affiliates.length} className="w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-black text-white disabled:opacity-50">
            {savingAssignment ? "Saving..." : editingAssignmentId ? "Save assignment" : "Create assignment"}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="border-b border-gray-100 px-5 py-4 dark:border-gray-700">
            <h2 className="font-black text-gray-900 dark:text-gray-50">Employee assignments</h2>
          </div>
          {assignments.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">No employee assignments yet.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {assignments.map((assignment) => (
                <article key={assignment.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-900 dark:text-gray-50">{assignment.name}</h3>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{assignment.affiliate_name}</p>
                    <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">
                      Employees: {assignment.employee_names.join(", ") || "None"}<br />
                      Scanners: {assignment.station_staff_names.join(", ") || "None"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => editAssignment(assignment)} className="rounded-lg px-3 py-2 text-xs font-bold text-[var(--accent)] hover:bg-[var(--accent)]/10">Edit</button>
                    <button type="button" onClick={() => toggleAssignment(assignment)} className="rounded-lg px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700">
                      {assignment.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </div>
  );
}
