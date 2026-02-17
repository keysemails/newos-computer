"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, Variants } from "framer-motion";

// Mock library items with macOS-style icons
const libraryItems = [
  { id: 1, name: "UI Space", icon: "/icons/box.png" },
  { id: 2, name: "NewcoinUI.md", icon: "/icons/skill.png" },
  { id: 3, name: "DesignSkill.md", icon: "/icons/skill.png" },
  { id: 4, name: "ImageGen Space", icon: "/icons/box.png" },
  { id: 5, name: "NewcoinUI.md", icon: "/icons/skill.png" },
  { id: 6, name: "Brutalism.md", icon: "/icons/skill.png" },
  { id: 7, name: "AI-Glow.md", icon: "/icons/skill.png" },
];

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.2,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -10 },
  show: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.4,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

export default function CreateSkillPage() {
  const [skillName, setSkillName] = useState("");

  return (
    <div className="px-10 pt-4">
      {/* Header Row */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-between mb-8"
      >
        <h2 className="text-[21px] font-normal text-black font-ui">Create a Skill</h2>
      </motion.div>

      {/* Two Column Layout */}
      <div className="flex gap-8 mt-8">
        {/* Left Column - Library */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="w-[280px]"
        >
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-0"
          >
            {libraryItems.map((item) => (
              <motion.div
                key={item.id}
                variants={itemVariants}
                whileHover={{ x: 4, backgroundColor: "rgba(0,0,0,0.02)" }}
                className="flex items-center gap-4 py-3 cursor-pointer transition-colors border-b border-gray-100"
              >
                <div className="w-[47px] h-[47px] flex items-center justify-center">
                  <Image
                    src={item.icon}
                    alt={item.name}
                    width={47}
                    height={47}
                    className="object-contain"
                  />
                </div>
                <span className="text-[18px] text-black font-normal font-display">{item.name}</span>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>

        {/* Right Column - Upload Area */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1"
        >
          <motion.div
            whileHover={{ borderColor: "rgba(0,0,0,0.3)" }}
            className="
              w-full h-[500px]
              bg-white
              border-2 border-dashed border-gray-300
              rounded-[20px]
              flex flex-col items-center justify-center
              gap-6
              transition-all duration-300
              cursor-pointer
            "
          >
            {/* macOS-style file icons stack */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.4 }}
            >
              <Image
                src="/icons/files-stack.png"
                alt="Drop files"
                width={300}
                height={150}
                className="object-contain opacity-80"
              />
            </motion.div>

            {/* Text */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.6 }}
              className="text-[18px] text-black text-center max-w-[280px] font-ui"
            >
              Drop and upload any file to create a new Skill
            </motion.p>
          </motion.div>

          {/* Skill Name Input */}
          <div className="mt-8">
            <label className="text-[14px] font-normal text-black font-ui block mb-2">
              Skill Name
            </label>
            <input
              type="text"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="MySkill.md"
              className="
                w-full
                px-4 py-3
                border border-[#c7c7c7]
                rounded-[13.704px]
                text-[14px]
                text-[#1f2a37]
                placeholder:text-[#a1a1a1]
                focus:outline-none
                focus:border-[#1f2a37]
                transition-all duration-200
                font-display
              "
            />
          </div>
        </motion.div>
      </div>

      {/* Back Link - same padding left and bottom */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.5 }}
        className="fixed bottom-10 left-10"
      >
        <Link
          href="/add-node/compose"
          className="text-[21px] text-black hover:opacity-70 transition-opacity font-ui"
        >
          ← Back
        </Link>
      </motion.div>
    </div>
  );
}
