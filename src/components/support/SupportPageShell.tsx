import type { ReactNode } from "react";
import WebsiteNav from "../website/WebsiteNav";

interface SupportPageShellProps {
  children: ReactNode;
  contentClassName?: string;
}

export default function SupportPageShell({
  children,
  contentClassName = "max-w-[1120px]",
}: SupportPageShellProps) {
  return (
    <div className="min-h-screen bg-linear-to-b from-[#080914] via-[#080914] to-[#121426]">
      <WebsiteNav />
      <main
        className={`site-x mx-auto w-full pt-6 pb-8 max-md:pb-28 sm:pt-10 sm:pb-12 ${contentClassName}`}
      >
        {children}
      </main>
    </div>
  );
}
