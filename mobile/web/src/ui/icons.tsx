import type { ReactNode } from "react";

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export const PanesIcon = () => svg(<><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /></>);
export const SessionsIcon = () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const TasksIcon = () => svg(<><path d="m9 11 3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>);
export const StatsIcon = () => svg(<path d="M18 20V10M12 20V4M6 20v-6" />);
export const BellIcon = ({ on }: { on: boolean }) => svg(<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />{!on && <path d="m4 4 16 16" />}</>);
export const LookIcon = () => svg(<><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /><path d="M13.5 6.5h.01M17.5 10.5h.01M6.5 12.5h.01M8.5 7.5h.01" /></>);
export const PaperclipIcon = () => svg(<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 7" />);
export const CameraIcon = () => svg(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>);
export const MicIcon = () => svg(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>);
export const ChevronIcon = ({ up = false }: { up?: boolean }) => svg(<path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />);
export const PinIcon = () => svg(<><path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" /></>);
export const TerminalIcon = () => svg(<><path d="m5 8 4 4-4 4" /><path d="M12 17h7" /></>);
export const BackIcon = () => svg(<path d="m15 18-6-6 6-6" />);
/** Previous / next pane: a double chevron, so a whole-pane step is not read as Back. */
export const WalkBackIcon = () => svg(<><path d="m11 17-5-5 5-5" /><path d="m18 17-5-5 5-5" /></>);
export const WalkNextIcon = () => svg(<><path d="m13 7 5 5-5 5" /><path d="m6 7 5 5-5 5" /></>);
export const GaugeIcon = () => svg(<><path d="m12 14 4-4" /><path d="M3.34 19a10 10 0 1 1 17.32 0" /></>);
export const SearchIcon = () => svg(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>);
export const SelectIcon = () => svg(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>);
export const DownloadIcon = () => svg(<><path d="M12 4v11" /><path d="m7 11 5 5 5-5" /><path d="M5 20h14" /></>);
export const TopIcon = () => svg(<><path d="M5 4h14" /><path d="m7 14 5-5 5 5M12 9v11" /></>);
export const StewardIcon = () => svg(<><path d="M6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-8A2.5 2.5 0 0 1 6.5 3z" /><path d="M9 8.5h6M9 11.5h3.5" /></>);
export const LensIcon = () => svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5" /></>);
export const MoreIcon = () => svg(<path d="M5 12h.01M12 12h.01M19 12h.01" />);
export const SpeakerIcon = ({ stop = false }: { stop?: boolean }) => svg(<><path d="M11 5 6 9H2v6h4l5 4z" />{stop ? <path d="m16 9 5 6M21 9l-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />}</>);
export const FolderIcon = () => svg(<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2.5h6.5A2.5 2.5 0 0 1 21 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Z" />);
export const FileIcon = () => svg(<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5" /></>);
export const ClearIcon = () => svg(<path d="m7 7 10 10M17 7 7 17" />);

export const WordingIcon = () => svg(<><path d="m4 20 9-9M13 11l3-3 3 3-3 3z" /><path d="M7 4v3M5.5 5.5h3M18 15v3M16.5 16.5h3" /></>);
