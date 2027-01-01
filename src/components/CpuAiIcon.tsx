import type { SVGProps } from "react";

export function CpuAi({
  size = 16,
  strokeWidth = 2,
  className,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <rect width="16" height="16" x="4" y="4" rx="2" />
      <path d="M9 2v2" />
      <path d="M15 2v2" />
      <path d="M9 20v2" />
      <path d="M15 20v2" />
      <path d="M20 9h2" />
      <path d="M20 15h2" />
      <path d="M2 9h2" />
      <path d="M2 15h2" />
      <path d="M8.5 15l1.8-6h.4l1.8 6" />
      <path d="M9.1 13h3" />
      <path d="M15.5 9v6" />
    </svg>
  );
}

export default CpuAi;
