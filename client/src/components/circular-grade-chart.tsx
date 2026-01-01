import { calculateGrade } from "@/lib/gradeUtils";

interface CircularGradeChartProps {
  percentage: number;
  size?: number;
}

function getGradeHexColor(percentage: number): string {
  if (percentage >= 90) return "#10b981";
  if (percentage >= 80) return "#22c55e";
  if (percentage >= 70) return "#84cc16";
  if (percentage >= 60) return "#eab308";
  if (percentage >= 50) return "#f97316";
  return "#ef4444";
}

export function CircularGradeChart({ percentage, size = 200 }: CircularGradeChartProps) {
  const grade = calculateGrade(percentage);
  const strokeWidth = size * 0.12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = (percentage / 100) * circumference;
  const offset = circumference - progress;
  const center = size / 2;
  
  const fillColor = getGradeHexColor(percentage);
  const trackColor = "hsl(var(--muted))";

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="transform -rotate-90"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={fillColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span 
          className="font-bold leading-none"
          style={{ fontSize: size * 0.25, color: fillColor }}
          data-testid="text-overall-grade"
        >
          {grade}
        </span>
        <span 
          className="text-muted-foreground mt-1"
          style={{ fontSize: size * 0.1 }}
          data-testid="text-overall-percentage"
        >
          {percentage}%
        </span>
      </div>
    </div>
  );
}
