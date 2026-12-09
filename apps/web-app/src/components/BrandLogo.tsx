import { cn } from '@/lib/utils';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 rounded-[25%]', className)}
    >
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#111424" />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="15"
        stroke="#6366f1"
        strokeOpacity="0.55"
        strokeWidth="2"
      />
      <path d="M18 15H46L41 24.5H27.5V31H39.5L35 40H27.5V49H18V15Z" fill="#6366f1" />
      <path d="M18 15H46L41 24.5H18V15Z" fill="#818cf8" />
      <path
        d="M43 35.5L45.1 41.4L51 43.5L45.1 45.6L43 51.5L40.9 45.6L35 43.5L40.9 41.4L43 35.5Z"
        fill="#10b981"
      />
    </svg>
  );
}
