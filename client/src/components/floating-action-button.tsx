import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FloatingActionButtonProps {
  onClick: () => void;
  className?: string;
}

export function FloatingActionButton({ onClick, className }: FloatingActionButtonProps) {
  return (
    <div 
      className="fixed z-[9999]"
      style={{
        bottom: "calc(24px + env(safe-area-inset-bottom))",
        right: "calc(24px + env(safe-area-inset-right))",
      }}
    >
      <Button
        size="icon"
        onClick={onClick}
        className={cn(
          "h-14 w-14 rounded-full shadow-lg",
          className
        )}
        data-testid="button-add-habit"
      >
        <Plus className="h-6 w-6" />
      </Button>
    </div>
  );
}
