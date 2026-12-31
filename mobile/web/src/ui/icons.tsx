import type { ReactNode } from "react";

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export const PanesIcon = () => svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10" /></>);
export const SessionsIcon = () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const TasksIcon = () => svg(<><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3.5 6 1.5 1.5L7 5M3.5 12l1.5 1.5L7 11M3.5 18l1.5 1.5L7 17" /></>);
export const StatsIcon = () => svg(<><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></>);
export const BellIcon = ({ on }: { on: boolean }) => svg(<><path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" />{!on && <path d="m4 4 16 16" />}</>);
export const ThemeIcon = () => svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>);
export const LookIcon = () => svg(<><path d="M12 3a9 9 0 1 0 0 18c1.7 0 2-1.2 1.3-2.2-.7-1-.2-2.3 1.2-2.3H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.5Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7.5" r="1" /></>);
export const PaperclipIcon = () => svg(<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 7" />);
export const CameraIcon = () => svg(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>);
export const MicIcon = () => svg(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>);
export const ChevronIcon = ({ up = false }: { up?: boolean }) => svg(<path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />);
export const PinIcon = () => svg(<><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6Z" /><path d="M12 14v7" /></>);
export const TerminalIcon = () => svg(<><path d="m5 8 4 4-4 4" /><path d="M12 17h7" /></>);
export const BackIcon = () => svg(<path d="m15 18-6-6 6-6" />);
/** Previous / next pane: a double chevron, so a whole-pane step is not read as Back. */
export const WalkBackIcon = () => svg(<><path d="m11 17-5-5 5-5" /><path d="m18 17-5-5 5-5" /></>);
export const WalkNextIcon = () => svg(<><path d="m13 7 5 5-5 5" /><path d="m6 7 5 5-5 5" /></>);
export const MonitorIcon = () => svg(<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M9 20h6M12 16v4" /></>);
export const GaugeIcon = () => svg(<><path d="M4 18a8 8 0 1 1 16 0" /><path d="m12 18 4-6" /></>);
export const PhoneIcon = () => svg(<><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></>);
export const SearchIcon = () => svg(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>);
export const SelectIcon = () => svg(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>);
export const DownloadIcon = () => svg(<><path d="M12 4v11" /><path d="m7 11 5 5 5-5" /><path d="M5 20h14" /></>);
export const TopIcon = () => svg(<><path d="M5 4h14" /><path d="m7 14 5-5 5 5M12 9v11" /></>);
export const MoonIcon = () => svg(<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />);
export const StewardIcon = () => svg(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5v-8Z" /><path d="M9 8.5h6M9 11.5h3.5" /></>);
export const SpeakerIcon = ({ stop = false }: { stop?: boolean }) => svg(<><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />{stop ? <path d="m16 9 5 6M21 9l-5 6" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}</>);
export const FolderIcon = () => svg(<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2.5h6.5A2.5 2.5 0 0 1 21 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Z" />);
export const FileIcon = () => svg(<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5" /></>);
export const ClearIcon = () => svg(<path d="m7 7 10 10M17 7 7 17" />);

export const WordingIcon = () => svg(<><path d="m4 20 9-9M13 11l3-3 3 3-3 3z" /><path d="M7 4v3M5.5 5.5h3M18 15v3M16.5 16.5h3" /></>);
