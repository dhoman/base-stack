import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createTodoService } from "@/lib/todo-service-server";

export async function PATCH(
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
    const updates = await request.json();
    const item = await todoService.updateTodoItem(itemId, updates);

    return NextResponse.json(item);
  } catch (error) {
    console.error("Item update error:", error);
    return NextResponse.json({ error: "Failed to update item" }, { status: 500 });
  }
}

export async function DELETE(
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
    await todoService.deleteTodoItem(itemId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Item deletion error:", error);
    return NextResponse.json({ error: "Failed to delete item" }, { status: 500 });
  }
}
