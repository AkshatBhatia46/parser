import { cn } from "@/lib/utils";
import { Brain, CheckCircle, Circle } from "lucide-react";
import { useEffect, useState } from "react";

export interface StreamingStep {
  id: string;
  status: "pending" | "in_progress" | "completed";
  data: string;
}

interface StreamingProgressProps {
  steps: StreamingStep[];
  isVisible: boolean;
  onComplete?: () => void;
}

// Cool thinking dots animation component
const ThinkingDots = () => (
  <div className="flex items-center gap-1">
    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce"></div>
  </div>
);

export const StreamingProgress: React.FC<StreamingProgressProps> = ({
  steps,
  isVisible,
  onComplete,
}) => {
  const [visibleSteps, setVisibleSteps] = useState<StreamingStep[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);

  console.log("StreamingProgress render:", { steps, isVisible, visibleSteps });

  // Handle initialization and steps
  useEffect(() => {
    console.log("StreamingProgress useEffect triggered:", { steps, isVisible });

    if (!isVisible) {
      setVisibleSteps([]);
      setIsInitializing(true);
      return;
    }

    if (steps.length > 0) {
      setIsInitializing(false);
      setVisibleSteps([...steps]);
    } else {
      // Show initializing when visible but no steps yet
      setIsInitializing(true);
    }
  }, [steps, isVisible]);

  // Call onComplete when all steps are completed
  useEffect(() => {
    if (
      steps.length > 0 &&
      steps.every((step) => step.status === "completed")
    ) {
      const timer = setTimeout(() => {
        onComplete?.();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [steps, onComplete]);

  console.log("🎬 StreamingProgress render:", {
    isVisible,
    stepsLength: steps.length,
    visibleStepsLength: visibleSteps.length,
    isInitializing,
    steps,
    visibleSteps,
  });

  if (!isVisible) {
    return null;
  }

  const hasActiveSteps = visibleSteps.some(
    (step) => step.status === "in_progress"
  );
  const showHeader = hasActiveSteps || isInitializing;

  return (
    <div className="bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
      {showHeader && (
        <div className="flex items-center gap-3 pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <Brain className="h-5 w-5 text-blue-500 animate-pulse" />
          <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
            {isInitializing ? "Initializing" : "AI is thinking"}
          </span>
          <ThinkingDots />
        </div>
      )}

      <div className="space-y-2">
        {visibleSteps.map((step, index) => (
          <div
            key={`${step.id}-${step.data}`}
            className={cn(
              "flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ease-out animate-in fade-in slide-in-from-bottom-2",
              step.status === "completed" &&
                "bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800",
              step.status === "in_progress" &&
                "bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800",
              step.status === "pending" &&
                "bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800"
            )}
          >
            <div className="flex-shrink-0">
              {step.status === "completed" && (
                <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
              )}
              {step.status === "in_progress" && (
                <div className="w-4 h-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin"></div>
              )}
              {step.status === "pending" && (
                <Circle className="h-4 w-4 text-neutral-400 dark:text-neutral-600" />
              )}
            </div>

            <div className="flex-1">
              <span
                className={cn(
                  "text-sm font-medium transition-colors duration-300",
                  step.status === "completed" &&
                    "text-green-700 dark:text-green-300",
                  step.status === "in_progress" &&
                    "text-blue-700 dark:text-blue-300",
                  step.status === "pending" &&
                    "text-neutral-500 dark:text-neutral-400"
                )}
              >
                {step.data}
              </span>
            </div>

            {step.status === "completed" && (
              <div className="flex-shrink-0">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
