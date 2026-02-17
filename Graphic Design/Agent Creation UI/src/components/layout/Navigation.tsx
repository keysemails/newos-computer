"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

export function Navigation() {
  const pathname = usePathname();

  const isAddNodeActive =
    pathname?.startsWith("/add-node") ||
    pathname === "/create-skill" ||
    pathname === "/add-agent";
  const isManageActive = pathname === "/manage-nodes";

  return (
    <motion.nav
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="fixed bottom-0 left-0 right-0 flex items-center justify-center py-6 z-50 bg-white"
    >
      {/* Pill-shaped tab navigation */}
      <div className="flex items-center gap-2 p-1 bg-[#f5f5f5] rounded-[10px]">
        <Link
          href="/add-node"
          className={`
            px-6 py-2.5 rounded-[8px] text-[14px] font-ui transition-all duration-200
            ${isAddNodeActive
              ? "bg-white text-black shadow-sm"
              : "text-black/60 hover:text-black"
            }
          `}
        >
          Add a Node
        </Link>

        <Link
          href="/manage-nodes"
          className={`
            px-6 py-2.5 rounded-[8px] text-[14px] font-ui transition-all duration-200
            ${isManageActive
              ? "bg-white text-black shadow-sm"
              : "text-black/60 hover:text-black"
            }
          `}
        >
          Manage my Nodes
        </Link>
      </div>
    </motion.nav>
  );
}
