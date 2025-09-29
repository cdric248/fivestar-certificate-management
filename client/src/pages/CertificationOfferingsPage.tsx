import { useState, useRef } from "react";
import { useCertificationOfferings } from "@/hooks/use-certification-offerings";
import { useUser } from "@/hooks/use-user";
import { useCompanies } from "@/hooks/use-companies";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import type { CertificationOffering, InsertCertificationOffering } from "@db/schema";
import { Loader2, Plus, ArrowUpDown, Pencil, Upload, Download, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

type SortField = "name" | "description" | "category" | "requirements" | "validityPeriod" | "companyName" | "createdAt";
type SortDirection = "asc" | "desc";

export default function CertificationOfferingsPage() {
  const { offerings, createOffering, updateOffering, importOfferings, deleteOffering, isLoading } = useCertificationOfferings();
  const { user } = useUser();
  const { companies, isLoading: isLoadingCompanies } = useCompanies();
  const { toast } = useToast();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingOffering, setEditingOffering] = useState<CertificationOffering | null>(null);
  const [deletingOffering, setDeletingOffering] = useState<CertificationOffering | null>(null);
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [searchQuery, setSearchQuery] = useState("");
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createForm = useForm<InsertCertificationOffering>();
  const editForm = useForm<InsertCertificationOffering>();

  const handleCreate = async (data: InsertCertificationOffering) => {
    try {
      await createOffering(data);
      setIsCreateDialogOpen(false);
      createForm.reset();
    } catch (error) {
      console.error(error);
    }
  };

  const handleEdit = async (data: InsertCertificationOffering) => {
    if (!editingOffering) return;

    try {
      await updateOffering({
        id: editingOffering.id,
        data: {
          name: data.name,
          description: data.description,
          category: data.category,
          validityPeriod: data.validityPeriod,
          requirements: data.requirements,
          companyId: data.companyId
        }
      });
      setEditingOffering(null);
      editForm.reset();
    } catch (error) {
      console.error(error);
    }
  };
  
  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setIsImporting(true);
    setImportProgress(0);
    
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      await importOfferings(formData, (progress) => {
        setImportProgress(progress);
      });
      
      setIsImportDialogOpen(false);
      toast({
        title: "Import successful",
        description: "Certification offerings were imported successfully",
      });
    } catch (error) {
      console.error(error);
      toast({
        title: "Import failed",
        description: error instanceof Error ? error.message : "Failed to import certification offerings",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };
  
  const handleExportTemplate = () => {
    // Use the server API endpoint to get the template
    window.open('/api/certification-offerings/template', '_blank');
  };

  const handleDelete = async () => {
    if (!deletingOffering) return;
    
    try {
      await deleteOffering(deletingOffering.id);
      setDeletingOffering(null);
    } catch (error) {
      console.error("Failed to delete offering:", error);
    }
  };

  const getSortIcon = (field: SortField) => {
    const isSorted = sortField === field;
    return isSorted ? (
      <ArrowUpDown className={`ml-2 h-4 w-4 ${sortDirection === 'asc' ? 'rotate-180' : ''}`} />
    ) : <ArrowUpDown className="ml-2 h-4 w-4 opacity-50" />;
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const sortedOfferings = [...(offerings || [])].sort((a, b) => {
    const direction = sortDirection === "asc" ? 1 : -1;

    switch (sortField) {
      case "name":
        return direction * ((a.name || '').localeCompare(b.name || ''));
      case "description":
        return direction * ((a.description || '').localeCompare(b.description || ''));
      case "category":
        return direction * ((a.category || '').localeCompare(b.category || ''));
      case "requirements":
        return direction * ((a.requirements || '').localeCompare(b.requirements || ''));
      case "validityPeriod":
        return direction * ((a.validityPeriod || 0) - (b.validityPeriod || 0));
      case "companyName":
        return direction * ((a.companyName || '').localeCompare(b.companyName || ''));
      case "createdAt":
        return direction * (new Date(a.createdAt || new Date()).getTime() - new Date(b.createdAt || new Date()).getTime());
      default:
        return 0;
    }
  }).filter((offering) => {
    if (!offering || !offering.name) return false;
    
    const searchLower = searchQuery.toLowerCase();
    return (offering.name || '').toLowerCase().includes(searchLower) ||
           (offering.description || '').toLowerCase().includes(searchLower) ||
           (offering.requirements || '').toLowerCase().includes(searchLower);
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Certification Offerings</h1>
          <p className="text-muted-foreground">
            Manage available certification types that can be assigned to employees
          </p>
        </div>
        <div className="flex gap-2">
          {(user?.role === "master_admin" || user?.role === "company_admin") && (
            <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <Upload className="h-4 w-4 mr-2" />
                  Import
                </Button>
              </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Import Certification Offerings</DialogTitle>
                <DialogDescription>
                  Upload a CSV file to import multiple certification offerings at once.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="flex justify-between items-center mb-2">
                  <Button 
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      window.open('/api/certification-offerings/template', '_blank');
                    }}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Download Template
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="import-file">Choose CSV File</Label>
                  <Input
                    id="import-file"
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleImportFile}
                    disabled={isImporting}
                  />
                </div>
                {isImporting && (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">Importing...</span>
                      <span className="text-sm font-medium">{importProgress}%</span>
                    </div>
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-primary rounded-full transition-all duration-300"
                        style={{ width: `${importProgress}%` }} 
                      />
                    </div>
                  </div>
                )}
                <div className="flex justify-between">
                  <Button 
                    variant="outline"
                    onClick={handleExportTemplate}
                    disabled={isImporting}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Download Template
                  </Button>
                </div>
              </div>
            </DialogContent>
            </Dialog>
          )}
          
          {(user?.role === "master_admin" || user?.role === "company_admin") && (
            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Offering
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Certification Offering</DialogTitle>
              </DialogHeader>
              <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
                {user?.role === "master_admin" && (
                  <div className="space-y-2">
                    <Label htmlFor="companyId">Company</Label>
                    <Select
                      onValueChange={(value) => {
                        if (value === "null") {
                          createForm.setValue("companyId", null);
                        } else {
                          createForm.setValue("companyId", parseInt(value));
                        }
                      }}
                      defaultValue={"null"}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a company (optional)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="null">Global (All Companies)</SelectItem>
                        {!isLoadingCompanies && companies?.map((company) => (
                          <SelectItem key={company.companyId} value={company.companyId.toString()}>
                            {company.companyName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Leave empty to make this offering available to all companies
                    </p>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    {...createForm.register("name")}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    {...createForm.register("description")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category</Label>
                  <Input
                    id="category"
                    {...createForm.register("category")}
                    placeholder="e.g., Safety, Technical, Compliance"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="validityPeriod">Validity Period (days)</Label>
                  <Input
                    id="validityPeriod"
                    type="number"
                    min="1"
                    {...createForm.register("validityPeriod", { valueAsNumber: true })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="requirements">Requirements</Label>
                  <Textarea
                    id="requirements"
                    {...createForm.register("requirements")}
                  />
                </div>
                {user?.role === 'master_admin' && (
                  <div className="space-y-2">
                    <Label htmlFor="companyId">Company (Optional)</Label>
                    <Select
                      onValueChange={(value) => {
                        if (value === "null") {
                          createForm.setValue("companyId", null);
                        } else {
                          createForm.setValue("companyId", parseInt(value));
                        }
                      }}
                      defaultValue="null">
                      <SelectTrigger>
                        <SelectValue placeholder="Select a company (leave empty for global)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="null">Global (All Companies)</SelectItem>
                        {!isLoadingCompanies && companies?.map((company) => (
                          <SelectItem key={company.companyId} value={company.companyId.toString()}>
                            {company.companyName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <Button type="submit" className="w-full">
                  Create Offering
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          )}
        </div>

        <Dialog 
          open={editingOffering !== null} 
          onOpenChange={(open) => !open && setEditingOffering(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Certification Offering</DialogTitle>
            </DialogHeader>
            <form onSubmit={editForm.handleSubmit(handleEdit)} className="space-y-4">
              {user?.role === "master_admin" && (
                <div className="space-y-2">
                  <Label htmlFor="edit-companyId">Company</Label>
                  <Select
                    onValueChange={(value) => {
                      if (value === "null") {
                        editForm.setValue("companyId", null);
                      } else {
                        editForm.setValue("companyId", parseInt(value));
                      }
                    }}
                    defaultValue={editingOffering?.companyId ? editingOffering.companyId.toString() : "null"}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a company (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="null">Global (All Companies)</SelectItem>
                      {!isLoadingCompanies && companies?.map((company) => (
                        <SelectItem key={company.companyId} value={company.companyId.toString()}>
                          {company.companyName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Leave empty to make this offering available to all companies
                  </p>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  {...editForm.register("name")}
                  required
                  defaultValue={editingOffering?.name}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Description</Label>
                <Textarea
                  id="edit-description"
                  {...editForm.register("description")}
                  defaultValue={editingOffering?.description || ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-category">Category</Label>
                <Input
                  id="edit-category"
                  {...editForm.register("category")}
                  defaultValue={editingOffering?.category || ""}
                  placeholder="e.g., Safety, Technical, Compliance"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-validityPeriod">Validity Period (days)</Label>
                <Input
                  id="edit-validityPeriod"
                  type="number"
                  min="1"
                  {...editForm.register("validityPeriod", { valueAsNumber: true })}
                  defaultValue={editingOffering?.validityPeriod || ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-requirements">Requirements</Label>
                <Textarea
                  id="edit-requirements"
                  {...editForm.register("requirements")}
                  defaultValue={editingOffering?.requirements || ""}
                />
              </div>

              <Button type="submit" className="w-full">
                Save Changes
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Input
            placeholder="Search offerings..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {user?.role === 'master_admin' && (
                <TableHead
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => handleSort('companyName')}
                >
                  <div className="flex items-center">
                    Company
                    {getSortIcon('companyName')}
                  </div>
                </TableHead>
              )}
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
                onClick={() => handleSort('description')}
              >
                <div className="flex items-center">
                  Description
                  {getSortIcon('description')}
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort('category')}
              >
                <div className="flex items-center">
                  Category
                  {getSortIcon('category')}
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort('validityPeriod')}
              >
                <div className="flex items-center">
                  Validity Period
                  {getSortIcon('validityPeriod')}
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort('requirements')}
              >
                <div className="flex items-center">
                  Requirements
                  {getSortIcon('requirements')}
                </div>
              </TableHead>
              <TableHead
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => handleSort('createdAt')}
              >
                <div className="flex items-center">
                  Created At
                  {getSortIcon('createdAt')}
                </div>
              </TableHead>
              <TableHead className="w-[100px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedOfferings.map((offering) => (
              <TableRow key={offering.id}>
                {user?.role === 'master_admin' && (
                  <TableCell>
                    {offering.companyName ? 
                      <span className="font-medium">{offering.companyName}</span> : 
                      <span className="text-muted-foreground">Global</span>
                    }
                  </TableCell>
                )}
                <TableCell className="font-medium">{offering.name || "-"}</TableCell>
                <TableCell>{offering.description || "-"}</TableCell>
                <TableCell>{offering.category || "-"}</TableCell>
                <TableCell>{offering.validityPeriod ? `${offering.validityPeriod} days` : "-"}</TableCell>
                <TableCell>{offering.requirements || "-"}</TableCell>
                <TableCell>{offering.createdAt ? format(new Date(offering.createdAt), 'PP') : "-"}</TableCell>
                <TableCell>
                  {(user?.role === "master_admin" || user?.role === "company_admin") && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingOffering(offering);
                          editForm.reset({
                            name: offering.name || '',
                            description: offering.description || '',
                            category: offering.category || '',
                            validityPeriod: offering.validityPeriod || null,
                            requirements: offering.requirements || '',
                            companyId: offering.companyId || null
                          });
                        }}
                        title="Edit certification offering"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletingOffering(offering)}
                        title="Delete certification offering"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {sortedOfferings.length === 0 && (
              <TableRow>
                <TableCell colSpan={user?.role === 'master_admin' ? 8 : 7} className="text-center py-4 text-muted-foreground">
                  No certification offerings found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingOffering} onOpenChange={() => setDeletingOffering(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Certification Offering</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deletingOffering?.name}"? This action cannot be undone.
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