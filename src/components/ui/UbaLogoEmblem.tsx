import { useId } from 'react';

interface UbaLogoEmblemProps {
  className?: string;
  size?: number;
  title?: string;
}

/**
 * Vector emblem faithful to the official Unnat Bharat Abhiyan (UBA) circular seal:
 * - Unclipped "UNNAT BHARAT ABHIYAN" curved arc typography spanning across the golden sun
 * - Crisp forest-green linework silhouette with detailed shawl drapery and walking staff
 * - Warm cream & antique rim preserved cleanly at every display size
 */
export default function UbaLogoEmblem({
  className = '',
  size = 44,
  title = 'Unnat Bharat Abhiyan',
}: UbaLogoEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const sunGradId = `uba-sun-${uid}`;
  const hillGradId = `uba-hill-${uid}`;
  const arcPathId = `uba-arc-${uid}`;
  const clipId = `uba-clip-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={className}
    >
      <title>{title}</title>
      <defs>
        <radialGradient id={sunGradId} cx="50%" cy="54%" r="54%">
          <stop offset="0%" stopColor="#FFFCE4" />
          <stop offset="44%" stopColor="#FFE96A" />
          <stop offset="78%" stopColor="#F8C626" />
          <stop offset="100%" stopColor="#E49D16" />
        </radialGradient>
        <linearGradient id={hillGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E8A928" />
          <stop offset="100%" stopColor="#C97C10" />
        </linearGradient>
        <clipPath id={clipId}>
          <circle cx="100" cy="100" r="89" />
        </clipPath>
        {/* Extended >200deg arc ensures every character from "U" to "N" stays inside without clipping */}
        <path id={arcPathId} d="M 33,114 A 69,69 0 1,1 167,114" />
      </defs>

      {/* Outer cream & warm stone concentric rim */}
      <circle cx="100" cy="100" r="98" fill="#DEC8A4" />
      <circle cx="100" cy="100" r="94" fill="#EFE4CE" />

      {/* Golden sun interior */}
      <circle cx="100" cy="100" r="89" fill={`url(#${sunGradId})`} />

      <g clipPath={`url(#${clipId})`}>
        {/* Warm ochre horizon curve bottom-right */}
        <path
          d="M 134,158 Q 162,146 190,164 L 190,192 L 134,192 Z"
          fill={`url(#${hillGradId})`}
          opacity="0.92"
        />

        {/* Crisp, fully unclipped UNNAT BHARAT ABHIYAN curved typography */}
        <text
          fill="#113826"
          fontFamily="Inter, system-ui, -apple-system, sans-serif"
          fontSize="14.2"
          fontWeight="800"
          letterSpacing="0.8"
        >
          <textPath
            href={`#${arcPathId}`}
            startOffset="50%"
            textAnchor="middle"
            method="align"
            spacing="auto"
          >
            UNNAT BHARAT ABHIYAN
          </textPath>
        </text>

        {/* Subtle ambient inner halo around head silhouette */}
        <circle cx="100" cy="104" r="38" fill="#FFFDF2" opacity="0.16" />

        {/* Walking stick (bamboo staff) */}
        <path
          d="M 136,56 C 134.2,62 136.8,69 136.8,80 L 135.2,124 L 139.2,124 L 140.2,78 C 140.2,67 137.4,61 139,55.2 Z"
          fill="#F9FAF8"
          stroke="#113826"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {/* Left & Right Ear outlines */}
        <path
          d="M 85,73 C 82.5,68 81.8,77.5 85,81.5"
          fill="#F9FAF8"
          stroke="#113826"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M 109,75 C 113,72 112,81 107,84"
          fill="#F9FAF8"
          stroke="#113826"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Head silhouette */}
        <path
          d="M 85.8,82.5 C 84.2,65 92,54.5 101,55.5 C 110,56.5 111.8,68 106,84.5 Z"
          fill="#F9FAF8"
          stroke="#113826"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />

        {/* Subtle neck contour */}
        <path
          d="M 88,83.5 Q 96,86 105,84.5"
          fill="none"
          stroke="#113826"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Khadi shawl & robe fill */}
        <path
          d="M 38,156 C 47,125 58,97 76,87 C 81.5,81 95,82 106,87 C 113,88 117,92 117,95 C 122,95 125,98 124,104 C 132,109 135,121 135,134 L 144,122 C 146.5,125 147,131 144,137 L 152,175 C 138,187 120,192 100,192 C 74,192 50,179 38,156 Z"
          fill="#F9FAF8"
        />

        {/* Outer shawl & shoulder outline */}
        <path
          d="M 39,155 C 48,123 58,97 76,87 C 82,81 96,82 107,87 C 114,88 117,92 116,96"
          fill="none"
          stroke="#113826"
          strokeWidth="2.7"
          strokeLinecap="round"
        />

        {/* Upper shoulder drape collar curve */}
        <path
          d="M 74,88 C 77,104 89,112 102,107 C 110,104 114,99 116,96"
          fill="none"
          stroke="#113826"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Main diagonal Khadi shawl wrap */}
        <path
          d="M 66,118 C 63,134 64,146 70,152 C 83,144 103,124 123,98"
          fill="none"
          stroke="#113826"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Double-line shawl inner seam for depth */}
        <path
          d="M 74,146 C 88,136 105,120 119,102"
          fill="none"
          stroke="#113826"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Right arm & hand holding staff */}
        <path
          d="M 118,96 C 124,95 126,99 124,104 C 131,110 135,122 135,136"
          fill="none"
          stroke="#113826"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M 133,120 C 136,114 142,115 144,122 C 147,127 146,133 142,138 C 146,149 149,161 151,173"
          fill="none"
          stroke="#113826"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Crisp finger clasp lines on staff grip */}
        <path
          d="M 136,118 Q 140,119 141.5,122 M 136,122.5 Q 140.5,123.5 142,126"
          fill="none"
          stroke="#113826"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Detailed lower garment & drapery folds */}
        <path
          d="M 67,178 C 85,169 102,155 117,138"
          fill="none"
          stroke="#113826"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M 88,162 C 97,153 105,144 112,134"
          fill="none"
          stroke="#113826"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M 103,182 C 114,172 124,158 130,141"
          fill="none"
          stroke="#113826"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M 129,184 C 133,174 136,162 136,150"
          fill="none"
          stroke="#113826"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>

      {/* Crisp inner & outer framing rings */}
      <circle
        cx="100"
        cy="100"
        r="89"
        fill="none"
        stroke="#B99A6B"
        strokeWidth="1.6"
        opacity="0.85"
      />
      <circle
        cx="100"
        cy="100"
        r="97.5"
        fill="none"
        stroke="#C6AE82"
        strokeWidth="1"
        opacity="0.7"
      />
    </svg>
  );
}
