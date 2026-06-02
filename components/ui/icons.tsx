import type { ReactNode, SVGProps } from "react"

type IconProps = SVGProps<SVGSVGElement>

// Bespoke Pic2Nav line-icon set — one consistent grid (24), weight (1.5),
// round caps/joins, currentColor. No third-party icon library.
function Icon({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  )
}

export function ArrowRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 12h14" />
      <path d="m12.5 6 6 6-6 6" />
    </Icon>
  )
}

// Focus / capture — corner ticks around a centered subject
export function Focus(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 8.5V6.5A2.5 2.5 0 0 1 6.5 4H8.5" />
      <path d="M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2" />
      <path d="M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2" />
      <path d="M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2" />
      <circle cx="12" cy="12" r="2.4" />
    </Icon>
  )
}

// Layers — routing / retrieval
export function Layers(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5 3.5 8l8.5 4.5L20.5 8 12 3.5Z" />
      <path d="m3.5 12 8.5 4.5L20.5 12" />
      <path d="m3.5 16 8.5 4.5L20.5 16" />
    </Icon>
  )
}

// Shield with check — validation / gating
export function Shield(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.25 5.25 5.6v4.9c0 4.2 2.9 7.05 6.75 8.5 3.85-1.45 6.75-4.3 6.75-8.5V5.6L12 3.25Z" />
      <path d="m9.3 12 1.9 1.9 3.6-3.8" />
    </Icon>
  )
}

// Scan — OCR / messy text evidence
export function Scan(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 8V6.5A1.5 1.5 0 0 1 6.5 5H8" />
      <path d="M16 5h1.5A1.5 1.5 0 0 1 19 6.5V8" />
      <path d="M19 16v1.5a1.5 1.5 0 0 1-1.5 1.5H16" />
      <path d="M8 19H6.5A1.5 1.5 0 0 1 5 17.5V16" />
      <path d="M8 10.5h8" />
      <path d="M8 14h5" />
    </Icon>
  )
}

// Spark — scene reasoning
export function Spark(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5c.45 3.7 1.55 4.8 5.25 5.25-3.7.45-4.8 1.55-5.25 5.25-.45-3.7-1.55-4.8-5.25-5.25C10.45 8.3 11.55 7.2 12 3.5Z" />
      <path d="M18.25 14.5c.2 1.45.65 1.9 2.1 2.1-1.45.2-1.9.65-2.1 2.1-.2-1.45-.65-1.9-2.1-2.1 1.45-.2 1.9-.65 2.1-2.1Z" />
    </Icon>
  )
}

// Location pin
export function Pin(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 20.5c3.8-4.3 5.75-7.4 5.75-10.1a5.75 5.75 0 1 0-11.5 0c0 2.7 1.95 5.8 5.75 10.1Z" />
      <circle cx="12" cy="10.25" r="2.15" />
    </Icon>
  )
}

// Globe
export function Globe(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.3 2.4 3.5 5.4 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.4-3.5-8.5S9.7 5.9 12 3.5Z" />
    </Icon>
  )
}

// Document — research / publications
export function Paper(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13.5 3.5H7.5A2 2 0 0 0 5.5 5.5v13A2 2 0 0 0 7.5 20.5h9a2 2 0 0 0 2-2V8.5L13.5 3.5Z" />
      <path d="M13.5 3.5V8.5h5" />
      <path d="M9 13h6" />
      <path d="M9 16.5h4" />
    </Icon>
  )
}

// Upload tray
export function Upload(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 15.5V4.5" />
      <path d="m8 8.5 4-4 4 4" />
      <path d="M5 14.5v3A2 2 0 0 0 7 19.5h10a2 2 0 0 0 2-2v-3" />
    </Icon>
  )
}

// Close
export function X(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </Icon>
  )
}
