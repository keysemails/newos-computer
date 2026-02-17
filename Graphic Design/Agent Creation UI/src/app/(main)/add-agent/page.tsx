"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

export default function AddAgentPage() {
  const [activeTab, setActiveTab] = useState<"memories" | "test">("memories");
  const [formData, setFormData] = useState({
    username: "thich_nhat_hanh",
    name: "Thich Nhat Hanh",
    arena: "Philosopher",
    link: "https://sim-website.com",
    wallet: "0xa8429374b13e22821f7d26B5F77F67d66b4701f3",
  });

  const handleUpdate = () => {
    console.log("Updating agent:", formData);
  };

  const inputFields = [
    { key: "username", label: "Username" },
    { key: "name", label: "Name" },
    { key: "arena", label: "Arena" },
    { key: "link", label: "Link" },
    { key: "wallet", label: "Wallet" },
  ];

  return (
    <div className="px-10 pt-4">
      {/* Header Row */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-between mb-8"
      >
        <h2 className="text-[21px] font-normal text-black font-ui">Add an Agent</h2>
      </motion.div>

      {/* Two Column Layout */}
      <div className="flex gap-16 mt-8">
        {/* Left Column - Form */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="w-[471px]"
        >
          {/* Profile Picture */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            className="flex items-center gap-6 mb-8"
          >
            <motion.div
              whileHover={{ scale: 1.05 }}
              className="w-24 h-24 rounded-full bg-gray-200"
            />
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="glass-outline px-6 py-2 text-[14px] text-[#1f2a37] font-ui"
            >
              Edit Picture
            </motion.button>
          </motion.div>

          {/* Form Fields */}
          <div className="space-y-6">
            {inputFields.map((field, index) => (
              <motion.div
                key={field.key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.2 + index * 0.05 }}
                className="flex flex-col gap-2"
              >
                <label className="text-[14px] font-normal text-black font-ui">
                  {field.label}
                </label>
                <motion.input
                  whileFocus={{ scale: 1.01 }}
                  type="text"
                  value={formData[field.key as keyof typeof formData]}
                  onChange={(e) =>
                    setFormData({ ...formData, [field.key]: e.target.value })
                  }
                  className="
                    w-full
                    px-4 py-3
                    border border-[#e5e5e5]
                    rounded-lg
                    text-[14px]
                    text-[#1f2a37]
                    focus:outline-none
                    focus:border-[#1f2a37]
                    transition-all duration-200
                    font-display
                  "
                />
              </motion.div>
            ))}
          </div>

          {/* Update Button */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.5 }}
            className="flex justify-center mt-8"
          >
            <motion.button
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleUpdate}
              className="glass-sm px-8 py-3 text-[16px] tracking-[-0.32px] text-[#1f2a37] font-ui"
            >
              Update
            </motion.button>
          </motion.div>
        </motion.div>

        {/* Right Column - Preview/Test */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1"
        >
          {/* Tab Switcher - same style as bottom navigation */}
          <div className="flex items-center gap-2 p-1 bg-[#f5f5f5] rounded-[10px] w-fit mb-6">
            <motion.button
              onClick={() => setActiveTab("memories")}
              whileHover={{ scale: activeTab !== "memories" ? 1.02 : 1 }}
              whileTap={{ scale: 0.98 }}
              className={`px-6 py-2.5 rounded-[8px] text-[14px] font-ui transition-all duration-200 ${
                activeTab === "memories"
                  ? "bg-white text-black shadow-sm"
                  : "text-black/60 hover:text-black"
              }`}
            >
              Add Memories
            </motion.button>
            <motion.button
              onClick={() => setActiveTab("test")}
              whileHover={{ scale: activeTab !== "test" ? 1.02 : 1 }}
              whileTap={{ scale: 0.98 }}
              className={`px-6 py-2.5 rounded-[8px] text-[14px] font-ui transition-all duration-200 ${
                activeTab === "test"
                  ? "bg-white text-black shadow-sm"
                  : "text-black/60 hover:text-black"
              }`}
            >
              Test my Agent
            </motion.button>
          </div>

          {/* Content Area */}
          <motion.div
            layout
            className="w-full h-[500px] bg-gray-50 rounded-3xl border border-[#f2f2f2] overflow-hidden"
          >
            <AnimatePresence mode="wait">
              {activeTab === "memories" ? (
                <motion.div
                  key="memories"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                  className="p-8"
                >
                  <p className="text-black/40 text-[14px] font-ui">
                    Add memories to your agent here...
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="test"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                  className="p-8"
                >
                  <p className="text-black/40 text-[14px] font-ui">
                    Test your agent&apos;s responses here...
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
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
