"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { PlusIcon } from "@/components/ui";

export default function AddNodePage() {
  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
      <Link href="/add-node/compose">
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ scale: 1.02, y: -4 }}
          whileTap={{ scale: 0.98 }}
          className="card w-[320px] h-[320px] px-[58.612px] py-[20px] flex flex-col items-center justify-center gap-[52.38px] cursor-pointer"
        >
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: [0.175, 0.885, 0.32, 1.275] }}
          >
            <PlusIcon className="w-[77px] h-[77px] text-[#1f2a37] stroke-[1.5]" />
          </motion.div>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.3 }}
            className="text-[26px] tracking-[-0.52px] text-[#1f2a37] text-center font-ui"
          >
            Add a Node
          </motion.p>
        </motion.div>
      </Link>
    </div>
  );
}
