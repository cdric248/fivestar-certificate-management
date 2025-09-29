
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

interface BulkUploadErrorsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  validation: ValidationResult;
  onDownloadTemplate: () => void;
}

export function BulkUploadErrors({ open, onOpenChange, validation, onDownloadTemplate }: BulkUploadErrorsProps) {
  if (!validation) return null;
  
  const handleDownloadErrors = () => {
    // Create CSV header row
    let csvContent = 'Row Number,Username,Error Description\n';
    
    // Add each error as a row in the CSV
    validation.failedRows.forEach(row => {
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>Certificate Upload Failed</DialogTitle>
          <DialogDescription>
            {validation.summary.invalid} of {validation.summary.total} records have errors.
            Please fix these issues and try again.
          </DialogDescription>
        </DialogHeader>
        
        <div className="flex flex-col space-y-4">
          {validation.suggestions?.length > 0 && (
            <div className="bg-amber-50 p-4 rounded-md border border-amber-200">
              <h3 className="text-sm font-medium mb-2">Suggestions:</h3>
              <ul className="list-disc pl-5 text-sm">
                {validation.suggestions.map((suggestion, i) => (
                  <li key={i}>{suggestion}</li>
                ))}
              </ul>
            </div>
          )}

          <ScrollArea className="h-[40vh]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Row</TableHead>
                  <TableHead className="w-[120px]">Username</TableHead>
                  <TableHead>Certificate Type</TableHead>
                  <TableHead className="w-[350px]">Errors</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {validation.failedRows?.map((row) => (
                  <TableRow key={row.rowNumber}>
                    <TableCell>{row.rowNumber}</TableCell>
                    <TableCell>{row.data.username}</TableCell>
                    <TableCell>{row.data.certificationType}</TableCell>
                    <TableCell>
                      <ul className="list-disc pl-5 text-sm">
                        {row.errors.map((error, i) => (
                          <li key={i} className="text-red-600">
                            {error}
                            {error.includes('Certificate type') && (
                              <p className="text-amber-600 font-medium mt-1">
                                Note: Certificate types must match exactly, including spaces and capitalization.
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              onClick={handleDownloadErrors}
              className="flex items-center gap-1"
            >
              <Download className="h-4 w-4" />
              Download Errors
            </Button>
            <Button onClick={onDownloadTemplate}>
              Download Template
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
