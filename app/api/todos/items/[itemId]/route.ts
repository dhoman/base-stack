import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createClientWithToken } from "@/lib/supabase/client-with-token";
import { createTodoService } from "@/lib/todo-service-server";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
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
    const { itemId } = await params;
    const updates = await request.json();
    const item = await todoService.updateTodoItem(itemId, updates);

    return NextResponse.json(item);
  } catch (error) {
    console.error("Item update error:", error);
    return NextResponse.json(
      { error: "Failed to update item" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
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
    const { itemId } = await params;
    await todoService.deleteTodoItem(itemId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Item deletion error:", error);
    return NextResponse.json(
      { error: "Failed to delete item" },
      { status: 500 }
    );
  }
}
