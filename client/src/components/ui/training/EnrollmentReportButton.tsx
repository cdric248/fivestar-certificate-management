
import { Button } from "../button";
import { FileText } from "lucide-react";
import { useState } from "react";

interface EnrollmentReportButtonProps {
  sessionId: number;
  sessionName: string;
}

export function EnrollmentReportButton({ sessionId, sessionName }: EnrollmentReportButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerateReport = async () => {
    try {
      setIsGenerating(true);
      // Open the report in a new tab with the correct API endpoint
      window.open(`/api/reports/training-session/${sessionId}`, "_blank");
    } catch (error) {
      console.error("Error generating report:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Button 
      variant="outline" 
      size="sm" 
      onClick={handleGenerateReport}
      disabled={isGenerating}
    >
      <FileText className="h-4 w-4 mr-2" />
      {isGenerating ? "Generating..." : "Enrollment Report"}
    </Button>
  );
}
