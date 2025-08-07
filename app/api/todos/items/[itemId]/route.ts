import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { todoServiceServer } from "@/lib/todo-service-server";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.log("PATCH /api/todos/items/[itemId] - userId:", userId);
    
    const { itemId } = await params;
    const updates = await request.json();
    console.log("PATCH /api/todos/items/[itemId] - itemId:", itemId, "updates:", updates);
    
    const item = await todoServiceServer.updateTodoItem(userId, itemId, updates);
    
    return NextResponse.json(item);
  } catch (error) {
    console.error("Item update error:", error);
    console.error("Error details:", {
      message: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined
    });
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
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { itemId } = await params;
    await todoServiceServer.deleteTodoItem(userId, itemId);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Item deletion error:", error);
    return NextResponse.json(
      { error: "Failed to delete item" },
      { status: 500 }
    );
  }
}