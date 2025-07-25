import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { todoServiceServer } from "@/lib/todo-service-server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { itemId } = await params;
    const { direction } = await request.json();

    if (!['up', 'down'].includes(direction)) {
      return NextResponse.json(
        { error: "Direction must be 'up' or 'down'" },
        { status: 400 }
      );
    }

    await todoServiceServer.reorderTodoItem(userId, itemId, direction);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Item reorder error:", error);
    return NextResponse.json(
      { error: "Failed to reorder item" },
      { status: 500 }
    );
  }
}