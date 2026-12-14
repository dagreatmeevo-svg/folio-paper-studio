// A line engraving built from orbital paths and a stack of contour lines.
import React from 'react';

export const Observatory = React.memo(function Observatory() {
  return (
    <svg
      className="observatory"
      viewBox="0 0 700 780"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#062936" />
          <stop offset=".64" stopColor="#116261" />
          <stop offset="1" stopColor="#042838" />
        </linearGradient>
        <radialGradient id="moon" cx=".28" cy=".19" r=".81">
          <stop stopColor="#fff9d9" />
          <stop offset=".55" stopColor="#fbce90" />
          <stop offset="1" stopColor="#df8961" />
        </radialGradient>
        <pattern id="etch" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0h4" stroke="#613c32" opacity=".25" />
        </pattern>
      </defs>
      <path fill="url(#sky)" d="M0 0H700V780H0z" />
      {Array.from({ length: 240 }, (_, i) => (
        <circle
          key={i}
          cx={350 + 345 * Math.sin(i * 78.57)}
          cy={(i * 179.32) % 620}
          r={i % 5 === 0 ? 1.4 : 0.7}
          fill="white"
          opacity={0.25 + (i % 4) * 0.15}
        />
      ))}
      <g transform="translate(350 350)">
        <g stroke="#b1ede2" opacity=".55" fill="none" strokeWidth=".85">
          <circle r="207" />
          <circle r="198" strokeDasharray="1 6" />
          <circle r="156" strokeDasharray="2 6" />
          <path d="M0-257V234M-272 0H272M-183-183 165 165" />
          <ellipse rx="300" ry="88" transform="rotate(-28)" />
          <ellipse rx="260" ry="118" transform="rotate(58)" />
        </g>
        <circle r="102" fill="url(#moon)" />
        <circle r="102" fill="url(#etch)" />
        <path d="M-265 141A300 88 -28 0 0 265-141" stroke="#ffedbb" fill="none" />
        <circle cx="-146" cy="-146" r="13" fill="#a1ecdb" />
        <circle cx="207" r="7" fill="#ffdfac" />
        <circle cy="-207" r="5" fill="#fff" />
        {[
          [152, -165],
          [-192, 87],
          [60, 154],
          [-248, -40],
          [255, 43],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={`translate(${x} ${y})`}
            fill="#fff9dc"
            d="M0-13Q1 0 10 0Q1 0 0 13Q-1 0-10 0Q-1 0 0-13"
          />
        ))}
      </g>
      {Array.from({ length: 82 }, (_, i) => {
        const y = 414 + i * 5;
        return (
          <path
            key={i}
            d={`M-10 ${y} C160 ${y - 40 + Math.sin(i / 9) * 120} 230 ${y + 245} 427 ${y + 114 - i * 1.8} S630 ${y - 75 + Math.cos(i / 11) * 120} 720 ${y - 22} V900H-10Z`}
            fill="#07343e"
            stroke="#8bdfcc"
            strokeOpacity={0.75 - i * 0.008}
            strokeWidth=".95"
          />
        );
      })}
    </svg>
  );
});
