import { useState } from "react";
import { useCompanies } from "@/hooks/use-companies";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useForm } from "react-hook-form";
import type { InsertCompany } from "@db/schema";
import { Loader2, Plus, Phone, MapPin, Building2, Edit, Trash2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useUser } from "@/hooks/use-user";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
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

interface CompanyFormData extends InsertCompany {
  logo?: FileList;
}

export default function CompanyPage() {
  const queryClient = useQueryClient();
  const { companies, createCompany, deleteCompany, isLoading, refetch } = useCompanies();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const { user } = useUser();
  const form = useForm<CompanyFormData>();
  const editForm = useForm<CompanyFormData>();
  const { toast } = useToast();
  const [isUpdating, setIsUpdating] = useState(false);
  const [previewLogo, setPreviewLogo] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [companyToDelete, setCompanyToDelete] = useState<Company | null>(null);

  const handleSubmit = async (data: CompanyFormData) => {
    try {
      // Create company first
      const companyResult = await createCompany({
        name: data.name,
        address: data.address,
        phone: data.phone
      });

      const company = companyResult.company;

      // If there's a logo file, upload it
      if (data.logo?.[0] && company) {
        const formData = new FormData();
        formData.append('logo', data.logo[0]);

        const response = await fetch(`/api/companies/${company.id}/logo`, {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        if (!response.ok) {
          throw new Error("Failed to upload logo");
        }
      }

      setIsDialogOpen(false);
      form.reset();
      setPreviewLogo(null);
      await refetch();
    } catch (error) {
      console.error(error);
      toast({
        title: "Error",
        description: "Failed to create company",
        variant: "destructive",
      });
    }
  };

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleEditSubmit = async (data: CompanyFormData) => {
    if (!editingCompany) return;
    setIsUpdating(true);

    try {
      const response = await fetch(`/api/companies/${editingCompany.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name: data.name,
          address: data.address,
          phone: data.phone,
          headerColor: editingCompany.headerColor,
          logoUrl: editingCompany.logoUrl,
        })
      });

      const responseData = await response.json();

      if (!response.ok) {
        throw new Error(responseData.message || 'Failed to update company');
      }

      // Wait for the refetch to complete before closing the dialog
      await refetch();

      // Close dialog and reset form
      setEditDialogOpen(false);
      setEditingCompany(null);
      editForm.reset();

      toast({
        title: "Success",
        description: "Company updated successfully",
      });
    } catch (error) {
      console.error('Error updating company:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update company",
        variant: "destructive",
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleLogoUpload = async (companyId: number, file: File) => {
    try {
      console.log("Uploading logo for company ID:", companyId);
      
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Logo must be less than 5MB",
          variant: "destructive",
        });
        return;
      }
      
      const formData = new FormData();
      formData.append('logo', file);

      const response = await fetch(`/api/companies/${companyId}/logo`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      let data;
      try {
        data = await response.json();
      } catch (e) {
        console.error("Failed to parse response:", e);
        throw new Error("Server returned an invalid response");
      }

      if (!response.ok) {
        throw new Error(data.message || 'Failed to upload logo');
      }

      // Force a refetch of company data to show the new logo
      await refetch();
      
      toast({
        title: "Success",
        description: "Logo updated successfully",
      });
    } catch (error) {
      console.error('Error uploading logo:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to upload logo",
        variant: "destructive",
      });
    }
  };

  const handleHeaderColorChange = async (companyId: number, color: string) => {
    try {
      const response = await fetch(`/api/companies/${companyId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name: editingCompany!.name,
          address: editingCompany!.address || null,
          phone: editingCompany!.phone || null,
          headerColor: color,
          logoUrl: editingCompany!.logoUrl,
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update header color');
      }

      await queryClient.invalidateQueries({ queryKey: ['/api/companies'] });
      toast({
        title: "Success",
        description: "Header color updated successfully",
      });
    } catch (error) {
      console.error('Error updating header color:', error);
      toast({
        title: "Error",
        description: "Failed to update header color",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!companyToDelete) return;

    try {
      await deleteCompany(companyToDelete.id);
      setCompanyToDelete(null);
      setDeleteDialogOpen(false);
    } catch (error) {
      console.error('Error deleting company:', error);
      toast({
        title: "Error",
        description: "Failed to delete company",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const handleEditClick = (company: Company) => {
    setEditingCompany(company);
    setEditDialogOpen(true);
    editForm.reset({
      name: company.name,
      address: company.address || '',
      phone: company.phone || ''
    });
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Companies</h1>
        <Dialog open={isDialogOpen} onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) {
            setPreviewLogo(null);
            form.reset();
          }
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Company
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Company</DialogTitle>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Company Name</Label>
                <Input
                  id="name"
                  {...form.register("name")}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">Address</Label>
                <Input
                  id="address"
                  {...form.register("address")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  type="tel"
                  {...form.register("phone")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="logo">Company Logo</Label>
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 flex items-center justify-center bg-muted rounded">
                    {previewLogo ? (
                      <img
                        src={previewLogo}
                        alt="Logo preview"
                        className="h-full w-full object-contain rounded"
                      />
                    ) : (
                      <Building2 className="h-10 w-10 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <Input
                      type="file"
                      accept="image/*"
                      id="logo"
                      {...form.register("logo")}
                      onChange={handleLogoChange}
                    />
                    <p className="text-sm text-muted-foreground">
                      Upload a logo (max 5MB)
                    </p>
                  </div>
                </div>
              </div>
              <Button type="submit" className="w-full">
                Create Company
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Company Details</DialogTitle>
          </DialogHeader>
          <form onSubmit={editForm.handleSubmit(handleEditSubmit)} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Company Name</Label>
              <Input
                id="edit-name"
                {...editForm.register("name")}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-address">Address</Label>
              <Input
                id="edit-address"
                {...editForm.register("address")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-phone">Phone</Label>
              <Input
                id="edit-phone"
                type="tel"
                {...editForm.register("phone")}
              />
            </div>
            {editingCompany && (
              <div className="space-y-2">
                <Label htmlFor={`edit-logo-${editingCompany.id}`}>Company Logo</Label>
                <div className="flex items-center gap-4">
                  {editingCompany.logoUrl ? (
                    <img
                      src={editingCompany.logoUrl}
                      alt={`${editingCompany.name} logo`}
                      className="h-20 w-20 object-contain rounded"
                    />
                  ) : (
                    <div className="h-20 w-20 flex items-center justify-center bg-muted rounded">
                      <Building2 className="h-10 w-10 text-muted-foreground" />
                    </div>
                  )}
                  <div className="flex flex-col gap-2">
                    <Input
                      type="file"
                      accept="image/*"
                      id={`edit-logo-${editingCompany.id}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleLogoUpload(editingCompany.id, file);
                        }
                      }}
                    />
                    <p className="text-sm text-muted-foreground">
                      Upload a new logo (max 5MB). Recommended dimensions: 120-200px width by 60-100px height (2:1 ratio), PNG format with transparent background.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Header Color</Label>
              <div className="flex items-center gap-4">
                <Input
                  type="color"
                  defaultValue={editingCompany?.headerColor || '#ffffff'}
                  className="h-10 w-20 p-1"
                  onChange={(e) => editingCompany && handleHeaderColorChange(editingCompany.id, e.target.value)}
                />
                <span className="text-sm text-muted-foreground">
                  Choose a color for the company header
                </span>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isUpdating}>
              {isUpdating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Company Name</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Employees</TableHead>
              <TableHead>Certificates</TableHead>
              {user?.role === 'master_admin' && (
                <TableHead>Actions</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies?.map((company) => (
              <TableRow key={company.id}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-3">
                    {company.logoUrl ? (
                      <img
                        src={company.logoUrl}
                        alt={`${company.name} logo`}
                        className="h-8 w-8 object-contain rounded"
                      />
                    ) : null}
                    {company.name}
                  </div>
                </TableCell>
                <TableCell>
                  {company.address && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      {company.address}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {company.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      {company.phone}
                    </div>
                  )}
                </TableCell>
                <TableCell>{company.employeeCount}</TableCell>
                <TableCell>{company.certificateCount}</TableCell>
                {user?.role === 'master_admin' && (
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditClick(company)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setCompanyToDelete(company);
                          setDeleteDialogOpen(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the company
              "{companyToDelete?.name}" and all associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setCompanyToDelete(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}