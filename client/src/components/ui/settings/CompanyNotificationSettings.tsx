import { useCompanyNotificationSettings } from "@/hooks/use-company-notification-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bell, Building2, Loader2, Mail, UserCog, Users, AlertTriangle, RefreshCcw } from "lucide-react";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

const DEFAULT_REMINDER_DAYS = [90, 60, 30];

export function CompanyNotificationSettings() {
  const { settings, isLoading, updateSettings } = useCompanyNotificationSettings();
  const [customDays, setCustomDays] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isRunningCheck, setIsRunningCheck] = useState(false);
  const { toast } = useToast();

  // Initialize with default reminder days if none exist
  useEffect(() => {
    if (settings && (!settings.reminderDays || settings.reminderDays.length === 0)) {
      updateSettings({ reminderDays: DEFAULT_REMINDER_DAYS });
    }
  }, [settings]);

  if (isLoading || !settings) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const handleToggleNotifications = async (enabled: boolean) => {
    await updateSettings({ enabled });
  };

  const handleToggleEmail = async (emailNotifications: boolean) => {
    await updateSettings({ emailNotifications });
  };

  const handleToggleAdminNotifications = async (adminNotifications: boolean) => {
    await updateSettings({ adminNotifications });
  };

  const handleToggleEmployeeNotifications = async (employeeNotifications: boolean) => {
    await updateSettings({ employeeNotifications });
  };

  const handleAddReminderDay = async () => {
    const days = parseInt(customDays);
    if (isNaN(days) || days <= 0) {
      return;
    }

    const newDays = [...(settings.reminderDays || []), days]
      .sort((a, b) => b - a)
      .filter((day, index, array) => array.indexOf(day) === index); // Remove duplicates
    await updateSettings({ reminderDays: newDays });
    setCustomDays("");
  };

  const handleRemoveDay = async (dayToRemove: number) => {
    const currentDays = settings.reminderDays || [];
    const newDays = currentDays
      .filter(day => day !== dayToRemove)
      .sort((a, b) => b - a);
    await updateSettings({ reminderDays: newDays });
  };

  const handleSendTestEmail = async () => {
    if (!settings.emailNotifications) {
      toast({
        title: "Email notifications are disabled",
        description: "Please enable email notifications first to send a test email.",
        variant: "destructive"
      });
      return;
    }

    try {
      setIsSendingTest(true);
      const response = await fetch('/api/notifications/company/test', {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        let errorDescription: React.ReactNode = "An unexpected error occurred while sending the test email.";
        let duration = 5000;

        // Handle common email errors with user-friendly messages
        if (errorData.message?.includes('sender identity')) {
          errorDescription = (
            <div className="space-y-2">
              <p>Company email notifications are not working due to email service configuration issues.</p>
              <p className="text-sm">To resolve this:</p>
              <ul className="text-sm list-disc pl-4 space-y-1">
                <li>Contact your system administrator to verify the email service setup</li>
                <li>Ensure your company domain is properly verified in the email service</li>
                <li>Check if DNS records are correctly configured</li>
              </ul>
              <p className="text-sm text-muted-foreground mt-2">
                Note: DNS changes can take up to 48 hours to fully propagate
              </p>
            </div>
          );
          duration = 10000; // Show longer for detailed error messages
        } else if (errorData.message?.includes('API key')) {
          errorDescription = "The email service configuration appears to be invalid. Please contact your system administrator.";
        } else if (errorData.message?.includes('Company not found')) {
          errorDescription = "Unable to send test email: Your company information is not properly configured.";
        }

        toast({
          title: (
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              <span>Company Email Test Failed</span>
            </div>
          ) as React.ReactNode,
          description: errorDescription,
          variant: "destructive",
          duration,
        });
        throw new Error(errorData.message);
      }

      toast({
        title: "Test email sent",
        description: "Please check your email inbox for the test company notification.",
      });
    } catch (error) {
      console.error('Failed to send test company email:', error);
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleRunCertificateCheck = async () => {
    if (!settings.enabled) {
      toast({
        title: "Notifications are disabled",
        description: "Please enable company notifications first to run certificate checks.",
        variant: "destructive"
      });
      return;
    }

    try {
      setIsRunningCheck(true);
      const response = await fetch('/api/notifications/check-certificates', {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        let errorMessage = "An unexpected error occurred while checking certificates.";
        
        if (errorData.message) {
          errorMessage = errorData.message;
        }

        toast({
          title: "Certificate Check Failed",
          description: errorMessage,
          variant: "destructive"
        });
        throw new Error(errorData.message);
      }

      const data = await response.json();
      
      toast({
        title: "Certificate Check Complete",
        description: `Check completed successfully. ${data.notificationsCount || 0} notifications sent.`,
      });
    } catch (error) {
      console.error('Failed to run certificate expiration check:', error);
    } finally {
      setIsRunningCheck(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-5 w-5" />
          <Bell className="h-5 w-5" />
          Company Notification Settings
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between">
          <Label htmlFor="company-notifications" className="flex items-center space-x-2">
            <span>Enable Company Notifications</span>
          </Label>
          <Switch
            id="company-notifications"
            checked={settings.enabled}
            onCheckedChange={handleToggleNotifications}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="company-email" className="flex items-center space-x-2">
            <span>Email Notifications</span>
          </Label>
          <Switch
            id="company-email"
            checked={settings.emailNotifications}
            onCheckedChange={handleToggleEmail}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="admin-notifications" className="flex items-center space-x-2">
            <UserCog className="h-4 w-4 mr-2" />
            <span>Notify Admin of Expiring Employee Certifications</span>
          </Label>
          <Switch
            id="admin-notifications"
            checked={settings.adminNotifications}
            onCheckedChange={handleToggleAdminNotifications}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="employee-notifications" className="flex items-center space-x-2">
            <Users className="h-4 w-4 mr-2" />
            <span>Send Notifications to Employees</span>
          </Label>
          <Switch
            id="employee-notifications"
            checked={settings.employeeNotifications}
            onCheckedChange={handleToggleEmployeeNotifications}
          />
        </div>

        {settings.emailNotifications && (
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Send a test email to verify your company notification settings
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSendTestEmail}
              disabled={isSendingTest}
            >
              {isSendingTest && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Mail className="mr-2 h-4 w-4" />
              Send Test Email
            </Button>
          </div>
        )}
        
        {settings.enabled && (
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Manually check for expiring certificates and send notifications
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRunCertificateCheck}
              disabled={isRunningCheck}
            >
              {isRunningCheck && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <RefreshCcw className="mr-2 h-4 w-4" />
              Run Certificate Check
            </Button>
          </div>
        )}

        <div className="space-y-4">
          <Label>Reminder Days Before Expiration</Label>
          <div className="flex flex-wrap gap-2">
            {(settings.reminderDays || DEFAULT_REMINDER_DAYS).map((day) => (
              <div
                key={day}
                className="bg-secondary text-secondary-foreground px-3 py-1 rounded-full flex items-center gap-2"
              >
                {day} days
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-5 w-5 p-0 hover:bg-destructive hover:text-destructive-foreground"
                  onClick={() => handleRemoveDay(day)}
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              type="number"
              min="1"
              placeholder="Add custom days"
              value={customDays}
              onChange={(e) => setCustomDays(e.target.value)}
              className="w-32"
            />
            <Button onClick={handleAddReminderDay}>Add</Button>
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            Notifications will be sent on these days before certification expiry.
            {settings.adminNotifications && settings.employeeNotifications 
              ? ' Both administrators and employees will receive notifications.'
              : settings.adminNotifications 
                ? ' Only administrators will receive notifications.'
                : settings.employeeNotifications 
                  ? ' Only employees will receive notifications.'
                  : ''
            }
          </p>
        </div>
      </CardContent>
    </Card>
  );
}