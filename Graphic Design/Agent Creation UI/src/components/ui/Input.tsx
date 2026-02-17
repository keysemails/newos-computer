import { InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export function Input({ label, className = "", ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label className="text-base font-medium text-foreground">
          {label}
        </label>
      )}
      <input
        className={`
          w-full
          px-4 py-3
          border border-border
          rounded-lg
          text-foreground
          placeholder:text-muted
          focus:outline-none
          focus:ring-2
          focus:ring-foreground/20
          focus:border-foreground
          transition-all duration-200
          ${className}
        `}
        {...props}
      />
    </div>
  );
}
