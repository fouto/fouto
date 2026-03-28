import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const HealthPayloadSchema = z.object({
  source: z.literal("apple_health"),
  restingHeartRate: z.number().positive().optional(),
  sleepHours: z.number().min(0).max(24).optional(),
  capturedAt: z.string().datetime(),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = HealthPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid payload", details: parsed.error.flatten() },
      { status: 422 }
    );
  }

  const { restingHeartRate, sleepHours, capturedAt } = parsed.data;

  const record = await prisma.healthSync.create({
    data: {
      source: "apple_health",
      capturedAt: new Date(capturedAt),
      restingHr: restingHeartRate ?? null,
      sleepHours: sleepHours ?? null,
      rawJson: body as object,
    },
  });

  return NextResponse.json({ ok: true, id: record.id }, { status: 201 });
}

// Optional: GET to fetch the latest record (useful for debugging)
export async function GET() {
  const latest = await prisma.healthSync.findFirst({
    orderBy: { capturedAt: "desc" },
  });

  if (!latest) {
    return NextResponse.json({ data: null });
  }

  return NextResponse.json({ data: latest });
}
