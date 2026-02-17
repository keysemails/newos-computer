"use client";

import { ReactNode } from "react";
import { motion } from "framer-motion";

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  size?: "default" | "large";
  delay?: number;
  animate?: boolean;
}

export function GlassCard({
  children,
  className = "",
  onClick,
  size = "default",
  delay = 0,
  animate = true,
}: GlassCardProps) {
  const sizeClasses = {
    default: "w-[549px] h-[137px] px-[58.612px] py-[18.756px]",
    large: "w-[324.711px] h-[312.515px] px-[58.612px] py-[18.756px] flex-col gap-[52.38px]",
  };

  const content = (
    <div
      onClick={onClick}
      className={`
        glass
        flex items-center justify-center
        cursor-pointer
        hover-lift
        ${sizeClasses[size]}
        ${className}
      `}
    >
      {children}
    </div>
  );

  if (!animate) {
    return content;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.5,
        delay: delay,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {content}
    </motion.div>
  );
}
