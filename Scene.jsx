import React from "react";
export default function Scene() {
  return (
    <svg
      viewBox="0 0 510 230"
      preserveAspectRatio="none"
      className="scene"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#91d8ed" />
          <stop offset=".67" stopColor="#ffe2ac" />
          <stop offset="1" stopColor="#e0efd7" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".32" stopColor="white" />
        </linearGradient>
        <linearGradient id="roof" x2=".8" y2="1">
          <stop stopColor="#183550" />
          <stop offset="1" stopColor="#38718a" />
        </linearGradient>
        <mask id="edge">
          <rect width="510" height="230" fill="url(#fade)" />
        </mask>
        <pattern
          id="panel"
          width="22"
          height="15"
          patternUnits="userSpaceOnUse"
        >
          <rect
            width="22"
            height="15"
            fill="#276490"
            stroke="#8ac7e4"
            strokeWidth="1.4"
          />
        </pattern>
        <pattern
          id="window"
          width="12"
          height="13"
          patternUnits="userSpaceOnUse"
        >
          <rect x="3" y="2" width="5" height="7" fill="#ffe4a2" />
        </pattern>
        <g id="palm" fill="#166164">
          <path d="M0 0Q9 -54 -5 -100 Q16 -53 8 0Z" />
          <path d="M-5 -98Q-48 -113 -47 -75Q-32 -94 -5 -96Q-43 -79 -28 -54Q-23 -79 -5 -96Q3 -76 32 -78Q22 -95 -5 -98Q15 -110 44 -93Q27 -124 -5 -100Q2 -121 18 -130Q-7 -131 -5 -101Q-24 -133 -42 -119Q-20 -115 -5 -98" />
        </g>
      </defs>
      <g mask="url(#edge)">
        <rect width="510" height="230" fill="url(#sky)" />
        <circle cx="379" cy="80" r="59" fill="#fff8d2" opacity=".26" />
        <circle cx="379" cy="80" r="39" fill="#fff8d2" />
        <path
          d="M47 65H206Q207 57 180 57Q158 26 139 51Q120 43 109 59Z M376 43H510V34H470Q451 9 430 35Z"
          fill="#fff"
          opacity=".58"
        />
        <g stroke="#326579" strokeWidth="2" fill="none">
          <path d="M224 45q6 -2 10 4q4 -7 11 -6M257 30q6 -1 9 4q5 -5 10 -5M304 52q5 -2 9 3q3 -5 9 -5" />
        </g>
        {Array.from({ length: 23 }, (_, i) => (
          <rect
            key={i}
            x={i * 24}
            y={103 + Math.sin(i * 17) * 19}
            width="22"
            height="85"
            fill="#669fa7"
            opacity=".46"
          />
        ))}
        <path d="M0 160Q102 124 219 157T510 130V230H0" fill="#619c8a" />
        <path d="M0 184Q117 149 258 175T510 152V230H0" fill="#328375" />
        <use href="#palm" transform="translate(457 180) scale(1.12)" />
        <use href="#palm" transform="translate(139 186) scale(.78)" />
        <path d="M0 208Q200 156 510 190V230H0" fill="#1c645c" />
        <path d="M154 202L287 173L458 230H248Z" fill="#93ac99" />
        <path d="M194 133L244 86L296 133V193H194Z" fill="#fff3d7" />
        <path d="M296 132H400V193H296Z" fill="#acd5cf" />
        <path
          d="M178 136L242 74H354L417 136H295L242 86L190 136Z"
          fill="url(#roof)"
        />
        <path
          d="M190 134L242 85L296 135H410"
          stroke="#fff7de"
          strokeWidth="5"
          fill="none"
        />
        <rect
          transform="matrix(1 0 1 1 263 82)"
          width="88"
          height="45"
          fill="url(#panel)"
          stroke="#bdd9e9"
          strokeWidth="2"
        />
        <path d="M162 153H268V196H162Z" fill="#ffe9bf" />
        <path d="M149 157L165 134H276L291 157Z" fill="url(#roof)" />
        {[175, 201, 315, 343].map((x) => (
          <g key={x}>
            <rect x={x} y="163" width="21" height="22" fill="#24475d" />
            <rect x={x + 2} y="165" width="17" height="18" fill="#ffca71" />
            <path d={`M${x + 10} 163v22`} stroke="#24475d" strokeWidth="2" />
          </g>
        ))}
        <rect x="238" y="161" width="24" height="35" fill="#27485c" />
        <circle cx="254" cy="179" r="2" fill="#ffda91" />
        <circle
          cx="242"
          cy="114"
          r="9"
          fill="#ffca71"
          stroke="#27485c"
          strokeWidth="4"
        />
        <path
          d="M372 137V149H383V170"
          fill="none"
          stroke="#13a999"
          strokeWidth="3"
        />
        <rect
          x="372"
          y="156"
          width="24"
          height="36"
          rx="4"
          fill="white"
          stroke="#217f7c"
          strokeWidth="2"
        />
        <path d="M386 163L378 175H383L381 183L390 171H385Z" fill="#0ca784" />
        {[80, 119, 144, 294, 412, 444, 495].map((x, i) => (
          <circle
            key={x}
            cx={x}
            cy={204 + (i % 3) * 6}
            r={22 + (i % 3) * 5}
            fill={i % 2 ? "#125952" : "#247563"}
          />
        ))}
        <path d="M0 227L114 202L252 230H510V238H0" fill="#114d4d" />
      </g>
    </svg>
  );
}
