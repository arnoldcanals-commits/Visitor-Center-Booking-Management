import React, {
  createContext,
  useEffect,
  useState,
  useContext,
  useCallback,
  useRef,
} from "react";
import api from "../api";
import { AuthContext } from "./AuthContext";

export const StationContext = createContext();

export const StationProvider = ({ children }) => {
  const { authTokens, user } = useContext(AuthContext);

  const [station, setStation] = useState(null);
  const [affiliateAssignments, setAffiliateAssignments] = useState([]);
  const [stationData, setStationData] = useState({ dashboard: [] });
  const [loading, setLoading] = useState(true);

  const submittingRef = useRef(false);
  const intervalRef = useRef(null);

  // ------------------------------
  // RESET STATE (Prevents bleed)
  // ------------------------------
  const resetState = () => {
    setStation(null);
    setAffiliateAssignments([]);
    setStationData({ dashboard: [] });
    setLoading(false);
  };

  // ------------------------------
  // LOAD STATION + DASHBOARD
  // ------------------------------
  const loadStationAndData = useCallback(async () => {
    if (!authTokens?.access || user?.role !== "station_staff") {
      resetState();
      return;
    }

    setLoading(true);
    try {
      const assignmentsResponse = await api.get("api/station/affiliate-assignments/");
      setAffiliateAssignments(assignmentsResponse.data || []);
    } catch (err) {
      console.error("Failed to load attendance assignments:", err);
      setAffiliateAssignments([]);
    }

    try {
      const stationRes = await api.get("api/station/me/");
      const stationObj = stationRes.data ?? null;
      setStation(stationObj);
      if (stationObj) {
        const dashboardRes = await api.get("api/station/dashboard/");
        setStationData({ dashboard: dashboardRes.data });
      } else {
        setStationData({ dashboard: [] });
      }
    } catch (err) {
      if (err.response?.status !== 403) {
        console.error("Failed to load station data:", err);
      }
      setStation(null);
      setStationData({ dashboard: [] });
    } finally {
      setLoading(false);
    }
  }, [authTokens?.access, user?.role]);

  // ------------------------------
  // AUTO REFRESH
  // ------------------------------
  useEffect(() => {
    loadStationAndData();

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    intervalRef.current = setInterval(() => {
      loadStationAndData();
    }, 60000); // 10s polling

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [loadStationAndData]);

  // ------------------------------
  // QR SCAN
  // ------------------------------
  const scanQR = async ({ code, latitude, longitude }) => {
    if (!station) {
      throw new Error("No station assigned.");
    }

    if (submittingRef.current) return;
    submittingRef.current = true;

    const payload = {
      code,
      checked_latitude:
        typeof latitude === "number"
          ? Number(latitude).toFixed(8)
          : null,
      checked_longitude:
        typeof longitude === "number"
          ? Number(longitude).toFixed(8)
          : null,
    };

    const scanEmployeeAttendance = async ({ code, assignment, action }) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      try {
        const response = await api.post("api/station/employee-attendance/scan/", {
          code,
          assignment,
          action,
        });
        return response.data;
      } catch (err) {
        console.error("Employee attendance scan failed:", err);
        const data = err.response?.data;
        const firstFieldError = data && Object.values(data).find((value) => Array.isArray(value));
        throw new Error(
          data?.detail ||
          firstFieldError?.[0] ||
          "Employee attendance scan failed."
        );
      } finally {
        submittingRef.current = false;
      }
    };

    try {
      const res = await api.post("api/station/scan/", payload);
      await loadStationAndData();
      return res.data;
    } catch (err) {
      console.error("QR scan failed:", err);

      // Preserve backend message
      throw new Error(
        err.response?.data?.detail ||
        "QR scan failed."
      );
    } finally {
      submittingRef.current = false;
    }
  };

  // ------------------------------
  // SUBMIT CHECKS (Manual Batch)
  // ------------------------------
  const submitChecks = async ({
    guestCheckIds = [],
    guideCheckId = null,
    coords = null,
  }) => {
    if (!station) {
      throw new Error("No station assigned.");
    }

    if (submittingRef.current) return;
    submittingRef.current = true;

    const lat =
      typeof coords?.latitude === "number"
        ? Number(coords.latitude).toFixed(8)
        : null;

    const lng =
      typeof coords?.longitude === "number"
        ? Number(coords.longitude).toFixed(8)
        : null;

    const guestPayload = {
      checked_latitude: lat,
      checked_longitude: lng,
    };

    try {
      // Update guest checks safely
      await Promise.all(
        guestCheckIds.map((id) =>
          api.patch(`api/station/guest-check/${id}/`, guestPayload)
        )
      );

      // Update guide check safely
      if (guideCheckId) {
        await api.patch(
          `api/station/guide-check/${guideCheckId}/`,
          {
            checked_location:
              lat && lng ? `${lat},${lng}` : "",
          }
        );
      }

      await loadStationAndData();
      return true;

    } catch (err) {
      console.error("Failed to submit checks:", err);

      throw new Error(
        err.response?.data?.detail ||
        "Failed to submit checks."
      );
    } finally {
      submittingRef.current = false;
    }
  };

  const canScan =
    (Boolean(station) || affiliateAssignments.length > 0) &&
    user?.role === "station_staff" &&
    !loading;

  return (
    <StationContext.Provider
      value={{
        station,
        affiliateAssignments,
        stationData,
        reload: loadStationAndData,
        scanQR,
        scanEmployeeAttendance,
        submitChecks,
        loading,
        canScan,
      }}
    >
      {children}
    </StationContext.Provider>
  );
};
