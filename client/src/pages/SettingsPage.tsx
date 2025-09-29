import { useSystemSettings } from "@/hooks/use-system-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { 
  Loader2, 
  Settings, 
  FileSignature, 
  ExternalLink, 
  Database, 
  User, 
  Building2, 
  Bell, 
  Shield, 
  Eye,
  Mail,
  Key,
  Users,
  BookOpen,
  BarChart3
} from "lucide-react";
import { NotificationSettings } from "@/components/ui/settings/NotificationSettings";
import { CompanyNotificationSettings } from "@/components/ui/settings/CompanyNotificationSettings";
import { NotificationRecipients } from "@/components/ui/settings/NotificationRecipients";
import { SignatureUpload } from "@/components/ui/settings/SignatureUpload";
import { PasswordChange } from "@/components/ui/settings/PasswordChange";
import { useUser } from "@/hooks/use-user";

const AVAILABLE_PAGES = [
  { id: "videos", label: "Training Videos" },
  { id: "certificates", label: "Certificates" },
  { id: "certification-offerings", label: "Certification Offerings" },
  { id: "companies", label: "Companies" },
];

export default function SettingsPage() {
  const { settings, isLoading, updateSetting } = useSystemSettings();
  const { user } = useUser();

  const hiddenPages = settings['hidden_pages'] || [];

  const handleTogglePage = async (pageId: string) => {
    const newHiddenPages = hiddenPages.includes(pageId)
      ? hiddenPages.filter((id: string) => id !== pageId)
      : [...hiddenPages, pageId];

    await updateSetting({
      key: 'hidden_pages',
      value: newHiddenPages,
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Section */}
      <div className="border-b pb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Settings className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
            <p className="text-muted-foreground mt-1">
              {user.role === "master_admin" 
                ? "Configure system-wide settings and manage platform features"
                : "Manage your personal preferences and company-wide settings"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-4">
          <Badge variant="outline" className="flex items-center gap-1">
            <User className="h-3 w-3" />
            {user.role === "master_admin" ? "Master Admin" : 
             user.role === "company_admin" ? "Company Admin" : "Employee"}
          </Badge>
          {user.role !== "employee" && (
            <Badge variant="secondary" className="flex items-center gap-1">
              <Shield className="h-3 w-3" />
              Advanced Access
            </Badge>
          )}
        </div>
      </div>

      {/* Main Content with Tabs */}
      <Tabs defaultValue="personal" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4 lg:w-auto lg:grid-cols-none lg:inline-flex">
          <TabsTrigger value="personal" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            Personal
          </TabsTrigger>
          {user.role === "company_admin" && (
            <TabsTrigger value="company" className="flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              Company
            </TabsTrigger>
          )}
          {user.role === "master_admin" && (
            <TabsTrigger value="system" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              System
            </TabsTrigger>
          )}
          <TabsTrigger value="integrations" className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            Integrations
          </TabsTrigger>
        </TabsList>

        {/* Personal Settings Tab */}
        <TabsContent value="personal" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Notification Preferences
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Configure how you receive notifications and reminders
                </p>
              </CardHeader>
              <CardContent>
                <NotificationSettings />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Key className="h-5 w-5" />
                  Account Security
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Update your password and security settings
                </p>
              </CardHeader>
              <CardContent>
                <PasswordChange />
              </CardContent>
            </Card>
          </div>


        </TabsContent>

        {/* Company Settings Tab */}
        {user.role === "company_admin" && (
          <TabsContent value="company" className="space-y-6">
            <div className="grid gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bell className="h-5 w-5" />
                    Company Notifications
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Configure notification settings for all employees in your company
                  </p>
                </CardHeader>
                <CardContent>
                  <CompanyNotificationSettings />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="h-5 w-5" />
                    Notification Recipients
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Manage who receives company-wide notifications and alerts
                  </p>
                </CardHeader>
                <CardContent>
                  <NotificationRecipients />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileSignature className="h-5 w-5" />
                    Company Logo & Branding
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Upload your company logo to appear on certificates and PDF reports
                  </p>
                </CardHeader>
                <CardContent>
                  <SignatureUpload />
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        {/* System Settings Tab */}
        {user.role === "master_admin" && (
          <TabsContent value="system" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" />
                  Page Visibility
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Control which pages are visible to all users in the system
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  {AVAILABLE_PAGES.map((page) => (
                    <div key={page.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <Label htmlFor={page.id} className="flex items-center space-x-2 cursor-pointer">
                        <span className="font-medium">{page.label}</span>
                      </Label>
                      <Switch
                        id={page.id}
                        checked={!hiddenPages.includes(page.id)}
                        onCheckedChange={() => handleTogglePage(page.id)}
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Integrations Tab */}
        <TabsContent value="integrations" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Power BI Integration
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Access API documentation for creating custom dashboards
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-sm space-y-2">
                  <p><strong>API Endpoints:</strong> Access employee, certificate, and company data</p>
                  <p><strong>Authentication:</strong> Session-based authentication required</p>
                  <p><strong>Data Format:</strong> JSON responses with comprehensive field documentation</p>
                </div>
                <Separator />
                <Button 
                  variant="default" 
                  className="w-full flex items-center gap-2"
                  onClick={() => window.open('/api/powerbi-docs', '_blank')}
                >
                  <ExternalLink className="h-4 w-4" />
                  Open API Documentation
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  User Manual
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Complete guide to using the Certificate Management System
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-sm space-y-2">
                  <p><strong>Features:</strong> Step-by-step instructions for all system features</p>
                  <p><strong>Role-based:</strong> Content tailored to your user role and permissions</p>
                  <p><strong>Searchable:</strong> Find information quickly with built-in search</p>
                </div>
                <Separator />
                <Button 
                  variant="outline" 
                  className="w-full flex items-center gap-2"
                  onClick={() => window.open('/api/user-manual', '_blank')}
                >
                  <BookOpen className="h-4 w-4" />
                  Open User Manual
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}