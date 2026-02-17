"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, Variants } from "framer-motion";
import Image from "next/image";

// Mock available models
const availableModels = [
  {
    id: 1,
    name: "GPT-4o",
    provider: "OpenAI",
    icon: "https://www.figma.com/api/mcp/asset/736b12c1-16bc-4de8-92f3-d27594dd0642",
  },
  {
    id: 2,
    name: "Claude 3.5",
    provider: "Anthropic",
    icon: "https://www.figma.com/api/mcp/asset/736b12c1-16bc-4de8-92f3-d27594dd0642",
  },
  {
    id: 3,
    name: "Gemini Pro",
    provider: "Google",
    icon: "https://www.figma.com/api/mcp/asset/736b12c1-16bc-4de8-92f3-d27594dd0642",
  },
  {
    id: 4,
    name: "Llama 3",
    provider: "Meta",
    icon: "https://www.figma.com/api/mcp/asset/736b12c1-16bc-4de8-92f3-d27594dd0642",
  },
  {
    id: 5,
    name: "Mistral Large",
    provider: "Mistral",
    icon: "https://www.figma.com/api/mcp/asset/736b12c1-16bc-4de8-92f3-d27594dd0642",
  },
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

export default function AddModelPage() {
  const [selectedModel, setSelectedModel] = useState<number | null>(null);
  const [modelName, setModelName] = useState("");
  const [apiKey, setApiKey] = useState("");

  const handleAdd = () => {
    console.log("Adding model:", { selectedModel, modelName, apiKey });
  };

  return (
    <div className="px-10 pt-4">
      {/* Header Row */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-between mb-8"
      >
        <h2 className="text-[21px] font-normal text-black font-ui">Add a Model</h2>
      </motion.div>

      {/* Two Column Layout */}
      <div className="flex gap-16 mt-8">
        {/* Left Column - Available Models */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="w-[350px]"
        >
          <h3 className="text-[21px] font-normal text-black mb-6 font-ui">
            Available Models
          </h3>
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="space-y-3"
          >
            {availableModels.map((model) => (
              <motion.div
                key={model.id}
                variants={itemVariants}
                whileHover={{ x: 4, backgroundColor: "rgba(0,0,0,0.02)" }}
                onClick={() => {
                  setSelectedModel(model.id);
                  setModelName(model.name.toLowerCase().replace(/\s+/g, "_") + ".model");
                }}
                className={`flex items-center gap-4 p-3 rounded-xl cursor-pointer transition-all ${
                  selectedModel === model.id
                    ? "bg-[#1f2a37]/5 ring-1 ring-[#1f2a37]/20"
                    : ""
                }`}
              >
                <div className="w-[56px] h-[56px] rounded-xl flex items-center justify-center overflow-hidden bg-gray-100">
                  <Image
                    src={model.icon}
                    alt={model.name}
                    width={56}
                    height={56}
                    className="object-contain"
                  />
                </div>
                <div className="flex-1">
                  <span className="text-[18px] text-black font-normal font-display block">
                    {model.name}
                  </span>
                  <span className="text-[14px] text-black/50 font-ui">
                    {model.provider}
                  </span>
                </div>
                {selectedModel === model.id && (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-5 h-5 rounded-full bg-[#1f2a37] flex items-center justify-center"
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                      stroke="white"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M2 6l3 3 5-6" />
                    </svg>
                  </motion.div>
                )}
              </motion.div>
            ))}
          </motion.div>
        </motion.div>

        {/* Right Column - Configuration */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1"
        >
          <h3 className="text-[21px] font-normal text-black mb-6 font-ui">
            Configuration
          </h3>
          <div className="space-y-6">
            {/* Model Name */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.3 }}
              className="flex flex-col gap-2"
            >
              <label className="text-[14px] font-normal text-black font-ui">
                Model Name
              </label>
              <motion.input
                whileFocus={{ scale: 1.01 }}
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="my_model.model"
                className="
                  w-full max-w-[400px]
                  px-4 py-3
                  border border-[#e5e5e5]
                  rounded-lg
                  text-[14px]
                  text-[#1f2a37]
                  placeholder:text-[#1f2a37]/40
                  focus:outline-none
                  focus:border-[#1f2a37]
                  transition-all duration-200
                  font-display
                "
              />
            </motion.div>

            {/* API Key */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.35 }}
              className="flex flex-col gap-2"
            >
              <label className="text-[14px] font-normal text-black font-ui">
                API Key
              </label>
              <motion.input
                whileFocus={{ scale: 1.01 }}
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="
                  w-full max-w-[400px]
                  px-4 py-3
                  border border-[#e5e5e5]
                  rounded-lg
                  text-[14px]
                  text-[#1f2a37]
                  placeholder:text-[#1f2a37]/40
                  focus:outline-none
                  focus:border-[#1f2a37]
                  transition-all duration-200
                  font-display
                "
              />
            </motion.div>

            {/* Add Button */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.4 }}
              className="pt-4"
            >
              <motion.button
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleAdd}
                disabled={!selectedModel || !modelName}
                className="glass-sm px-8 py-3 text-[16px] tracking-[-0.32px] text-[#1f2a37] font-ui disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Add Model
              </motion.button>
            </motion.div>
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
