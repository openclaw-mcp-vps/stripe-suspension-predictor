import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getGrantByEmail, getGrantBySessionId } from "@/lib/database";

const unlockSchema = z.object({
  email: z.string().email().optional(),
  sessionId: z.string().min(6).optional()
});

export async function POST(request: Request) {
  try {
    const payload = unlockSchema.parse(await request.json());

    const grant = payload.sessionId
      ? await getGrantBySessionId(payload.sessionId)
      : payload.email
        ? await getGrantByEmail(payload.email)
        : null;

    if (!grant) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "No paid subscription record was found yet. If you just paid, wait 30 seconds for the webhook or use your checkout session ID."
        },
        { status: 404 }
      );
    }

    (await cookies()).set({
      name: "risk_access",
      value: grant.token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      expires: new Date(grant.expiresAt),
      path: "/"
    });

    return NextResponse.json({ ok: true, expiresAt: grant.expiresAt });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to unlock account";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
