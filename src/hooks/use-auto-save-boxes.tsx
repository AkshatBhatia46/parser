import { saveBoxes, SaveBoxesRequest } from "@/services/upload-api";
import { useCallback, useRef } from "react";

interface UseAutoSaveBoxesOptions {
  uploadId?: string;
  debounceMs?: number;
  enabled?: boolean;
}

export const useAutoSaveBoxes = ({
  uploadId,
  debounceMs = 1000,
  enabled = true,
}: UseAutoSaveBoxesOptions) => {
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedRef = useRef<string>("");

  const autoSave = useCallback(
    (coordinates: Record<string, any>) => {
      if (!enabled || !uploadId) {
        return;
      }

      const convertToSaveBoxesFormat = (
        coords: Record<string, any>
      ): SaveBoxesRequest => {
        const saveBoxesData: SaveBoxesRequest = {};

        if (coords.clause_dict) {
          Object.entries(coords.clause_dict).forEach(
            ([key, value]: [string, any]) => {
              if (
                value &&
                typeof value === "object" &&
                value.y_top &&
                value.y_bottom
              ) {
                saveBoxesData[key] = {
                  y_top: {
                    y_top: value.y_top.y_top,
                    page_number: value.y_top.page_number,
                    page_height: value.y_top.page_height,
                  },
                  y_bottom: {
                    y_bottom: value.y_bottom.y_bottom,
                    page_number: value.y_bottom.page_number,
                    page_height: value.y_bottom.page_height,
                  },
                };
              }
            }
          );
        }

        return saveBoxesData;
      };

      const coordinatesString = JSON.stringify(coordinates);
      if (coordinatesString === lastSavedRef.current) {
        return;
      }

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(async () => {
        try {
          const saveBoxesData = convertToSaveBoxesFormat(coordinates);

          if (Object.keys(saveBoxesData).length > 0) {
            saveBoxes(uploadId, saveBoxesData).catch((error) => {
              console.warn("Auto-save failed (non-blocking):", error);
            });

            lastSavedRef.current = coordinatesString;
          }
        } catch (error) {
          console.warn("Auto-save conversion failed:", error);
        }
      }, debounceMs);
    },
    [uploadId, debounceMs, enabled]
  );

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  return {
    autoSave,
    cleanup,
  };
};
