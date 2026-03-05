import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createTodoService } from "@/lib/todo-service-server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> },
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todoService = createTodoService(userId);
    const { itemId } = await params;
    const { direction } = await request.json();

    if (direction !== "up" && direction !== "down") {
      return NextResponse.json(
        { error: "Direction must be 'up' or 'down'" },
        { status: 400 },
      );
    }

    await todoService.reorderTodoItem(itemId, direction);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Item reorder error:", error);
    return NextResponse.json({ error: "Failed to reorder item" }, { status: 500 });
  }
}
