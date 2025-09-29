import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format, isValid } from "date-fns";
import { useAuth } from "@/hooks/use-auth";

// Safely format a date or return a fallback string if the date is invalid
function safeFormatDate(dateValue: string | Date | null | undefined, formatString: string = "PPp", fallback: string = "N/A") {
  if (!dateValue) return fallback;
  
  try {
    const date = typeof dateValue === 'string' ? new Date(dateValue) : dateValue;
    return isValid(date) ? format(date, formatString) : fallback;
  } catch (error) {
    console.warn("Invalid date value:", dateValue, error);
    return fallback;
  }
}

// Track attendance and completion separately
type AttendanceState = {
  [userId: number]: boolean;
};

type CompletionState = {
  [userId: number]: {
    [certificationId: number]: boolean;
  };
};

export default function TrainingCompletionPage() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [completionState, setCompletionState] = useState<CompletionState>({});
  const [attendanceState, setAttendanceState] = useState<AttendanceState>({});

  // Fetch training session details
  const { data: sessionData, isLoading: isLoadingSession, error: sessionError } = useQuery({
    queryKey: ["training-session", id],
    queryFn: async () => {
      try {
        console.log('Fetching session with ID:', id);
        const response = await fetch(`/api/training-sessions/${id}`, {
          credentials: 'include',
          headers: {
            'Accept': 'application/json'
          }
        });

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error("Please log in to continue");
          }
          const errorData = await response.json();
          throw new Error(errorData.message || "Failed to fetch training session");
        }

        const data = await response.json();
        console.log('Session data:', data);
        return data;
      } catch (error) {
        console.error('Error fetching session:', error);
        throw error;
      }
    },
    enabled: !!id && !!user
  });
  
  // Extract the actual training session data from the response
  const session = sessionData?.trainingSession;

  // Fetch enrollments
  const { data: enrollments, isLoading: isLoadingEnrollments } = useQuery({
    queryKey: ["training-enrollments", id],
    queryFn: async () => {
      try {
        console.log('Fetching enrollments for session:', id);
        const response = await fetch(`/api/training-sessions/${id}/enrollments`, {
          credentials: 'include',
          headers: {
            'Accept': 'application/json'
          }
        });

        console.log('Enrollments response:', response);

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error("Please log in to continue");
          }
          const errorData = await response.json();
          throw new Error(errorData.message || "Failed to fetch enrollments");
        }

        const data = await response.json();
        console.log('Enrollments data:', data);
        
        // Initialize attendance state from the server data
        if (data && data.length > 0) {
          const initialAttendanceState: AttendanceState = {};
          const initialCompletionState: CompletionState = {};
          
          data.forEach((enrollment: any) => {
            // If enrollment has attended property, use it, otherwise default to false
            initialAttendanceState[enrollment.userId] = enrollment.attended || false;
            
            // Always initialize the completion state for all users
            if (!initialCompletionState[enrollment.userId]) {
              initialCompletionState[enrollment.userId] = {};
            }
            
            // If enrollment is already completed, mark all certifications as completed
            if (enrollment.status === 'completed') {
              // We'll pre-select all certifications for completed enrollments
              if (sessionData?.trainingSession?.certifications) {
                sessionData.trainingSession.certifications.forEach((cert: any) => {
                  initialCompletionState[enrollment.userId][cert.id] = true;
                });
              }
            } else {
              // Initialize certification state slots for non-completed enrollments
              if (sessionData?.trainingSession?.certifications) {
                sessionData.trainingSession.certifications.forEach((cert: any) => {
                  initialCompletionState[enrollment.userId][cert.id] = false;
                });
              }
            }
          });
          
          console.log('Setting initial attendance state:', initialAttendanceState);
          console.log('Setting initial completion state:', initialCompletionState);
          
          setAttendanceState(initialAttendanceState);
          setCompletionState(initialCompletionState);
        }
        
        return data;
      } catch (error) {
        console.error('Error fetching enrollments:', error);
        throw error;
      }
    },
    enabled: !!session && !!user
  });

  // Fetch existing certificates
  const { data: existingCertificates } = useQuery({
    queryKey: ["existing-certificates", id],
    queryFn: async () => {
      const response = await fetch(`/api/training-sessions/${id}/existing-certificates`, {
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error("Failed to fetch existing certificates");
      }
      const certData = await response.json();
      console.log("Existing certificates data:", certData);
      return certData;
    },
    enabled: !!session && !!enrollments
  });

  // Submit completion mutation
  const completeMutation = useMutation({
    mutationFn: async (data: { completions: CompletionState, attendance: AttendanceState, sessionId: string }) => {
      // Convert the completions object to an array of user IDs that have at least one completion
      const userIds = Object.entries(data.completions)
        .filter(([_, certifications]) => Object.values(certifications).some(isCompleted => isCompleted))
        .map(([userId]) => parseInt(userId));
      
      // Convert the attendance object to an array of user IDs that attended
      const attendedUserIds = Object.entries(data.attendance)
        .filter(([_, attended]) => attended)
        .map(([userId]) => parseInt(userId));
      
      console.log('Sending userIds for completion:', userIds);
      console.log('Sending userIds that attended:', attendedUserIds);
      
      const response = await fetch(`/api/training-sessions/${data.sessionId}/completions`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ userIds, attendedUserIds })
      });
      if (!response.ok) {
        const error = await response.json();
        if (response.status === 401) {
          throw new Error("Please log in to continue");
        }
        throw new Error(error.message || "Failed to submit completion");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["training-session", id] });
      queryClient.invalidateQueries({ queryKey: ["training-enrollments", id] });
      toast({
        title: "Success",
        description: "Training completion recorded successfully"
      });
      setLocation("/training-sessions");
    },
    onError: (error) => {
      if (error instanceof Error && error.message === "Please log in to continue") {
        setLocation("/auth");
      }
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to record completion",
        variant: "destructive"
      });
    }
  });

  const handleSubmit = () => {
    if (!id || !user) return;
    
    console.log('Submitting completion state:', completionState);
    
    // Check if any certifications are marked as completed
    const hasCompletions = Object.values(completionState).some(userCerts => 
      Object.values(userCerts).some(completed => completed)
    );

    if (!hasCompletions) {
      toast({
        title: "Error",
        description: "Please mark at least one certification as completed",
        variant: "destructive"
      });
      return;
    }

    completeMutation.mutate({
      completions: completionState,
      attendance: attendanceState,
      sessionId: id
    });
  };

  // Check if a certification is already completed for a user in this specific session
  const isAlreadyCompleted = (userId: number, certId: number) => {
    // Only check existing certificates from the database for this specific training session
    const result = existingCertificates?.some(cert => 
      cert.userId === userId && 
      cert.offeringId === certId &&
      cert.trainingSessionId === parseInt(id || '0')
    ) ?? false;
    
    console.log(`Checking if user ${userId} has certification ${certId} completed:`, result, existingCertificates);
    return result;
  };

  // Toggle all certifications for all employees
  const handleSelectAll = (certId: number, checked: boolean) => {
    if (!enrollments) return;

    setCompletionState(prev => {
      const newState = { ...prev };
      enrollments.forEach(enrollment => {
        if (!isAlreadyCompleted(enrollment.userId, certId)) {
          if (!newState[enrollment.userId]) {
            newState[enrollment.userId] = {};
          }
          newState[enrollment.userId][certId] = checked;
        }
      });
      return newState;
    });
  };

  // Toggle specific certification for specific employee
  const handleToggleCertification = (userId: number, certId: number, checked: boolean) => {
    if (isAlreadyCompleted(userId, certId)) return;

    console.log(`Toggling certification ${certId} for user ${userId} to ${checked}`);
    
    setCompletionState(prev => {
      const newState = {
        ...prev,
        [userId]: {
          ...prev[userId],
          [certId]: checked
        }
      };
      console.log('Updated completion state:', newState);
      return newState;
    });
  };

  // Toggle attendance for an employee
  const handleToggleAttendance = (userId: number, checked: boolean) => {
    console.log(`Toggling attendance for user ${userId} to ${checked}`);
    setAttendanceState(prev => ({
      ...prev,
      [userId]: checked
    }));
  };
  
  // Check if all are marked as attended
  const isAllAttended = () => 
    enrollments?.every(enrollment => 
      attendanceState[enrollment.userId]
    ) ?? false;
  
  // Toggle attendance for all employees
  const handleToggleAllAttendance = (checked: boolean) => {
    if (!enrollments) return;
    
    const newAttendanceState = { ...attendanceState };
    enrollments.forEach(enrollment => {
      newAttendanceState[enrollment.userId] = checked;
    });
    
    setAttendanceState(newAttendanceState);
  };

  // Handle authentication errors
  if (sessionError) {
    if (sessionError instanceof Error && sessionError.message === "Please log in to continue") {
      setLocation("/auth");
      return null;
    }
    console.error('Session error:', sessionError);
  }

  if (isLoadingSession || isLoadingEnrollments) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  console.log('Enrollments data:', enrollments);

  if (!enrollments || enrollments.length === 0) {
    return (
      <div className="p-6">
        <h1 className="text-2xl font-bold">No Enrollments Found</h1>
        <p className="mt-2 text-gray-600">There are no enrollments for this training session.</p>
        <Button
          className="mt-4"
          onClick={() => setLocation("/training-sessions")}
        >
          Back to Training Sessions
        </Button>
      </div>
    );
  }

  if (!session || !user) {
    return (
      <div className="p-6">
        <h1 className="text-2xl font-bold text-destructive">Training session not found</h1>
        <Button
          className="mt-4"
          onClick={() => setLocation("/training-sessions")}
        >
          Back to Training Sessions
        </Button>
      </div>
    );
  }

  // Check if all certifications are selected for all employees
  const isAllSelectedForCert = (certId: number) => 
    enrollments?.every(enrollment => 
      isAlreadyCompleted(enrollment.userId, certId) || 
      completionState[enrollment.userId]?.[certId]
    ) ?? false;

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Training Completion</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Session Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p><strong>Name:</strong> {session.name}</p>
          <p><strong>Date:</strong> {safeFormatDate(session.sessionDate, "PPp")}</p>
          <p><strong>Location:</strong> {session.location}</p>
          <p><strong>Trainer:</strong> {session.trainerName}</p>
          <p><strong>Company:</strong> {session.companyName || "N/A"}</p>
          <p><strong>Certifications:</strong> {session.certifications?.map(cert => cert.name).join(", ")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mark Completion</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee Number</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Company</TableHead>
                <TableHead className="text-center">
                  <div className="flex flex-col items-center gap-2">
                    <span>Attendance</span>
                    <Checkbox
                      checked={isAllAttended()}
                      onCheckedChange={(checked) => handleToggleAllAttendance(!!checked)}
                    />
                    <span className="text-sm text-muted-foreground">Select All</span>
                  </div>
                </TableHead>
                {session.certifications?.map(cert => (
                  <TableHead key={cert.id} className="text-center">
                    <div className="flex flex-col items-center gap-2">
                      <span>{cert.name}</span>
                      <Checkbox
                        checked={isAllSelectedForCert(cert.id)}
                        onCheckedChange={(checked) => handleSelectAll(cert.id, !!checked)}
                      />
                      <span className="text-sm text-muted-foreground">Select All</span>
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrollments?.map((enrollment) => (
                <TableRow key={enrollment.id}>
                  <TableCell>{enrollment.employeeNumber || "-"}</TableCell>
                  <TableCell>
                    {enrollment.firstName} {enrollment.lastName}
                  </TableCell>
                  <TableCell>{enrollment.companyName}</TableCell>
                  <TableCell className="text-center">
                    <Checkbox
                      checked={attendanceState[enrollment.userId] || false}
                      onCheckedChange={(checked) => handleToggleAttendance(enrollment.userId, !!checked)}
                    />
                  </TableCell>
                  {session.certifications?.map(cert => (
                    <TableCell key={cert.id} className="text-center">
                      {isAlreadyCompleted(enrollment.userId, cert.id) ? (
                        <div className="flex items-center justify-center">
                          <CheckCircle2 className="h-5 w-5 text-green-500" />
                          <span className="ml-2 text-sm text-muted-foreground">Already Certified</span>
                        </div>
                      ) : (
                        <Checkbox
                          checked={completionState[enrollment.userId]?.[cert.id] || false}
                          onCheckedChange={(checked) => handleToggleCertification(enrollment.userId, cert.id, !!checked)}
                        />
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="mt-4 flex justify-end">
            <Button
              onClick={handleSubmit}
              disabled={completeMutation.isPending}
            >
              {completeMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Submit Completion
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}