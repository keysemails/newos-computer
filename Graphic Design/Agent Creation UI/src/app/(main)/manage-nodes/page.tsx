"use client";

import Image from "next/image";
import { motion, Variants } from "framer-motion";

// Mock data with macOS-style icons
const nodes = [
  {
    id: 1,
    name: "DesignSkill.md",
    type: "Skill" as const,
    icon: "/icons/skill.png",
    isAvatar: false,
  },
  {
    id: 2,
    name: "NewcoinUI.md",
    type: "Skill" as const,
    icon: "/icons/skill.png",
    isAvatar: false,
  },
  {
    id: 3,
    name: "jonyaive.agent",
    type: "Agent" as const,
    icon: "/icons/jonyive.jpg",
    isAvatar: true,
  },
  {
    id: 4,
    name: "evernode.model",
    type: "Model" as const,
    icon: "/icons/harddrive.png",
    isAvatar: false,
  },
  {
    id: 5,
    name: "superdither.tool",
    type: "Tool" as const,
    icon: "/icons/tools.png",
    isAvatar: false,
  },
];

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.1,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -20 },
  show: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.5,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

export default function ManageNodesPage() {
  return (
    <div className="px-10 max-w-4xl mx-auto pt-16">
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="space-y-2"
      >
        {nodes.map((node, index) => (
          <motion.div
            key={node.id}
            variants={itemVariants}
            whileHover={{ x: 4 }}
            className="flex items-center gap-6 py-4 group cursor-pointer border-b border-gray-100"
          >
            {/* Index */}
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.1 * index + 0.3 }}
              className="text-[56.14px] tracking-[-1.1228px] text-black/30 w-[36px] text-center font-normal font-display"
            >
              {index + 1}
            </motion.span>

            {/* Icon */}
            <div className={`w-[68px] h-[68px] flex items-center justify-center ${node.isAvatar ? "rounded-full overflow-hidden" : ""}`}>
              <Image
                src={node.icon}
                alt={node.name}
                width={68}
                height={68}
                className={`object-contain ${node.isAvatar ? "rounded-full object-cover" : ""}`}
              />
            </div>

            {/* Name */}
            <span className="text-[18px] text-black flex-1 font-normal font-display">
              {node.name}
            </span>

            {/* Type Badge - greyed out */}
            <div className="px-[28.721px] py-[9.191px] min-w-[103px] flex items-center justify-center bg-[#f5f5f5] rounded-[15.42px]">
              <span className="text-[16px] tracking-[-0.32px] text-[#a1a1a1] text-center font-ui">
                {node.type}
              </span>
            </div>

            {/* Edit Button with hover */}
            <motion.button
              whileHover={{ scale: 1.05, backgroundColor: "#f5f5f5" }}
              whileTap={{ scale: 0.95 }}
              className="card-sm px-[28.721px] py-[9.191px] min-w-[103px] flex items-center justify-center transition-colors duration-200"
            >
              <span className="text-[16px] tracking-[-0.32px] text-[#1f2a37] text-center font-ui">
                Edit
              </span>
            </motion.button>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}
