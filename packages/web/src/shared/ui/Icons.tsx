// UI icons copied verbatim from Phosphor Icons (`@phosphor-icons/core`,
// `regular` weight, MIT license, 256×256 grid). Keep UI icons here rather than
// adding an icon-library dependency while the set stays small (<~20 icons).

export interface IconProps {
  size?: number;
  className?: string;
}

interface PhosphorIconProps extends IconProps {
  d: string;
}

function PhosphorIcon({ size = 16, className, d }: PhosphorIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <PhosphorIcon
      {...props}
      d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"
    />
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <PhosphorIcon
      {...props}
      d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"
    />
  );
}

export function CaretRightIcon(props: IconProps) {
  return (
    <PhosphorIcon
      {...props}
      d="M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"
    />
  );
}

export function MagnifyingGlassIcon(props: IconProps) {
  return (
    <PhosphorIcon
      {...props}
      d="M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"
    />
  );
}

export function XIcon(props: IconProps) {
  return (
    <PhosphorIcon
      {...props}
      d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"
    />
  );
}
