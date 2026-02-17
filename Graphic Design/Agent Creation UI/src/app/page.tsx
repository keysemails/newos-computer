"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Navigation } from "@/components/layout";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push("/add-node");
  };

  // Show placeholder only when not focused and no value
  const showPlaceholder = !isFocused && !phone;

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="flex items-center justify-center pt-6 pb-4"
      >
        <h1 className="text-[21px] font-normal text-black font-ui tracking-[0px]">
          Newcoin Assembly
        </h1>
      </motion.header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center pb-24">
        <form onSubmit={handleSubmit}>
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          >
            <motion.div
              animate={{
                scale: isFocused ? 1.01 : 1,
              }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="glass w-[549px] h-[137px] px-[58.612px] py-[18.756px] flex items-center justify-center cursor-text"
              onClick={() => document.getElementById("phone-input")?.focus()}
            >
              <div className="relative w-[345px] flex items-center justify-center">
                {/* Animated placeholder */}
                <motion.span
                  initial={false}
                  animate={{
                    opacity: showPlaceholder ? 1 : 0,
                    scale: showPlaceholder ? 1 : 0.95,
                  }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute text-[26px] tracking-[-0.52px] text-[#1f2a37] font-ui pointer-events-none"
                >
                  enter phone to start
                </motion.span>
                <input
                  id="phone-input"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  className="
                    w-full
                    bg-transparent
                    text-center
                    text-[26px]
                    tracking-[-0.52px]
                    text-[#1f2a37]
                    focus:outline-none
                    font-ui
                  "
                />
              </div>
            </motion.div>
          </motion.div>
        </form>
      </main>

      {/* Navigation */}
      <Navigation />
    </div>
  );
}
