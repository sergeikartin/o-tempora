import {
  APPROX_BAR_DOTS,
  APPROX_POINT_DOTS,
  PERIOD_LINE_HEIGHT,
} from '../config';

interface BarApproxDotsProps {
  x1: number;
  x2: number;
  y: number;
  fill: string;
  approxStart: boolean;
  approxEnd: boolean;
  className?: string;
  scaleClassName?: string;
  capRadius?: number;
}

export function BarApproxDots({
  x1,
  x2,
  y,
  fill,
  approxStart,
  approxEnd,
  className,
  scaleClassName,
  capRadius = PERIOD_LINE_HEIGHT / 2,
}: BarApproxDotsProps) {
  if (!approxStart && !approxEnd) return null;
  return (
    <g className={className}>
      {approxStart && (
        <g transform={`translate(${x1}, ${y})`}>
          <g className={scaleClassName}>
            {APPROX_BAR_DOTS.map((dot) => (
              <circle
                key={`s-${dot.dx}`}
                cx={-(capRadius + dot.dx)}
                cy={0}
                r={dot.r}
                fill={fill}
                opacity={dot.opacity}
              />
            ))}
          </g>
        </g>
      )}
      {approxEnd && (
        <g transform={`translate(${x2}, ${y})`}>
          <g className={scaleClassName}>
            {APPROX_BAR_DOTS.map((dot) => (
              <circle
                key={`e-${dot.dx}`}
                cx={capRadius + dot.dx}
                cy={0}
                r={dot.r}
                fill={fill}
                opacity={dot.opacity}
              />
            ))}
          </g>
        </g>
      )}
    </g>
  );
}

interface PointApproxDotsProps {
  x: number;
  y: number;
  fill: string;
  approximate: boolean;
  className?: string;
  scaleClassName?: string;
}

export function PointApproxDots({
  x,
  y,
  fill,
  approximate,
  className,
  scaleClassName,
}: PointApproxDotsProps) {
  if (!approximate) return null;
  return (
    <g className={className}>
      <g transform={`translate(${x}, ${y})`}>
        <g className={scaleClassName}>
          {APPROX_POINT_DOTS.map((dot) => (
            <circle
              key={`l-${dot.dx}`}
              cx={-dot.dx}
              cy={0}
              r={dot.r}
              fill={fill}
              opacity={dot.opacity}
            />
          ))}
          {APPROX_POINT_DOTS.map((dot) => (
            <circle
              key={`r-${dot.dx}`}
              cx={dot.dx}
              cy={0}
              r={dot.r}
              fill={fill}
              opacity={dot.opacity}
            />
          ))}
        </g>
      </g>
    </g>
  );
}
