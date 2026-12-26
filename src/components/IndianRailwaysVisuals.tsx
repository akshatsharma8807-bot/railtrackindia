export function RailTrackLogoMark({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <div
      className={`${className} rounded-full bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] flex items-center justify-center shadow-[0_6px_18px_rgba(37,99,235,0.45)] ring-2 ring-white/20 shrink-0`}
    >
      <svg viewBox="0 0 36 36" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
        <path
          d="M11 9.5C11 7.57 12.57 6 14.5 6H21.5C23.43 6 25 7.57 25 9.5V21C25 23.21 23.21 25 21 25H15C12.79 25 11 23.21 11 21V9.5Z"
          fill="white"
        />
        <rect x="13.5" y="10" width="9" height="6.5" rx="1.6" fill="#1D4ED8" />
        <circle cx="15" cy="20.2" r="1.45" fill="#1D4ED8" />
        <circle cx="21" cy="20.2" r="1.45" fill="#1D4ED8" />
        <path d="M13.5 25L9.5 30.5M22.5 25L26.5 30.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M11.8 28.3H24.2" stroke="#93C5FD" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Stylized glowing silhouette of India with subtle tricolor swoosh for the sidebar highlight card */
export function IndiaExploreBadgeSvg() {
  return (
    <svg viewBox="0 0 110 92" className="w-[74px] h-[64px] shrink-0" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="indiaStroke" x1="0" y1="0" x2="110" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#93C5FD" />
        </linearGradient>
        <filter id="indiaGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* Simplified stylized silhouette of India */}
      <path
        d="M44 8L53 12L58 20L64 25L68 30L81 30L92 36L95 43L84 47L78 43L71 48L68 57L62 63L56 72L52 84L47 85L43 75L37 64L30 57L25 48L18 44L21 36L28 33L33 27L37 19L44 8Z"
        fill="rgba(37, 99, 235, 0.25)"
        stroke="url(#indiaStroke)"
        strokeWidth="2"
        strokeLinejoin="round"
        filter="url(#indiaGlow)"
      />
      {/* Subtle glowing rail route line */}
      <path d="M46 21C44 38 56 44 50 75" stroke="#BFDBFE" strokeWidth="1.2" strokeDasharray="2 3" opacity="0.85" />
      <circle cx="46" cy="21" r="2.2" fill="#FFFFFF" />
      <circle cx="34" cy="48" r="1.9" fill="#93C5FD" />
      <circle cx="50" cy="75" r="2.2" fill="#FFFFFF" />
      {/* Subtle tricolor swoosh */}
      <path d="M52 72C66 64 84 62 103 65C88 68 72 72 58 79" stroke="#F97316" strokeWidth="2.6" strokeLinecap="round" opacity="0.92" />
      <path d="M55 76C69 68 85 66 101 69" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
      <path d="M58 80C71 72 86 71 99 73" stroke="#22C55E" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}

/** Subtle architectural silhouette of iconic Indian landmarks for the At-a-Glance stats card */
export function IndianLandmarksSilhouette({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 280 78"
      className={className}
      fill="currentColor"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      {/* Taj Mahal & domes left */}
      <path d="M0 78V52H10V40H14V52H22V44C22 39 26 36 28 34C30 36 34 39 34 44V52H42V40H46V52H56V78H0Z" opacity="0.28" />
      {/* Qutub-style minaret */}
      <path d="M70 78L73 20H79L82 78H70Z" opacity="0.34" />
      <rect x="69" y="18" width="14" height="3" rx="1" opacity="0.34" />
      {/* India Gate central arch */}
      <path
        d="M112 78V28H106V22H112V16H168V22H174V28H168V78H154V48C154 40.3 147.7 34 140 34C132.3 34 126 40.3 126 48V78H112Z"
        opacity="0.45"
      />
      {/* Heritage domes & towers right */}
      <path d="M192 78V48H202V39C202 33 207 29 210 26C213 29 218 33 218 39V48H228V36H234V48H246V42H252V48H264V32H270V48H280V78H192Z" opacity="0.32" />
      {/* Soft skyline horizon bar */}
      <rect x="0" y="72" width="280" height="6" opacity="0.4" />
    </svg>
  );
}
