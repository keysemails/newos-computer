"use client";

import Link from "next/link";
import { motion, Variants } from "framer-motion";

const nodeTypes = [
  { id: "model", label: "Model", href: "/add-node/model" },
  { id: "skill", label: "Skill", href: "/create-skill" },
  { id: "agent", label: "Agent", href: "/add-agent" },
  { id: "tool", label: "Tool", href: "/add-node/tool" },
];

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.1,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.5,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

export default function ComposeNodePage() {
  return (
    <div className="absolute inset-0 top-0 bottom-[80px]">
      {/* Page Title - same level as Newcoin Assembly */}
      <motion.h2
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="absolute top-[21px] left-10 text-[21px] font-normal text-black font-ui"
      >
        Compose your Node:
      </motion.h2>

      {/* Node Type Grid - truly centered */}
      <div className="w-full h-full flex items-center justify-center">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="flex items-center justify-center gap-6"
        >
          {nodeTypes.map((type) => (
            <Link key={type.id} href={type.href}>
              <motion.div
                variants={itemVariants}
                whileHover={{ scale: 1.02, y: -4 }}
                whileTap={{ scale: 0.98 }}
                className="card w-[320px] h-[320px] px-[58.612px] py-[20px] flex items-center justify-center cursor-pointer"
              >
                <p className="text-[21px] tracking-[-0.42px] text-[#1f2a37] text-center font-ui">
                  {type.label}
                </p>
              </motion.div>
            </Link>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
