// src/contexts/AdminDataContext.jsx
import React, {
  createContext,
  useEffect,
  useState,
  useContext,
  useCallback,
  useRef,
} from "react";
import api from "../api";
import { showGlobalMessage } from "../utils/globalMessages";
import { AuthContext } from "./AuthContext";

export const AdminDataContext = createContext();

const READ_ONLY_MODELS = ["audit_logs"];
const FRONTEND_BLOCKED_MODELS = ["notifications"];

export const AdminDataProvider = ({ children }) => {
  const { authTokens } = useContext(AuthContext);
  const mountedRef = useRef(true);

  const [adminData, setAdminData] = useState({
    users: [],
    bookings: [],
    guests: [],
    permits: [],
    permit_templates: [],
    packages: [],
    activities: [],
    events: [],
    qrcodes: [],
    reports: [],
    notifications: [],
    audit_logs: [],
    qualifications: [],
    permit_types: [],
    stations: [],
    faqs: [],
    information: [],
    system_settings: [],
    site_configuration: [],
    event_station_checks: [],

    // Billing
    bills: [],
    bill_items: [],
    bill_templates: [],
    fee_types: [],
    affiliates: [],
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  /**
   * Helper: Converts state keys (underscores) to backend URL paths (hyphens)
   * e.g., 'audit_logs' -> 'audit-logs'
   */
  const getUrlModel = (model) => {
    const mapping = {
      // Add explicit overrides here if any model name varies significantly from the URL
      "qrcodes": "qrcodes",
    };
    return mapping[model] || model.replace(/_/g, "-");
  };

  // ========================================================
  // LOAD ADMIN DATA
  // ========================================================
  const loadAdminData = useCallback(async () => {
    if (!authTokens?.access) {
      setLoading(false);
      return;
    }

    try {
      const response = await api.get("api/site_admin/all-data/");
      if (!mountedRef.current) return;

      const data = response.data || {};

      setAdminData((prev) => ({
        ...prev,
        ...data,
      }));
    } catch (error) {
      console.error("Failed to load admin data:", error);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [authTokens]);

  // ========================================================
  // POLLING (Every 5 seconds)
  // ========================================================
  useEffect(() => {
    mountedRef.current = true;
    loadAdminData();

    const interval = setInterval(loadAdminData, 5000);

    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [loadAdminData]);

  // ========================================================
  // CREATE
  // ========================================================
  const createItemWithResponse = async (model, data) => {
    if (READ_ONLY_MODELS.includes(model)) {
      console.warn(`${model} is read-only.`);
      return null;
    }

    if (FRONTEND_BLOCKED_MODELS.includes(model)) {
      console.warn(`${model} must be handled via specific backend logic.`);
      return null;
    }

    try {
      const urlModel = getUrlModel(model);
      const endpoint = model === "reports" ? "api/reports/" : `api/site_admin/${urlModel}/`;
      const response = await api.post(endpoint, data);
      await loadAdminData();
      return response.data;
    } catch (error) {
      console.error(`Failed to create ${model}:`, error);
      showGlobalMessage(
        error.response?.data?.detail || `Failed to create ${model}. Please try again.`,
        "error",
        error
      );
      return null;
    }
  };

  const createItem = async (model, data) =>
    Boolean(await createItemWithResponse(model, data));

  // ========================================================
  // UPDATE (PATCH)
  // ========================================================
  const updateItem = async (model, id, data) => {
    if (READ_ONLY_MODELS.includes(model)) {
      console.warn(`${model} is read-only.`);
      return false;
    }

    // Special case for Notifications mark-read
    if (model === "notifications") {
      try {
        await api.patch(
          `api/site_admin/notifications/${id}/mark-read/`,
          {}
        );
        await loadAdminData();
        return true;
      } catch (error) {
        console.error("Failed to mark notification:", error);
        return false;
      }
    }

    try {
      const urlModel = getUrlModel(model);
      const endpoint = model === "reports"
        ? `api/reports/${id}/`
        : `api/site_admin/${urlModel}/${id}/`;
      await api.patch(endpoint, data);
      await loadAdminData();
      return true;
    } catch (error) {
      console.error(`Failed to update ${model}:`, error);
      const responseData = error.response?.data;
      const detail = responseData?.detail ||
        Object.values(responseData || {}).flat().join(" ") ||
        `Failed to update ${model}.`;
      showGlobalMessage(detail, "warning", error);
      return false;
    }
  };

  // ========================================================
  // DELETE
  // ========================================================
  const deleteItem = async (model, id) => {
    if (READ_ONLY_MODELS.includes(model)) {
      console.warn(`${model} is read-only.`);
      return false;
    }

    if (model === "notifications") {
      console.warn("Notifications cannot be deleted.");
      return false;
    }

    try {
      const urlModel = getUrlModel(model);
      // Logic: For QR Codes, we use the custom /delete/ path if specified in URLs
      const pathSuffix = model === "qrcodes" ? "delete/" : "";
      const endpoint = model === "reports"
        ? `api/reports/${id}/`
        : `api/site_admin/${urlModel}/${id}/${pathSuffix}`;

      await api.delete(endpoint);
      await loadAdminData();
      return true;
    } catch (error) {
      console.error(`Failed to delete ${model}:`, error);
      return false;
    }
  };

  const updateBookingGuests = async (bookingId, guests) => {
    const formData = new FormData();
    const guestsPayload = guests.map((guest, index) => {
      if (guest.uploaded_image) {
        formData.append(`guest_document_${index}`, guest.uploaded_image);
      }

      return {
        id: guest.id || null,
        full_name: guest.full_name,
        age: guest.age,
        gender: guest.gender,
        id_number: guest.id_number || "",
        local: Boolean(guest.local),
        remove_document: Boolean(guest.remove_document),
      };
    });
    formData.append("guests", JSON.stringify(guestsPayload));

    try {
      await api.patch(`api/site_admin/bookings/${bookingId}/guests/`, formData);
      await loadAdminData();
      return true;
    } catch (error) {
      console.error("Failed to save booking guests:", error);
      const responseData = error.response?.data;
      const detail = responseData?.detail ||
        Object.values(responseData || {}).flat().join(" ") ||
        "Failed to save guests. Please try again.";
      showGlobalMessage(detail, "error", error);
      return false;
    }
  };

  // ========================================================
  // SEARCH FILTER
  // ========================================================
  const filteredData = {};
  Object.keys(adminData).forEach((key) => {
    filteredData[key] = (adminData[key] || []).filter((item) => {
      if (!searchQuery) return true;

      return Object.values(item)
        .filter((v) => typeof v === "string")
        .some((v) =>
          v.toLowerCase().includes(searchQuery.toLowerCase())
        );
    });
  });

  return (
    <AdminDataContext.Provider
      value={{
        adminData,
        filteredData,
        reload: loadAdminData,
        createItem,
        createItemWithResponse,
        updateItem,
        deleteItem,
        updateBookingGuests,
        loading,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
};