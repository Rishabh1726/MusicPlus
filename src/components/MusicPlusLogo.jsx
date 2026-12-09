export function MusicPlusLogo() {
  return (
    <div className="flex items-center gap-3.5">
      {/* Blended Eighth-Note + Plus Emblem */}
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#111513] shadow-[0_0_24px_rgba(22,196,182,0.18)]">
        <svg
          viewBox="0 0 40 44"
          className="h-7 w-7"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="mp-logo-grad" x1="4" y1="4" x2="34" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D8FF48" />
              <stop offset="55%" stopColor="#16C4B6" />
              <stop offset="100%" stopColor="#0E9F93" />
            </linearGradient>
          </defs>
          {/* Note stem & curved flag */}
          <path
            d="M21 5H25.5V29H21V5Z"
            fill="url(#mp-logo-grad)"
          />
          <path
            d="M23.5 5C30.5 6.2 35.5 11.8 34.5 20.5C32.2 15.8 28.4 13.4 23.5 13V5Z"
            fill="url(#mp-logo-grad)"
          />
          {/* Notehead */}
          <circle cx="15" cy="29" r="10.5" fill="url(#mp-logo-grad)" />
          {/* Plus cutout */}
          <rect x="10" y="27.4" width="10" height="3.2" rx="1.6" fill="#0A0D0C" />
          <rect x="13.4" y="24" width="3.2" height="10" rx="1.6" fill="#0A0D0C" />
        </svg>
      </div>

      {/* Two-weight Wordmark matching logo: music (light) + plus (bold accent) */}
      <h1 className="font-display text-2xl leading-none tracking-tight">
        <span className="font-normal text-[#F2F4F0]">music</span>
        <span className="font-extrabold bg-gradient-to-r from-[#D8FF48] to-[#16C4B6] bg-clip-text text-transparent">
          plus
        </span>
      </h1>
    </div>
  );
}
