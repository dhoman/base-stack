import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createTodoService } from "@/lib/todo-service-server";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todoService = createTodoService(userId);
    const lists = await todoService.getTodoLists();

    return NextResponse.json(lists);
  } catch (error) {
    console.error("Lists fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch lists" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const todoService = createTodoService(userId);
    const { title, description } = await request.json();
    const list = await todoService.createTodoList(title, description);

    return NextResponse.json(list);
  } catch (error) {
    console.error("List creation error:", error);
    return NextResponse.json({ error: "Failed to create list" }, { status: 500 });
  }
}
