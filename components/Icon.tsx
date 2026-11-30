import type { CSSProperties } from "react";
import { icons } from "../lib/icons/data";

export interface IconData {
  body: string;
  width: number;
  height: number;
}

export interface IconProps {
  name: keyof typeof icons | string;
  size?: number;
  className?: string;
  style?: CSSProperties;
  title?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 16, className, style, title, strokeWidth }: IconProps) {
  const data = icons[name as string];
  if (!data) {
    return null;
  }
  const body = strokeWidth
    ? data.body.replace(/stroke-width="[\d.]+"/g, `stroke-width="${strokeWidth}"`)
    : data.body;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${data.width} ${data.height}`}
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      className={className}
      style={{ flex: "none", ...style }}
      dangerouslySetInnerHTML={{
        __html: title
          ? `<title>${escapeXml(title)}</title>${body}`
          : body,
      }}
    />
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
