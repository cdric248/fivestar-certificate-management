import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Trash2, Mail, Edit2, Save, X, Send } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface NotificationRecipient {
  id: number;
  companyId: number;
  name: string;
  email: string;
  enabled: boolean;
  notificationType: "expiring_certifications" | "all";
  createdAt: Date;
  updatedAt: Date;
}

export function NotificationRecipients() {
  const [isAddingRecipient, setIsAddingRecipient] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState<number | null>(null);
  const [newRecipient, setNewRecipient] = useState({ name: "", email: "", enabled: true });
  const [editData, setEditData] = useState<{ name: string; email: string; enabled: boolean }>({ name: "", email: "", enabled: true });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: recipients, isLoading } = useQuery<NotificationRecipient[]>({
    queryKey: ["notification-recipients"],
    queryFn: async () => {
      const response = await fetch("/api/notification-recipients", {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch notification recipients");
      }
      return response.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: { name: string; email: string; enabled: boolean }) => {
      const response = await fetch("/api/notification-recipients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...data,
          notificationType: "expiring_certifications",
        }),
      });
      if (!response.ok) {
        throw new Error("Failed to create notification recipient");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notification-recipients"] });
      setIsAddingRecipient(false);
      setNewRecipient({ name: "", email: "", enabled: true });
      toast({
        title: "Success",
        description: "Notification recipient added successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: { name: string; email: string; enabled: boolean } }) => {
      const response = await fetch(`/api/notification-recipients/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...data,
          notificationType: "expiring_certifications",
        }),
      });
      if (!response.ok) {
        throw new Error("Failed to update notification recipient");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notification-recipients"] });
      setEditingRecipient(null);
      toast({
        title: "Success",
        description: "Notification recipient updated successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/notification-recipients/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to delete notification recipient");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notification-recipients"] });
      toast({
        title: "Success",
        description: "Notification recipient deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/notification-recipients/${id}/test`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to send test email");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Test email sent",
        description: "Please check the recipient's email inbox for the test notification.",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleAddRecipient = () => {
    if (!newRecipient.name.trim() || !newRecipient.email.trim()) {
      toast({
        title: "Error",
        description: "Please provide both name and email",
        variant: "destructive",
      });
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newRecipient.email)) {
      toast({
        title: "Error",
        description: "Please provide a valid email address",
        variant: "destructive",
      });
      return;
    }

    createMutation.mutate(newRecipient);
  };

  const handleEditRecipient = (recipient: NotificationRecipient) => {
    setEditingRecipient(recipient.id);
    setEditData({
      name: recipient.name,
      email: recipient.email,
      enabled: recipient.enabled,
    });
  };

  const handleSaveEdit = () => {
    if (!editData.name.trim() || !editData.email.trim()) {
      toast({
        title: "Error",
        description: "Please provide both name and email",
        variant: "destructive",
      });
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(editData.email)) {
      toast({
        title: "Error",
        description: "Please provide a valid email address",
        variant: "destructive",
      });
      return;
    }

    updateMutation.mutate({
      id: editingRecipient!,
      data: editData,
    });
  };

  const handleCancelEdit = () => {
    setEditingRecipient(null);
    setEditData({ name: "", email: "", enabled: true });
  };

  const handleDeleteRecipient = (id: number) => {
    if (window.confirm("Are you sure you want to delete this notification recipient?")) {
      deleteMutation.mutate(id);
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          Notification Recipients
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Manage who receives expiring certification notifications. Add specific people like "John Doe" to receive emails instead of all admins.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Add recipient form */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsAddingRecipient(!isAddingRecipient)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Recipient
          </Button>
        </div>

        {isAddingRecipient && (
          <div className="border rounded-lg p-4 space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., John Doe"
                  value={newRecipient.name}
                  onChange={(e) => setNewRecipient({ ...newRecipient, name: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="e.g., john.doe@company.com"
                  value={newRecipient.email}
                  onChange={(e) => setNewRecipient({ ...newRecipient, email: e.target.value })}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={newRecipient.enabled}
                onCheckedChange={(checked) => setNewRecipient({ ...newRecipient, enabled: checked })}
              />
              <Label>Enabled</Label>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={handleAddRecipient}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Add
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsAddingRecipient(false);
                  setNewRecipient({ name: "", email: "", enabled: true });
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Recipients table */}
        {recipients && recipients.length > 0 ? (
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recipients.map((recipient) => (
                  <TableRow key={recipient.id}>
                    <TableCell>
                      {editingRecipient === recipient.id ? (
                        <Input
                          value={editData.name}
                          onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                          className="h-8"
                        />
                      ) : (
                        <span className="font-medium">{recipient.name}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {editingRecipient === recipient.id ? (
                        <Input
                          type="email"
                          value={editData.email}
                          onChange={(e) => setEditData({ ...editData, email: e.target.value })}
                          className="h-8"
                        />
                      ) : (
                        <span className="text-muted-foreground">{recipient.email}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {editingRecipient === recipient.id ? (
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={editData.enabled}
                            onCheckedChange={(checked) => setEditData({ ...editData, enabled: checked })}
                          />
                          <span className="text-sm">Enabled</span>
                        </div>
                      ) : (
                        <Badge variant={recipient.enabled ? "default" : "secondary"}>
                          {recipient.enabled ? "Enabled" : "Disabled"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {editingRecipient === recipient.id ? (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={handleSaveEdit}
                              disabled={updateMutation.isPending}
                            >
                              {updateMutation.isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Save className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={handleCancelEdit}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => testMutation.mutate(recipient.id)}
                              disabled={testMutation.isPending}
                              title="Send test email"
                            >
                              {testMutation.isPending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Send className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEditRecipient(recipient)}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteRecipient(recipient.id)}
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <Mail className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No notification recipients configured</p>
            <p className="text-sm">Add recipients to send expiring certification notifications to specific people.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}