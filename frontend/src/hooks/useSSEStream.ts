"use client";

import { useEffect, useRef, useCallback } from "react";
import { useAppStore } from "@/store/useAppStore";

/**
 * Robust SSE connection hook with automatic reconnection, exponential backoff,
 * and event-driven store updates. Replaces the basic EventSource usage.
 */
export function useSSEStream() {
  // NOTE: intentionally NOT subscribing to the whole store here. The previous
  // implementation did ***REMOVED***const store = useAppStore()***REMOVED*** and listed ***REMOVED***store***REMOVED*** in the
  // ***REMOVED***connect***REMOVED*** dependency array, so EVERY store mutation (each sensor/drone
  // update) tore down and reopened the EventSource — an accidental reconnect
  // storm that flooded /api/sensors/stream and starved the shared rate limit.
  // Handlers below use the stable getState() accessor; ***REMOVED***connect***REMOVED*** has no deps.
  const retryCount = useRef(0);
  const maxRetries = 10;
  const baseDelay = 1000;
  const maxDelay = 30000;
  const eventSourceRef = useRef<EventSource | null>(null);
  const isConnecting = useRef(false);

  const connect = useCallback(() => {
    if (isConnecting.current) return;
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    isConnecting.current = true;
    const store = useAppStore.getState();
    const sse = new EventSource("/api/sensors/stream");
    eventSourceRef.current = sse;

    sse.onopen = () => {
      isConnecting.current = false;
      retryCount.current = 0;
      useAppStore.getState().setSseConnected(true);
      console.log("[SSE] Connected");
    };

    sse.onerror = () => {
      isConnecting.current = false;
      useAppStore.getState().setSseConnected(false);
      sse.close();

      if (retryCount.current < maxRetries) {
        const delay = Math.min(baseDelay * Math.pow(2, retryCount.current), maxDelay);
        retryCount.current***REMOVED******REMOVED***;
        console.log(***REMOVED***[SSE] Reconnecting in ${delay}ms (attempt ${retryCount.current}/${maxRetries})***REMOVED***);
        setTimeout(connect, delay);
      } else {
        console.error("[SSE] Max reconnection attempts reached");
      }
    };

    // Sensor updates
    sse.addEventListener("sensor_update", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        // Update store with live sensor data
        useAppStore.setState((state) => ({
          _sensors: state._sensors.map((s) =>
            s.id === data.sensorId ? { ...s, lastReading: data.reading, updatedAt: data.ts } : s
          ),
        }));
      } catch (e) {
        console.error("[SSE] Failed to parse sensor_update", e);
      }
    });

    // Anomaly alerts
    sse.addEventListener("anomaly_alert", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().addAlert({
          id: data.id,
          type: data.type,
          message: data.message,
          location: data.location,
          timestamp: data.timestamp,
          read: false,
          resolved: false,
          category: "pollution",
        });
      } catch (e) {
        console.error("[SSE] Failed to parse anomaly_alert", e);
      }
    });

    // Drone dispatch
    sse.addEventListener("drone_dispatch", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().setDroneDispatch(data);
      } catch (e) {
        console.error("[SSE] Failed to parse drone_dispatch", e);
      }
    });

    // Drone position updates
    sse.addEventListener("drone_update", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().updateDronePosition(data);
      } catch (e) {
        console.error("[SSE] Failed to parse drone_update", e);
      }
    });

    // Inspection phase changes
    sse.addEventListener("inspection_phase", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        const st = useAppStore.getState();
        st.setInspectionPhase(data.inspectionId, data.phase);
        st.addInspectionTimeline(data.inspectionId, data.message);
      } catch (e) {
        console.error("[SSE] Failed to parse inspection_phase", e);
      }
    });

    // Inspection progress
    sse.addEventListener("inspection_progress", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().setInspectionProgress(data.inspectionId, data.progress, data.label);
      } catch (e) {
        console.error("[SSE] Failed to parse inspection_progress", e);
      }
    });

    // Inspection findings
    sse.addEventListener("inspection_finding", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().addInspectionFinding(data.inspectionId, {
          kind: data.kind,
          label: data.label,
          confidence: data.confidence,
          detail: data.detail,
        });
      } catch (e) {
        console.error("[SSE] Failed to parse inspection_finding", e);
      }
    });

    // AI detection
    sse.addEventListener("ai_detection", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().setAiDetection(data.inspectionId, {
          label: data.label,
          confidence: data.confidence,
          conservation: data.conservation,
          simulation: data.simulation,
        });
      } catch (e) {
        console.error("[SSE] Failed to parse ai_detection", e);
      }
    });

    // Inspection completed
    sse.addEventListener("inspection_completed", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data);
        useAppStore.getState().setInspectionMeta(data.inspectionId, {
          severity: data.severity,
          summary: data.summary,
          completedAt: data.timestamp,
        });
      } catch (e) {
        console.error("[SSE] Failed to parse inspection_completed", e);
      }
    });

    // Heartbeat — keep connection alive
    sse.addEventListener("heartbeat", () => {
      // Connection is alive, no action needed
    });
  }, []);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
    };
  }, [connect]);
}
