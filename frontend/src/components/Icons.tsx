/**
 * Original hand-cut paper SVG icon set for SpriteGraph Studio v2.
 * Bold flat silhouettes with slightly uneven scissor-cut geometry.
 * No emoji and no stock icon libraries.
 */
import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  'aria-hidden': true as const,
});

export const PlayIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M6.5 4.2L19.4 11.7L6.2 19.8L6.5 4.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export const PauseIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M5.5 4.5L10.2 4.2L9.8 19.7L5.8 19.5Z" fill="currentColor" />
    <path d="M13.8 4.4L18.5 4.7L18.2 19.5L14.1 19.8Z" fill="currentColor" />
  </svg>
);

export const UndoIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M9.5 6.2L4.2 10.6L9.8 14.8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5.2 10.6H14.5C17.8 10.6 19.8 12.6 19.8 15.6C19.8 17.6 18.4 19 16.5 19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const RedoIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M14.5 6.2L19.8 10.6L14.2 14.8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M18.8 10.6H9.5C6.2 10.6 4.2 12.6 4.2 15.6C4.2 17.6 5.6 19 7.5 19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const PlusIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 4.5V19.5M4.5 12H19.5" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);

export const MinusIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M5 12H19" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

export const ToyBoxIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M3.5 9.5L20.5 9.2L19.4 19.6L4.6 19.8Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M2.5 6.2L21.5 6.5L20.6 9.6L3.4 9.6Z" fill="currentColor" />
    <path d="M9.5 13.5H14.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const FilmIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3.2" y="5.2" width="17.6" height="13.6" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
    <path d="M7.5 5.2V18.8M16.5 5.2V18.8M3.2 9.5H7.5M3.2 14.5H7.5M16.5 9.5H20.8M16.5 14.5H20.8" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export const SunIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="4.8" fill="currentColor" />
    <path d="M12 2.5V5M12 19V21.5M2.5 12H5M19 12H21.5M5.3 5.3L7.1 7.1M16.9 16.9L18.7 18.7M18.7 5.3L16.9 7.1M7.1 16.9L5.3 18.7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const MoonIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M18.5 14.8C17.2 15.6 15.6 16 14 15.8C9.8 15.3 6.9 11.5 7.4 7.3C7.6 5.8 8.2 4.4 9.2 3.3C5.8 4.2 3.3 7.4 3.5 11.2C3.8 16.1 8 19.9 12.9 19.6C15.3 19.5 17.3 18.2 18.5 16.3Z" fill="currentColor" />
  </svg>
);

export const MicIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="8.5" y="3.5" width="7" height="10.5" rx="3.5" fill="currentColor" />
    <path d="M5.5 11.5C5.5 15.2 8.4 17.8 12 17.8C15.6 17.8 18.5 15.2 18.5 11.5M12 17.8V21M8.5 21H15.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const MusicIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M9 17.5V6.2L19 4.2V15.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="6.8" cy="17.8" r="2.6" fill="currentColor" />
    <circle cx="16.8" cy="15.8" r="2.6" fill="currentColor" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4.5 6.5H19.5M8.5 6.5V4.5H15.5V6.5M6.5 6.5L7.5 19.5H16.5L17.5 6.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const StackIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 9L12 5L20 9L12 13L4 9Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M4 14.5L12 18.5L20 14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SparkleIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 2.5L14.3 9.7L21.5 12L14.3 14.3L12 21.5L9.7 14.3L2.5 12L9.7 9.7Z" fill="currentColor" />
  </svg>
);

export const VolumeIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 9.5H8L13.5 5V19L8 14.5H4Z" fill="currentColor" />
    <path d="M16.5 8.5C18 10 18 14 16.5 15.5M19 6C21.5 8.5 21.5 15.5 19 18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const VolumeOffIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 9.5H8L13.5 5V19L8 14.5H4Z" fill="currentColor" />
    <path d="M16.5 9.5L21 14M21 9.5L16.5 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const UploadIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 15.5V4.5M7.5 9L12 4.5L16.5 9M4.5 16.5V19.5H19.5V16.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const PackIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 7.5L12 3.5L20 7.5V16.5L12 20.5L4 16.5Z" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
    <path d="M4 7.5L12 11.5L20 7.5M12 11.5V20.5" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
  </svg>
);
