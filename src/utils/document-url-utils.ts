import { API_BASE_URL } from "@/lib/services/new-api-config";
import { apiService } from "@/lib/services/new-api-service";
import { toast } from "sonner";

export function getDocumentDownloadUrl(s3Url: string): string {
  if (!s3Url) return "";

  if (s3Url.includes("/api/download")) return s3Url;

  return `${API_BASE_URL}/download?s3_url=${encodeURIComponent(s3Url)}`;
}

export async function fetchDocumentWithAuth(s3Url: string): Promise<string> {
  console.log("🔵 fetchDocumentWithAuth called with URL:", s3Url);
  
  if (!s3Url) {
    console.log("❌ No S3 URL provided");
    return "";
  }

  const token = apiService.getToken();
  console.log("🔑 Token retrieved:", token ? "✅ Token exists" : "❌ No token");
  
  if (!token) {
    const errorMsg = "No authentication token found";
    console.error("❌", errorMsg);
    toast.error(errorMsg);
    throw new Error(errorMsg);
  }

  const apiUrl = getDocumentDownloadUrl(s3Url);
  console.log("🌐 API URL to fetch:", apiUrl);

  try {
    console.log("📡 Fetching document from API...");
    const response = await fetch(apiUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "*/*",
      },
    });

    console.log("📥 Response status:", response.status, response.statusText);

    if (!response.ok) {
      const errorMsg = `Failed to fetch document: ${response.status} ${response.statusText}`;
      console.error("❌", errorMsg);
      toast.error(errorMsg);
      throw new Error(errorMsg);
    }

    console.log("📦 Converting response to blob...");
    const blob = await response.blob();
    console.log("✅ Blob created:", blob.size, "bytes, type:", blob.type);
    
    const blobUrl = URL.createObjectURL(blob);
    console.log("✅ Blob URL created:", blobUrl);
    toast.success("PDF loaded successfully!");
    
    return blobUrl;
  } catch (error) {
    console.error("❌ Error fetching document with auth:", error);
    toast.error("Failed to load PDF document");
    throw error;
  }
}
