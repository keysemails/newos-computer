"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Navigation } from "@/components/layout";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-center pt-6 pb-4 relative"
      >
        <Link href="/">
          <h1 className="text-[21px] font-normal text-black hover:opacity-70 transition-opacity font-ui tracking-[0px]">
            Newcoin Assembly
          </h1>
        </Link>
      </motion.header>

      {/* Main Content */}
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="flex-1 pb-24"
      >
        {children}
      </motion.main>

      {/* Navigation */}
      <Navigation />
    </div>
  );
}
