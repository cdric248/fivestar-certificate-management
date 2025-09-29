import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { Employee } from "@/hooks/use-employees";
import { Loader2, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { useState, useMemo } from "react";

interface CertificateViewerProps {
  employee: Employee | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SortField = 'certificateType' | 'status' | 'issueDate' | 'expiryDate';
type SortDirection = 'asc' | 'desc';

export function CertificateViewer({ employee, open, onOpenChange }: CertificateViewerProps) {
  const [sortField, setSortField] = useState<SortField>('certificateType');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-4 w-4 ml-1 text-muted-foreground" />;
    }
    return sortDirection === 'asc' 
      ? <ArrowUp className="h-4 w-4 ml-1" />
      : <ArrowDown className="h-4 w-4 ml-1" />;
  };

  const sortedCertificates = useMemo(() => {
    if (!employee?.certificates) return [];
    
    return [...employee.certificates].sort((a, b) => {
      let aValue: string | number | Date;
      let bValue: string | number | Date;
      
      switch (sortField) {
        case 'certificateType':
          // Use the offering name or description as fallback
          aValue = (a.offeringName || a.description || '').toLowerCase();
          bValue = (b.offeringName || b.description || '').toLowerCase();
          break;
        case 'status':
          aValue = (a.status || '').toLowerCase();
          bValue = (b.status || '').toLowerCase();
          break;
        case 'issueDate':
          aValue = a.issuedDate ? new Date(a.issuedDate) : new Date(0);
          bValue = b.issuedDate ? new Date(b.issuedDate) : new Date(0);
          break;
        case 'expiryDate':
          aValue = a.expiryDate ? new Date(a.expiryDate) : new Date(0);
          bValue = b.expiryDate ? new Date(b.expiryDate) : new Date(0);
          break;
        default:
          return 0;
      }
      
      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [employee?.certificates, sortField, sortDirection]);

  if (!employee) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader className="pt-4">
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <DialogTitle>
                Certificates for {employee.firstName} {employee.lastName}
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  ({employee.employeeNumber})
                </span>
              </DialogTitle>
              <DialogDescription>
                View and manage certificates for this employee
              </DialogDescription>
            </div>
            <Button
              variant="outline"
              style={{paddingRight: '8px'}} // Added padding-right style
              onClick={() => {
                window.open(`/api/reports/employee/${employee.id}`, '_blank');
              }}
            >
              Download Report
            </Button>
          </div>
        </DialogHeader>
        <ScrollArea className="h-[60vh] w-full rounded-md border">
          {employee.certificates ? (
            employee.certificates.length > 0 && employee.certificates[0].id ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead 
                      className="cursor-pointer hover:bg-muted/50 select-none"
                      onClick={() => handleSort('certificateType')}
                    >
                      <div className="flex items-center">
                        Certificate Type
                        {getSortIcon('certificateType')}
                      </div>
                    </TableHead>
                    <TableHead 
                      className="cursor-pointer hover:bg-muted/50 select-none"
                      onClick={() => handleSort('status')}
                    >
                      <div className="flex items-center">
                        Status
                        {getSortIcon('status')}
                      </div>
                    </TableHead>
                    <TableHead 
                      className="cursor-pointer hover:bg-muted/50 select-none"
                      onClick={() => handleSort('issueDate')}
                    >
                      <div className="flex items-center">
                        Issue Date
                        {getSortIcon('issueDate')}
                      </div>
                    </TableHead>
                    <TableHead 
                      className="cursor-pointer hover:bg-muted/50 select-none"
                      onClick={() => handleSort('expiryDate')}
                    >
                      <div className="flex items-center">
                        Expiry Date
                        {getSortIcon('expiryDate')}
                      </div>
                    </TableHead>
                    <TableHead>Issuing Organization</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedCertificates.map((certificate) => (
                    <TableRow key={certificate.id}>
                      <TableCell>{certificate.offeringName || certificate.description || "-"}</TableCell>
                      <TableCell>
                        <Badge variant={certificate.status === "active" ? "success" : "secondary"}>
                          {certificate.status || "Unknown"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {certificate.issuedDate ? format(new Date(certificate.issuedDate), 'MMM dd, yyyy') : "-"}
                      </TableCell>
                      <TableCell>
                        {certificate.expiryDate ? format(new Date(certificate.expiryDate), 'MMM dd, yyyy') : "-"}
                      </TableCell>
                      <TableCell>{certificate.issuingOrganization || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center text-muted-foreground py-8">
                No certificates found
              </div>
            )
          ) : (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}