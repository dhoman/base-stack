import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { TodoApp } from "@/components/todo-app";

export const dynamic = "force-dynamic";

export default async function ProtectedPage() {
  const { userId } = await auth();
  
  if (!userId) {
    redirect("/auth/login");
  }

  return (
    <div className="w-full max-w-7xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Todo Lists</h1>
        <p className="text-muted-foreground">
          Organize your tasks with multiple lists
        </p>
      </div>
      
      <TodoApp />
    </div>
  );
}
