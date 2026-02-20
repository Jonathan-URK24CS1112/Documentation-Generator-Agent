import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8000";

  try {
    const formData = await request.formData();

    const backendRes = await fetch(`${backendUrl}/generate`, {
      method: "POST",
      body: formData,
    });

    if (!backendRes.ok) {
      const text = await backendRes.text();
      return NextResponse.json(
        { error: text || "Backend error" },
        { status: backendRes.status }
      );
    }

    const data = await backendRes.json();
    return NextResponse.json(data);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    if (msg.includes("fetch failed") || msg.includes("ECONNREFUSED")) {
      return NextResponse.json(
        { error: "Cannot reach the backend. Make sure it is running on port 8000." },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
