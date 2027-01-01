export function RockUnderside({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 320 34" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill="#6f6253"
        d="M0 0H320V12L312 32L298 16L288 26L274 14L262 34L248 18L236 28L222 12L208 30L194 16L180 34L164 20L152 29L138 14L124 32L110 18L98 34L84 16L72 30L58 18L44 33L30 15L16 28L0 18Z"
      />
      <path
        fill="#94846f"
        d="M312 32L320 12L316 8ZM262 34L274 14L268 8ZM180 34L194 16L188 8ZM124 32L138 14L132 8ZM98 34L110 18L104 10ZM44 33L58 18L52 10ZM16 28L30 15L24 10Z"
      />
      <path
        fill="#4b3f34"
        d="M312 32L298 16L304 8ZM262 34L248 18L256 10ZM180 34L164 20L172 10ZM124 32L110 18L118 10ZM98 34L84 16L92 10ZM44 33L30 15L38 10Z"
      />
      <path
        d="M18 8L48 5L72 9M118 7L152 4L184 8M214 6L244 9L276 5M292 7L312 10"
        stroke="#4b3f34"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path className="cta-rock__crystal" d="M152 24L157 10L162 22L157 30Z" />
      <path
        className="cta-rock__crystal cta-rock__crystal--bright"
        d="M157 10L160 21L157 24Z"
      />
      <path className="cta-rock__crystal" d="M228 21L232 10L236 19L232 26Z" />
      <path className="cta-rock__crystal" d="M86 22L89 12L92 20L89 27Z" />
    </svg>
  );
}

export function MossFringe({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 320 22" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill="#3f5c24"
        d="M0 20L0 12L5 5L10 13L16 2L22 11L28 5L34 14L42 3L48 12L56 6L62 14L72 4L80 12L88 5L96 13L106 2L114 11L124 5L132 13L142 3L150 12L160 6L168 14L178 4L188 12L198 2L206 10L216 5L224 13L236 3L244 11L254 5L262 13L274 4L282 12L292 6L298 13L308 5L314 11L320 8V20Z"
      />
      <path
        fill="#6d9a32"
        d="M0 22L4 15L9 19L14 11L20 18L27 12L33 19L42 10L48 18L58 12L64 19L75 11L81 18L93 12L100 19L112 11L119 17L130 12L137 19L149 11L156 18L168 12L175 19L188 10L195 17L207 12L214 19L228 11L235 18L247 12L254 19L267 11L274 17L286 12L293 18L304 12L312 17L320 14V22Z"
      />
      <path
        fill="#a8d25a"
        d="M16 12L20 6L24 12ZM42 10L47 4L52 11ZM106 10L111 4L116 10ZM178 11L183 5L188 11ZM236 11L241 5L246 12ZM298 12L303 6L308 12Z"
      />
    </svg>
  );
}

export function VineSprig({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 70" fill="none" aria-hidden="true">
      <path
        d="M10 10C26 10 38 16 44 30C48 40 46 52 38 64"
        stroke="#4d6a2a"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d="M30 15C40 12 48 8 54 2" stroke="#4d6a2a" strokeWidth="2" strokeLinecap="round" />
      <path d="M45 34C53 36 58 42 60 50" stroke="#4d6a2a" strokeWidth="2" strokeLinecap="round" />
      <path d="M30 15C34 7 43 4 52 6C47 14 39 18 30 15Z" fill="#7fb03a" />
      <path d="M44 30C52 26 60 27 64 33C56 38 48 37 44 30Z" fill="#5d8c2c" />
      <path d="M46 44C53 42 60 45 63 52C55 54 48 51 46 44Z" fill="#8fbe45" />
      <path d="M38 57C43 55 51 57 54 63C47 66 40 63 38 57Z" fill="#5d8c2c" />
      <path d="M20 12C14 5 6 5 0 10C8 15 16 15 20 12Z" fill="#93c147" />
      <g transform="translate(52 16)">
        <circle cx="0" cy="-4" r="2.6" fill="#f4a8c6" />
        <circle cx="4" cy="0" r="2.6" fill="#f4a8c6" />
        <circle cx="0" cy="4" r="2.6" fill="#f4a8c6" />
        <circle cx="-4" cy="0" r="2.6" fill="#f4a8c6" />
        <circle cx="0" cy="0" r="1.8" fill="#ffe4ef" />
      </g>
      <path d="M52 58L60 55L63 62L56 66Z" fill="#6f6253" />
      <path d="M58 47L63 45L64 50L60 52Z" fill="#94846f" />
    </svg>
  );
}
