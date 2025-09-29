import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useForm } from "react-hook-form";
import { Loader2, Search, UserPlus, Award, Upload, Edit2, ArrowUpDown, ArrowUp, ArrowDown, Trash2, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Employee } from "@/hooks/use-employees";
import { Badge } from "@/components/ui/badge";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CertificateViewer } from "@/components/ui/employees/CertificateViewer";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/use-auth";

type SortField = 'firstName' | 'lastName' | 'name' | 'email' | 'role' | 'companyName' | 'active' | 'employeeNumber' | 'jobTitle';
type SortDirection = 'asc' | 'desc' | null;

type CreateEmployeeValues = {
  firstName: string;
  lastName: string;
  email: string;
  employeeNumber: string;
  jobTitle?: string;
  companyId: number;
  role: "employee" | "company_admin" | "company_view_only" | "master_admin";
  active: boolean;
  approved: boolean;
  password: string;
};

async function fetchEmployees(searchQuery?: string, sortBy?: string, sortOrder?: string) {
  const params = new URLSearchParams();
  if (searchQuery) {
    params.append('search', searchQuery);
    params.append('all', 'true'); // Get all results when searching
  }
  if (sortBy) {
    params.append('sortBy', sortBy);
  }
  if (sortOrder) {
    params.append('sortOrder', sortOrder);
  }
  
  const response = await fetch(`/api/employees?${params.toString()}`);
  if (!response.ok) {
    throw new Error("Failed to fetch employees");
  }
  const data = await response.json();
  return data.employees || [];
}

