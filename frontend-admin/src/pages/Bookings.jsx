import { useContext, useState, useMemo, useEffect } from "react";
import { AdminDataContext } from "../contexts/AdminDataContext";
import { AdminBillingContext } from "../contexts/AdminBillingContext";
import moment from "moment";
import BookingTable from "../components/booking/BookingTable";
import BookingModal from "../components/booking/BookingModal";
import GuestModal from "../components/booking/GuestModal";
import MessageBox from "../components/booking/MessageBox";
import ImagePreview from "../components/booking/ImagePreview";
import YearMonthFilter from "../components/booking/YearMonthFilter";
import EventAssignModal from "../components/booking/EventAssignModal";
import BookingMessagesModal from "../components/booking/BookingMessagesModal";
import BillInfoModal from "../components/billing/BillInfoModal";
import { Ticket } from "lucide-react";
import AccentBadge from "../components/AccentBadge";
const STATUS_CHOICES = [
  { value: "pending", label: "Pending", color: "bg-yellow-500" },
  { value: "approved", label: "Approved", color: "bg-blue-600" },
  { value: "cancelled", label: "Cancelled", color: "bg-red-600" },
  { value: "completed", label: "Completed", color: "bg-green-600" },
  { value: "active", label: "Active", color: "bg-green-600" },
  { value: "rejected", label: "Rejected", color: "bg-red-600" },
];
const STATUS_BORDER_COLORS = {
  pending: "border-l-yellow-500",
  approved: "border-l-blue-600",
  cancelled: "border-l-red-600",
  completed: "border-l-emerald-600",
  active: "border-l-green-600",
  rejected: "border-l-rose-600",
};

// How many entries per page to size the min-height against.
// Keeps the table area stable whether a page has 1 row or a full page.
const ROW_HEIGHT_PX = 56; // approx height per table row, tune to your BookingTable styling
const HEADER_HEIGHT_PX = 44; // approx height of the table header row

