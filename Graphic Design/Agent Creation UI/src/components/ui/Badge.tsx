import { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  variant?: "skill" | "agent" | "model" | "tool" | "default";
  className?: string;
}

const variantStyles = {
  skill: "bg-blue-50 text-blue-700 border-blue-200",
  agent: "bg-purple-50 text-purple-700 border-purple-200",
  model: "bg-green-50 text-green-700 border-green-200",
  tool: "bg-orange-50 text-orange-700 border-orange-200",
  default: "bg-gray-50 text-gray-700 border-gray-200",
};

export function Badge({ children, variant = "default", className = "" }: BadgeProps) {
  return (
    <span
      className={`
        inline-flex items-center justify-center
        px-4 py-2
        text-sm font-medium
        border rounded-full
        ${variantStyles[variant]}
        ${className}
      `}
    >
      {children}
    </span>
  );
}
