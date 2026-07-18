import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" {...props}>
      <path d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 0 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z" />
    </svg>
  );
}

export function XIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" {...props}>
      <path d="M5.3 4.3a1 1 0 0 0-1.4 1.4L8.2 10l-4.3 4.3a1 1 0 1 0 1.4 1.4L9.6 11.4l4.3 4.3a1 1 0 0 0 1.4-1.4L11 10l4.3-4.3a1 1 0 0 0-1.4-1.4L9.6 8.6 5.3 4.3Z" />
    </svg>
  );
}

export function FlagIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" {...props}>
      <path d="M5 3a1 1 0 0 1 1-1h8.1c.8 0 1.3.9.8 1.5L13.6 5l1.3 1.5c.5.6.1 1.5-.8 1.5H7v8a1 1 0 1 1-2 0V3Z" />
    </svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" {...props}>
      <path d="M7 2a1 1 0 0 0-1 1v1H3.5a1 1 0 1 0 0 2H4l.7 9.2A3 3 0 0 0 7.7 18h4.6a3 3 0 0 0 3-2.8L16 6h.5a1 1 0 1 0 0-2H14V3a1 1 0 0 0-1-1H7Zm1 2h4V3H8v1Zm-1.9 2h7.8l-.7 9.1a1 1 0 0 1-1 .9H7.7a1 1 0 0 1-1-.9L6.1 6Z" />
    </svg>
  );
}

export function BookmarkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" {...props}>
      <path d="M5 3.5A2.5 2.5 0 0 1 7.5 1h5A2.5 2.5 0 0 1 15 3.5V17a1 1 0 0 1-1.6.8L10 15.25 6.6 17.8A1 1 0 0 1 5 17V3.5Z" />
    </svg>
  );
}
