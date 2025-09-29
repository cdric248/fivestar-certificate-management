import { useCallback, memo, useState } from "react";
import { useCompanies } from "@/hooks/use-companies";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription as AlertDialogDesc, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Building2, Loader2, Plus, Pencil, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

interface Company {
  id?: number; // For editing existing companies
  companyId?: number; // From API response
  name?: string; // For editing existing companies
  companyName?: string; // From API response
  address: string | null;
  phone: string | null;
  headerColor: string | null;
  logoUrl: string | null;
  employeeCount?: number;
  certificateCount?: number;
}

const companyFormSchema = z.object({
  name: z.string().min(1, "Company name is required"),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  headerColor: z.string().nullable(),
  logo: z.any().optional(), // For file upload
});

type CompanyFormData = z.infer<typeof companyFormSchema>;

interface CompanyFormProps {
  company?: Company;
  onSubmit: (data: CompanyFormData, logo?: File) => Promise<void>;
  onClose: () => void;
}

function CompanyForm({ company, onSubmit, onClose }: CompanyFormProps) {
  const [previewLogo, setPreviewLogo] = useState<string | null>(company?.logoUrl || null);
  const [selectedLogo, setSelectedLogo] = useState<File | null>(null);

  const form = useForm<CompanyFormData>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      name: company?.name || company?.companyName || "",
      address: company?.address || null,
      phone: company?.phone || null,
      headerColor: company?.headerColor || null,
    },
  });

  const handleLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        // 5MB limit
        return;
      }
      setSelectedLogo(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (data: CompanyFormData) => {
    try {
      await onSubmit(data, selectedLogo || undefined);
      form.reset();
      setPreviewLogo(null);
      setSelectedLogo(null);
      onClose();
    } catch (error) {
      console.error('Form submission error:', error);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Company Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Address</FormLabel>
              <FormControl>
                <Input {...field} value={field.value || ""} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Phone</FormLabel>
              <FormControl>
                <Input {...field} value={field.value || ""} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="headerColor"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Header Color</FormLabel>
              <FormControl>
                <div className="flex gap-2 items-center">
                  <Input
                    {...field}
                    value={field.value || ""}
                    placeholder="#000000"
                  />
                  <Input
                    type="color"
                    className="w-12 h-10 p-1"
                    {...field}
                    value={field.value || "#000000"}
                    onChange={(e) => field.onChange(e.target.value)}
                  />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="space-y-2">
          <FormLabel>Company Logo</FormLabel>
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
                onChange={handleLogoChange}
                className="w-full"
              />
              <p className="text-sm text-muted-foreground">
                Upload a logo (max 5MB). Recommended dimensions: 120-200px width by 60-100px height (2:1 ratio), PNG format with transparent background.
              </p>
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button 
            type="button" 
            variant="outline" 
            onClick={() => {
              onClose();
              setPreviewLogo(null);
              setSelectedLogo(null);
              form.reset();
            }}
          >
            Cancel
          </Button>
          <Button type="submit">
            {company ? "Update" : "Create"} Company
          </Button>
        </div>
      </form>
    </Form>
  );
}

const CompanyRow = memo(({
  company,
  onEdit,
  onDelete
}: {
  company: Company;
  onEdit: (company: Company) => void;
  onDelete: (company: Company) => void;
}) => (
  <TableRow>
    <TableCell>
      <div className="flex items-center gap-2">
        <Avatar className="h-8 w-8">
          <AvatarImage src={company.logoUrl || undefined} alt={company.companyName || company.name} />
          <AvatarFallback className="bg-primary/10">
            {((company.companyName || company.name) && (company.companyName || company.name).length > 0) 
              ? (company.companyName || company.name).charAt(0).toUpperCase() 
              : '?'}
          </AvatarFallback>
        </Avatar>
        <span className="font-medium">{company.companyName || company.name || "Unnamed Company"}</span>
      </div>
    </TableCell>
    <TableCell>{company.address || "N/A"}</TableCell>
    <TableCell>{company.phone || "N/A"}</TableCell>
    <TableCell>
      {company.headerColor ? (
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded border shadow-sm"
            style={{
              backgroundColor: company.headerColor,
              border: '1px solid rgba(0,0,0,0.1)'
            }}
            title={company.headerColor}
          />
          <code className="text-sm bg-muted px-1 py-0.5 rounded">
            {company.headerColor}
          </code>
        </div>
      ) : (
        <span className="text-muted-foreground">Not set</span>
      )}
    </TableCell>
    <TableCell>{company.employeeCount || 0}</TableCell>
    <TableCell>{company.certificateCount || 0}</TableCell>
    <TableCell>
      <div className="flex gap-2">
        <Button variant="ghost" size="icon" onClick={() => onEdit(company)}>
          <Pencil className="h-4 w-4" />
        </Button>
        {(company.companyName || company.name) && (company.companyName || company.name) !== "Anytime Safety Services" && (
        <Button variant="ghost" size="icon" onClick={() => onDelete(company)}>
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
        )}
      </div>
    </TableCell>
  </TableRow>
));

CompanyRow.displayName = 'CompanyRow';

export default function CompaniesPage() {
  const queryClient = useQueryClient();
  const { companies, isLoading: isLoadingCompanies, createCompany, updateCompany, deleteCompany } = useCompanies();
  const { user } = useAuth();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [deletingCompany, setDeletingCompany] = useState<Company | null>(null);
  const { toast } = useToast();

  const handleEdit = useCallback((company: Company) => {
    setEditingCompany(company);
    setIsDialogOpen(true);
  }, []);

  const handleCreate = useCallback(async (data: CompanyFormData, logo?: File) => {
    try {
      const result = await createCompany(data);

      if (logo && result.company) {
        const formData = new FormData();
        formData.append('logo', logo);

        const response = await fetch(`/api/companies/${result.company.id}/logo`, {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        if (!response.ok) {
          throw new Error("Failed to upload logo");
        }

        // Invalidate the companies query to refresh the data
        await queryClient.invalidateQueries({ queryKey: ['/api/companies'] });
      }

      setIsDialogOpen(false);
      toast({
        title: "Success",
        description: "Company created successfully",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create company",
        variant: "destructive",
      });
    }
  }, [createCompany, queryClient, toast]);

  const handleUpdate = useCallback(async (data: CompanyFormData, logo?: File) => {
    if (!editingCompany) return;

    try {
      // First update company details
      await updateCompany({ 
        id: editingCompany.companyId || editingCompany.id, 
        data: {
          name: data.name,
          address: data.address,
          phone: data.phone,
          headerColor: data.headerColor,
        }
      });

      // Then handle logo upload if a new logo was selected
      if (logo) {
        const formData = new FormData();
        formData.append('logo', logo);

        const response = await fetch(`/api/companies/${editingCompany.companyId || editingCompany.id}/logo`, {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        if (!response.ok) {
          throw new Error("Failed to upload logo");
        }

        // Invalidate the companies query to refresh the data
        await queryClient.invalidateQueries({ queryKey: ['/api/companies'] });
      }

      setEditingCompany(null);
      setIsDialogOpen(false);
      toast({
        title: "Success",
        description: "Company updated successfully",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update company",
        variant: "destructive",
      });
    }
  }, [editingCompany, updateCompany, queryClient, toast]);

  const handleDelete = useCallback(async () => {
    if (deletingCompany) {
      try {
        await deleteCompany(deletingCompany.companyId || deletingCompany.id);
        setDeletingCompany(null);
      } catch (error) {
        console.error("Error deleting company:", error);
        // The error is now handled by the deleteCompany mutation in use-companies.ts
        // which already shows a toast with the error message
        setDeletingCompany(null);
      }
    }
  }, [deletingCompany, deleteCompany]);

  const handleDeleteClick = useCallback((company: Company) => {
    setDeletingCompany(company);
  }, []);

  const handleCloseDialog = useCallback(() => {
    setIsDialogOpen(false);
    setEditingCompany(null);
  }, []);

  if (isLoadingCompanies) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user || user.role !== "master_admin") {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">
          You do not have permission to view this page.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Companies</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => setEditingCompany(null)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Company
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingCompany ? "Edit" : "Add New"} Company
              </DialogTitle>
              <DialogDescription>
                {editingCompany
                  ? "Update the company details below."
                  : "Fill in the company details below to create a new company."}
              </DialogDescription>
            </DialogHeader>
            <CompanyForm
              company={editingCompany || undefined}
              onSubmit={editingCompany ? handleUpdate : handleCreate}
              onClose={handleCloseDialog}
            />
          </DialogContent>
        </Dialog>
      </div>

      <AlertDialog open={!!deletingCompany} onOpenChange={(open) => !open && setDeletingCompany(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDesc>
              This will permanently delete {deletingCompany?.name || deletingCompany?.companyName || "this company"}. You must first remove all employees assigned to this company. This action cannot be undone.
            </AlertDialogDesc>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingCompany(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Header Color</TableHead>
              <TableHead>Employees</TableHead>
              <TableHead>Certificates</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies?.map((company) => (
              <CompanyRow
                key={company.companyId || company.id}
                company={company}
                onEdit={handleEdit}
                onDelete={handleDeleteClick}
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}