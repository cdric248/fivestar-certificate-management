import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Award, Calendar, Clock, Building, FileDown, Hash, School } from "lucide-react";
import { format } from "date-fns";
import type { Certificate } from "@db/schema";

interface CertificateCardProps {
  certificate: Certificate & {
    firstName?: string | null;
    lastName?: string | null;
    username: string;
    employeeNumber?: string | null;
    offeringName?: string | null;
    trainingSessionId?: number | null;
    trainingSessionName?: string | null;
  };
}

export default function CertificateCard({ certificate }: CertificateCardProps) {
  // Instead of calculating with JavaScript Date objects, rely on the status field from the database
  const getStatusColor = () => {
    if (certificate.status === "expired") return "destructive";
    if (certificate.status === "revoked") return "destructive";
    return "success";
  };

  const getStatusText = () => {
    if (certificate.status === "expired") return "Expired";
    if (certificate.status === "revoked") return "Revoked";
    return "Active";
  };

  const handleDownload = () => {
    if (certificate.id) {
      window.open(`/api/certificates/${certificate.id}/file`, '_blank');
    }
  };

  // Generate display name from available fields
  const displayName = certificate.firstName && certificate.lastName 
    ? `${certificate.firstName} ${certificate.lastName}`
    : certificate.firstName || certificate.lastName || certificate.username;

  return (
    <Card className="group hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-primary/10 rounded-full">
              <Award className="h-4 w-4 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg line-clamp-1">
                {displayName}
              </CardTitle>
              <div className="flex items-center gap-2 mt-1">
                {certificate.employeeNumber && (
                  <div className="flex items-center text-sm text-muted-foreground">
                    <Hash className="h-3 w-3 mr-1" />
                    {certificate.employeeNumber}
                  </div>
                )}
                {certificate.offeringName && (
                  <p className="text-sm text-muted-foreground">
                    {certificate.offeringName}
                  </p>
                )}
              </div>
              {certificate.description && (
                <p className="text-sm text-muted-foreground mt-1">
                  {certificate.description}
                </p>
              )}
            </div>
          </div>
          <Badge variant={getStatusColor()}>
            {getStatusText()}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Calendar className="h-4 w-4" />
            <span>Issued: {certificate.issuedDate}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>Expires: {certificate.expiryDate || 'N/A'}</span>
          </div>
          {certificate.issuingOrganization && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Building className="h-4 w-4" />
              <span>Issuer: {certificate.issuingOrganization}</span>
            </div>
          )}
          {certificate.trainingSessionName && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <School className="h-4 w-4" />
              <span>Training: {certificate.trainingSessionName}</span>
            </div>
          )}
          {certificate.certificateFile && (
            <Button
              variant="outline"
              size="sm"
              className="w-full mt-2"
              onClick={handleDownload}
            >
              <FileDown className="h-4 w-4 mr-2" />
              View Certificate
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}