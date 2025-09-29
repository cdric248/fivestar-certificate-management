import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/hooks/use-user";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import * as z from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Plus, Search, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { EnrollmentDialog } from "@/components/ui/training/EnrollmentDialog";
import { TrainingActionButtons } from "@/components/ui/training/TrainingActionButtons";

const formSchema = z.object({
  offeringIds: z.array(z.number()).min(1, "Select at least one certification type"),
  name: z.string().min(1, "Session name is required"),
  trainerName: z.string().min(1, "Trainer name is required"),
  sessionDate: z.string().min(1, "Date and time is required"),
  location: z.string().min(1, "Location is required"),
  maxParticipants: z.preprocess(
    (val) => val === "" ? null : val === null ? null : Number(val),
    z.number().nullable().optional()
  ),
  type: z.enum(["in_person", "virtual"]),
  companyId: z.number().nullable(),
});

type FormData = z.infer<typeof formSchema>;

type SortColumn = 'name' | 'trainerName' | 'sessionDate' | 'location' | 'type' | 'status' | 'participants' | 'company';
type SortDirection = 'asc' | 'desc';

export default function TrainingSessionPage() {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEnrollDialogOpen, setIsEnrollDialogOpen] = useState(false);
  const [isCertificationsDialogOpen, setIsCertificationsDialogOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [selectedOfferings, setSelectedOfferings] = useState<number[]>([]);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [trainingTypeSearch, setTrainingTypeSearch] = useState("");
  
  // Calculate default date range (past 30 days to future)
  const getDefaultStartDate = () => {
    const date = new Date();
    date.setDate(date.getDate() - 30); // 30 days ago
    return date.toISOString().split('T')[0]; // Format as YYYY-MM-DD
  };

  // Generate default datetime for new training sessions (tomorrow at 9:00 AM)
  const getDefaultSessionDateTime = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1); // Tomorrow
    date.setHours(9, 0, 0, 0); // 9:00 AM
    return date.toISOString().slice(0, 16); // Format as YYYY-MM-DDTHH:MM
  };
  
  const [startDate, setStartDate] = useState<string>(getDefaultStartDate());
  const [endDate, setEndDate] = useState<string>("");
  const [sortColumn, setSortColumn] = useState<SortColumn>('sessionDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      offeringIds: [],
      name: "",
      trainerName: "",
      sessionDate: getDefaultSessionDateTime(),
      location: "",
      type: "in_person",
      companyId: null,
      maxParticipants: null,
    },
  });

  const { data: offerings, isLoading: isLoadingOfferings } = useQuery({
    queryKey: ["certification-offerings"],
    queryFn: async () => {
      const response = await fetch("/api/certification-offerings", {
        credentials: 'include'
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to fetch offerings");
      }
      return response.json();
    },
  });

  const { data: sessionsResponse, isLoading: isLoadingSessions } = useQuery({
    queryKey: ["training-sessions"],
    queryFn: async () => {
      const response = await fetch("/api/training-sessions", {
        credentials: 'include'
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to fetch sessions");
      }
      return response.json();
    },
  });
  
  // Extract sessions array from the response
  const sessions = sessionsResponse?.sessions || [];

  const { data: companies, isLoading: isLoadingCompanies } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => {
      const response = await fetch("/api/companies", {
        credentials: 'include'
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to fetch companies");
      }
      return response.json();
    },
    enabled: user?.role === "master_admin",
  });

  const handleSubmit = async (formData: FormData) => {
    try {
      const payload = {
        name: formData.name,
        offeringIds: formData.offeringIds,
        certifications: formData.offeringIds?.map((offeringId: number) => ({ offeringId })) || [],
        trainerName: formData.trainerName,
        sessionDate: new Date(formData.sessionDate).toISOString(),
        location: formData.location,
        maxParticipants: formData.maxParticipants === "" ? null : formData.maxParticipants,
        type: formData.type,
        status: selectedSession?.status || "scheduled",
        companyId: user?.role === "company_admin" ? user.companyId : formData.companyId,
      };

      const url = selectedSession ? `/api/training-sessions/${selectedSession.id}` : '/api/training-sessions';
      const method = selectedSession ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || `Failed to ${selectedSession ? 'update' : 'create'} training session`);
      }

      const data = await response.json();

      queryClient.invalidateQueries({ queryKey: ["training-sessions"] });
      setIsDialogOpen(false);
      setSelectedSession(null);
      setSelectedOfferings([]);
      setIsEnrollDialogOpen(false);
      form.reset({
        offeringIds: [],
        name: "",
        trainerName: "",
        sessionDate: "",
        location: "",
        type: "in_person",
        companyId: null,
        maxParticipants: null,
      });

      toast({
        title: "Success",
        description: `Training session ${selectedSession ? 'updated' : 'created'} successfully`,
      });
    } catch (error) {
      console.error('Error saving session:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : `Failed to ${selectedSession ? 'update' : 'create'} training session`,
        variant: "destructive",
      });
    }
  };

  const handleEditSession = (session: any) => {
    console.log('Editing session:', session);
    setSelectedSession(session);

    const offeringIds = (session.certifications || []).map((cert: any) => cert.offeringId);
    setSelectedOfferings(offeringIds);

    console.log('Setting form values:', {
      offeringIds,
      name: session.name,
      trainerName: session.trainerName,
      sessionDate: new Date(session.sessionDate).toISOString().slice(0, 16),
      location: session.location,
      maxParticipants: session.maxParticipants || null,
      type: session.type,
      companyId: session.companyId || null,
    });

    form.reset({
      offeringIds,
      name: session.name,
      trainerName: session.trainerName,
      sessionDate: new Date(session.sessionDate).toISOString().slice(0, 16),
      location: session.location,
      maxParticipants: session.maxParticipants || null,
      type: session.type,
      companyId: session.companyId || null,
    });

    setIsDialogOpen(true);
  };

  const handleOfferingChange = (offeringId: number, checked: boolean) => {
    const currentOfferings = form.getValues("offeringIds") || [];
    const updatedOfferings = checked
      ? [...currentOfferings, offeringId]
      : currentOfferings.filter(id => id !== offeringId);

    form.setValue("offeringIds", updatedOfferings);
    setSelectedOfferings(updatedOfferings);
  };

  const handleEnrollClick = (session: any) => {
    setSelectedSession(session);
    setIsEnrollDialogOpen(true);
  };

  const handleDeleteSession = async (session: any) => {
    try {
      const response = await fetch(`/api/training-sessions/${session.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'Accept': 'application/json',
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete training session");
      }

      queryClient.invalidateQueries({ queryKey: ["training-sessions"] });
      toast({
        title: "Success",
        description: data.message || "Training session deleted successfully",
      });
    } catch (error) {
      console.error('Error deleting session:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete training session",
        variant: "destructive",
      });
    } finally {
      setIsDeleteDialogOpen(false);
      setSessionToDelete(null);
    }
  };

  // Handle column sorting
  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  // Sort icon component
  const SortIcon = ({ column }: { column: SortColumn }) => {
    if (sortColumn !== column) return <ArrowUpDown className="h-4 w-4 ml-2" />;
    if (sortDirection === 'asc') return <ArrowUp className="h-4 w-4 ml-2" />;
    return <ArrowDown className="h-4 w-4 ml-2" />;
  };

  // Filter sessions based on search term
  const filteredSessions = sessions?.filter((session: any) => {
    // Search functionality
    const searchLower = searchTerm.toLowerCase();
    const matchesText = (
      session.name.toLowerCase().includes(searchLower) ||
      session.trainerName.toLowerCase().includes(searchLower) ||
      session.location.toLowerCase().includes(searchLower) ||
      session.type.toLowerCase().includes(searchLower) ||
      session.status.toLowerCase().includes(searchLower) ||
      (session.companyName && session.companyName.toLowerCase().includes(searchLower)) ||
      session.certifications?.some((cert: any) =>
        cert.name.toLowerCase().includes(searchLower)
      )
    );

    // Date range filtering
    const sessionDate = new Date(session.sessionDate);
    const isAfterStart = !startDate || sessionDate >= new Date(startDate);
    const isBeforeEnd = !endDate || sessionDate <= new Date(endDate + 'T23:59:59');

    return matchesText && isAfterStart && isBeforeEnd;
  }).sort((a: any, b: any) => {
    const direction = sortDirection === 'asc' ? 1 : -1;

    switch (sortColumn) {
      case 'name':
        return direction * a.name.localeCompare(b.name);
      case 'trainerName':
        return direction * a.trainerName.localeCompare(b.trainerName);
      case 'sessionDate':
        return direction * (new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime());
      case 'location':
        return direction * a.location.localeCompare(b.location);
      case 'type':
        return direction * a.type.localeCompare(b.type);
      case 'status':
        return direction * a.status.localeCompare(b.status);
      case 'company':
        const aCompany = a.companyName || '';
        const bCompany = b.companyName || '';
        return direction * aCompany.localeCompare(bCompany);
      default:
        return 0;
    }
  });

  if (isLoadingSessions || isLoadingOfferings || (user?.role === "master_admin" && isLoadingCompanies)) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Training Sessions</h1>
        {(user?.role === "master_admin" || user?.role === "company_admin") && (
          <Button onClick={() => {
            setSelectedSession(null);
            setSelectedOfferings([]);
            form.reset({
              offeringIds: [],
              name: "",
              trainerName: "",
              sessionDate: "",
              location: "",
              type: "in_person",
              companyId: null,
              maxParticipants: null,
            });
            setIsDialogOpen(true);
          }}>
            <Plus className="h-4 w-4 mr-2" />
            Create Training Session
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="flex w-full max-w-sm items-center space-x-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search sessions..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2">
            <Label htmlFor="startDate" className="whitespace-nowrap">Date Range:</Label>
            <Input
              id="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-auto"
              title="Default: Shows past 30 days and all future sessions"
            />
            <span>to</span>
            <Input
              id="endDate"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-auto"
              title="Default: No end date (shows all future sessions)"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStartDate(getDefaultStartDate());
                setEndDate("");
              }}
              title="Show past 30 days, current, and future sessions (default view)"
            >
              Default View
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              title="Show all sessions"
            >
              Show All
            </Button>
          </div>
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {user?.role === "master_admin" && <TableHead onClick={() => handleSort('company')} className="cursor-pointer hover:bg-muted/50">
                <div className="flex items-center">
                  Company
                  <SortIcon column="company" />
                </div>
              </TableHead>}
              <TableHead
                onClick={() => handleSort('name')}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Session Name
                  <SortIcon column="name" />
                </div>
              </TableHead>
              <TableHead>Training Types</TableHead>
              <TableHead
                onClick={() => handleSort('trainerName')}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Trainer
                  <SortIcon column="trainerName" />
                </div>
              </TableHead>
              <TableHead
                onClick={() => handleSort('sessionDate')}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Date & Time
                  <SortIcon column="sessionDate" />
                </div>
              </TableHead>
              <TableHead
                onClick={() => handleSort('location')}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Location
                  <SortIcon column="location" />
                </div>
              </TableHead>
              <TableHead
                onClick={() => handleSort('type')}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Type
                  <SortIcon column="type" />
                </div>
              </TableHead>
              <TableHead
                onClick={() => handleSort('status')}
                className="cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-center">
                  Status
                  <SortIcon column="status" />
                </div>
              </TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredSessions?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={user?.role === "master_admin" ? 9 : 8} className="text-center h-24">
                  No training sessions found
                </TableCell>
              </TableRow>
            ) : (
              filteredSessions?.map((session: any) => (
                <TableRow key={session.id}>
                  {user?.role === "master_admin" && (
                    <TableCell>{session.companyName || "All Companies"}</TableCell>
                  )}
                  <TableCell>
                    <div className="font-medium">{session.name}</div>
                  </TableCell>
                  <TableCell>
                    {session.certifications && session.certifications.length > 0 ? (
                      <Button
                        variant="link"
                        className="p-0 h-auto text-blue-600 hover:text-blue-800"
                        onClick={() => {
                          setSelectedSession(session);
                          setIsCertificationsDialogOpen(true);
                        }}
                      >
                        {session.certifications.length} certification{session.certifications.length > 1 ? 's' : ''}
                      </Button>
                    ) : (
                      <span className="text-sm text-muted-foreground">No certifications</span>
                    )}
                  </TableCell>
                  <TableCell>{session.trainerName}</TableCell>
                  <TableCell>
                    {format(new Date(session.sessionDate), "PPp")}
                  </TableCell>
                  <TableCell>{session.location}</TableCell>
                  <TableCell>{session.type}</TableCell>
                  <TableCell>{session.status}</TableCell>
                  <TableCell>
                    <TrainingActionButtons
                      session={session}
                      user={user}
                      onEdit={handleEditSession}
                      onDelete={(session) => {
                        setSessionToDelete(session);
                        setIsDeleteDialogOpen(true);
                      }}
                      onManageEnrollment={handleEnrollClick}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedSession ? "Edit Training Session" : "Create Training Session"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            {user?.role === "master_admin" && (
              <div className="space-y-2">
                <Label htmlFor="company">Company</Label>
                <Select
                  onValueChange={(value) => {
                    console.log('Company selected:', value);
                    const companyId = value === "all" ? null : (isNaN(parseInt(value, 10)) ? null : parseInt(value, 10));
                    form.setValue("companyId", companyId);
                  }}
                  defaultValue={selectedSession?.companyId ? selectedSession.companyId.toString() : 
                    (form.getValues("companyId") ? form.getValues("companyId").toString() : "all")}
                  value={(form.watch("companyId") ? form.watch("companyId").toString() : "all")}
                >
                  <SelectTrigger id="company" className="w-full">
                    <SelectValue placeholder="Select Company" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Companies</SelectItem>
                    {companies?.filter((company: any) => company?.id).map((company: any) => (
                      <SelectItem key={company.id} value={company.id.toString()}>
                        {(company as any).companyName || company?.name || 'Unknown Company'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">Session Name</Label>
              <Input id="name" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="trainerName">Trainer Name</Label>
              <Input id="trainerName" {...form.register("trainerName")} />
              {form.formState.errors.trainerName && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.trainerName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="sessionDate">Date & Time</Label>
              <Input
                id="sessionDate"
                type="datetime-local"
                {...form.register("sessionDate")}
              />
              {form.formState.errors.sessionDate && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.sessionDate.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input id="location" {...form.register("location")} />
              {form.formState.errors.location && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.location.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Session Type</Label>
              <Select
                onValueChange={(value) => form.setValue("type", value as "in_person" | "virtual")}
                defaultValue={form.getValues("type")}
              >
                <SelectTrigger id="type">
                  <SelectValue placeholder="Select session type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="in_person">In Person</SelectItem>
                  <SelectItem value="virtual">Virtual</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Training Types</Label>
              
              {/* Selected Training Types Section */}
              {selectedOfferings.length > 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-md p-3 mb-3">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="text-sm font-medium text-blue-900">Selected Training Types ({selectedOfferings.length})</div>
                  </div>
                  <div className="space-y-2">
                    {selectedOfferings.map((offeringId) => {
                      const offering = offerings?.find((o: any) => o.id === offeringId);
                      if (!offering) return null;
                      return (
                        <div key={offeringId} className="flex items-center justify-between bg-white rounded px-2 py-1 border border-blue-200">
                          <span className="text-sm text-blue-900 font-medium">{offering.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOfferingChange(offeringId, false)}
                            className="h-6 w-6 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-100"
                          >
                            ×
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="relative mb-3">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search training types..."
                  value={trainingTypeSearch}
                  onChange={(e) => setTrainingTypeSearch(e.target.value)}
                  className="pl-10"
                />
              </div>
              <div className="max-h-60 overflow-y-auto border rounded-md p-2">
                <div className="grid grid-cols-1 gap-2">
                  {offerings
                    ?.sort((a: any, b: any) => {
                      // Sort selected items to the top, then alphabetically
                      const aSelected = selectedOfferings.includes(a.id);
                      const bSelected = selectedOfferings.includes(b.id);
                      if (aSelected && !bSelected) return -1;
                      if (!aSelected && bSelected) return 1;
                      return a.name.localeCompare(b.name);
                    })
                    .filter((offering: any) => 
                      trainingTypeSearch === "" || 
                      offering.name.toLowerCase().includes(trainingTypeSearch.toLowerCase())
                    )
                    .map((offering: any) => (
                      <div key={offering.id} className={`flex items-center space-x-2 p-2 rounded ${
                        selectedOfferings.includes(offering.id) 
                          ? 'bg-blue-50 border border-blue-200' 
                          : 'hover:bg-gray-50'
                      }`}>
                        <Checkbox
                          id={`offering-${offering.id}`}
                          checked={selectedOfferings.includes(offering.id)}
                          onCheckedChange={(checked) => handleOfferingChange(offering.id, checked as boolean)}
                        />
                        <Label 
                          htmlFor={`offering-${offering.id}`} 
                          className={`font-normal ${
                            selectedOfferings.includes(offering.id) ? 'text-blue-900 font-medium' : ''
                          }`}
                        >
                          {offering.name}
                        </Label>
                      </div>
                    ))}
                </div>
                {offerings && trainingTypeSearch && offerings
                  .filter((offering: any) => 
                    offering.name.toLowerCase().includes(trainingTypeSearch.toLowerCase())
                  ).length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No training types found matching "{trainingTypeSearch}"
                  </p>
                )}
              </div>
              {form.formState.errors.offeringIds && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.offeringIds.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="maxParticipants">Maximum Participants (Optional)</Label>
              <Input
                id="maxParticipants"
                type="number"
                min="1"
                {...form.register("maxParticipants", {
                  setValueAs: v => v === "" ? null : v === null ? null : parseInt(v, 10)
                })}
              />
            </div>

            <Button type="submit" className="w-full">
              {selectedSession ? "Update Session" : "Create Session"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <EnrollmentDialog
        open={isEnrollDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSession(null);
          }
          setIsEnrollDialogOpen(open);
        }}
        session={selectedSession}
        onEnrollmentChange={() => {
          // When enrollment changes, refresh training sessions data
          queryClient.invalidateQueries({ queryKey: ["training-sessions"] });
          
          // Also refresh the specific session data if we have an ID
          if (selectedSession?.id) {
            queryClient.invalidateQueries({ 
              queryKey: [`training-sessions/${selectedSession.id}`] 
            });
          }
        }}
      />

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Training Session</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this training session?
              {sessionToDelete?.enrollments?.length > 0 && (
                <p className="mt-2 text-destructive">
                  Warning: This session has {sessionToDelete.enrollments.length} enrolled participants.
                  Deleting it will remove all enrollment records.
                </p>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => sessionToDelete && handleDeleteSession(sessionToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Certifications Modal Dialog */}
      <Dialog open={isCertificationsDialogOpen} onOpenChange={setIsCertificationsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Training Types</DialogTitle>
            <DialogDescription>
              Certifications included in "{selectedSession?.name}"
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {selectedSession?.certifications?.map((cert: any) => (
              <div key={cert.id} className="p-3 bg-muted rounded-lg">
                <div className="font-medium text-sm">{cert.name}</div>
              </div>
            ))}
            {!selectedSession?.certifications?.length && (
              <div className="text-center text-muted-foreground py-4">
                No training types assigned to this session
              </div>
            )}
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setIsCertificationsDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}