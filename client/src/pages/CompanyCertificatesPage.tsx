import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useUser } from "@/hooks/use-user";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { ChevronLeft, Loader2, Users } from "lucide-react";
import { useCertificates } from "@/hooks/use-certificates";
import { useCertificationOfferings } from "@/hooks/use-certification-offerings";

export default function CompanyCertificatesPage({ params }: { params: { companyId: string } }) {
  const [, setLocation] = useLocation();
  const { user } = useUser();
  const { certificates, isLoading: certsLoading } = useCertificates();
  const { offerings, isLoading: offeringsLoading } = useCertificationOfferings();
  const [selectedCertType, setSelectedCertType] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== "master_admin") {
      setLocation("/");
    }
  }, [user, setLocation]);

  if (certsLoading || offeringsLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const companyCertificates = certificates?.filter(cert => 
    cert.companyId === parseInt(params.companyId)
  );

  // Create a mapping of offering IDs to names
  const offeringMap = new Map(
    offerings?.map(offering => [offering.id, offering.name]) || []
  );

  // Group certificates by offering ID and count statuses
  const certificateSummary = companyCertificates?.reduce((acc, cert) => {
    const offeringId = cert.offeringId;
    const offeringName = offeringMap.get(offeringId) || "Unknown Certification";

    if (!acc[offeringId]) {
      acc[offeringId] = {
        name: offeringName,
        total: 0,
        active: 0,
        expired: 0,
        expiringSoon: 0,
        certificates: []
      };
    }

    acc[offeringId].total++;
    acc[offeringId].certificates.push(cert);

    if (cert.status === "active") {
      acc[offeringId].active++;
      // Check if certificate is expiring soon (within 30 days)
      if (cert.expiryDate) {
        const expiryDate = new Date(cert.expiryDate);
        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
        if (expiryDate <= thirtyDaysFromNow) {
          acc[offeringId].expiringSoon++;
        }
      }
    } else if (cert.status === "expired") {
      acc[offeringId].expired++;
    }

    return acc;
  }, {} as Record<number, { 
    name: string;
    total: number;
    active: number;
    expired: number;
    expiringSoon: number;
    certificates: typeof companyCertificates;
  }>) || {};

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          onClick={() => {
            if (selectedCertType) {
              setSelectedCertType(null);
            } else {
              setLocation("/");
            }
          }}
          className="mb-6"
        >
          <ChevronLeft className="h-4 w-4 mr-2" />
          {selectedCertType ? 'Back to Summary' : 'Back to Dashboard'}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {companyCertificates?.[0]?.companyName || "Company"} - {
              selectedCertType 
                ? `${selectedCertType} Holders`
                : "Certification Summary"
            }
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!companyCertificates?.length ? (
            <p className="text-center text-muted-foreground py-8">
              No certificates found for this company
            </p>
          ) : selectedCertType ? (
            // Detailed view of certificate holders
            <ScrollArea className="h-[600px] pr-4">
              <div className="space-y-4">
                {Object.entries(certificateSummary).map(([id, data]) => {
                  if (data.name !== selectedCertType) return null;
                  return data.certificates.map((cert) => (
                    <div key={cert.id} className="border rounded-lg p-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-medium">{cert.employeeNumber}</h3>
                          <p className="text-sm text-muted-foreground">
                            Issue Date: {new Date(cert.issuedDate).toLocaleDateString()}
                          </p>
                          {cert.expiryDate && (
                            <p className="text-sm text-muted-foreground">
                              Expiry Date: {new Date(cert.expiryDate).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <span className={`inline-block px-2 py-1 rounded text-xs ${
                            cert.status === "active" 
                              ? "bg-green-100 text-green-800"
                              : cert.status === "expired"
                              ? "bg-red-100 text-red-800"
                              : "bg-yellow-100 text-yellow-800"
                          }`}>
                            {cert.status.charAt(0).toUpperCase() + cert.status.slice(1)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ));
                })}
              </div>
            </ScrollArea>
          ) : (
            // Summary view grouped by certification type
            <ScrollArea className="h-[600px] pr-4">
              <div className="space-y-4">
                {Object.entries(certificateSummary).map(([id, data]) => (
                  <div 
                    key={id}
                    className="border rounded-lg p-4 cursor-pointer hover:bg-accent transition-colors"
                    onClick={() => setSelectedCertType(data.name)}
                  >
                    <div className="flex justify-between items-center">
                      <div className="space-y-1">
                        <h3 className="font-medium">{data.name}</h3>
                        <div className="text-sm text-muted-foreground">
                          <Users className="h-4 w-4 inline-block mr-2" />
                          <span>{data.total} total holders</span>
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <p className="text-sm text-green-600">{data.active} Active</p>
                        {data.expiringSoon > 0 && (
                          <p className="text-sm text-yellow-600">
                            {data.expiringSoon} Expiring Soon
                          </p>
                        )}
                        {data.expired > 0 && (
                          <p className="text-sm text-red-600">
                            {data.expired} Expired
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {Object.keys(certificateSummary).length === 0 && (
                  <p className="text-center text-muted-foreground py-8">
                    No certifications found
                  </p>
                )}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}