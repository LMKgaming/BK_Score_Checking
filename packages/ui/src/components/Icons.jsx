import React from "react";
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  LogOut,
  Maximize2,
  Moon,
  Plus,
  PlusCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";

function createLucideIcon(IconComp) {
  return function WrappedIcon({ size = 16, className, strokeWidth = 1.75 }) {
    return (
      <IconComp
        size={size}
        strokeWidth={strokeWidth}
        aria-hidden="true"
        className={className}
      />
    );
  };
}

export const IconSun = createLucideIcon(Sun);
export const IconMoon = createLucideIcon(Moon);
export const IconRefresh = createLucideIcon(RefreshCw);
export const IconExpand = createLucideIcon(Maximize2);
export const IconLogout = createLucideIcon(LogOut);
export const IconEye = createLucideIcon(Eye);
export const IconEyeOff = createLucideIcon(EyeOff);
export const IconPlus = createLucideIcon(Plus);
export const IconPlusCircle = createLucideIcon(PlusCircle);
export const IconTrash = createLucideIcon(Trash2);
export const IconSave = createLucideIcon(Save);
export const IconDownload = createLucideIcon(Download);
export const IconPrinter = createLucideIcon(Printer);
export const IconUpload = createLucideIcon(Upload);
export const IconRotateCcw = createLucideIcon(RotateCcw);
export const IconChevronDown = createLucideIcon(ChevronDown);
export const IconCopy = createLucideIcon(Copy);
export const IconEdit = createLucideIcon(Edit3);
export const IconSparkles = createLucideIcon(Sparkles);
export const IconCalendar = createLucideIcon(Calendar);
export const IconAlertTriangle = createLucideIcon(AlertTriangle);
export const IconCheck = createLucideIcon(Check);
export const IconAward = createLucideIcon(Award);

export function IconBkMark({ size = 32 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="bk-mark"
    >
      <rect width="32" height="32" rx="7" fill="currentColor" />
      <path
        d="M8.5 9h5.2c1.8 0 3 1 3 2.5 0 1-.5 1.8-1.4 2.1 1.2.3 1.9 1.2 1.9 2.4 0 1.8-1.3 3-3.4 3H8.5V9zm2.4 2v2h2.4c.7 0 1.1-.4 1.1-1s-.4-1-1.1-1h-2.4zm0 3.9V17h2.7c.8 0 1.2-.4 1.2-1.1 0-.6-.4-1-1.2-1h-2.7zM19.5 9h2.4v4.3L25.4 9H28l-3.8 4.6L28.2 19h-2.8l-2.9-3.9-.6.7V19h-2.4V9z"
        fill="var(--accent-contrast)"
      />
    </svg>
  );
}
