import { useNotificationSettings } from "@/hooks/use-notification-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bell, Loader2, Mail, AlertTriangle } from "lucide-react";
import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

const DEFAULT_REMINDER_DAYS = [30, 60, 90];

export function NotificationSettings() {
  const { settings, isLoading, updateSettings } = useNotificationSettings();
  const [customDays, setCustomDays] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);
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
      const response = await fetch('/api/notification-settings/test', {
        method: 'POST',
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        let errorDescription: string | JSX.Element = "An unexpected error occurred while sending the test email.";
        let duration = 5000;

        if (errorData.details?.type === "SENDER_VERIFICATION") {
          errorDescription = (
            <div className="space-y-2">
              <p>The email service needs additional setup before sending emails.</p>
              <p className="text-sm font-medium">Required steps:</p>
              <ul className="text-sm list-disc pl-4 space-y-1">
                {errorData.details.steps.map((step: string, index: number) => (
                  <li key={index}>{step}</li>
                ))}
              </ul>
            </div>
          );
          duration = 15000; // Show longer for detailed steps
        } else if (errorData.details?.type === "API_KEY") {
          errorDescription = (
            <div className="space-y-2">
              <p>There's an issue with the email service configuration.</p>
              <p className="text-sm font-medium">To resolve this:</p>
              <ul className="text-sm list-disc pl-4 space-y-1">
                {errorData.details.steps.map((step: string, index: number) => (
                  <li key={index}>{step}</li>
                ))}
              </ul>
            </div>
          );
          duration = 10000;
        } else {
          // If we have a message but no specific details, show the message
          errorDescription = errorData.message || "An unexpected error occurred while sending the test email.";
        }

        toast({
          title: (
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              <span>Email Setup Required</span>
            </div>
          ),
          description: errorDescription,
          variant: "destructive",
          duration,
        });
        return;
      }

      toast({
        title: "Test email sent",
        description: "Please check your email inbox for the test notification.",
      });
    } catch (error) {
      console.error('Failed to send test email:', error);
      toast({
        title: "Email Test Failed",
        description: "Failed to send test email. Please try again later.",
        variant: "destructive"
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notification Settings
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between">
          <Label htmlFor="notifications" className="flex items-center space-x-2">
            <span>Enable Notifications</span>
          </Label>
          <Switch
            id="notifications"
            checked={settings.enabled}
            onCheckedChange={handleToggleNotifications}
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="email" className="flex items-center space-x-2">
            <span>Email Notifications</span>
          </Label>
          <Switch
            id="email"
            checked={settings.emailNotifications}
            onCheckedChange={handleToggleEmail}
          />
        </div>

        {settings.emailNotifications && (
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Send a test email to verify your notification settings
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

        <div className="space-y-4">
          <Label>Reminder Days</Label>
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
        </div>
      </CardContent>
    </Card>
  );
}