import { put } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@groovelog/api/auth";
import { getDb, users } from "@groovelog/db";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Log in to upload a photo." }, { status: 401 });
  const user = await getDb().query.users.findFirst({ where: eq(users.id, session.user.id), columns: { bannedAt: true } });
  if (!user || user.bannedAt) return NextResponse.json({ error: "Your account is blocked from posting." }, { status: 403 });

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json(
      { error: "Unsupported file type. Use JPG, PNG, or WebP." },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 5 MB limit." },
      { status: 400 }
    );
  }

  const ext = EXT[file.type] ?? "jpg";
  const blob = await put(`avatars/${crypto.randomUUID()}.${ext}`, file, {
    access: "public",
  });

  return NextResponse.json({ url: blob.url });
}
