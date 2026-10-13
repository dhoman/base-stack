import { AuthButton } from "@/components/auth-button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import Link from "next/link";

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <main className="min-h-screen flex flex-col">
      <nav className="w-full flex justify-center border-b border-b-foreground/10 h-16">
        <div className="w-full max-w-7xl flex justify-between items-center p-3 px-5 text-sm">
          <div className="flex gap-5 items-center font-semibold">
            <Link href={"/"}>Base Stack</Link>
            <Link
              href="/pricing"
              className="font-normal text-muted-foreground hover:text-foreground"
            >
              Pricing
            </Link>
          </div>
          <AuthButton />
        </div>
      </nav>
      
      <div className="flex-1">
        {children}
      </div>

      <footer className="w-full border-t bg-muted/30">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-col md:flex-row items-center gap-4 text-sm text-muted-foreground">
              <p>© 2025 Base Stack. All rights reserved.</p>
              <div className="flex items-center gap-4">
                <Link href="/privacy-policy" className="hover:text-foreground transition-colors">
                  Privacy Policy
                </Link>
                <Link href="/terms-of-service" className="hover:text-foreground transition-colors">
                  Terms of Service
                </Link>
                <Link href="/data-deletion" className="hover:text-foreground transition-colors">
                  Data Deletion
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