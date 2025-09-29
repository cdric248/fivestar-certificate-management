import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileDown } from "lucide-react";
import { format } from "date-fns";
import type { Certificate } from "@db/schema";

interface CertificatesTableProps {
  certificates: Array<Certificate & {
    firstName?: string | null;
    lastName?: string | null;
    username: string;
    employeeNumber?: string | null;
    offeringName?: string | null;
    offeringCategory?: string | null;
    trainingSessionId?: number | null;
    trainingSessionName?: string | null;
  }>;
  limit?: number;
}

export default function CertificatesTable({ certificates, limit }: CertificatesTableProps) {
  // Sort certificates by issued date (newest first)
  const sortedCertificates = [...certificates].sort((a, b) => {
    return new Date(b.issuedDate).getTime() - new Date(a.issuedDate).getTime();
  });
  
  // Apply limit if specified
  const displayCertificates = limit ? sortedCertificates.slice(0, limit) : sortedCertificates;

  const handleDownload = (certificateFile: string) => {
    window.open(certificateFile, '_blank');
  };

  const getStatusBadgeVariant = (certificate: Certificate) => {
    const isExpired = certificate.expiryDate && new Date(certificate.expiryDate) <= new Date();
    const isExpiringSoon = certificate.expiryDate && 
      new Date(certificate.expiryDate) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    
    if (isExpired) return "destructive";
    if (isExpiringSoon) return "default"; // Using default instead of warning as it's not in the allowed variants
    return "success";
  };

  const getStatusText = (certificate: Certificate) => {
    const isExpired = certificate.expiryDate && new Date(certificate.expiryDate) <= new Date();
    const isExpiringSoon = certificate.expiryDate && 
      new Date(certificate.expiryDate) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    
    if (isExpired) return "Expired";
    if (isExpiringSoon) return "Expiring Soon";
    return "Active";
  };

  // Generate display name from available fields
  const getDisplayName = (certificate: Certificate & { 
    firstName?: string | null; 
    lastName?: string | null;
    username: string;
  }) => {
    return certificate.firstName && certificate.lastName 
      ? `${certificate.firstName} ${certificate.lastName}`
      : certificate.firstName || certificate.lastName || certificate.username;
  };

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Certificate</TableHead>
            <TableHead>Issued Date</TableHead>
            <TableHead>Expiry Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {displayCertificates.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                No certificates found
              </TableCell>
            </TableRow>
          ) : (
            displayCertificates.map((certificate) => (
              <TableRow key={certificate.id}>
                <TableCell className="font-medium">
                  {getDisplayName(certificate)}
                  {certificate.employeeNumber && (
                    <div className="text-xs text-muted-foreground mt-1">
                      ID: {certificate.employeeNumber}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {certificate.offeringName || "Unknown"}
                  {certificate.offeringCategory && (
                    <div className="text-xs text-muted-foreground mt-1">
                      Category: {certificate.offeringCategory}
                    </div>
                  )}
                  {certificate.issuingOrganization && (
                    <div className="text-xs text-muted-foreground mt-1">
                      Issuer: {certificate.issuingOrganization}
                    </div>
                  )}
                  {certificate.trainingSessionName && (
                    <div className="text-xs text-muted-foreground mt-1">
                      Training: {certificate.trainingSessionName}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {certificate.issuedDate}
                </TableCell>
                <TableCell>
                  {certificate.expiryDate || "N/A"}
                </TableCell>
                <TableCell>
                  <Badge variant={getStatusBadgeVariant(certificate)}>
                    {getStatusText(certificate)}
                  </Badge>
                </TableCell>
                <TableCell>
                  {certificate.certificateFile && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownload(certificate.certificateFile as string)}
                    >
                      <FileDown className="h-4 w-4 mr-2" />
                      View
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}