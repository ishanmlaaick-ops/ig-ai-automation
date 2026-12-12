import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/auth";
import { buildInsightsSummary } from "@/lib/analytics";
import { generateSevenDayPlan } from "@/lib/gemini";
import { getCreatorBrain } from "@/lib/storage";

export async function GET(request) {
  const auth = verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  const summary = await buildInsightsSummary();
  return NextResponse.json({ ok: true, ...summary });
}

export async function POST(request) {
  const auth = verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const summary = await buildInsightsSummary();
    const creatorBrain = getCreatorBrain();
    const plan = await generateSevenDayPlan({
      insightsSummary: summary,
      creatorBrain,
    });
    return NextResponse.json({ ok: true, plan, summary });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
