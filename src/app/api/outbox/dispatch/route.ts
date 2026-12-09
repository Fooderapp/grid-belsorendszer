import { NextResponse } from "next/server";
import { processOutbox } from "@/lib/notify";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!process.env.DISPATCH_SECRET || req.headers.get("x-dispatch-secret") !== process.env.DISPATCH_SECRET)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const processed = await processOutbox();
  return NextResponse.json({ processed });
}
