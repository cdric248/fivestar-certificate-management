import { useUser } from "@/hooks/use-user";
import { useCertificates } from "@/hooks/use-certificates";
import { useVideos } from "@/hooks/use-videos";
import { useCompanyCertStats } from "@/hooks/use-company-cert-stats";
import { useSystemSettings } from "@/hooks/use-system-settings";
import StatCard from "@/components/ui/dashboard/StatCard";
import CompanyCertStats from "@/components/ui/dashboard/CompanyCertStats";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Shield, Video, Users, Award } from "lucide-react";
import VideoCard from "@/components/ui/videos/VideoCard";
import CertificatesTable from "@/components/ui/certificates/CertificatesTable";
import type { Certificate } from "@db/schema";

export default function Dashboard() {
  const { user } = useUser();
  
  // Only load data that's actually needed based on user role
  const shouldLoadVideos = user?.role === "master_admin";
  const shouldLoadCompanyStats = user?.role === "master_admin";
  const shouldLoadSystemSettings = user?.role === "master_admin";
  
  const { certificates, pagination } = useCertificates();
  const { videos } = useVideos({ enabled: shouldLoadVideos });
  const { data: companyStats } = useCompanyCertStats({ enabled: shouldLoadCompanyStats });
  const { settings } = useSystemSettings({ enabled: shouldLoadSystemSettings });
  
  const expiringSoon = certificates?.filter(cert => {
    if (!cert.expiryDate) return false;
    const expiryDate = new Date(cert.expiryDate);
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
    return expiryDate <= thirtyDaysFromNow;
  });

  // Check if videos are hidden in settings
  const videosHidden = settings?.hidden_pages && 
    Array.isArray(settings.hidden_pages) && 
    settings.hidden_pages.includes('videos');

  // Render top stat cards based on user role and whether videos are hidden
  const renderStatCards = () => {
    if (user?.role === "master_admin") {
      if (videosHidden) {
        // Master admin with videos hidden - 3 columns
        return (
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard title="Total Certificates" value={pagination?.totalItems || 0} icon={Award} />
            <StatCard title="Expiring Soon" value={expiringSoon?.length || 0} icon={Shield} variant="warning" />
            <StatCard title="Active Companies" value={companyStats?.length || 0} icon={Users} />
          </div>
        );
      } else {
        // Master admin with videos visible - 4 columns
        return (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Certificates" value={pagination?.totalItems || 0} icon={Award} />
            <StatCard title="Expiring Soon" value={expiringSoon?.length || 0} icon={Shield} variant="warning" />
            <StatCard title="Available Videos" value={videos?.length || 0} icon={Video} />
            <StatCard title="Active Companies" value={companyStats?.length || 0} icon={Users} />
          </div>
        );
      }
    } else {
      // Non-master admin
      return (
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard title="Total Certificates" value={pagination?.totalItems || 0} icon={Award} />
          <StatCard title="Expiring Soon" value={expiringSoon?.length || 0} icon={Shield} variant="warning" />
          {!videosHidden && <StatCard title="Available Videos" value={videos?.length || 0} icon={Video} />}
        </div>
      );
    }
  };

  // Render main content cards based on user role and whether videos are hidden
  const renderMainContent = () => {
    if (user?.role === "master_admin") {
      if (videosHidden) {
        // Master admin with videos hidden - full width company stats
        return (
          <div className="grid gap-6 md:grid-cols-1">
            <CompanyCertStats stats={companyStats || []} />
          </div>
        );
      } else {
        // Master admin with videos visible - 2-column layout
        return (
          <div className="grid gap-6 md:grid-cols-2">
            <CompanyCertStats stats={companyStats || []} />
            <Card>
              <CardHeader>
                <CardTitle>Latest Videos</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px] pr-4">
                  <div className="space-y-4">
                    {videos?.slice(0, 5).map((video) => (
                      <VideoCard key={video.id} video={video} />
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        );
      }
    } else {
      // Non-master admin view - no content to display
      return (
        <div className="grid gap-6 md:grid-cols-1">
          {/* Videos section hidden for non-master admin users */}
        </div>
      );
    }
  };

  return (
    <div className="space-y-6 p-6">
      {renderStatCards()}
      {renderMainContent()}
    </div>
  );
}