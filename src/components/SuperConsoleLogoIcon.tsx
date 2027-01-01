import type { SVGProps } from "react";

export function SuperConsoleLogoIcon({
  size = 16,
  strokeWidth = 1.8,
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
      <rect x="2" y="4" width="20" height="16" rx="2" ry="2" />
      <line x1="7" y1="8" x2="7" y2="16" stroke-linecap="round" />
    </svg>
  );
}

export default SuperConsoleLogoIcon;
