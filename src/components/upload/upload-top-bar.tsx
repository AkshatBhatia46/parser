import { useBasicMetadata } from "@/hooks/use-upload";
import { ProcessingStep, UploadStatus } from "@/hooks/use-upload-status";
import { apiService } from "@/lib/services/new-api-service";
import { deleteCookie } from "cookies-next";
import { ChevronRight, HelpCircle, Loader, LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../ui/button";

interface UploadTopBarProps {
  status: UploadStatus;
  isPolling: boolean;
  onNextStep?: () => void;
  nextStepLabel?: string | null;
  isCompleted?: boolean;
  communicationId?: string | null;
  coordinates?: Record<string, any>;
  uploadId?: string;
  onVerification?: (result?: any) => void;
  reuploadStreamText?: string;
  isVerifying?: boolean;
  onShowInstructions?: () => void;
  isDuplicate?: boolean;
  userDuplicateDecision?: "continue" | "discard" | null;
  completedSteps: ProcessingStep[];
}

const UploadTopBar = ({
  status,
  isPolling,
  onNextStep,
  nextStepLabel,
  isCompleted,
  communicationId,
  coordinates,
  uploadId,
  onVerification,
  reuploadStreamText,
  isVerifying = false,
  onShowInstructions,
  isDuplicate,
  userDuplicateDecision,
  completedSteps,
}: UploadTopBarProps) => {
  const router = useRouter();
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);

  const { basicMetadata, loadingBasicMetadata } = useBasicMetadata(
    completedSteps.includes("basic_metadata") && uploadId ? uploadId : ""
  );

  const handleViewCommunication = () => {
    if (communicationId) {
      router.push(`/communications/${communicationId}`);
    }
  };

  const handleShowInstructions = () => {
    setShowInstructionsModal(true);
    onShowInstructions?.();
  };

  const shouldShowInstructionsButton =
    status === "no_data" ||
    (status === "processing" && !isCompleted) ||
    (status === "ready" && !isCompleted);

  const canShowVerification =
    status === "no_data" &&
    coordinates &&
    Object.keys(coordinates).length > 0 &&
    uploadId &&
    onVerification;

  const canProcessNextStep =
    status === "ready" && nextStepLabel && onNextStep && !isPolling;

  const isDisabled =
    isPolling || (isDuplicate && userDuplicateDecision !== "continue");

  const renderInstructionsButton = () => (
    <Button
      onClick={handleShowInstructions}
      variant="outline"
      size="sm"
      className="flex items-center gap-2"
    >
      <HelpCircle className="h-4 w-4" />
      Instructions
    </Button>
  );

  const renderProcessingButton = () => (
    <Button disabled className="flex items-center gap-2" size="sm">
      <Loader className="h-4 w-4 animate-spin" />
      Processing...
    </Button>
  );

  const renderNextStepButton = () => (
    <Button
      onClick={onNextStep}
      className="flex items-center gap-2"
      disabled={isDisabled}
      size="sm"
    >
      {nextStepLabel}
    </Button>
  );

  const getActionButtons = () => {
    if (status === "failed") return null;

    if (canShowVerification) {
      return (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex items-center gap-2"
            onClick={() => {
              deleteCookie("jwt");
              localStorage.removeItem("jwt");
              apiService.clearToken();
              router.push("/");
            }}
          >
            <LogOutIcon className="h-4 w-4" /> Logout
          </Button>
          <Button
            onClick={() => onVerification()}
            className="flex items-center gap-2 bg-black text-white hover:bg-neutral-800"
            size="sm"
            disabled={isVerifying}
          >
            {isVerifying ? (
              <Loader className="h-4 w-4 animate-spin" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            {isVerifying
              ? reuploadStreamText || "Confirming..."
              : "Confirm clauses"}
          </Button>
        </div>
      );
    }

    if (shouldShowInstructionsButton && status !== "no_data") {
      return (
        <div className="flex items-center gap-2">
          {renderInstructionsButton()}
          {canProcessNextStep && renderNextStepButton()}
          {isPolling && renderProcessingButton()}
        </div>
      );
    }

    if (isCompleted || status === "completed") {
      return (
        <Button
          onClick={handleViewCommunication}
          className="flex items-center gap-2"
          size="sm"
          disabled={!communicationId}
        >
          Go to Communication
        </Button>
      );
    }

    if (canProcessNextStep) {
      return renderNextStepButton();
    }

    if (isPolling) {
      return renderProcessingButton();
    }

    return null;
  };

  return (
    <>
      <div className="w-full h-[3.4rem] border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3">
        <div className="h-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="text-vs font-medium text-neutral-900 dark:text-neutral-100"
              title={basicMetadata?.circular_title ?? "Untitled Communication"}
            >
              {!completedSteps.includes("basic_metadata") ||
              loadingBasicMetadata ? (
                <div className="flex items-center gap-2">
                  Confirm clauses and reupload to extract details
                </div>
              ) : (
                <h1>
                  {basicMetadata?.circular_title
                    ? basicMetadata?.circular_title.length > 100
                      ? basicMetadata?.circular_title.slice(0, 100) + "..."
                      : basicMetadata?.circular_title
                    : "Untitled Communication"}
                </h1>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-2">
                  {getActionButtons()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default UploadTopBar;
