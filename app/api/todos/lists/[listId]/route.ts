import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createTodoService } from "@/lib/todo-service-server";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ listId: string }> },
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todoService = createTodoService(userId);
    const { listId } = await params;
    await todoService.deleteTodoList(listId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("List deletion error:", error);
    return NextResponse.json({ error: "Failed to delete list" }, { status: 500 });
  }
}
