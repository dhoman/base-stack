import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createClientWithToken } from "@/lib/supabase/client-with-token";
import { createTodoService } from "@/lib/todo-service-server";

export async function POST(request: Request) {
  try {
    const { userId, getToken } = await auth();
    console.log("Profile POST - userId:", userId);
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getToken({ template: "supabase" });
    console.log("Profile POST - token obtained:", !!token);
    if (!token) {
      return NextResponse.json({ error: "Failed to get auth token - is the 'supabase' JWT template configured in Clerk?" }, { status: 401 });
    }

    const supabase = createClientWithToken(token);
    const todoService = createTodoService(supabase);
    const { email, name } = await request.json();
    console.log("Profile POST - creating profile for:", email);
    const profile = await todoService.ensureProfile(userId, email, name);

    return NextResponse.json(profile);
  } catch (error) {
    console.error("Profile creation error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Failed to create profile", details: errorMessage },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const { userId, getToken } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getToken({ template: "supabase" });
    if (!token) {
      return NextResponse.json({ error: "Failed to get auth token" }, { status: 401 });
    }

    const supabase = createClientWithToken(token);
    const todoService = createTodoService(supabase);
    const profile = await todoService.getProfile();

    return NextResponse.json(profile);
  } catch (error) {
    console.error("Profile fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}