export default function Bookings() {
  const {
    adminData,
    createItem,
    createItemWithResponse,
    updateItem,
    updateBookingGuests,
    loading,
  } = useContext(AdminDataContext);
  const { bills } = useContext(AdminBillingContext);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeBillId, setActiveBillId] = useState(null);
  const [guestModal, setGuestModal] = useState({ open: false, guests: [], bookingId: null });
  const [eventModal, setEventModal] = useState({ open: false, booking: null, validEvents: [] });
  const [messageBooking, setMessageBooking] = useState(null);
  const [editing, setEditing] = useState(null);
  const [messageBox, setMessageBox] = useState(null);
  const [activeTab, setActiveTab] = useState("all");
  const [yearFilter, setYearFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [form, setForm] = useState({
    tourist: "",
    package: "",
    check_in: moment().format("YYYY-MM-DDTHH:mm"),
    check_out: "",
    event: "",
    status: "pending",
    selected_activities: [],
  });
  const [search, setSearch] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [imagePreview, setImagePreview] = useState(null);

  const [showArchived, setShowArchived] = useState(false);

  // New state for bulk checkbox selection
  const [selectedIds, setSelectedIds] = useState([]);

  // Reset selection when switching views or tabs
  useEffect(() => {
    setSelectedIds([]);
  }, [showArchived, activeTab]);

  const bookingStatusStats = useMemo(() => {
    const now = moment();
    const visibleBookings = (adminData.bookings || []).filter(
      (booking) => Boolean(booking.is_archived) === showArchived
    );

    return STATUS_CHOICES.map((status) => {
      const matchingBookings = visibleBookings.filter(
        (booking) => booking.status === status.value
      );
      const countInPeriod = (period) => matchingBookings.filter((booking) => {
        const date = moment(booking.booking_date || booking.created_at);
        return date.isValid() && date.isSame(now, period);
      }).length;

      return {
        ...status,
        total: matchingBookings.length,
        today: countInPeriod("day"),
        month: countInPeriod("month"),
        year: countInPeriod("year"),
      };
    });
  }, [adminData.bookings, showArchived]);

  // -------------------- FILTERED BOOKINGS --------------------
  const filteredBookings = useMemo(() => {
    let data = adminData.bookings || [];

    data = data.filter((b) => !!b.is_archived === showArchived);

    if (activeTab !== "all") data = data.filter((b) => b.status === activeTab);
    if (yearFilter) data = data.filter((b) => moment(b.booking_date).year() === parseInt(yearFilter));
    if (monthFilter) data = data.filter((b) => moment(b.booking_date).month() + 1 === parseInt(monthFilter));
    if (search) data = data.filter((b) => b.tourist_name?.toLowerCase().includes(search.toLowerCase()));

    data.sort((a, b) => new Date(b.booking_date) - new Date(a.booking_date));
    return data;
  }, [search, adminData.bookings, activeTab, yearFilter, monthFilter, showArchived]);

  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * entriesPerPage;
    return filteredBookings.slice(start, start + entriesPerPage);
  }, [filteredBookings, currentPage, entriesPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / entriesPerPage));

  // Clamp currentPage if filters shrink the result set below it
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  // -------------------- PAGE NUMBERS --------------------
  // Builds a compact page list with ellipses, e.g. 1 ... 4 5 [6] 7 8 ... 20
  const pageNumbers = useMemo(() => {
    const pages = [];
    const delta = 1; // how many neighbors to show around currentPage
    const range = [];

    for (let i = Math.max(2, currentPage - delta); i <= Math.min(totalPages - 1, currentPage + delta); i++) {
      range.push(i);
    }

    if (currentPage - delta > 2) {
      pages.push(1, "...");
    } else {
      pages.push(1);
    }

    pages.push(...range);

    if (currentPage + delta < totalPages - 1) {
      pages.push("...", totalPages);
    } else if (totalPages > 1) {
      pages.push(totalPages);
    }

    return [...new Set(pages)];
  }, [currentPage, totalPages]);

  // -------------------- HANDLERS --------------------

  // Bulk action for checkboxes
  const handleBulkAction = async () => {
    const actionText = showArchived ? "restore" : "archive";
    if (!confirm(`Are you sure you want to ${actionText} ${selectedIds.length} selected bookings?`)) return;

    const promises = selectedIds.map(id => {
      const booking = adminData.bookings.find(b => b.id === id);
      return updateItem("bookings", id, {
        ...booking,
        is_archived: !showArchived,
        read_byStaff: true
      });
    });

    await Promise.all(promises);
    setSelectedIds([]); // Clear selection after action
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      tourist: "",
      package: "",
      check_in: moment().format("YYYY-MM-DDTHH:mm"),
      check_out: "",
      event: "",
      status: "pending",
      selected_activities: [],
    });
    setIsModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item.id);
    setForm({
      tourist: item.tourist ? String(item.tourist) : "",
      package: item.package ? String(item.package) : "",
      check_in: item.check_in ? moment(item.check_in).format("YYYY-MM-DDTHH:mm") : "",
      check_out: item.check_out ? moment(item.check_out).format("YYYY-MM-DDTHH:mm") : "",
      event: item.event ? String(item.event) : "",
      status: item.status || "pending",
      selected_activities: (item.selected_activities || []).map(String),
    });
    setIsModalOpen(true);
  };

  const handleSave = async (payload) => {
    if (editing) return updateItem("bookings", editing, payload);
    return createItem("bookings", payload);
  };

  const handleArchive = async (id) => {
    const booking = adminData.bookings.find((b) => b.id === id);
    if (!booking) return;

    await updateItem("bookings", id, {
      ...booking,
      is_archived: !booking.is_archived,
      read_byStaff: true
    });
  };

  const handleStatusChange = (bookingId, newStatus) => {
    const booking = adminData.bookings.find((b) => b.id === bookingId);
    if (!booking) return;

    if (["approved", "active"].includes(newStatus)) {
      const pkg = adminData.packages.find((item) => String(item.id) === String(booking.package));
      const event = adminData.events.find((item) => String(item.id) === String(booking.event));
      const warnings = [];
      if (pkg?.requires_tour_guide && !event?.assigned_guide) {
        warnings.push("Assign a tour guide to the event first.");
      }
      if (
        (pkg?.requires_permit || event?.requires_permit) &&
        !(booking.permit_requests || []).length
      ) {
        warnings.push("A permit request is required first.");
      }
      if (warnings.length) {
        setMessageBox({
          warningOnly: true,
          text: `This booking cannot be ${newStatus}: ${warnings.join(" ")}`,
          onConfirm: () => setMessageBox(null),
        });
        return;
      }
    }

    setMessageBox({
      text: `Set status to "${newStatus}"?`,
      onConfirm: async () => {
        const updatedBooking = { ...booking, status: newStatus, read_byStaff: true };
        await updateItem("bookings", bookingId, updatedBooking);
        setMessageBox(null);
      },
      onCancel: () => setMessageBox(null),
    });
  };

  const openAssignEvent = (booking) => {
    if (!booking.package) return;
    const validEvents = (adminData.events || []).filter((ev) => {
      if (String(ev.package) !== String(booking.package)) return false;
      if (ev.is_archived || ev.is_active === false) return false;
      if (ev.is_full && String(ev.id) !== String(booking.event)) return false;
      const eventStart = moment(ev.start_date);
      const eventEnd = moment(ev.end_date);
      const checkIn = moment(booking.check_in).startOf("day");
      const checkOut = moment(booking.check_out || booking.check_in).endOf("day");
      return eventStart.isSameOrBefore(checkOut.clone().add(3, "days")) &&
        eventEnd.isSameOrAfter(checkIn.clone().subtract(3, "days"));
    });
    setEventModal({ open: true, booking, validEvents });
  };

  const assignEventToBooking = async (event) => {
    if (!eventModal.booking) return false;
    return updateItem("bookings", eventModal.booking.id, {
      event: event.id,
      read_byStaff: true,
    });
  };

  const openBillForBooking = (bookingId) => {
    const bill = bills.find(
      (item) => String(item.booking_id ?? item.booking) === String(bookingId)
    );
    if (bill) setActiveBillId(bill.id);
  };
  const activeBill = bills.find((bill) => bill.id === activeBillId);

  if (loading) return <div>Loading bookings...</div>;

  return (
    <div>
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 mb-4 w-full">
  
  {/* ROW 1: Page Title (Left) & Actions (Right) */}
  <div className="flex items-center justify-between w-full bg-white rounded-xl shadow p-4 dark:bg-gray-800">
    <AccentBadge icon={Ticket}>Booking Management</AccentBadge>

    <div className="flex gap-2 items-center">
      {/* BULK RESTORE/ARCHIVE BUTTON */}
      {selectedIds.length > 0 && (
        <button
          onClick={handleBulkAction}
          className={`px-4 py-2 rounded-lg text-sm font-bold shadow-md transition-all ${
            showArchived
              ? "bg-green-600 hover:bg-green-700 text-white"
              : "bg-red-600 hover:bg-red-700 text-white"
          }`}
        >
          {showArchived ? `Restore (${selectedIds.length})` : `Archive (${selectedIds.length})`}
        </button>
      )}

      <button
        onClick={() => { setShowArchived(!showArchived); setCurrentPage(1); }}
        className={`text-sm px-3 py-2 rounded-lg text-sm font-medium border transition ${
          showArchived ? "bg-gray-800 dark:bg-white dark:text-gray-900 text-white border-gray-800" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-900 dark:text-white"
        }`}
      >
        {showArchived ? "View Active" : "View Archive"}
      </button>

      <button onClick={openCreate} className="px-3 py-2 bg-blue-600 text-white rounded-lg whitespace-nowrap text-sm">
        + Add Booking
      </button>
    </div>
  </div>

  {/* ROW 2: Booking's Today Counter */}
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4 w-full">
  {bookingStatusStats.map((stat) => (
    <button
      key={stat.value}
      type="button"
      aria-pressed={activeTab === stat.value}
      onClick={() => {
        setActiveTab(activeTab === stat.value ? "all" : stat.value);
        setCurrentPage(1);
      }}
      className={`min-w-0 rounded-xl border-l-4 bg-white p-4 text-left shadow transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 dark:bg-gray-800 ${
        STATUS_BORDER_COLORS[stat.value]
      } ${activeTab === stat.value ? "ring-2 ring-[var(--accent)]/50" : ""}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold text-gray-700 dark:text-white">
          {stat.label}
        </h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${stat.color}`}>
          {stat.total}
        </span>
      </div>
      <div className="flex items-center justify-between border-t border-gray-100 pt-2 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-300">
        <span title="Today">T: <strong className="text-gray-900 dark:text-white">{stat.today}</strong></span>
        <span aria-hidden="true">|</span>
        <span title="This month">M: <strong className="text-gray-900 dark:text-white">{stat.month}</strong></span>
        <span aria-hidden="true">|</span>
        <span title="This year">Y: <strong className="text-gray-900 dark:text-white">{stat.year}</strong></span>
      </div>
    </button>
  ))}
</div>

  {/* ROW 3: Filters (Search, Dropdowns, and Year/Month Filter) */}
  <div className="dark:bg-gray-800 flex flex-wrap items-center justify-between gap-4 w-full bg-white rounded-xl shadow p-4">
    <div className="flex flex-wrap gap-2 items-center text-slate-600">
      <input
        type="text"
        placeholder="Search by tourist..."
        value={search}
        onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
        className="border dark:bg-gray-700 dark:text-gray-50 dark:border-gray-800 border-gray-300 text-gray-700 text-sm p-2 rounded-lg outline-none focus:border-blue-500 placeholder-gray-400"
      />

      {/* STATUS FILTER DROPDOWN */}
      <select
        value={activeTab}
        onChange={(e) => { setActiveTab(e.target.value); setCurrentPage(1); }}
        className="border dark:bg-gray-700 dark:text-gray-50 dark:border-gray-800 border-gray-300 text-gray-700 text-sm p-2 rounded-lg outline-none focus:border-blue-500 placeholder-gray-400"
      >
        <option value="all">All</option>
        {STATUS_CHOICES.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>

      <select
        value={entriesPerPage}
        onChange={(e) => { setEntriesPerPage(parseInt(e.target.value)); setCurrentPage(1); }}
        className="border dark:bg-gray-700 dark:text-gray-50 border-gray-300 dark:border-gray-800 text-gray-700 text-sm p-2 rounded-lg outline-none focus:border-blue-500 placeholder-gray-400 px-6"
      >
        {[5, 10, 25, 50].map((n) => (
          <option key={n} value={n}>{n} per page</option>
        ))}
      </select>
    </div>

    {/* Custom Date Filters */}
    <YearMonthFilter
      year={yearFilter}
      month={monthFilter}
      setYear={setYearFilter}
      setMonth={setMonthFilter}
      setCurrentPage={setCurrentPage}
    />
  </div>

</div>

    

      {/* Fixed-height wrapper so the page doesn't jump as row count changes per page */}
      <div
   
        className="flex flex-col"
      >
        <BookingTable
          bookings={paginatedBookings}
          entriesPerPage={entriesPerPage}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          statusChoices={STATUS_CHOICES}
          statusColors={{
            pending: "bg-yellow-500 text-white",
            approved: "bg-blue-600 text-white",
            cancelled: "bg-red-600 text-white",
            completed: "bg-green-600 text-white",
            active: "bg-green-600 text-white",
            rejected: "bg-red-600 text-white",
          }}
          openEdit={openEdit}
          handleArchive={handleArchive}
          handleStatusChange={handleStatusChange}
          setGuestModal={setGuestModal}
          currentPage={currentPage}
          totalPages={totalPages}
          setCurrentPage={setCurrentPage}
          openAssignEvent={openAssignEvent}
          onOpenBill={openBillForBooking}
          openMessages={setMessageBooking}
        />
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-between mt-4">
        <p className="text-sm text-gray-500">
          Showing page <span className="font-medium text-black dark:text-white">{currentPage}</span> of{" "}
          <span className="font-medium text-black dark:text-white">{totalPages}</span>
          {" "}({filteredBookings.length} total)
        </p>
        <div className="flex gap-1 items-center">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className={`px-3 py-2 rounded-lg text-sm font-medium border transition ${
              currentPage === 1
                ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed dark:bg-gray-500 dark:text-gray-200 dark:border-gray-800"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-50 dark:border-gray-800"
            }`}
          >
            Previous
          </button>

          {pageNumbers.map((p, idx) =>
            p === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-2 text-sm text-gray-400 select-none">
                ...
              </span>
            ) : (
              <button
                key={p}
                onClick={() => setCurrentPage(p)}
                className={`min-w-[2.25rem] px-3 py-2 rounded-lg text-sm font-medium border transition ${
                  p === currentPage
                    ? " text-white  bg-[var(--accent)] dark:text-gray-200 dark:border-gray-800"
                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-50 dark:border-gray-800"
                }`}
              >
                {p}
              </button>
            )
          )}

          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className={`px-3 py-2 rounded-lg text-sm font-medium border transition ${
              currentPage === totalPages
                ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed dark:bg-gray-500 dark:text-gray-200 dark:border-gray-800"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-700 dark:text-gray-50 dark:border-gray-800"
            }`}
          >
            Next
          </button>
        </div>
      </div>

      {/* Modals */}
      <BookingModal
        isOpen={isModalOpen}
        close={() => setIsModalOpen(false)}
        form={form}
        setForm={setForm}
        handleSave={handleSave}
        editing={editing}
        users={adminData.users}
        packages={adminData.packages}
        activities={adminData.activities}
        events={adminData.events}
        statusChoices={STATUS_CHOICES}
      />

      <GuestModal
        guestModal={guestModal}
        setGuestModal={setGuestModal}
        saveGuests={updateBookingGuests}
      />

      {messageBooking && (
        <BookingMessagesModal
          booking={messageBooking}
          onClose={() => setMessageBooking(null)}
        />
      )}

      <EventAssignModal
        eventModal={eventModal}
        setEventModal={setEventModal}
        assignEvent={assignEventToBooking}
        createItemWithResponse={createItemWithResponse}
        qualifications={adminData.qualifications}
        permitTypes={adminData.permit_types}
        guides={(adminData.users || []).filter((user) => user.role === "tour_guide")}
        allEvents={adminData.events || []}
      />

      {activeBill && (
        <BillInfoModal
          bill={activeBill}
          onClose={() => setActiveBillId(null)}
        />
      )}

      <MessageBox messageBox={messageBox} setMessageBox={setMessageBox} />
      <ImagePreview image={imagePreview} close={() => setImagePreview(null)} />
    </div>
  );
}