import { useEffect, useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import axios from "axios";
import { Loader2, Search, FileDown } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useQueryClient } from "@tanstack/react-query";
import { Separator } from "@/components/ui/separator";
import React from 'react';

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  employeeNumber: string;
  certificates?: {
    id: number;
    status: string;
    issuedDate: string;
    expiryDate: string | null;
    offeringName: string;
  }[];
}

interface EnrollmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session?: {
    id: number;
    maxParticipants: number | null;
    enrollments?: any[];
    certifications?: {
      id: number;
      name: string;
    }[];
  };
  onEnrollmentChange?: () => void;
}

export function EnrollmentDialog({
  open,
  onOpenChange,
  session,
  onEnrollmentChange,
}: EnrollmentDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [processingEmployeeId, setProcessingEmployeeId] = useState<number | null>(null);
  const [enrollingUserId, setEnrollingUserId] = useState<number | null>(null);
  const [unenrollingUserId, setUnenrollingUserId] = useState<number | null>(null);
  const [, setLocation] = useLocation();
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [employeeEnrollmentStatus, setEmployeeEnrollmentStatus] = useState<Record<number, boolean>>({});
  const [enrolledCount, setEnrolledCount] = useState(0);

  useEffect(() => {
    if (open && session?.id) {
      console.log('Dialog opened for session:', session.id);
      fetchEmployees().catch(error => {
        if (error.response?.status === 401) {
          toast({
            title: "Authentication expired",
            description: "Your session has expired. Please log in again.",
            variant: "destructive",
          });
          setLocation("/auth");
        }
      });
      fetchEnrollments();
    }
  }, [open, session?.id]);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      // Fetch all employees without pagination for enrollment purposes
      const response = await axios.get("/api/employees", {
        withCredentials: true,
        params: {
          pageSize: 1000 // Large page size to get all employees
        }
      });
      console.log('Fetched employees:', response.data);
      // Handle both array response and object with employees property
      const employeesData = Array.isArray(response.data) ? response.data : response.data.employees || [];
      setEmployees(employeesData);
    } catch (error) {
      console.error("Error fetching employees:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const fetchEnrollments = async () => {
    if (!session?.id) return;

    try {
      const response = await axios.get(`/api/training-sessions/${session.id}/enrollments`, {
        withCredentials: true
      });

      console.log('Fetched enrollments:', response.data);

      const enrollmentData = response.data;
      setEnrollments(enrollmentData);

      // Create a map of user IDs to enrollment status
      const statusMap: Record<number, boolean> = {};
      enrollmentData.forEach((enrollment: any) => {
        statusMap[enrollment.userId] = true;
      });

      setEmployeeEnrollmentStatus(statusMap);
      setEnrolledCount(enrollmentData.length);
    } catch (error) {
      console.error("Error fetching enrollments:", error);
      toast({
        title: "Error",
        description: "Failed to fetch enrollment data",
        variant: "destructive"
      });
    }
  };

  const enrollEmployee = async (employeeId: number) => {
    if (!session?.id) return;

    try {
      setProcessingEmployeeId(employeeId);
      setEnrollingUserId(employeeId);

      console.log('Enrolling employee:', employeeId, 'in session:', session.id);

      const response = await axios.post(
        `/api/training-sessions/${session.id}/enrollments`,
        { userId: employeeId },
        { withCredentials: true }
      );

      console.log('Enrollment response:', response.data);

      if (response.data.ok !== false) {
        toast({
          title: "Success",
          description: "Employee enrolled successfully",
        });

        // Add the new enrollment to the state
        if (response.data.enrollment) {
          setEnrollments(prevEnrollments => [...prevEnrollments, response.data.enrollment]);
          setEnrolledCount(prev => prev + 1);
        }

        // Update enrollment status in state
        setEmployeeEnrollmentStatus(prev => ({
          ...prev,
          [employeeId]: true,
        }));

        // Fetch fresh enrollment data to ensure UI is in sync
        await fetchEnrollments();

        // Notify parent component about the change
        if (onEnrollmentChange) {
          onEnrollmentChange();
        }

        // Invalidate query cache to refresh training sessions data
        queryClient.invalidateQueries({ queryKey: ["training-sessions"] });
        
        // Also invalidate specific enrollment queries for this session
        if (session?.id) {
          queryClient.invalidateQueries({ 
            queryKey: [`training-sessions/${session.id}/enrollments`] 
          });
          queryClient.invalidateQueries({ 
            queryKey: [`training-sessions/${session.id}`] 
          });
        }
      } else {
        throw new Error(response.data.message || "Failed to enroll employee");
      }
    } catch (error) {
      console.error("Error enrolling employee:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to enroll employee",
        variant: "destructive"
      });
    } finally {
      setProcessingEmployeeId(null);
      setEnrollingUserId(null);
    }
  };

  const unenrollEmployee = async (employeeId: number) => {
    if (!session?.id) return;

    try {
      setProcessingEmployeeId(employeeId);
      setUnenrollingUserId(employeeId);

      // Find enrollment ID for this employee and session
      const enrollment = enrollments.find(e => e.userId === employeeId);
      console.log('Found enrollment:', enrollment);

      if (!enrollment) {
        throw new Error("Enrollment not found");
      }

      const response = await axios.delete(`/api/training-enrollments/${enrollment.id}`, {
        withCredentials: true
      });

      console.log('Unenrollment response:', response.data);

      if (response.data.ok !== false) {
        toast({
          title: "Success",
          description: "Employee unenrolled successfully",
        });

        // Update local state to reflect the unenrollment
        setEnrollments(prevEnrollments => prevEnrollments.filter(e => e.userId !== employeeId));
        setEmployeeEnrollmentStatus(prev => {
          const newState = { ...prev };
          delete newState[employeeId];
          return newState;
        });
        setEnrolledCount(prev => prev - 1);

        // Fetch fresh enrollment data
        await fetchEnrollments();

        // Notify parent component about the change
        if (onEnrollmentChange) {
          onEnrollmentChange();
        }

        // Invalidate query cache to refresh data
        queryClient.invalidateQueries({ queryKey: ["training-sessions"] });
        
        // Also invalidate specific enrollment queries for this session
        if (session?.id) {
          queryClient.invalidateQueries({ 
            queryKey: [`training-sessions/${session.id}/enrollments`] 
          });
          queryClient.invalidateQueries({ 
            queryKey: [`training-sessions/${session.id}`] 
          });
        }
      } else {
        throw new Error(response.data.message || "Failed to unenroll employee");
      }
    } catch (error) {
      console.error("Error unenrolling employee:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to unenroll employee",
        variant: "destructive"
      });
    } finally {
      setProcessingEmployeeId(null);
      setUnenrollingUserId(null);
    }
  };

  // Sort and filter employees based on enrollment status and search term
  const sortedAndFilteredEmployees = useMemo(() => {
    const searchTermLower = searchTerm.toLowerCase().trim();
    
    console.log('Rendering employees:', employees);
    console.log('Search term:', searchTermLower);

    const filtered = employees.filter(employee => {
      // If no search term, show all employees
      if (!searchTermLower) {
        return true;
      }
      
      // Check various fields for the search term
      const firstNameMatch = employee.firstName?.toLowerCase().includes(searchTermLower);
      const lastNameMatch = employee.lastName?.toLowerCase().includes(searchTermLower);
      const fullNameMatch = `${employee.firstName?.toLowerCase() || ''} ${employee.lastName?.toLowerCase() || ''}`.trim().includes(searchTermLower);
      const employeeNumberMatch = employee.employeeNumber?.toLowerCase().includes(searchTermLower);
      
      return firstNameMatch || lastNameMatch || fullNameMatch || employeeNumberMatch;
    });

    console.log('Filtered employees:', filtered);

    return filtered.sort((a, b) => {
      // First sort by enrollment status
      const aEnrolled = employeeEnrollmentStatus[a.id] || false;
      const bEnrolled = employeeEnrollmentStatus[b.id] || false;
      if (aEnrolled !== bEnrolled) {
        return aEnrolled ? -1 : 1;
      }
      // Then sort by name within each group
      return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
    });
  }, [employees, searchTerm, employeeEnrollmentStatus]);

  const handleExportCSV = async () => {
    try {
      const response = await axios.get(
        `/api/training-sessions/${session?.id}/enrollments/export`,
        {
          responseType: 'blob',
          withCredentials: true
        }
      );

      // Create a download link and trigger it
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `enrollments-${session?.id}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error exporting enrollments:", error);
      toast({
        title: "Error",
        description: "Failed to export enrollments",
        variant: "destructive"
      });
    }
  };

  // Calculate if there are any enrolled employees
  const hasEnrolledEmployees = sortedAndFilteredEmployees.some(
    employee => employeeEnrollmentStatus[employee.id]
  );

  // Calculate if there are any non-enrolled employees
  const hasNonEnrolledEmployees = sortedAndFilteredEmployees.some(
    employee => !employeeEnrollmentStatus[employee.id]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] h-[80vh] flex flex-col overflow-hidden">
        <DialogHeader className="px-4 py-2 border-b flex flex-row items-center justify-between">
          <div className="flex flex-row items-center gap-4">
            <DialogTitle>
              Manage Enrollments
              {session && (
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  ({enrolledCount}/{session.maxParticipants || "∞"})
                </span>
              )}
            </DialogTitle>
            {enrolledCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="ml-2"
              >
                <FileDown className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="p-4 border-b">
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search employees..."
              className="pl-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <ScrollArea className="flex-1 px-4">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Current Certifications</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedAndFilteredEmployees.map((employee, index) => {
                  const isEnrolled = employeeEnrollmentStatus[employee.id] || false;
                  const previousEnrolled = index > 0 ?
                    employeeEnrollmentStatus[sortedAndFilteredEmployees[index - 1].id] || false :
                    isEnrolled;
                  const showSeparator = index > 0 && isEnrolled !== previousEnrolled;

                  return (
                    <React.Fragment key={`fragment-${employee.id}`}>
                      {showSeparator && (
                        <TableRow key={`separator-${employee.id}`}>
                          <TableCell colSpan={5} className="p-0">
                            <Separator className="my-2" />
                          </TableCell>
                        </TableRow>
                      )}
                      <TableRow key={`employee-${employee.id}`}>
                        <TableCell>{employee.employeeNumber || "-"}</TableCell>
                        <TableCell>
                          {employee.firstName} {employee.lastName}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            {employee.certificates?.filter(cert => 
                              cert.status === "active" && session?.certifications?.some(
                                sc => sc.name === cert.offeringName
                              )
                            )
                            .map(cert => (
                              <div key={cert.id} className="text-sm">
                                <span className="font-medium">{cert.offeringName}</span>
                                <br />
                                <span className="text-muted-foreground">
                                  Certified on: {new Date(cert.issuedDate).toLocaleDateString()}
                                  {cert.expiryDate && (
                                    <> | Expires: {new Date(cert.expiryDate).toLocaleDateString()}</>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={isEnrolled ? "default" : "outline"}>
                            {isEnrolled ? "Enrolled" : "Not Enrolled"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {isEnrolled ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={unenrollingUserId === employee.id}
                              onClick={() => unenrollEmployee(employee.id)}
                            >
                              {unenrollingUserId === employee.id ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                              ) : null}
                              Unenroll
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              disabled={
                                enrollingUserId === employee.id ||
                                (session?.maxParticipants !== null &&
                                  enrolledCount >= (session?.maxParticipants || 0))
                              }
                              onClick={() => enrollEmployee(employee.id)}
                            >
                              {enrollingUserId === employee.id ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                              ) : null}
                              {session?.maxParticipants !== null && enrolledCount >= (session?.maxParticipants || 0)
                                ? "Full"
                                : "Enroll"}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    </React.Fragment>
                  );
                })}

                {sortedAndFilteredEmployees.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                      No employees found matching your search.
                    </TableCell>
                  </TableRow>
                )}

                {sortedAndFilteredEmployees.length > 0 && !hasEnrolledEmployees && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                      No employees are currently enrolled in this session.
                    </TableCell>
                  </TableRow>
                )}

                {sortedAndFilteredEmployees.length > 0 && !hasNonEnrolledEmployees && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                      All employees are enrolled in this session.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}