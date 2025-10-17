"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiService } from "@/lib/services/new-api-service";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Home() {
  const [jwt, setJwt] = useState<string>("");
  const router = useRouter();

  const handleSubmit = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    localStorage.setItem("jwt", jwt);
    apiService.setToken(jwt);

    const isHttps =
      typeof window !== "undefined" && window.location.protocol === "https:";
    document.cookie = [
      `jwt=${jwt}`,
      "Path=/",
      "SameSite=Lax",
      "Max-Age=86400",
      isHttps ? "Secure" : null,
    ]
      .filter(Boolean)
      .join("; ");

    router.push("/dashboard");
  };

  return (
    <div className="flex flex-col items-center justify-center gap-2 h-screen">
      <Label>Enter a jwt from staging account</Label>
      <Textarea
        className="w-[400px] resize-none"
        placeholder="Paste your JWT here"
        rows={10}
        value={jwt}
        onChange={(e) => setJwt(e.target.value)}
      />
      <Button type="submit" onClick={handleSubmit}>
        Set Jwt
      </Button>
    </div>
  );
}
