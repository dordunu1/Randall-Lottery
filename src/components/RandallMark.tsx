import { useId } from 'react'

function RandallMark({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '')
  const grad = `randall-gold-${uid}`

  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      aria-hidden
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={grad} x1="20" y1="4" x2="20" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff8dc" />
          <stop offset="0.35" stopColor="#f0d78c" />
          <stop offset="0.65" stopColor="#e0b35a" />
          <stop offset="1" stopColor="#8a6220" />
        </linearGradient>
        <filter id={`${grad}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1" stdDeviation="0.6" floodColor="#e0b35a" floodOpacity="0.45" />
        </filter>
      </defs>
      <path
        fill={`url(#${grad})`}
        filter={`url(#${grad}-glow)`}
        d="M11 7h11.2c5.2 0 8.3 2.8 8.3 7.4 0 3.6-2 6.1-5.2 7.1l6.7 13.5h-7.4l-5.9-12H16.5v12h-5.5V7zm5.5 5.8V19h4.8c2.6 0 4.1-1.4 4.1-3.8 0-2.3-1.5-3.7-4.1-3.7H16.5z"
      />
    </svg>
  )
}

export { RandallMark }
