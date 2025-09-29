
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertCircle, CheckCircle2, XCircle, FileQuestion, Download, X, ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";

type ValidationError = {
  rowNumber: number;
  data: Record<string, any>;
  errors: string[];
};

type ValidationResult = {
  summary: {
    total: number;
    valid: number;
    invalid: number;
  };
  failedRows: ValidationError[];
  suggestions: string[];
  valid: any[];
  invalid: any[];
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  validation: ValidationResult | null;
}

export function BulkUploadValidationDialog({ open, onOpenChange, validation }: Props) {
  if (!validation) return null;

  const { summary, failedRows, suggestions } = validation;
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const errorsPerPage = 20;
  const totalPages = Math.ceil(failedRows.length / errorsPerPage);
  
  // Calculate current errors to display
  const startIndex = (currentPage - 1) * errorsPerPage;
  const endIndex = startIndex + errorsPerPage;
  const currentErrors = failedRows.slice(startIndex, endIndex);
  
  // Reset to first page when dialog opens
  useEffect(() => {
    if (open) {
      setCurrentPage(1);
    }
  }, [open]);

  const handleDownloadErrors = () => {
    // Create CSV header row
    let csvContent = 'Row Number,Username,Error Description\n';

    // Add each error as a row in the CSV
    failedRows.forEach(row => {
      const username = row.data.username || 'Unknown';
      row.errors.forEach(error => {
        csvContent += `${row.rowNumber},"${username}","${error.replace(/"/g, '""')}"\n`;
      });
    });

    // Create a downloadable blob
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'certificate_upload_errors.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0">
      <div className="fixed left-[50%] top-[50%] z-50 grid w-full max-w-4xl max-h-[85vh] translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg md:w-full">
        {/* Header */}
        <div className="flex flex-col space-y-1.5 text-center sm:text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-500" />
              <h2 className="text-lg font-semibold">CSV Validation Failed</h2>
            </div>
            <button 
              onClick={() => onOpenChange(false)}
              className="rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Close</span>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="p-4 border-b bg-gray-50 rounded-t">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-gray-600">
                {validation.summary.total} records processed, {validation.summary.invalid} failed validation
              </p>
              <div className="flex gap-2">
                <Badge variant="destructive" className="text-xs">{summary.invalid} Failed</Badge>
                <Badge variant="default" className="text-xs bg-green-600">{summary.valid} Valid</Badge>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            {/* Pagination info */}
            <div className="px-4 py-2 border-b bg-gray-50 flex items-center justify-between">
              <div className="text-sm text-gray-600">
                Showing {startIndex + 1}-{Math.min(endIndex, failedRows.length)} of {failedRows.length} errors
              </div>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="h-8 px-2"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm font-medium">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="h-8 px-2"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Error list */}
            <div className="flex-1 overflow-auto p-4">
              <div className="space-y-3">
                {currentErrors.map((row, index) => (
                  <div key={startIndex + index} className="border rounded-lg p-3 bg-red-50">
                    <div className="font-medium text-sm mb-2">
                      Row {row.rowNumber}: {row.data.username} ({row.data.employeeNumber})
                    </div>
                    <div className="space-y-1">
                      {row.errors.map((error, errorIndex) => (
                        <div key={errorIndex} className="text-sm text-red-600 flex items-start gap-2">
                          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                          <span className="break-words">{error}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Suggestions section */}
        {suggestions && suggestions.length > 0 && (
          <div className="p-4 bg-blue-50 border-t border-blue-200">
            <h4 className="font-medium text-sm text-blue-900 mb-2">Suggestions:</h4>
            <ul className="text-sm text-blue-800 space-y-1">
              {suggestions.map((suggestion, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="text-blue-600">•</span>
                  <span>{suggestion}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-between sm:space-x-2 gap-2 pt-4 border-t">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleDownloadErrors}
              className="flex items-center gap-1"
            >
              <Download className="h-4 w-4" />
              Download Errors
            </Button>
            <Button variant="default" size="sm" onClick={() => onOpenChange(false)}>
              Edit CSV and Try Again
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
