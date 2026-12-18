interface LogoProps {
  size?: number
}

/** The m_ monogram: an "m" with a block cursor. Decorative, so hidden from screen readers. */
export function Logo({ size = 20 }: LogoProps) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 100 100" focusable="false">
      <rect width="100" height="100" rx="22.5" fill="var(--color-logo-tile)" />
      <path
        d="M22 70V45q0-10 10-10t10 10v25M42 45q0-10 10-10t10 10v25"
        fill="none"
        stroke="var(--color-logo-mark)"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="68" y="63" width="12" height="8" rx="1.3" fill="var(--color-logo-cursor)" />
    </svg>
  )
}
