import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCompanyNotificationSettings } from "@/hooks/use-company-notification-settings";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bell, Building2, Loader2, Settings } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const AVAILABLE_PAGES = [
  { id: "videos", label: "Training Videos" },
  { id: "certificates", label: "Certificates" },
  { id: "certification-offerings", label: "Certification Offerings" },
  { id: "training-sessions", label: "Training Sessions" },
  { id: "employees", label: "Employees" },
];

type CompanySettingsProps = {
  companyId: number;
  initialSettings?: {
    hiddenPages?: string[];
    notificationSettings?: {
      enabled: boolean;
      reminderDays: number[];
      emailNotifications: boolean;
      adminNotifications: boolean;
      employeeNotifications: boolean;
    };
  };
  onSettingsChange?: (settings: any) => void;
};

export function CompanySettings({ 
  companyId, 
  initialSettings,
  onSettingsChange 
}: CompanySettingsProps) {
  const [hiddenPages, setHiddenPages] = useState<string[]>(
    initialSettings?.hiddenPages || []
  );
  const { settings: notificationSettings, updateSettings, isLoading } = useCompanyNotificationSettings({ companyId });
  const [customDays, setCustomDays] = useState("");
  const { toast } = useToast();

  const handleTogglePage = async (pageId: string) => {
    const newHiddenPages = hiddenPages.includes(pageId)
      ? hiddenPages.filter(id => id !== pageId)
      : [...hiddenPages, pageId];

    setHiddenPages(newHiddenPages);
    onSettingsChange?.({ hiddenPages: newHiddenPages });
  };

  const handleUpdateNotificationSetting = async (setting: string, value: boolean) => {
    try {
      const updatedSettings = {
        ...notificationSettings,
        [setting]: value
      };
      console.log(`Updating ${setting} to:`, value, 'Full settings:', updatedSettings);
      await updateSettings(updatedSettings);
    } catch (error) {
      console.error(`Error updating ${setting}:`, error);
      toast({
        title: "Error",
        description: `Failed to update ${setting}. Please try again.`,
        variant: "destructive"
      });
    }
  };

  const handleAddReminderDay = async () => {
    const days = parseInt(customDays);
    if (isNaN(days) || days <= 0) {
      return;
    }

    const currentDays = notificationSettings?.reminderDays || [];
    const newDays = [...currentDays, days]
      .sort((a, b) => b - a)
      .filter((day, index, array) => array.indexOf(day) === index);

    try {
      await updateSettings({ 
        ...notificationSettings,
        reminderDays: newDays 
      });
      setCustomDays("");
    } catch (error) {
      console.error('Error adding reminder day:', error);
      toast({
        title: "Error",
        description: "Failed to add reminder day. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleRemoveDay = async (dayToRemove: number) => {
    const currentDays = notificationSettings?.reminderDays || [];
    const newDays = currentDays
      .filter(day => day !== dayToRemove)
      .sort((a, b) => b - a);

    try {
      await updateSettings({ 
        ...notificationSettings,
        reminderDays: newDays 
      });
    } catch (error) {
      console.error('Error removing reminder day:', error);
      toast({
        title: "Error",
        description: "Failed to remove reminder day. Please try again.",
        variant: "destructive"
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-6">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <Tabs defaultValue="pages" className="w-full">
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="pages">
          <Settings className="h-4 w-4 mr-2" />
          Page Visibility
        </TabsTrigger>
        <TabsTrigger value="notifications">
          <Bell className="h-4 w-4 mr-2" />
          Notifications
        </TabsTrigger>
      </TabsList>

      <TabsContent value="pages" className="space-y-4">
        <Card>
          <CardContent className="pt-6 space-y-4">
            {AVAILABLE_PAGES.map((page) => (
              <div key={page.id} className="flex items-center justify-between">
                <Label htmlFor={`page-${page.id}`} className="flex items-center space-x-2">
                  <span>{page.label}</span>
                </Label>
                <Switch
                  id={`page-${page.id}`}
                  checked={!hiddenPages.includes(page.id)}
                  onCheckedChange={() => handleTogglePage(page.id)}
                  aria-label={`Toggle ${page.label} visibility`}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent 
        value="notifications" 
        className="space-y-4"
        role="tabpanel"
        aria-labelledby="notifications-tab"
      >
        <Card>
          <CardContent className="pt-6 space-y-6">
            <div className="flex items-center justify-between">
              <Label htmlFor="company-notifications" className="flex items-center space-x-2">
                <span>Enable Company Notifications</span>
              </Label>
              <Switch
                id="company-notifications"
                checked={notificationSettings?.enabled ?? false}
                onCheckedChange={(checked) => handleUpdateNotificationSetting('enabled', checked)}
                aria-label="Toggle company notifications"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="company-email" className="flex items-center space-x-2">
                <span>Email Notifications</span>
              </Label>
              <Switch
                id="company-email"
                checked={notificationSettings?.emailNotifications ?? false}
                onCheckedChange={(checked) => handleUpdateNotificationSetting('emailNotifications', checked)}
                aria-label="Toggle email notifications"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="admin-notifications" className="flex items-center space-x-2">
                <span>Notify Admin of Expiring Certifications</span>
              </Label>
              <Switch
                id="admin-notifications"
                checked={notificationSettings?.adminNotifications ?? false}
                onCheckedChange={(checked) => handleUpdateNotificationSetting('adminNotifications', checked)}
                aria-label="Toggle admin notifications for expiring certifications"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="employee-notifications" className="flex items-center space-x-2">
                <span>Send Notifications to Employees</span>
              </Label>
              <Switch
                id="employee-notifications"
                checked={notificationSettings?.employeeNotifications ?? false}
                onCheckedChange={(checked) => handleUpdateNotificationSetting('employeeNotifications', checked)}
                aria-label="Toggle employee notifications"
              />
            </div>

            <div className="space-y-4">
              <Label>Reminder Days Before Expiration</Label>
              <div className="flex flex-wrap gap-2">
                {(notificationSettings?.reminderDays || []).map((day) => (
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
                      aria-label={`Remove ${day} days reminder`}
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
                  aria-label="Enter custom reminder days"
                />
                <Button 
                  onClick={handleAddReminderDay}
                  aria-label="Add reminder days"
                >
                  Add
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}