import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createTodoService } from "@/lib/todo-service-server";

export async function GET(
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
    const items = await todoService.getTodoItems(listId);

    return NextResponse.json(items);
  } catch (error) {
    console.error("Items fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch items" }, { status: 500 });
  }
}

export async function POST(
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
    const { title, description } = await request.json();
    const item = await todoService.createTodoItem(listId, title, description);

    return NextResponse.json(item);
  } catch (error) {
    console.error("Item creation error:", error);
    return NextResponse.json({ error: "Failed to create item" }, { status: 500 });
  }
}
