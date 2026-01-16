import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createClientWithToken } from "@/lib/supabase/client-with-token";
import { createTodoService } from "@/lib/todo-service-server";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ listId: string }> }
) {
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
    const { listId } = await params;
    await todoService.deleteTodoList(listId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("List deletion error:", error);
    return NextResponse.json(
      { error: "Failed to delete list" },
      { status: 500 }
    );
  }
}
