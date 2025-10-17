/**
 * Utility function to convert coordinates from red_lines format to y_top/y_bottom format
 * for compatibility with the reupload endpoint
 */
export const convertRedLinesToYTopBottom = (coordinates: any): any => {
  // If there are no coordinates, return empty object
  if (!coordinates || !coordinates.clause_dict) {
    return { clause_dict: {}, clause_s3_url: "" };
  }

  // Check if already in y_top/y_bottom format
  const firstClauseKey = Object.keys(coordinates.clause_dict)[0];
  if (!firstClauseKey) {
    return { clause_dict: {}, clause_s3_url: "" };
  }

  const firstClause = coordinates.clause_dict[firstClauseKey];
  // If already in y_top/y_bottom format, check if clause keys need to be normalized
  if (firstClause && firstClause.y_top && firstClause.y_bottom) {
    // Check if clause keys are in complex format (contain UUIDs or complex patterns)
    // Complex keys look like: clause_2892421b-6602-54af-836f-26123f762819_1_1 (very long with hyphens)
    // Simple keys look like: clause_1, clause_2, etc. (short, no hyphens)
    const hasComplexKeys = Object.keys(coordinates.clause_dict).some(
      (key) => key.includes("-") && key.length > 15, // Complex keys are much longer and contain hyphens
    );

    if (hasComplexKeys) {
      // Convert complex clause keys to sequential format
      const clauseEntries: Array<{
        key: string;
        data: any;
        pageNumber: number;
        yTop: number;
      }> = [];

      Object.entries(coordinates.clause_dict).forEach(
        ([key, data]: [string, any]) => {
          if (data && data.y_top && data.y_bottom) {
            clauseEntries.push({
              key,
              data,
              pageNumber: data.y_top.page_number,
              yTop: data.y_top.y_top,
            });
          }
        },
      );

      // Sort clauses by page number first, then by y_top position
      clauseEntries.sort((a, b) => {
        if (a.pageNumber !== b.pageNumber) {
          return a.pageNumber - b.pageNumber;
        }
        return a.yTop - b.yTop;
      });

      // Create new clause_dict with sequential keys
      const normalizedClauseDict: Record<string, any> = {};
      clauseEntries.forEach((entry, index) => {
        const sequentialKey = `clause_${index + 1}`;
        normalizedClauseDict[sequentialKey] = entry.data;
      });

      return {
        clause_dict: normalizedClauseDict,
        clause_s3_url: coordinates.clause_s3_url || "",
      };
    }

    return coordinates;
  }

  // If in red_lines format, convert to y_top/y_bottom
  if (firstClause && firstClause.pages && Array.isArray(firstClause.pages)) {
    const convertedClauseDict: Record<string, any> = {};

    // Process each clause
    Object.entries(coordinates.clause_dict).forEach(
      ([clauseKey, clauseData]: [string, any]) => {
        // Skip if no pages data
        if (!clauseData?.pages || !Array.isArray(clauseData.pages)) return;

        // Convert each page's red_lines to y_top/y_bottom format
        clauseData.pages.forEach((pageData: any, pageIndex: number) => {
          const { page: pageNumber, height: pageHeight, red_lines } = pageData;

          // Skip if invalid data
          if (
            !pageNumber ||
            !pageHeight ||
            !Array.isArray(red_lines) ||
            red_lines.length === 0
          )
            return;

          // Create sequential clause entries from red_lines
          for (let i = 0; i < red_lines.length - 1; i++) {
            // Each box goes from red_lines[i] to red_lines[i+1]
            const top = red_lines[i];
            const bottom = red_lines[i + 1];

            const clauseId = `clause_${clauseKey}_${pageNumber}_${i}`;
            convertedClauseDict[clauseId] = {
              y_top: {
                y_top: top,
                page_number: pageNumber,
                page_height: pageHeight,
              },
              y_bottom: {
                y_bottom: bottom,
                page_number: pageNumber,
                page_height: pageHeight,
              },
            };
          }
        });
      },
    );

    return {
      clause_dict: convertedClauseDict,
      clause_s3_url: coordinates.clause_s3_url || "",
    };
  }

  return coordinates;
};
