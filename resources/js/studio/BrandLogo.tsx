export function BrandLogo({ size = 38, showWordmark = true }: { size?: number; showWordmark?: boolean }) {
    return (
        <span className="inline-flex shrink-0 items-center gap-2.5">
            <svg
                width={size}
                height={size}
                viewBox="0 0 200 200"
                fill="none"
                role="img"
                aria-label="Neural Fretboard"
                className="block shrink-0"
            >
                <defs>
                    <filter id="nfLogoGlow" x="-150%" y="-150%" width="400%" height="400%">
                        <feGaussianBlur stdDeviation="5" result="b" />
                        <feMerge>
                            <feMergeNode in="b" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>
                </defs>
                <rect x="22" y="22" width="156" height="156" rx="40" fill="none" stroke="#00e5c8" strokeWidth="6.5" />
                <g stroke="#00e5c8" strokeWidth="3.4" strokeLinecap="round">
                    <line x1="50" y1="46" x2="50" y2="154" />
                    <line x1="70" y1="46" x2="70" y2="154" />
                    <line x1="90" y1="46" x2="90" y2="154" />
                    <line x1="110" y1="46" x2="110" y2="154" />
                    <line x1="130" y1="46" x2="130" y2="154" />
                    <line x1="150" y1="46" x2="150" y2="154" />
                </g>
                <g className="nf-logo-note">
                    <circle cx="110" cy="112" r="11" fill="#aaff00" filter="url(#nfLogoGlow)" />
                    <circle cx="110" cy="112" r="4.5" fill="#eaffb0" />
                </g>
            </svg>
            {showWordmark && (
                <span className="hidden flex-col justify-center leading-none xl:flex">
                    <span
                        className="text-[13.5px] font-extrabold tracking-[0.22em] text-[#eef4f6]"
                        style={{ fontFamily: 'var(--font-brand)' }}
                    >
                        NEURAL
                    </span>
                    <span
                        className="mt-0.5 text-[13.5px] font-extrabold tracking-[0.15em] text-[#00e5c8]"
                        style={{ fontFamily: 'var(--font-brand)' }}
                    >
                        FRETBOARD
                    </span>
                </span>
            )}
        </span>
    );
}