export default function EmployeesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [sortField, setSortField] = useState<SortField | null>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [showCertificateViewer, setShowCertificateViewer] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState<Employee | null>(null);


  const { data: employees = [], isLoading } = useQuery({
    queryKey: ["/api/employees", searchQuery, sortField, sortDirection],
    queryFn: () => fetchEmployees(searchQuery, sortField || undefined, sortDirection || undefined),
  });

  // Fetch companies for dropdowns
  const { data: companies = [] } = useQuery({
    queryKey: ["/api/companies"],
    queryFn: async () => {
      const response = await fetch("/api/companies");
      if (!response.ok) throw new Error("Failed to fetch companies");
      return response.json();
    },
  });



  // Cleanup effect to prevent ResizeObserver errors during logout
  useEffect(() => {
    return () => {
      // Close all dialogs immediately when component unmounts
      setIsCreateDialogOpen(false);
      setIsEditDialogOpen(false);
      setShowCertificateViewer(false);
      setDeletingEmployee(null);
      setEditingEmployee(null);
      setSelectedEmployee(null);
    };
  }, []);

  const createForm = useForm<CreateEmployeeValues>({
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      employeeNumber: "",
      jobTitle: "",
      companyId: user?.companyId || 0,
      role: "employee",
      active: true,
      approved: true,
      password: "",
    },
  });

  const editForm = useForm<Partial<CreateEmployeeValues>>({
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      employeeNumber: "",
      jobTitle: "",
      companyId: 0,
      role: "employee",
      active: true,
      approved: true,
      password: "",
    },
  });

  const handleCreateSubmit = async (data: CreateEmployeeValues) => {
    try {
      const response = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      toast({
        title: "Success",
        description: "Employee created successfully",
      });

      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      setIsCreateDialogOpen(false);
      createForm.reset();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create employee",
        variant: "destructive",
      });
    }
  };

  const handleEditSubmit = async (data: Partial<CreateEmployeeValues>) => {
    if (!editingEmployee) return;

    try {
      const response = await fetch(`/api/employees/${editingEmployee.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      const result = await response.json();

      // Show appropriate success message based on whether password was changed and email sent
      if (result.passwordChanged && result.emailSent) {
        toast({
          title: "Success",
          description: "Employee updated successfully. Password reset email sent.",
        });
      } else if (result.passwordChanged && !result.emailSent) {
        toast({
          title: "Success", 
          description: "Employee updated successfully. Password changed but no email address available to send notification.",
        });
      } else {
        toast({
          title: "Success",
          description: "Employee updated successfully",
        });
      }

      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      setIsEditDialogOpen(false);
      setEditingEmployee(null);
      editForm.reset();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update employee",
        variant: "destructive",
      });
    }
  };



  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : sortDirection === 'desc' ? null : 'asc');
      if (sortDirection === 'desc') {
        setSortField(null);
      }
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleEditClick = (employee: Employee) => {
    setEditingEmployee(employee);
    editForm.reset({
      firstName: employee.firstName || "",
      lastName: employee.lastName || "",
      email: employee.email || "",
      employeeNumber: employee.employeeNumber,
      jobTitle: employee.jobTitle || "",
      companyId: employee.companyId || 0,
      role: employee.role,
      active: employee.active,
      approved: employee.approved,
    });
    setIsEditDialogOpen(true);
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="ml-2 h-4 w-4" />;
    if (sortDirection === 'asc') return <ArrowUp className="ml-2 h-4 w-4" />;
    if (sortDirection === 'desc') return <ArrowDown className="ml-2 h-4 w-4" />;
    return <ArrowUpDown className="ml-2 h-4 w-4" />;
  };

  const handleDeleteClick = useCallback((employee: Employee) => {
    setDeletingEmployee(employee);
  }, []);

  const handleDelete = async () => {
    if (!deletingEmployee) return;

    try {
      const response = await fetch(`/api/employees/${deletingEmployee.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      toast({
        title: "Success",
        description: "Employee deleted successfully",
      });

      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      setDeletingEmployee(null);
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to delete employee",
        variant: "destructive",
      });
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset the file input so the same file can be selected again
    event.target.value = '';

    const formData = new FormData();
    formData.append('csvFile', file);

    try {
      const response = await fetch('/api/employees/bulk-upload', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const result = await response.json();
        if (result.ok) {
          toast({
            title: "Success",
            description: `${result.processedCount} employees imported successfully`,
          });
          queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
        } else {
          // Handle validation errors - download error file
          if (result.errorFileUrl) {
            const link = document.createElement('a');
            link.href = result.errorFileUrl;
            link.download = result.errorFileName || 'employee-import-errors.csv';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
          
          toast({
            title: "Import Issues",
            description: result.message || "Some employees could not be imported. Check the downloaded error file.",
            variant: "destructive",
          });
        }
      } else {
        const error = await response.text();
        throw new Error(error);
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to import employees",
        variant: "destructive",
      });
    }
  };

  // For server-side pagination, employees are already the correct page
  const paginatedEmployees = employees;

  return (
    <div className="space-y-6">
      {/* Hidden file input for bulk import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        style={{ display: 'none' }}
        onChange={handleFileUpload}
      />
      <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Employees</h1>
            <p className="text-muted-foreground">
              Manage employee records and access permissions
            </p>
          </div>
          
          {(user?.role === "master_admin" || user?.role === "company_admin") && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2"
              >
                <Upload className="h-4 w-4" />
                Bulk Import
              </Button>
              <Button
                onClick={() => setIsCreateDialogOpen(true)}
                className="flex items-center gap-2"
              >
                <UserPlus className="h-4 w-4" />
                Add Employee
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder="Search by name, username, or employee number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              className="pl-9"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('employeeNumber')}
                >
                  <div className="flex items-center">
                    Employee Number
                    {getSortIcon('employeeNumber')}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('name')}
                >
                  <div className="flex items-center">
                    Name
                    {getSortIcon('name')}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('jobTitle')}
                >
                  <div className="flex items-center">
                    Job Title
                    {getSortIcon('jobTitle')}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('companyName')}
                >
                  <div className="flex items-center">
                    Company
                    {getSortIcon('companyName')}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('role')}
                >
                  <div className="flex items-center">
                    Role
                    {getSortIcon('role')}
                  </div>
                </TableHead>
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('active')}
                >
                  <div className="flex items-center">
                    Status
                    {getSortIcon('active')}
                  </div>
                </TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 10 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                    <TableCell><div className="h-4 bg-muted animate-pulse rounded" /></TableCell>
                  </TableRow>
                ))
              ) : paginatedEmployees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {searchQuery ? `No employees found matching "${searchQuery}"` : 'No employees found'}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedEmployees.map((employee: Employee) => (
                  <TableRow key={employee.id}>
                    <TableCell className="font-medium">
                      {employee.employeeNumber}
                    </TableCell>
                    <TableCell>
                      {employee.firstName} {employee.lastName}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {employee.jobTitle || 'N/A'}
                    </TableCell>
                    <TableCell>
                      {employee.companyName || 'N/A'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={
                        employee.role === 'master_admin' ? 'default' :
                        employee.role === 'company_admin' ? 'secondary' :
                        employee.role === 'company_view_only' ? 'outline' :
                        'outline'
                      }>
                        {employee.role === 'master_admin' ? 'Master Admin' :
                         employee.role === 'company_admin' ? 'Company Admin' :
                         employee.role === 'company_view_only' ? 'View Only' :
                         'Employee'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={employee.active ? "default" : "destructive"}>
                        {employee.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {(user?.role === "master_admin" || user?.role === "company_admin") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditClick(employee)}
                            title="Edit employee"
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedEmployee(employee);
                            setShowCertificateViewer(true);
                          }}
                          title="View certificates"
                        >
                          <Award className="h-4 w-4" />
                        </Button>
                        {(user?.role === "master_admin" || user?.role === "company_admin") && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteClick(employee)}
                            title="Delete employee"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Create Employee Dialog */}
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Employee</DialogTitle>
            </DialogHeader>
            <form onSubmit={createForm.handleSubmit(handleCreateSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    {...createForm.register("firstName", { required: true })}
                  />
                </div>
                <div>
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    {...createForm.register("lastName", { required: true })}
                  />
                </div>
              </div>
              
              <div>
                <Label htmlFor="email">Email (optional)</Label>
                <Input
                  id="email"
                  type="email"
                  {...createForm.register("email")}
                  placeholder="Only required for notifications and auto-generated passwords"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="employeeNumber">Employee Number</Label>
                  <Input
                    id="employeeNumber"
                    {...createForm.register("employeeNumber", { required: true })}
                  />
                </div>
                <div>
                  <Label htmlFor="jobTitle">Job Title</Label>
                  <Input
                    id="jobTitle"
                    {...createForm.register("jobTitle")}
                  />
                </div>
              </div>

              {user?.role === "master_admin" && (
                <div>
                  <Label htmlFor="companyId">Company</Label>
                  <Select
                    value={createForm.watch("companyId")?.toString() || ""}
                    onValueChange={(value) => createForm.setValue("companyId", parseInt(value))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a company" />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company: any) => (
                        <SelectItem key={company.id || company.companyId} value={(company.id || company.companyId)?.toString() || ""}>
                          {company.name || company.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label htmlFor="role">Role</Label>
                <Select
                  value={createForm.watch("role")}
                  onValueChange={(value) => createForm.setValue("role", value as any)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="employee">Employee</SelectItem>
                    <SelectItem value="company_view_only">Company View Only</SelectItem>
                    <SelectItem value="company_admin">Company Admin</SelectItem>
                    {user?.role === "master_admin" && (
                      <SelectItem value="master_admin">Master Admin</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="password">Password (optional)</Label>
                <Input
                  id="password"
                  type="password"
                  {...createForm.register("password")}
                  placeholder="Leave blank to auto-generate password"
                />
              </div>

              <div className="flex items-center justify-between">
                <Label htmlFor="active">Active Status</Label>
                <Switch
                  id="active"
                  checked={createForm.watch("active")}
                  onCheckedChange={(checked) => createForm.setValue("active", checked)}
                />
              </div>

              <Button type="submit" className="w-full">
                Create Employee
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        {/* Edit Employee Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {user?.role === "company_view_only" ? "View Employee Details" : "Edit Employee"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={editForm.handleSubmit(handleEditSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="edit-firstName">First Name</Label>
                  <Input
                    id="edit-firstName"
                    {...editForm.register("firstName", { required: true })}
                    readOnly={user?.role === "company_view_only"}
                  />
                </div>
                <div>
                  <Label htmlFor="edit-lastName">Last Name</Label>
                  <Input
                    id="edit-lastName"
                    {...editForm.register("lastName", { required: true })}
                    readOnly={user?.role === "company_view_only"}
                  />
                </div>
              </div>
              
              <div>
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  {...editForm.register("email", { required: false })}
                  readOnly={user?.role === "company_view_only"}
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="edit-employeeNumber">Employee Number</Label>
                  <Input
                    id="edit-employeeNumber"
                    {...editForm.register("employeeNumber", { required: true })}
                    readOnly={user?.role === "company_view_only"}
                  />
                </div>
                <div>
                  <Label htmlFor="edit-jobTitle">Job Title</Label>
                  <Input
                    id="edit-jobTitle"
                    {...editForm.register("jobTitle")}
                    readOnly={user?.role === "company_view_only"}
                  />
                </div>
              </div>

              {(user?.role === "master_admin" || user?.role === "company_admin") && (
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="edit-password">New Password (optional)</Label>
                    <Input
                      id="edit-password"
                      type="password"
                      placeholder="Leave blank to keep current password"
                      {...editForm.register("password")}
                    />
                  </div>
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        if (!editingEmployee) return;
                        
                        try {
                          const response = await fetch(`/api/employees/${editingEmployee.id}/reset-password`, {
                            method: 'POST',
                            credentials: 'include',
                          });
                          
                          if (!response.ok) {
                            throw new Error('Failed to reset password');
                          }
                          
                          const result = await response.json();
                          
                          if (result.emailSent) {
                            toast({
                              title: "Password Reset",
                              description: "New password has been sent to the employee's email address",
                            });
                          } else {
                            toast({
                              title: "Password Reset",
                              description: `New temporary password: ${result.temporaryPassword}`,
                              duration: 10000,
                            });
                          }
                        } catch (error) {
                          toast({
                            title: "Error",
                            description: "Failed to reset password",
                            variant: "destructive",
                          });
                        }
                      }}
                    >
                      Reset Password & Send Email
                    </Button>
                  </div>
                </div>
              )}

              {user?.role === "master_admin" && (
                <div>
                  <Label htmlFor="edit-companyId">Company</Label>
                  <Select
                    value={editForm.watch("companyId")?.toString() || ""}
                    onValueChange={(value) => editForm.setValue("companyId", parseInt(value))}
                    disabled={user?.role === "company_view_only"}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a company" />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company: any) => (
                        <SelectItem key={company.id || company.companyId} value={(company.id || company.companyId)?.toString() || ""}>
                          {company.name || company.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label htmlFor="edit-role">Role</Label>
                <Select
                  value={editForm.watch("role")}
                  onValueChange={(value) => editForm.setValue("role", value as any)}
                  disabled={user?.role === "company_view_only"}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="employee">Employee</SelectItem>
                    <SelectItem value="company_view_only">Company View Only</SelectItem>
                    <SelectItem value="company_admin">Company Admin</SelectItem>
                    {user?.role === "master_admin" && (
                      <SelectItem value="master_admin">Master Admin</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between">
                <Label htmlFor="edit-active">Active Status</Label>
                <Switch
                  id="edit-active"
                  checked={editForm.watch("active")}
                  onCheckedChange={(checked) => editForm.setValue("active", checked)}
                  disabled={user?.role === "company_view_only"}
                />
              </div>

              {user?.role !== "company_view_only" && (
                <Button type="submit" className="w-full">
                  Update Employee
                </Button>
              )}
            </form>
          </DialogContent>
        </Dialog>

        <CertificateViewer
          employee={selectedEmployee}
          open={showCertificateViewer}
          onOpenChange={setShowCertificateViewer}
        />
        
        <AlertDialog open={!!deletingEmployee} onOpenChange={(open) => !open && setDeletingEmployee(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete {deletingEmployee?.firstName} {deletingEmployee?.lastName} ({deletingEmployee?.employeeNumber})
                and all associated data. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}