"use client";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRegulatoryScopes } from "@/hooks/use-org-admin-data";
import { useRegulators } from "@/hooks/use-regulators";
import { uploadCompletionCache } from "@/hooks/use-upload-status";
import { apiService } from "@/lib/services/new-api-service";
import { cn } from "@/lib/utils";
import {
  startManualUpload,
  StartManualUploadResponse,
} from "@/services/upload-api";
import {
  Loading03Icon,
  TickDouble02Icon,
  Upload02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { deleteCookie } from "cookies-next";
import { Loader2, Undo2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

interface NewUploadDialogProps {
  currentBu?: BusinessUnit;
  currentReg?: Regulator;
  currentCommType?: CommunicationType;
  isOpen: boolean;
  onClose: () => void;
}

interface BusinessUnit {
  id: string;
  name: string;
}

interface Regulator {
  id: string;
  name: string;
}

interface CommunicationType {
  id: string;
  name: string;
}

const NewUploadForm = ({
  currentBu,
  currentReg,
  currentCommType,
  isOpen,
  onClose,
}: NewUploadDialogProps) => {
  const router = useRouter();

  const [uploadResponse, setUploadResponse] =
    useState<StartManualUploadResponse | null>(null);
  const [foundDuplicate, setFoundDuplicate] = useState(false);

  // API hooks - fetch all data when modal loads
  const {
    regulatoryScopes,
    isLoading: isLoadingBusinessUnits,
    error: businessUnitsError,
  } = useRegulatoryScopes();
  const {
    regulators: allRegulators,
    isLoading: isLoadingRegulators,
    error: regulatorsError,
  } = useRegulators();

  // Initialize form data with props or empty values
  const [formData, setFormData] = useState({
    businessUnit: { id: "", name: "" },
    regulator: { id: "", name: "" },
    communicationType: { id: "", name: "" },
    document: null as File | null,
  });

  const [searchTerms, setSearchTerms] = useState({
    businessUnit: "",
    regulator: "",
    communicationType: "",
  });

  const [showDropdowns, setShowDropdowns] = useState({
    businessUnit: false,
    regulator: false,
    communicationType: false,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);

  // Refs for dropdown management
  const businessUnitInputRef = useRef<HTMLInputElement>(null);
  const businessUnitDropdownRef = useRef<HTMLDivElement>(null);
  const regulatorInputRef = useRef<HTMLInputElement>(null);
  const regulatorDropdownRef = useRef<HTMLDivElement>(null);
  const commTypeInputRef = useRef<HTMLInputElement>(null);
  const commTypeDropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Memoized business units data
  const businessUnits: BusinessUnit[] = useMemo(() => {
    if (!regulatoryScopes?.regulatory_scopes) return [];

    return regulatoryScopes.regulatory_scopes.map((scope) => ({
      id: scope.unit_id,
      name: scope.unit_name,
    }));
  }, [regulatoryScopes]);

  // Memoized regulators data - filter based on selected business unit
  const regulators: Regulator[] = useMemo(() => {
    if (!allRegulators || !formData.businessUnit.id) return [];

    // Find the selected business unit to get its regulator associations
    const selectedBusinessUnit = regulatoryScopes?.regulatory_scopes.find(
      (scope) => scope.unit_id === formData.businessUnit.id
    );

    if (!selectedBusinessUnit) return [];

    const selectedBuRegulatorIds = selectedBusinessUnit.regulators.map(
      (regulator) => regulator.regulator_id
    );

    return allRegulators
      .filter((regulator) => selectedBuRegulatorIds.includes(regulator.id))
      .map((regulator) => ({
        id: regulator.id,
        name: regulator.regulator_name,
      }));
  }, [allRegulators, formData.businessUnit.id, regulatoryScopes]);

  // Memoized communication types data
  const communicationTypes: CommunicationType[] = useMemo(() => {
    if (!allRegulators || !formData.regulator.id) return [];

    const selectedRegulator = allRegulators.find(
      (reg) => reg.id === formData.regulator.id
    );
    if (!selectedRegulator) return [];

    return selectedRegulator.communication_types.map((commType) => ({
      id: commType.comm_type,
      name: commType.comm_type_name,
    }));
  }, [allRegulators, formData.regulator.id]);

  // Store previous values to detect actual changes
  const [prevBusinessUnitId, setPrevBusinessUnitId] = useState("");
  const [prevRegulatorId, setPrevRegulatorId] = useState("");

  // Reset dependent fields when business unit changes (but not during initialization)
  useEffect(() => {
    if (
      formData.businessUnit.id &&
      !isInitializing &&
      prevBusinessUnitId !== formData.businessUnit.id
    ) {
      // Reset regulator and communication type when business unit changes
      setFormData((prev) => ({
        ...prev,
        regulator: { id: "", name: "" },
        communicationType: { id: "", name: "" },
      }));
      setSearchTerms((prev) => ({
        ...prev,
        regulator: "",
        communicationType: "",
      }));
    }
    setPrevBusinessUnitId(formData.businessUnit.id);
  }, [formData.businessUnit.id, isInitializing, prevBusinessUnitId]);

  // Reset communication type when regulator changes (but not during initialization)
  useEffect(() => {
    if (
      formData.regulator.id &&
      !isInitializing &&
      prevRegulatorId !== formData.regulator.id
    ) {
      setFormData((prev) => ({
        ...prev,
        communicationType: { id: "", name: "" },
      }));
      setSearchTerms((prev) => ({
        ...prev,
        communicationType: "",
      }));
    }
    setPrevRegulatorId(formData.regulator.id);
  }, [formData.regulator.id, isInitializing, prevRegulatorId]);

  // Handle clicks outside dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Business Unit dropdown
      if (
        showDropdowns.businessUnit &&
        businessUnitInputRef.current &&
        businessUnitDropdownRef.current &&
        !businessUnitInputRef.current.contains(event.target as Node) &&
        !businessUnitDropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdowns((prev) => ({ ...prev, businessUnit: false }));
      }

      // Regulator dropdown
      if (
        showDropdowns.regulator &&
        regulatorInputRef.current &&
        regulatorDropdownRef.current &&
        !regulatorInputRef.current.contains(event.target as Node) &&
        !regulatorDropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdowns((prev) => ({ ...prev, regulator: false }));
      }

      // Communication Type dropdown
      if (
        showDropdowns.communicationType &&
        commTypeInputRef.current &&
        commTypeDropdownRef.current &&
        !commTypeInputRef.current.contains(event.target as Node) &&
        !commTypeDropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdowns((prev) => ({ ...prev, communicationType: false }));
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showDropdowns]);

  const resetForm = () => {
    setFormData({
      businessUnit: { id: "", name: "" },
      regulator: { id: "", name: "" },
      communicationType: { id: "", name: "" },
      document: null,
    });
    setSearchTerms({
      businessUnit: "",
      regulator: "",
      communicationType: "",
    });
    setShowDropdowns({
      businessUnit: false,
      regulator: false,
      communicationType: false,
    });
    // Reset previous values
    setPrevBusinessUnitId("");
    setPrevRegulatorId("");
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    if (!formData.businessUnit.id) {
      toast.error("Please select a business unit");
      return;
    }

    if (!formData.regulator.id) {
      toast.error("Please select a regulator");
      return;
    }

    if (!formData.communicationType.id) {
      toast.error("Please select a communication type");
      return;
    }

    if (!formData.document) {
      toast.error("Please upload a document");
      return;
    }

    try {
      setIsSubmitting(true);

      // Simulate processing for 10 seconds
      const response = await startManualUpload(
        formData.document,
        formData.communicationType.id,
        formData.regulator.name.toLowerCase()
      );

      const uploadId = response.circular_fetcher_id;

      // Store initial upload response for PDF rendering with red lines
      if (response.s3_url && response.coordinates) {
        uploadCompletionCache.setInitialUploadResponse(uploadId, {
          success: response.success,
          s3_url: response.s3_url,
          coordinates: response.coordinates,
          circular_fetcher_id: uploadId,
        });
      }

      // Redirect to upload page
      if (!response.existing_regulatory_communication_id) {
        router.push(`/upload/${uploadId}`);
        // Close modal and reset form
        onClose();
        resetForm();
      } else {
        setUploadResponse(response);
        setFoundDuplicate(true);
      }
    } catch (error: any) {
      console.error("Error submitting form:", error);
      toast.error(error.message || "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // File drop handlers
  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setFormData((prev) => ({ ...prev, document: acceptedFiles[0] }));
    }
    setIsDragOver(false);
  }, []);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const onDropHandler = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files);
      onDrop(files);
    },
    [onDrop]
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setFormData((prev) => ({ ...prev, document: files[0] }));
    }
  };

  const removeFile = () => {
    setFormData((prev) => ({ ...prev, document: null }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Filter functions
  const filteredBusinessUnits = businessUnits.filter((unit) =>
    unit.name.toLowerCase().includes(searchTerms.businessUnit.toLowerCase())
  );

  const filteredRegulators = regulators.filter((regulator) =>
    regulator.name.toLowerCase().includes(searchTerms.regulator.toLowerCase())
  );

  const filteredCommunicationTypes = communicationTypes.filter((type) =>
    type.name
      .toLowerCase()
      .includes(searchTerms.communicationType.toLowerCase())
  );

  const getRandomBadgeStyle = (index: number) => {
    const styles = [
      "bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-400/30 dark:text-blue-100 dark:border-blue-400/30",
      "bg-pink-100 text-pink-800 border border-pink-200 dark:bg-pink-400/30 dark:text-pink-100 dark:border-pink-400/30",
      "bg-orange-100 text-orange-800 border border-orange-200 dark:bg-orange-400/30 dark:text-orange-100 dark:border-orange-400/30",
      "bg-green-100 text-green-800 border border-green-200 dark:bg-green-400/30 dark:text-green-100 dark:border-green-400/30",
    ];
    return styles[index % styles.length];
  };

  // Check if fields should be disabled
  const isRegulatorDisabled = !formData.businessUnit.id || isLoadingRegulators;
  const isCommunicationTypeDisabled = !formData.regulator.id;

  // Effect to update form data when props change or dialog opens
  useEffect(() => {
    if (isOpen) {
      setIsInitializing(true);

      const businessUnit =
        currentBu && currentBu.id ? currentBu : { id: "", name: "" };
      const regulator =
        currentReg && currentReg.id ? currentReg : { id: "", name: "" };
      const communicationType =
        currentCommType && currentCommType.id
          ? currentCommType
          : { id: "", name: "" };

      setFormData({
        businessUnit,
        regulator,
        communicationType,
        document: null,
      });

      // Set previous values to current values to avoid triggering reset effects
      setPrevBusinessUnitId(businessUnit.id);
      setPrevRegulatorId(regulator.id);

      // Reset search terms when dialog opens
      setSearchTerms({
        businessUnit: "",
        regulator: "",
        communicationType: "",
      });
      // Close all dropdowns when dialog opens
      setShowDropdowns({
        businessUnit: false,
        regulator: false,
        communicationType: false,
      });
      // Set a timeout to mark initialization as complete
      setTimeout(() => setIsInitializing(false), 100);
    } else {
      // Reset form when dialog closes
      resetForm();
      setIsInitializing(false);
    }
  }, [isOpen, currentBu, currentReg, currentCommType]);

  return (
    <div className="flex flex-col gap-4 p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-4">
          {/* Business Unit */}
          <div className="space-y-2">
            <Label htmlFor="businessUnit">Business Unit</Label>
            <div className="relative">
              <Input
                id="businessUnit"
                placeholder={
                  isLoadingBusinessUnits
                    ? "Loading business units..."
                    : "Search business units"
                }
                value={searchTerms.businessUnit}
                onChange={(e) =>
                  setSearchTerms((prev) => ({
                    ...prev,
                    businessUnit: e.target.value,
                  }))
                }
                className="rounded-xl"
                disabled={
                  isLoadingBusinessUnits || isSubmitting || foundDuplicate
                }
                onFocus={() =>
                  setShowDropdowns((prev) => ({
                    ...prev,
                    businessUnit: true,
                  }))
                }
                ref={businessUnitInputRef}
              />
              {isLoadingBusinessUnits && (
                <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 animate-spin text-neutral-400" />
              )}
            </div>

            <div className="flex flex-wrap gap-2 mt-2">
              {formData.businessUnit.name && (
                <span
                  className={`text-xs flex items-center gap-1 px-2 py-1 rounded-full ${getRandomBadgeStyle(
                    0
                  )}`}
                >
                  {formData.businessUnit.name}
                  <X
                    className="ml-1 h-3 w-3 cursor-pointer"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        businessUnit: { id: "", name: "" },
                      }))
                    }
                  />
                </span>
              )}
            </div>

            {showDropdowns.businessUnit && (
              <div ref={businessUnitDropdownRef} className="relative">
                <div className="flex justify-between items-center px-2 py-1">
                  <span className="text-sm text-neutral-500 dark:text-neutral-400">
                    Select business unit
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() =>
                      setShowDropdowns((prev) => ({
                        ...prev,
                        businessUnit: false,
                      }))
                    }
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <ScrollArea className="border p-1 rounded-xl max-h-44 overflow-y-auto">
                  {businessUnitsError ? (
                    <div className="p-3 text-red-500 text-center text-sm">
                      Error loading business units
                    </div>
                  ) : isLoadingBusinessUnits ? (
                    <div className="p-3 text-neutral-500 dark:text-neutral-400 text-center">
                      <Loader2 className="h-4 w-4 animate-spin mx-auto mb-2" />
                      Loading business units...
                    </div>
                  ) : filteredBusinessUnits.length > 0 ? (
                    filteredBusinessUnits.map((unit) => (
                      <div
                        key={unit.id}
                        className="flex items-center gap-2 p-3 hover:bg-neutral-100 dark:hover:bg-neutral-800/50 transition-all duration-200 cursor-pointer rounded-lg"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            businessUnit: unit,
                          }));
                          setSearchTerms((prev) => ({
                            ...prev,
                            businessUnit: "",
                          }));
                          setShowDropdowns((prev) => ({
                            ...prev,
                            businessUnit: false,
                          }));
                        }}
                      >
                        <div
                          className={cn(
                            "h-4 w-4 border border-neutral-300 dark:border-neutral-800 rounded-full",
                            formData.businessUnit.id === unit.id &&
                              "border-4 border-pink-500 dark:border-pink-500"
                          )}
                        />
                        <Label className="cursor-pointer">{unit.name}</Label>
                      </div>
                    ))
                  ) : (
                    <div className="p-3 text-neutral-500 dark:text-neutral-400 text-center">
                      No business units found
                    </div>
                  )}
                </ScrollArea>
              </div>
            )}
          </div>

          {/* Regulator */}
          <div className="space-y-2">
            <Label htmlFor="regulator">Regulator</Label>
            <div className="relative">
              <Input
                id="regulator"
                placeholder={
                  !formData.businessUnit.id
                    ? "Select a business unit first"
                    : isLoadingRegulators
                    ? "Loading regulators..."
                    : "Search regulators"
                }
                value={searchTerms.regulator}
                onChange={(e) =>
                  setSearchTerms((prev) => ({
                    ...prev,
                    regulator: e.target.value,
                  }))
                }
                className="rounded-xl"
                disabled={isRegulatorDisabled || isSubmitting || foundDuplicate}
                onFocus={() =>
                  !isRegulatorDisabled &&
                  setShowDropdowns((prev) => ({ ...prev, regulator: true }))
                }
                ref={regulatorInputRef}
              />
              {isLoadingRegulators && (
                <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 animate-spin text-neutral-400" />
              )}
            </div>

            <div className="flex flex-wrap gap-2 mt-2">
              {formData.regulator.name && (
                <span
                  className={`text-xs flex items-center gap-1 px-2 py-1 rounded-full ${getRandomBadgeStyle(
                    1
                  )}`}
                >
                  {formData.regulator.name}
                  <X
                    className="ml-1 h-3 w-3 cursor-pointer"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        regulator: { id: "", name: "" },
                      }))
                    }
                  />
                </span>
              )}
            </div>

            {showDropdowns.regulator && !isRegulatorDisabled && (
              <div ref={regulatorDropdownRef} className="relative">
                <div className="flex justify-between items-center px-2 py-1">
                  <span className="text-sm text-neutral-500 dark:text-neutral-400">
                    Select regulator
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() =>
                      setShowDropdowns((prev) => ({
                        ...prev,
                        regulator: false,
                      }))
                    }
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <ScrollArea className="border p-1 rounded-xl max-h-44 overflow-y-auto">
                  {regulatorsError ? (
                    <div className="p-3 text-red-500 text-center text-sm">
                      Error loading regulators
                    </div>
                  ) : isLoadingRegulators ? (
                    <div className="p-3 text-neutral-500 dark:text-neutral-400 text-center">
                      <Loader2 className="h-4 w-4 animate-spin mx-auto mb-2" />
                      Loading regulators...
                    </div>
                  ) : filteredRegulators.length > 0 ? (
                    filteredRegulators.map((regulator) => (
                      <div
                        key={regulator.id}
                        className="flex items-center gap-2 p-3 hover:bg-neutral-100 dark:hover:bg-neutral-800/50 transition-all duration-200 cursor-pointer rounded-lg"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, regulator }));
                          setSearchTerms((prev) => ({
                            ...prev,
                            regulator: "",
                          }));
                          setShowDropdowns((prev) => ({
                            ...prev,
                            regulator: false,
                          }));
                        }}
                      >
                        <div
                          className={cn(
                            "h-4 w-4 border border-neutral-300 dark:border-neutral-800 rounded-full",
                            formData.regulator.id === regulator.id &&
                              "border-4 border-pink-500 dark:border-pink-500"
                          )}
                        />
                        <Label className="cursor-pointer">
                          {regulator.name}
                        </Label>
                      </div>
                    ))
                  ) : (
                    <div className="p-3 text-neutral-500 dark:text-neutral-400 text-center">
                      No regulators found for this business unit
                    </div>
                  )}
                </ScrollArea>
              </div>
            )}
          </div>

          {/* Communication Type */}
          <div className="space-y-2">
            <Label htmlFor="communicationType">Communication Type</Label>
            <Input
              id="communicationType"
              placeholder={
                !formData.regulator.id
                  ? "Select a regulator first"
                  : "Search communication types"
              }
              value={searchTerms.communicationType}
              onChange={(e) =>
                setSearchTerms((prev) => ({
                  ...prev,
                  communicationType: e.target.value,
                }))
              }
              className="rounded-xl"
              disabled={
                isCommunicationTypeDisabled || isSubmitting || foundDuplicate
              }
              onFocus={() =>
                !isCommunicationTypeDisabled &&
                setShowDropdowns((prev) => ({
                  ...prev,
                  communicationType: true,
                }))
              }
              ref={commTypeInputRef}
            />

            <div className="flex flex-wrap gap-2 mt-2">
              {formData.communicationType.name && (
                <span
                  className={`text-xs flex items-center gap-1 px-2 py-1 rounded-full ${getRandomBadgeStyle(
                    2
                  )}`}
                >
                  {formData.communicationType.name}
                  <X
                    className="ml-1 h-3 w-3 cursor-pointer"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        communicationType: { id: "", name: "" },
                      }))
                    }
                  />
                </span>
              )}
            </div>

            {showDropdowns.communicationType &&
              !isCommunicationTypeDisabled && (
                <div ref={commTypeDropdownRef} className="relative">
                  <div className="flex justify-between items-center px-2 py-1">
                    <span className="text-sm text-neutral-500 dark:text-neutral-400">
                      Select communication type
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() =>
                        setShowDropdowns((prev) => ({
                          ...prev,
                          communicationType: false,
                        }))
                      }
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <ScrollArea className="border p-1 rounded-xl max-h-44 overflow-y-auto">
                    {filteredCommunicationTypes.length > 0 ? (
                      filteredCommunicationTypes.map((type) => (
                        <div
                          key={type.id}
                          className="flex items-center gap-2 p-3 hover:bg-neutral-100 dark:hover:bg-neutral-800/50 transition-all duration-200 cursor-pointer rounded-lg"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              communicationType: type,
                            }));
                            setSearchTerms((prev) => ({
                              ...prev,
                              communicationType: "",
                            }));
                            setShowDropdowns((prev) => ({
                              ...prev,
                              communicationType: false,
                            }));
                          }}
                        >
                          <div
                            className={cn(
                              "h-4 w-4 border border-neutral-300 dark:border-neutral-800 rounded-full",
                              formData.communicationType.id === type.id &&
                                "border-4 border-pink-500 dark:border-pink-500"
                            )}
                          />
                          <Label className="cursor-pointer">{type.name}</Label>
                        </div>
                      ))
                    ) : (
                      <div className="p-3 text-neutral-500 dark:text-neutral-400 text-center">
                        No communication types found
                      </div>
                    )}
                  </ScrollArea>
                </div>
              )}
          </div>

          {/* Document Upload */}
          <div className="space-y-2">
            <Label htmlFor="document">Upload Document</Label>
            <div
              className={cn(
                "border-2 border-dashed rounded-xl p-6 text-center transition-all duration-200",
                isDragOver
                  ? "border-blue-400 bg-blue-50 dark:bg-blue-950/20"
                  : "border-neutral-300 dark:border-neutral-700",
                "hover:border-neutral-400 dark:hover:border-neutral-600"
              )}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDropHandler}
            >
              {formData.document ? (
                <div className="flex justify-between p-3 bg-neutral-100 dark:bg-neutral-900 rounded-lg">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm text-left max-w-96 truncate font-medium dark:text-neutral-200">
                      {formData.document.name}
                    </span>
                    <span className="text-xs text-left text-neutral-500 dark:text-neutral-300">
                      ({(formData.document.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    onClick={removeFile}
                    disabled={isSubmitting || foundDuplicate}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <HugeiconsIcon
                    icon={Upload02Icon}
                    className="h-12 w-12 mx-auto text-neutral-400"
                  />
                  <div>
                    <p className="text-sm font-medium">
                      Drop files here or click to browse
                    </p>
                    <p className="text-xs text-neutral-500">
                      Support for PDF, DOC, DOCX files
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting || foundDuplicate}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Choose File
                  </Button>
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx"
              disabled={isSubmitting || foundDuplicate}
              onChange={handleFileSelect}
            />
          </div>
        </div>

        {foundDuplicate && (
          <div className="w-full border dark:border-neutral-800 rounded-lg font-normal text-xs p-2">
            <p>
              This communication titled{" "}
              <Link
                href={`/communications/${uploadResponse?.existing_regulatory_communication_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300"
              >
                {uploadResponse?.metadata.circular_title}
              </Link>{" "}
              already exists in the system.
            </p>
            <p>Do you want to continue with this upload?</p>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            size="sm"
            disabled={isSubmitting}
          >
            <Undo2 className="w-4 h-4" />
            {foundDuplicate ? "No, cancel upload" : "Cancel"}
          </Button>
          {foundDuplicate ? (
            <Button
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                // Store initial upload response for duplicate case too
                if (
                  uploadResponse?.s3_url &&
                  uploadResponse?.coordinates &&
                  uploadResponse?.circular_fetcher_id
                ) {
                  uploadCompletionCache.setInitialUploadResponse(
                    uploadResponse.circular_fetcher_id,
                    {
                      success: uploadResponse.success,
                      s3_url: uploadResponse.s3_url,
                      coordinates: uploadResponse.coordinates,
                      circular_fetcher_id: uploadResponse.circular_fetcher_id,
                    }
                  );
                }

                resetForm();
                onClose();
                router.push(`/upload/${uploadResponse?.circular_fetcher_id}`);
              }}
            >
              {isSubmitting ? (
                <>
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    className="w-4 h-4 animate-spin"
                  />
                  Redirecting
                </>
              ) : (
                <>
                  <HugeiconsIcon icon={TickDouble02Icon} className="w-4 h-4" />
                  Yes, continue
                </>
              )}
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    className="w-4 h-4 animate-spin"
                  />
                  Processing
                </>
              ) : (
                <>
                  <HugeiconsIcon icon={Upload02Icon} className="w-4 h-4" />
                  Start Upload
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </form>
      <div className="flex justify-end">
        <Button
          onClick={() => {
            deleteCookie("jwt");
            localStorage.removeItem("jwt");
            apiService.clearToken();
            router.push("/");
          }}
        >
          Logout
        </Button>
      </div>
    </div>
  );
};

export default NewUploadForm;
