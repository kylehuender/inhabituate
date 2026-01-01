import { calculateGrade, getGradeColor, getGradeBgColor, type Grade } from "@/lib/gradeUtils";
import { cn } from "@/lib/utils";

interface GradeDisplayProps {
  percentage: number;
  size?: "sm" | "md" | "lg" | "xl";
  showPercentage?: boolean;
  className?: string;
}

export function GradeDisplay({ percentage, size = "md", showPercentage = true, className }: GradeDisplayProps) {
  const grade = calculateGrade(percentage);
  
  const sizeClasses = {
    sm: "text-lg",
    md: "text-2xl",
    lg: "text-4xl",
    xl: "text-6xl",
  };
  
  const percentageSizeClasses = {
    sm: "text-xs",
    md: "text-sm",
    lg: "text-lg",
    xl: "text-2xl",
  };

  return (
    <div className={cn("flex flex-col items-center gap-1", className)}>
      <span 
        className={cn(
          "font-bold",
          sizeClasses[size],
          getGradeColor(grade)
        )}
        data-testid="text-grade"
      >
        {grade}
      </span>
      {showPercentage && (
        <span 
          className={cn(
            "text-muted-foreground font-medium",
            percentageSizeClasses[size]
          )}
          data-testid="text-percentage"
        >
          {percentage}%
        </span>
      )}
    </div>
  );
}

interface GradeBadgeProps {
  percentage: number;
  className?: string;
}

export function GradeBadge({ percentage, className }: GradeBadgeProps) {
  const grade = calculateGrade(percentage);
  
  return (
    <div 
      className={cn(
        "inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-semibold",
        getGradeBgColor(grade),
        getGradeColor(grade),
        className
      )}
      data-testid="badge-grade"
    >
      {grade}
    </div>
  );
}
