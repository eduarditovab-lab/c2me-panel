const paths = {
  home: (
    <>
      <path d="M3 11 12 3l9 8" />
      <path d="M6 9.5V21h12V9.5" />
    </>
  ),
  megaphone: (
    <>
      <path d="M4 10h5l8-4v12l-8-4H4V10z" />
      <path d="M9 14.5v3.5h2.5" />
      <path d="M18 9.5h2M18 12h2.5M18 14.5H20" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19" />
      <circle cx="17" cy="9" r="2.2" />
      <path d="M17 13.2a3.8 3.8 0 0 1 3.5 3.6V19" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" />
      <path d="M3 10h18" />
      <path d="M7 15h4" />
    </>
  ),
  more: (
    <>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
    </>
  ),
  plus: <path d="M12 4v16M4 12h16" />,
  back: <path d="M15 4 7 12l8 8" />,
  forward: <path d="M9 4l8 8-8 8" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M5 19l1.2-3.4A8 8 0 1 1 8.6 17.8L5 19z" />
      <path d="M9 10.5c.3 2 1.8 3.4 3.8 3.8" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  phone: (
    <path d="M7 3h3l1.5 4-2 1.2a12 12 0 0 0 6.3 6.3L17 12.5 21 14v3a2 2 0 0 1-2.2 2A15 15 0 0 1 5 7.2 2 2 0 0 1 7 3z" />
  ),
  logout: (
    <>
      <path d="M9 4H5v16h4" />
      <path d="M10 12h10M16 8l4 4-4 4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 20V11M12 20V5M17 20v-6" />
    </>
  ),
  academy: (
    <>
      <path d="M3 10 12 5l9 5-9 5-9-5z" />
      <path d="M7 12v5l5 3 5-3v-5" />
    </>
  ),
  link: (
    <>
      <path d="M9 15H7a4 4 0 0 1 0-8h4" />
      <path d="M15 9h2a4 4 0 0 1 0 8h-4" />
      <path d="M8 12h8" />
    </>
  ),
  chat: (
    <>
      <path d="M4 5h16v11H8l-4 3V5z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  pipeline: (
    <>
      <path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z" />
    </>
  ),
  flow: (
    <>
      <rect x="3" y="4" width="6" height="6" />
      <rect x="15" y="9" width="6" height="6" />
      <rect x="3" y="14" width="6" height="6" />
      <path d="M9 7h4v5M9 17h4v-5" />
    </>
  ),
  star: <path d="m12 3 2.4 5.4L20 9.2l-4 3.8.9 5.8L12 16.2 7.1 18.8 8 13 4 9.2l5.6-.8L12 3z" />,
  check: <path d="m4 12 5 5L20 6" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M9.5 9.7A3 3 0 0 0 14.3 14" />
      <path d="M6.2 6.5C4 8.2 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1" />
      <path d="M18.4 15.2C20.4 13.6 22 12 22 12s-4-7-10-7c-.8 0-1.6.1-2.3.3" />
    </>
  ),
  launchpad: (
    <>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <path d="M14 18h7M17.5 14.5v7" />
    </>
  ),
  sparkle: (
    <>
      <rect x="5" y="3" width="14" height="18" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  repeat: (
    <>
      <path d="M4 8h12V4l4 5-4 5V10" />
      <path d="M20 16H8v4l-4-5 4-5v4" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle cx="8" cy="7" r="2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
      <circle cx="10" cy="17" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  image: (
    <>
      <rect x="4" y="5" width="16" height="14" />
      <circle cx="9" cy="10" r="1.4" />
      <path d="m4 16 4.5-3.5 3 2.5 2.5-2L20 17" />
    </>
  ),
  userplus: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19v-1.2A4.3 4.3 0 0 1 7.8 13h2.4" />
      <path d="M16 13v7M12.5 16.5h7" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2H4.5L6 16z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </>
  ),
  file: (
    <>
      <path d="M7 3h7l4 4v14H7V3z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.6 2.8 2.6 15.2 0 18M12 3c-2.6 2.8-2.6 15.2 0 18" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="11" height="11" />
      <path d="M5 15V5h10" />
    </>
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4v5h-5" />
    </>
  ),
  external: (
    <>
      <path d="M14 5h5v5" />
      <path d="M19 5 10 14" />
      <path d="M17 13v6H5V7h6" />
    </>
  ),
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />,
};

export function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function Mark({ size = 36 }) {
  return (
    <img
      className="mark"
      src="/marca/insignia.png"
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
    />
  );
}
