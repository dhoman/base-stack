import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createTodoService } from "@/lib/todo-service-server";

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todoService = createTodoService(userId);
    const { email, name } = await request.json();
    const profile = await todoService.ensureProfile(userId, email, name);

    return NextResponse.json(profile);
  } catch (error) {
    console.error("Profile creation error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Failed to create profile", details: errorMessage },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todoService = createTodoService(userId);
    const profile = await todoService.getProfile();

    return NextResponse.json(profile);
  } catch (error) {
    console.error("Profile fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}
