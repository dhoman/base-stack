import { AuthButton } from "@/components/auth-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { TodoApp } from "@/components/todo-app";
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col">
      <nav className="w-full flex justify-center border-b border-b-foreground/10 h-16">
        <div className="w-full max-w-7xl flex justify-between items-center p-3 px-5 text-sm">
          <div className="flex gap-5 items-center font-semibold">
            <Link href={"/"}>Base Stack</Link>
          </div>
          <AuthButton />
        </div>
      </nav>
      
      <div className="flex-1 w-full max-w-7xl mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Todo Lists</h1>
          <p className="text-muted-foreground">
            Organize your tasks with multiple lists
          </p>
        </div>
        
        <TodoApp />
      </div>

      <footer className="w-full border-t bg-muted/30">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-col md:flex-row items-center gap-4 text-sm text-muted-foreground">
              <p>© 2025 Base Stack. All rights reserved.</p>
              <div className="flex items-center gap-4">
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy Policy
                </Link>
                <Link href="/terms" className="hover:text-foreground transition-colors">
                  Terms of Service
                </Link>
                <Link href="/support" className="hover:text-foreground transition-colors">
                  Support
                </Link>
              </div>
            </div>
            <ThemeSwitcher />
          </div>
        </div>
      </footer>
    </main>
  );
}
