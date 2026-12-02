import React from 'react'

type IconProps = {
  size?: number
} & React.SVGProps<SVGSVGElement>

const base = (size: number | undefined, props: React.SVGProps<SVGSVGElement>) => ({
  width: size ?? 18,
  height: size ?? 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
  ...props
})

export const MicIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v3" />
  </svg>
)

export const PauseIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <rect x="6.5" y="5" width="3.5" height="14" rx="1" />
    <rect x="14" y="5" width="3.5" height="14" rx="1" />
  </svg>
)

export const PlayIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
)

export const TrashIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M4 7h16" />
    <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    <path d="M6.5 7l1 12a1 1 0 0 0 1 .9h7a1 1 0 0 0 1-.9l1-12" />
    <path d="M10 11v5M14 11v5" />
  </svg>
)

export const SparklesIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M12 4l1.7 4.6L18 10.2l-4.3 1.6L12 16.5l-1.7-4.7L6 10.2l4.3-1.6z" />
    <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
  </svg>
)

export const LoaderIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M12 3a9 9 0 1 1-6.4 2.6" />
  </svg>
)

export const FileXIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8z" />
    <path d="M14 3v5h5" />
    <path d="M10 12.5l4 4M14 12.5l-4 4" />
  </svg>
)

export const CopyIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <rect x="9" y="9" width="11" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
)

export const CopyClearIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <rect x="9" y="9" width="11" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    <path d="M12.4 12.9l4.2 4.2M16.6 12.9l-4.2 4.2" />
  </svg>
)

export const UndoIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M4 9h10a5 5 0 0 1 0 10h-3" />
    <path d="M8 5L4 9l4 4" />
  </svg>
)

export const RedoIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M20 9H10a5 5 0 0 0 0 10h3" />
    <path d="M16 5l4 4-4 4" />
  </svg>
)

export const EraserIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M7.5 20l-4-4a1.5 1.5 0 0 1 0-2.1l8.6-8.6a1.5 1.5 0 0 1 2.1 0l5.3 5.3a1.5 1.5 0 0 1 0 2.1L12.2 20" />
    <path d="M7.5 20h13" />
    <path d="M8.5 9.5l6 6" />
  </svg>
)

export const HelpIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.4 9.2a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.2-2.6 3.8" />
    <path d="M12 17.2v.1" />
  </svg>
)

export const GearIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.5a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2l.4 2.5h4l.4-2.5a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" />
  </svg>
)

export const SunIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19" />
  </svg>
)

export const MoonIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M20 13.5A8 8 0 0 1 10.5 4 8 8 0 1 0 20 13.5z" />
  </svg>
)

export const ThumbsUpIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M7 10.5v9.5" />
    <path d="M3.5 12v6.5A1.5 1.5 0 0 0 5 20h11.2a2 2 0 0 0 2-1.6l1.2-6a2 2 0 0 0-2-2.4H13l.8-3.8A1.8 1.8 0 0 0 12 4l-.6.1L7 10.5H5a1.5 1.5 0 0 0-1.5 1.5z" />
  </svg>
)

export const ThumbsDownIcon = ({ size, ...props }: IconProps) => (
  <svg {...base(size, props)}>
    <path d="M17 13.5V4" />
    <path d="M20.5 12V5.5A1.5 1.5 0 0 0 19 4H7.8a2 2 0 0 0-2 1.6l-1.2 6a2 2 0 0 0 2 2.4H11l-.8 3.8A1.8 1.8 0 0 0 12 20l.6-.1 4.4-6.4h2a1.5 1.5 0 0 0 1.5-1.5z" />
  </svg>
)
