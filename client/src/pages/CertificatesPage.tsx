import { useState, useEffect, useRef } from "react";
import { useCertificates } from "@/hooks/use-certificates";
import { useCertificationOfferings } from "@/hooks/use-certification-offerings";
import { useUser } from "@/hooks/use-user";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import type { InsertCertificate, Certificate } from "@db/schema";
import { Loader2, Plus, Search, ArrowUpDown, ArrowUp, ArrowDown, Pencil, Trash2, Check, ChevronsUpDown, Download, Upload, Printer } from "lucide-react";
import { format } from "date-fns";
import { useEmployees, useAllEmployees } from "@/hooks/use-employees";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { BulkUploadErrors } from "@/components/ui/certificates/BulkUploadErrors";



type CertificateFormData = Partial<InsertCertificate> & {
  id?: number;
};

export default function CertificatesPage() {
  const { toast } = useToast();
  const { 
    certificates, 
    pagination, 
    createCertificate, 
    updateCertificate, 
    deleteCertificate, 
    removeCertificateFile,
    bulkUploadCertificates, 
    isLoading,
    page,
    pageSize,
    searchQuery,
    sortColumn,
    sortDirection,
    setPage,
    setPageSize,
    setSearchQuery,
    setSortColumn,
    setSortDirection
  } = useCertificates();
  const { offerings } = useCertificationOfferings();
  const { user } = useUser();
  const { employees } = useEmployees();
  const { employees: allEmployees } = useAllEmployees();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCertificate, setEditingCertificate] = useState<Certificate | null>(null);
  const [deletingCertificate, setDeletingCertificate] = useState<Certificate | null>(null);
  const [openEmployee, setOpenEmployee] = useState(false);
  const [openOffering, setOpenOffering] = useState(false);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [validationErrors, setValidationErrors] = useState<any>(null);
  const [showErrorDetails, setShowErrorDetails] = useState(false);
  const [filterEmployeeName, setFilterEmployeeName] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [filterOfferings, setFilterOfferings] = useState<number[]>([]);
  const [showReportFilters, setShowReportFilters] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);
  const [uploadStage, setUploadStage] = useState<string>('preparing');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  
  // Handle search with debounce
  const searchTimeout = useRef<number | null>(null);
  
  useEffect(() => {
    if (searchTimeout.current) {
      clearTimeout(searchTimeout.current);
    }
    
    searchTimeout.current = window.setTimeout(() => {
      setSearchQuery(searchQuery);
    }, 300) as unknown as number;
    
    return () => {
      if (searchTimeout.current) {
        clearTimeout(searchTimeout.current);
      }
    };
  }, [searchQuery, setSearchQuery]);

  const form = useForm<CertificateFormData>({
    defaultValues: {
      status: "active",
      issuedDate: format(new Date(), 'yyyy-MM-dd'),
      issuingOrganization: "Anytime Safety Services",
    },
  });

  if (!user || isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const SortIcon = ({ column, sortColumn, sortDirection }: { column: string; sortColumn: string; sortDirection: string }) => {
    if (sortColumn !== column) return <ArrowUpDown className="h-4 w-4 ml-2" />;
    return sortDirection === 'asc' ?
      <ArrowUp className="h-4 w-4 ml-2" /> :
      <ArrowDown className="h-4 w-4 ml-2" />;
  };

  // Use certificates directly from the server (already sorted)
  const sortedCertificates = certificates;

  const handleSubmit = async (data: CertificateFormData) => {
    try {
      console.log('Certificate form submission data:', data);

      if (!data.userId || !data.offeringId) {
        console.error('Missing required fields:', { userId: data.userId, offeringId: data.offeringId });
        toast({
          title: "Error",
          description: "Please fill in all required fields",
          variant: "destructive",
        });
        return;
      }

      // Ensure we have a valid issued date
      if (!data.issuedDate) {
        data.issuedDate = format(new Date(), 'yyyy-MM-dd');
      }

      const formData = new FormData();

      // Add all form fields to FormData, ensuring dates are in the correct format
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          if (key === 'issuedDate' || key === 'expiryDate') {
            // Only append date if it's not empty and valid
            if (typeof value === 'string' || typeof value === 'number' || value instanceof Date) {
              const formattedDate = format(new Date(value), 'yyyy-MM-dd');
              console.log(`Formatting date for ${key}:`, value, 'to', formattedDate);
              formData.append(key, formattedDate);
            }
          } else if (typeof value === 'boolean') {
            console.log(`Formatting boolean for ${key}:`, value);
            formData.append(key, value ? 'true' : 'false');
          } else if (key !== 'certificateFile') {
            // Skip certificateFile - handle it separately
            console.log(`Adding field ${key}:`, value);
            formData.append(key, value.toString());
          }
        } else {
          console.log(`Skipping empty/null/undefined field ${key}:`, value);
        }
      });

      // Handle file upload separately
      if (selectedFile) {
        console.log(`Adding file:`, selectedFile.name, 'Size:', selectedFile.size, 'Type:', selectedFile.type);
        formData.append('certificateFile', selectedFile);
      }

      console.log('FormData entries:', Array.from(formData.entries()));

      let result;
      if (editingCertificate) {
        console.log(`Updating certificate with ID ${editingCertificate.id}`);
        result = await updateCertificate({ id: editingCertificate.id, formData });
        console.log('Update result:', result);

        // Don't show the toast here - it will be shown in the mutation's onSuccess callback
      } else {
        console.log('Creating new certificate');
        result = await createCertificate(formData);
        console.log('Create result:', result);

        // Don't show the toast here - it will be shown in the mutation's onSuccess callback
      }

      setIsDialogOpen(false);
      setEditingCertificate(null);
      form.reset({
        status: "active",
        issuedDate: format(new Date(), 'yyyy-MM-dd'),
      });
    } catch (error: any) {
      console.error('Error saving certificate:', error);
      toast({
        title: "Error",
        description: error.message || `Failed to ${editingCertificate ? 'update' : 'create'} certificate`,
        variant: "destructive",
      });
    }
  };

  const handleEdit = (cert: Certificate) => {
    setEditingCertificate(cert);
    setSelectedFile(null); // Clear any previously selected file
    form.reset({
      userId: cert.userId,
      offeringId: cert.offeringId,
      status: cert.status,
      issuedDate: format(new Date(cert.issuedDate), 'yyyy-MM-dd'),
      expiryDate: cert.expiryDate ? format(new Date(cert.expiryDate), 'yyyy-MM-dd') : undefined,
      description: cert.description || undefined,
      isExternal: cert.isExternal || false,
      issuingOrganization: cert.issuingOrganization || undefined,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async () => {
    if (deletingCertificate) {
      try {
        await deleteCertificate(deletingCertificate.id);
        setDeletingCertificate(null);
        toast({
          title: "Success",
          description: "Certificate deleted successfully",
        });
      } catch (error) {
        console.error('Error deleting certificate:', error);
        toast({
          title: "Error",
          description: "Failed to delete certificate",
          variant: "destructive",
        });
      }
    }
  };

  // We don't need to sort the certificates here since it's done on the server-side
  // Just use the certificates directly from the API response

  const handleBulkUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    // Get the form data and extract the file
    const form = e.currentTarget;
    const formData = new FormData(form);
    const fileInput = form.querySelector<HTMLInputElement>('input[type="file"]');
    const file = fileInput?.files?.[0];
    
    // Set initial uploading state
    setIsUploading(true);
    
    // Validate file exists
    if (!file) {
      toast({
        title: "No File Selected",
        description: "Please select a CSV file to upload",
        variant: "destructive",
      });
      setIsUploading(false);
      return;
    }

    // Validate file size
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "File Too Large",
        description: "CSV file must be smaller than 10MB",
        variant: "destructive",
      });
      setIsUploading(false);
      return;
    }

    // Validate file type
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast({
        title: "Invalid File Type",
        description: "Please upload a CSV file",
        variant: "destructive",
      });
      setIsUploading(false);
      return;
    }

    // Reset progress state
    setUploadProgress(0);
    setTotalRecords(0);
    setUploadStage('preparing');
    
    // Read the file to count total records (for progress tracking)
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        const content = event.target.result as string;
        // Count the number of lines (subtract 1 for header)
        const lines = content.split('\n').length - 1;
        setTotalRecords(lines);
      }
    };
    reader.readAsText(file);
    
    // Set up EventSource for progress tracking
    let eventSource: EventSource | null = new EventSource('/api/certificates/bulk-upload/progress');
    console.log('Setting up EventSource connection for progress tracking');
    
    // Handle initial connection
    eventSource.onopen = () => {
      console.log('Progress tracking connection opened');
      setUploadProgress(0);
      setUploadStage('preparing');
    };
    
    // Handle progress updates from the server
    eventSource.onmessage = (event) => {
      try {
        console.log('Progress event received:', event.data);
        const data = JSON.parse(event.data);
        
        if (data.processed !== undefined) {
          console.log(`Progress update: ${data.processed}/${data.total} (${data.stage || 'unknown stage'})`);
          setUploadProgress(data.processed);
          
          if (data.total && data.total > 0) {
            setTotalRecords(data.total);
          }
          
          if (data.stage) {
            setUploadStage(data.stage);
          }
          
          // Get a user-friendly stage name
          const stageName = (() => {
            switch(data.stage) {
              case 'parsing': return 'Parsing CSV';
              case 'validating': return 'Validating Records';
              case 'processing': return 'Uploading Records';
              case 'finishing': return 'Finalizing Upload';
              default: return 'Preparing Upload';
            }
          })();
          
          // Show a persistent toast with progress information
          if (data.processed > 0 && data.total && data.total > 0) {
            toast({
              title: stageName,
              description: `${data.processed} of ${data.total} records (${Math.round((data.processed / data.total) * 100)}%)`,
              duration: 3000, // Keep showing for 3 seconds
            });
          }
        }
      } catch (e) {
        console.error('Error parsing progress event:', e);
      }
    };
    
    // Handle connection errors
    eventSource.onerror = (error) => {
      console.error('EventSource error:', error);
    };
    
    // Show initial toast notification
    toast({
      title: "Starting Certificate Upload",
      description: "Beginning to process certificate records...",
      duration: 3000,
    });
    
    try {
      // Process the upload
      console.log('Starting certificate bulk upload');
      const result = await bulkUploadCertificates(formData);
      
      // Check if there were any processing errors
      if (result.errors && result.errors > 0) {
        console.log('Processing errors detected:', result.errors, 'errorDetails:', result.errorDetails);
        
        // Create validation-like structure for the error dialog to display
        const validationResult = {
          summary: {
            total: result.processed + result.errors,
            valid: result.processed,
            invalid: result.errors
          },
          failedRows: result.errorDetails.map((detail: any, index: number) => ({
            rowNumber: index + 1, // Use dummy row numbers if not provided
            data: detail.record || {},
            errors: [detail.error]
          })),
          suggestions: [
            "Check that usernames and employee numbers exist in the system.",
            "Verify that all certificate types match exactly with the available offerings."
          ],
          valid: [],
          invalid: []
        };
        
        // Show error dialog
        setValidationErrors(validationResult);
        setShowErrorDetails(true);
        setIsBulkUploadOpen(false); // Close the upload dialog
        
        toast({
          title: "Upload Partially Complete",
          description: `Processed ${result.processed} certificates but encountered ${result.errors} errors`,
          variant: "destructive",
          duration: 5000
        });
        
        return; // Early return to skip success handling
      }
      
      // If no errors, only close after success
      setValidationErrors(null);
      setShowErrorDetails(false);
      
      // Keep dialog open for a moment to show 100% completion, then close it
      setTimeout(() => {
        setIsBulkUploadOpen(false);
      }, 1000);
      
      // Show completion message with final count
      toast({
        title: "Upload Complete",
        description: `Successfully processed ${result.processed || uploadProgress} certificate records`,
        duration: 5000, // Show for 5 seconds
      });
    } catch (error: any) {
      // Check if we have validation errors
      if (error.validation) {
        // Immediately download the error report instead of showing a dialog
        const { summary, failedRows } = error.validation;
        
        // Create CSV content with error details
        let csvContent = 'Row Number,Username,Certificate Type,Error Description\n';
        failedRows.forEach((row: any) => {
          const username = row.data.username || 'Unknown';
          const certType = row.data.certificationType || 'Unknown';
          row.errors.forEach((errorMsg: string) => {
            csvContent += `${row.rowNumber},"${username}","${certType}","${errorMsg.replace(/"/g, '""')}"\n`;
          });
        });
        
        // Create and download the error file
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `certificate_upload_errors_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        setIsBulkUploadOpen(false); // Close the upload dialog
        toast({
          title: "Upload Failed - Error Report Downloaded",
          description: `${summary.invalid} of ${summary.total} records have errors. Check the downloaded CSV file for details.`,
          variant: "destructive",
          duration: 8000,
        });
      } else {
        // Create an error CSV file for any upload failure (including CSV parsing errors)
        const errorMessage = error.message || "Failed to upload certificates";
        
        // Create CSV content with the error information
        const csvContent = `Error Type,Description,Line Number,Column,Field Content\n"CSV Parsing Error","${errorMessage.replace(/"/g, '""')}","Unknown","Unknown","See error message"`;
        
        // Create and download error file
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `certificate_upload_errors_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        setIsBulkUploadOpen(false);
        
        toast({
          title: "Upload Failed",
          description: "Error report downloaded. Check the CSV format and try again.",
          variant: "destructive",
        });
      }
    } finally {
      // Always clean up the EventSource connection
      if (eventSource) {
        console.log('Closing EventSource connection');
        eventSource.close();
        eventSource = null;
      }
      
      // Reset the form and all state
      setIsUploading(false);
      setUploadProgress(0);
      setTotalRecords(0);
      setUploadStage('preparing');
      form.reset();
    }
  };

  const handleDownloadTemplate = () => {
    // While category and description might be redundant with certification_offerings table,
    // they are stored explicitly in certificates to maintain historical data integrity
    // Values at time of certification issuance are preserved even if offerings change later
    const template = 'username,employeeNumber,companyName,certificationType,category,description,issuedDate,expiryDate,status,issuingOrganization,certificateFile\n' +
      'john.doe,EMP001,CD Smith,First Aid Certification,Safety,Basic First Aid Training,2025-01-01,2026-01-01,active,Red Cross,certificate1.pdf\n' +
      'jane.smith,EMP002,CD Smith,Fire Safety,Safety,Advanced Fire Safety Training,2025-02-01,,active,Safety First,certificate2.pdf';

    const blob = new Blob([template], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'certificate_template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Certificates</h1>
        <div className="flex gap-2">
          {(user?.role === "master_admin" || user?.role === "company_admin") && (
            <>
              <Button onClick={() => {
                setEditingCertificate(null);
                setSelectedFile(null);
                form.reset();
                setIsDialogOpen(true);
              }}>
                <Plus className="h-4 w-4 mr-2" />
                Add Certificate
              </Button>
              <Button onClick={() => {
                setValidationErrors(null);
                setIsBulkUploadOpen(true);
              }} variant="outline">
                <Upload className="h-4 w-4 mr-2" />
                Bulk Upload
              </Button>
            </>
          )}
          <Button
            variant="outline"
            onClick={() => setShowReportFilters(true)}
          >
            <Download className="h-4 w-4 mr-2" />
            Download Report
          </Button>

          <Dialog open={showReportFilters} onOpenChange={setShowReportFilters}>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>Certificate Report Filters</DialogTitle>
                <DialogDescription>
                  Apply filters to customize your certificate report.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="filter-employee" className="text-right">
                    Employee
                  </Label>
                  <Input
                    id="filter-employee"
                    value={filterEmployeeName}
                    onChange={(e) => setFilterEmployeeName(e.target.value)}
                    placeholder="Employee name"
                    className="col-span-3"
                  />
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="filter-status" className="text-right">
                    Status
                  </Label>
                  <select
                    id="filter-status"
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="col-span-3 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="expired">Expired</option>
                    <option value="revoked">Revoked</option>
                  </select>
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="filter-start-date" className="text-right">
                    Start Date
                  </Label>
                  <Input
                    id="filter-start-date"
                    type="date"
                    value={filterStartDate}
                    onChange={(e) => setFilterStartDate(e.target.value)}
                    className="col-span-3"
                  />
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="filter-end-date" className="text-right">
                    End Date
                  </Label>
                  <Input
                    id="filter-end-date"
                    type="date"
                    value={filterEndDate}
                    onChange={(e) => setFilterEndDate(e.target.value)}
                    className="col-span-3"
                  />
                </div>

                <div className="grid grid-cols-4 items-start gap-4">
                  <Label className="text-right pt-2">
                    Certificate Types
                  </Label>
                  <div className="col-span-3">
                    <ScrollArea className="h-[200px] border rounded-md p-2">
                      {offerings?.map((offering) => (
                        <div key={offering.id} className="flex items-center space-x-2 py-1">
                          <Checkbox
                            id={`offering-${offering.id}`}
                            checked={filterOfferings.includes(offering.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setFilterOfferings([...filterOfferings, offering.id]);
                              } else {
                                setFilterOfferings(filterOfferings.filter(id => id !== offering.id));
                              }
                            }}
                          />
                          <Label htmlFor={`offering-${offering.id}`} className="cursor-pointer">
                            {offering.name}
                          </Label>
                        </div>
                      ))}
                    </ScrollArea>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setShowReportFilters(false)}>
                  Cancel
                </Button>
                <Button onClick={() => {
                  // Build URL with filters
                  const params = new URLSearchParams();
                  if (filterEmployeeName) params.append('employeeName', filterEmployeeName);
                  if (filterStatus) params.append('status', filterStatus);
                  if (filterStartDate) params.append('startDate', filterStartDate);
                  if (filterEndDate) params.append('endDate', filterEndDate);
                  if (filterOfferings.length > 0) params.append('offerings', filterOfferings.join(','));

                  const url = `/api/all-certificates-report?${params.toString()}`;

                  toast({
                    title: "Generating report...",
                    description: "The report will open in a new window.",
                    duration: 2000,
                  });

                  window.open(url, '_blank');
                  setShowReportFilters(false);
                }}>
                  Download Report
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search by employee name, ID, certificate type, or status..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead onClick={() => handleSort('employeeNumber')} className="cursor-pointer">
                Employee ID
                <SortIcon column="employeeNumber" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              {user?.role === "master_admin" && (
                <TableHead onClick={() => handleSort('company')} className="cursor-pointer">
                  Company
                  <SortIcon column="company" sortColumn={sortColumn} sortDirection={sortDirection} />
                </TableHead>
              )}
              <TableHead onClick={() => handleSort('employee')} className="cursor-pointer">
                Employee Name
                <SortIcon column="employee" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              <TableHead onClick={() => handleSort('certificateType')} className="cursor-pointer">
                Certificate Type
                <SortIcon column="certificateType" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              <TableHead onClick={() => handleSort('status')} className="cursor-pointer">
                Status
                <SortIcon column="status" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              <TableHead onClick={() => handleSort('issuedDate')} className="cursor-pointer">
                Issue Date
                <SortIcon column="issuedDate" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              <TableHead onClick={() => handleSort('expiryDate')} className="cursor-pointer">
                Exp Date
                <SortIcon column="expiryDate" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              <TableHead onClick={() => handleSort('issuingOrganization')} className="cursor-pointer">
                Issuing Organization
                <SortIcon column="issuingOrganization" sortColumn={sortColumn} sortDirection={sortDirection} />
              </TableHead>
              {(user?.role === "master_admin" || user?.role === "company_admin") && (
                <TableHead>Actions</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedCertificates.map((cert) => (
              <TableRow key={cert.id}>
                <TableCell>
                  {cert.employeeNumber ? `#${cert.employeeNumber}` : 'No ID'}
                </TableCell>
                {user?.role === "master_admin" && (
                  <TableCell>
                    {cert.companyName || 'N/A'}
                  </TableCell>
                )}
                <TableCell>
                  {cert.firstName && cert.lastName
                    ? `${cert.firstName} ${cert.lastName}`
                    : cert.username}
                </TableCell>
                <TableCell>
                  <div>{cert.offeringName}</div>
                  {cert.description && (
                    <div className="text-sm text-muted-foreground">
                      {cert.description}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge className={
                    cert.status === "active" ? "bg-green-100 text-green-800" :
                      cert.status === "expired" ? "bg-red-100 text-red-800" :
                        "bg-gray-100 text-gray-800"
                  }>
                    {cert.status}
                  </Badge>
                </TableCell>
                <TableCell>{cert.issuedDate ? format(new Date(cert.issuedDate + 'T00:00:00'), 'yyyy-MM-dd') : 'N/A'}</TableCell>
                <TableCell>{cert.expiryDate ? format(new Date(cert.expiryDate + 'T00:00:00'), 'yyyy-MM-dd') : 'N/A'}</TableCell>
                <TableCell>{cert.issuingOrganization || 'N/A'}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    {(user?.role === "master_admin" || user?.role === "company_admin") && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(cert)}
                          title="Edit certificate"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                    {(cert.issuingOrganization === "Anytime Safety Services" || cert.issuingOrganization === "C.D. Smith" || cert.issuingOrganization === "C.D. Smith Construction" || cert.certificateFile) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          // If there's an uploaded file, check if it exists first
                          if (cert.certificateFile) {
                            try {
                              // Check if the file exists by making a HEAD request
                              const response = await fetch(cert.certificateFile, { method: 'HEAD' });
                              if (response.ok) {
                                toast({
                                  title: "Opening certificate file...",
                                  description: "The uploaded certificate will open in a new window.",
                                  duration: 2000,
                                });
                                window.open(cert.certificateFile, '_blank');
                                console.log("Opening uploaded certificate file:", cert.certificateFile);
                              } else {
                                console.error("Certificate file not found:", cert.certificateFile);
                                toast({
                                  title: "File not found",
                                  description: "The uploaded certificate file is no longer available.",
                                  variant: "destructive",
                                  duration: 3000,
                                });
                              }
                            } catch (error) {
                              console.error("Error checking certificate file:", error);
                              toast({
                                title: "Error accessing file",
                                description: "Unable to access the certificate file.",
                                variant: "destructive",
                                duration: 3000,
                              });
                            }
                          } 
                          // Auto-generate for both Anytime Safety Services and C.D. Smith certificates
                          else if (cert.issuingOrganization === "Anytime Safety Services" || cert.issuingOrganization === "C.D. Smith" || cert.issuingOrganization === "C.D. Smith Construction") {
                            console.log("Attempting to generate certificate for:", {
                              id: cert.id,
                              issuingOrganization: cert.issuingOrganization,
                              url: `/api/certificates/${cert.id}/generate`
                            });
                            
                            toast({
                              title: "Generating certificate...",
                              description: "The certificate will open in a new window.",
                              duration: 2000,
                            });
                            
                            try {
                              const opened = window.open(`/api/certificates/${cert.id}/generate`, '_blank');
                              if (!opened || opened.closed || typeof opened.closed == 'undefined') {
                                console.error("Failed to open certificate window - popup blocked?");
                                toast({
                                  title: "Popup blocked",
                                  description: "Please allow popups for this site to view certificates.",
                                  variant: "destructive",
                                  duration: 5000,
                                });
                              } else {
                                console.log("Certificate window opened successfully");
                              }
                            } catch (error) {
                              console.error("Error opening certificate window:", error);
                              toast({
                                title: "Error",
                                description: "Failed to open certificate. Please try again.",
                                variant: "destructive",
                                duration: 3000,
                              });
                            }
                          }
                        }}
                        title={cert.certificateFile ? "View uploaded certificate" : "Generate certificate"}
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                    )}
                    {(user?.role === "master_admin" || user?.role === "company_admin") && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingCertificate(cert)}
                        title="Delete certificate"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        
        {/* Pagination controls */}
        {pagination && (
          <div className="flex justify-between items-center mt-4">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-muted-foreground">
                Showing {certificates.length} of {pagination.totalItems} certificates
              </span>
              <select
                className="border rounded p-1 text-sm"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
              >
                {[10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} per page
                  </option>
                ))}
              </select>
            </div>
            
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(1)}
                disabled={page === 1}
              >
                First
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
              >
                Previous
              </Button>
              
              <span className="text-sm">
                Page {page} of {pagination.totalPages}
              </span>
              
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(Math.min(pagination.totalPages, page + 1))}
                disabled={page === pagination.totalPages}
              >
                Next
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(pagination.totalPages)}
                disabled={page === pagination.totalPages}
              >
                Last
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setEditingCertificate(null);
          setSelectedFile(null);
          form.reset();
        }
        setIsDialogOpen(open);
      }}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>
              {editingCertificate ? 'Edit Certificate' : 'Add New Certificate'}
            </DialogTitle>
            <DialogDescription>
              {editingCertificate 
                ? 'Update the certificate information below.' 
                : 'Fill in the certificate details to add a new record.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label>Employee</Label>
              <Popover open={openEmployee} onOpenChange={setOpenEmployee}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={openEmployee}
                    className="w-full justify-between"
                  >
                    {form.watch("userId")
                      ? allEmployees?.find((employee) => employee.id === form.watch("userId"))
                        ? `${allEmployees.find((employee) => employee.id === form.watch("userId"))?.firstName || ''} ${allEmployees.find((employee) => employee.id === form.watch("userId"))?.lastName || ''}`
                        : "Select employee"
                      : "Select employee"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0">
                  <Command
                    filter={(value, search) => {
                      if (!search) return 1;
                      const searchLower = search.toLowerCase();
                      const valueLower = value.toLowerCase();
                      
                      // Split value into individual words
                      const words = valueLower.split(/\s+/);
                      
                      // Check for exact word matches first (highest priority)
                      if (words.some(word => word === searchLower)) return 1;
                      
                      // Check for word starts (second priority)
                      if (words.some(word => word.startsWith(searchLower))) return 0.8;
                      
                      // Check for partial matches (lowest priority)
                      if (valueLower.includes(searchLower)) return 0.5;
                      
                      return 0;
                    }}
                  >
                    <CommandInput placeholder="Search employees..." />
                    <CommandEmpty>No employee found.</CommandEmpty>
                    <CommandGroup>
                      {allEmployees?.map((employee) => (
                        <CommandItem
                          key={employee.id}
                          value={`${employee.firstName || ''} ${employee.lastName || ''} ${employee.employeeNumber || ''} ${employee.jobTitle || ''}`.toLowerCase()}
                          onSelect={() => {
                            form.setValue("userId", employee.id);
                            setOpenEmployee(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              form.watch("userId") === employee.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <div className="flex flex-col">
                            <span>
                              {employee.firstName && employee.lastName
                                ? `${employee.firstName} ${employee.lastName}`
                                : employee.employeeNumber}
                              {employee.employeeNumber && ` (#${employee.employeeNumber})`}
                            </span>
                            {employee.jobTitle && (
                              <span className="text-xs text-muted-foreground">{employee.jobTitle}</span>
                            )}
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>Certification Type</Label>
              <Popover open={openOffering} onOpenChange={setOpenOffering}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={openOffering}
                    className="w-full justify-between"
                  >
                    {form.watch("offeringId")
                      ? offerings?.find((offering) => offering.id === form.watch("offeringId"))?.name
                      : "Select certification type"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0">
                  <Command
                    filter={(value, search) => {
                      if (!search) return 1;
                      const searchLower = search.toLowerCase();
                      const valueLower = value.toLowerCase();
                      return valueLower.includes(searchLower) ? 1 : 0;
                    }}
                  >
                    <CommandInput placeholder="Search certification types..." />
                    <CommandEmpty>No certification type found.</CommandEmpty>
                    <CommandGroup className="max-h-60 overflow-y-auto">
                      {offerings?.map((offering) => (
                        <CommandItem
                          key={offering.id}
                          value={`${offering.name} ${offering.description || ''} ${offering.category || ''} ${offering.requirements || ''}`}
                          onSelect={() => {
                            form.setValue("offeringId", offering.id);
                            setOpenOffering(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              form.watch("offeringId") === offering.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <div className="flex flex-col">
                            <span className="font-medium">{offering.name}</span>
                            {offering.description && (
                              <span className="text-xs text-muted-foreground truncate">{offering.description}</span>
                            )}
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                value={form.watch("status")}
                onChange={(e) => form.setValue("status", e.target.value as "active" | "expired" | "revoked")}
              >
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="revoked">Revoked</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label>Issue Date</Label>
              <Input
                type="date"
                {...form.register("issuedDate")}
              />
            </div>

            <div className="space-y-2">
              <Label>Exp Date (Optional)</Label>
              <Input
                type="date"
                {...form.register("expiryDate")}
              />
            </div>

            <div className="space-y-2">
              <Label>Issuing Organization</Label>
              <Input
                type="text"
                {...form.register("issuingOrganization")}
                placeholder="Anytime Safety Services"
              />
            </div>

            <div className="space-y-2">
              <Label>Certificate File (Optional)</Label>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setSelectedFile(file);
                  }
                }}
                className="cursor-pointer"
              />
              <p className="text-xs text-muted-foreground">
                Upload a copy of the certificate (PDF, JPG, PNG)
              </p>
              {selectedFile && (
                <p className="text-xs text-blue-600">
                  Selected file: {selectedFile.name}
                </p>
              )}
              {editingCertificate?.certificateFile && !selectedFile && (
                <div className="flex items-center justify-between">
                  <p className="text-xs text-green-600">
                    Current file: {editingCertificate.certificateFile}
                  </p>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={async () => {
                      if (editingCertificate && confirm('Are you sure you want to remove this certificate file?')) {
                        try {
                          await removeCertificateFile(editingCertificate.id);
                          setEditingCertificate({
                            ...editingCertificate,
                            certificateFile: null
                          });
                          toast({
                            title: "Success",
                            description: "Certificate file removed successfully",
                          });
                        } catch (error) {
                          console.error('Error removing certificate file:', error);
                          toast({
                            title: "Error",
                            description: "Failed to remove certificate file",
                            variant: "destructive",
                          });
                        }
                      }
                    }}
                  >
                    <Trash2 className="h-3 w-3 mr-1" />
                    Remove File
                  </Button>
                </div>
              )}
            </div>

            <Button type="submit" className="w-full">
              {editingCertificate ? 'Update' : 'Create'} Certificate
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Error details dialog */}
      {validationErrors && (
        <BulkUploadErrors
          open={showErrorDetails}
          onOpenChange={setShowErrorDetails}
          validation={validationErrors}
          onDownloadTemplate={handleDownloadTemplate}
        />
      )}

      {/* Add loading state for the table */}
      {isLoading && (
        <div className="flex items-center justify-center h-full">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      <AlertDialog
        open={!!deletingCertificate}
        onOpenChange={(open) => !open && setDeletingCertificate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this certificate. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showReportFilters} onOpenChange={setShowReportFilters}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report Filters</DialogTitle>
            <DialogDescription>
              Select filters for your certificate report
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Employee Name</Label>
              <Input
                value={filterEmployeeName}
                onChange={(e) => setFilterEmployeeName(e.target.value)}
                placeholder="Filter by employee name"
              />
            </div>
            <div>
              <Label>Certificate Status</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="revoked">Revoked</option>
              </select>
            </div>
            <div>
              <Label>Date Range</Label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Input
                    type="date"
                    value={filterStartDate}
                    onChange={(e) => setFilterStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <Input
                    type="date"
                    value={filterEndDate}
                    onChange={(e) => setFilterEndDate(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div>
              <Label>Certificate Types</Label>
              <ScrollArea className="h-[200px] border rounded-md p-2">
                {offerings?.map((offering) => (
                  <div key={offering.id} className="flex items-center space-x-2">
                    <Checkbox
                      checked={filterOfferings.includes(offering.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setFilterOfferings([...filterOfferings, offering.id]);
                        } else {
                          setFilterOfferings(filterOfferings.filter(id => id !== offering.id));
                        }
                      }}
                    />
                    <span>{offering.name}</span>
                  </div>
                ))}
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReportFilters(false)}>
              Cancel
            </Button>
            <Button onClick={() => {
              const params = new URLSearchParams();
              if (filterEmployeeName) params.append('employeeName', filterEmployeeName);
              if (filterStatus) params.append('status', filterStatus);
              if (filterStartDate) params.append('startDate', filterStartDate);
              if (filterEndDate) params.append('endDate', filterEndDate);
              if (filterOfferings.length > 0) params.append('offerings', filterOfferings.join(','));

              const url = `/api/all-certificates-report?${params.toString()}`;
              window.open(url, '_blank');
              setShowReportFilters(false);
            }}>
              Generate Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk upload dialog */}
      <Dialog open={isBulkUploadOpen} onOpenChange={setIsBulkUploadOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk Upload Certificates</DialogTitle>
            <DialogDescription>
              Upload a CSV file containing certificate data for multiple employees.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBulkUpload as React.FormEventHandler<HTMLFormElement>} className="space-y-4">
            <div className="space-y-2">
              <Label>CSV File</Label>
              <Input
                type="file"
                name="csvFile"
                accept=".csv"
                required
                className="cursor-pointer w-full"
              />
              <p className="text-sm text-muted-foreground">
                Upload a CSV file containing certificate information.
                Download the template for the correct format.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Certificate Files (Optional)</Label>
              <Input
                type="file"
                name="certificatesZip"
                accept=".zip"
                className="cursor-pointer w-full"
              />
              <p className="text-sm text-muted-foreground">
                Upload a ZIP file containing certificate files referenced in the CSV.
              </p>
            </div>
            
            {/* Progress indicator - only shown during upload */}
            {isUploading && (
              <div className="w-full space-y-3 py-3 border rounded-md p-3 bg-muted/10">
                <h4 className="text-sm font-semibold flex items-center">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Upload Progress
                </h4>
                
                {isUploading && (
                  <>
                    <div className="flex justify-between items-center">
                      <div className="text-base font-medium">
                        <span className="text-primary font-bold">{uploadProgress}</span> of <span className="text-primary font-bold">{totalRecords || '?'}</span> records processed
                      </div>
                      {uploadProgress > 0 && totalRecords > 0 && (
                        <span className="text-sm px-2 py-1 bg-primary/10 rounded-full text-primary font-medium">
                          {Math.min(Math.round((uploadProgress / totalRecords) * 100), 100)}%
                        </span>
                      )}
                    </div>
                    <div className="w-full bg-muted rounded-full h-3">
                      {uploadProgress > 0 && totalRecords > 0 ? (
                        <div 
                          className="bg-primary h-3 rounded-full transition-all duration-300" 
                          style={{ width: `${Math.min(Math.round((uploadProgress / totalRecords) * 100), 100)}%` }}
                        />
                      ) : (
                        <div className="bg-primary h-3 rounded-full transition-all duration-300 animate-pulse" style={{ width: '5%' }} />
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {(() => {
                        // Display stage-specific messages
                        switch(uploadStage) {
                          case 'parsing':
                            return 'Parsing CSV data...';
                          case 'validating':
                            return `Validating certificate records (${uploadProgress} of ${totalRecords})...`;
                          case 'processing':
                            return `Processing certificate records (${uploadProgress} of ${totalRecords})...`;
                          case 'finishing':
                            return 'Finalizing upload...';
                          default:
                            return 'Preparing upload...';
                        }
                      })()}
                    </div>
                  </>
                )}
              </div>
            )}

            <DialogFooter>
              <div className="w-full flex flex-col sm:flex-row sm:justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadTemplate}
                  className="mb-2 sm:mb-0"
                  disabled={isUploading}
                >
                  Download Template
                </Button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsBulkUploadOpen(false)}
                    disabled={isUploading}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isUploading}>
                    {isUploading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {uploadProgress > 0 && totalRecords > 0 
                          ? `Uploading (${Math.min(Math.round((uploadProgress / totalRecords) * 100), 100)}%)` 
                          : 'Processing...'}
                      </>
                    ) : (
                      'Upload'
                    )}
                  </Button>
                </div>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Validation error dialog */}
      {validationErrors && (
        <BulkUploadErrors
          open={showErrorDetails}
          onOpenChange={setShowErrorDetails}
          validation={validationErrors}
          onDownloadTemplate={handleDownloadTemplate}
        />
      )}
    </div>
  );
}