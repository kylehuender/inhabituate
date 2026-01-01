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
      className="fixed bottom-6 right-6 z-[9999]"
      style={{ position: 'fixed', bottom: '24px', right: '24px' }}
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
