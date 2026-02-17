import Link from "next/link";

interface HeaderProps {
  title?: string;
  showBack?: boolean;
}

export function Header({ title, showBack = false }: HeaderProps) {
  return (
    <header className="fixed top-0 left-0 right-0 flex items-center justify-between px-10 py-6 bg-white/80 backdrop-blur-sm z-50">
      {showBack ? (
        <Link
          href="/manage-nodes"
          className="text-[21px] text-foreground hover:opacity-70 transition-opacity"
        >
          ← Back
        </Link>
      ) : (
        title && <h2 className="text-[21px] font-medium text-foreground">{title}</h2>
      )}

      <Link href="/" className="absolute left-1/2 -translate-x-1/2">
        <h1 className="text-[21px] font-medium text-foreground">Newcoin Assembly</h1>
      </Link>

      <div className="w-[100px]" /> {/* Spacer for centering */}
    </header>
  );
}
