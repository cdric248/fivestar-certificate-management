import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { FileSignature, UploadCloud, Trash2 } from "lucide-react";
import { useSystemSettings } from "@/hooks/use-system-settings";

export function SignatureUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const { toast } = useToast();
  const { settings, updateSetting } = useSystemSettings();

  // Check if we already have a signature timestamp to display info
  const signatureInfo = settings['signature_file_info'];
  
  // Function to handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      // Check if the file is an image
      if (!selectedFile.type.startsWith("image/")) {
        toast({
          title: "Invalid file type",
          description: "Please select an image file (JPEG, PNG, etc.)",
          variant: "destructive",
        });
        return;
      }

      // Check file size (max 2MB)
      if (selectedFile.size > 2 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "The signature image must be less than 2MB",
          variant: "destructive",
        });
        return;
      }

      setFile(selectedFile);
      
      // Create a preview URL for the image
      const objectUrl = URL.createObjectURL(selectedFile);
      setPreviewUrl(objectUrl);
    }
  };

  // Function to upload the signature
  const handleUpload = async () => {
    if (!file) {
      toast({
        title: "No file selected",
        description: "Please select a signature image to upload",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("signatureFile", file);

      const response = await fetch("/api/system-settings/signature", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const result = await response.json();

      if (result.ok) {
        // Update the signature_file_info setting with timestamp
        await updateSetting({
          key: 'signature_file_info',
          value: {
            filename: result.filename,
            uploadedAt: new Date().toISOString(),
            originalName: file.name
          },
        });

        toast({
          title: "Signature uploaded",
          description: "The signature has been uploaded successfully",
        });
      } else {
        throw new Error(result.message || "Failed to upload signature");
      }
    } catch (error) {
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Failed to upload signature",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      setFile(null);
      setPreviewUrl(null);
    }
  };

  // Function to delete the current signature
  const handleDelete = async () => {
    if (!signatureInfo) return;
    
    try {
      const response = await fetch("/api/system-settings/signature", {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const result = await response.json();

      if (result.ok) {
        // Clear the signature_file_info setting
        await updateSetting({
          key: 'signature_file_info',
          value: null,
        });

        toast({
          title: "Signature deleted",
          description: "The signature has been removed successfully",
        });
      } else {
        throw new Error(result.message || "Failed to delete signature");
      }
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : "Failed to delete signature",
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileSignature className="h-5 w-5" />
          Signature Upload
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Upload a signature image that will appear on all certificates. 
          For best results, use a transparent PNG file with a dark signature on a transparent background.
        </p>

        {signatureInfo && (
          <div className="p-4 bg-muted rounded-md">
            <p className="text-sm font-medium">Current signature</p>
            <p className="text-xs text-muted-foreground mt-1">
              Filename: {signatureInfo.originalName || signatureInfo.filename}
            </p>
            <p className="text-xs text-muted-foreground">
              Uploaded: {new Date(signatureInfo.uploadedAt).toLocaleString()}
            </p>
            <Button 
              variant="destructive" 
              size="sm" 
              className="mt-2"
              onClick={handleDelete}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Remove
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <input
            type="file"
            id="signatureFile"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <label
            htmlFor="signatureFile"
            className="flex cursor-pointer items-center justify-center rounded-md border border-dashed p-4 transition-colors hover:bg-muted/50"
          >
            <div className="flex flex-col items-center space-y-2 text-center">
              <UploadCloud className="h-10 w-10 text-muted-foreground" />
              <div className="text-sm font-medium">
                Click to select signature image
              </div>
              <div className="text-xs text-muted-foreground">
                PNG, JPG or GIF (max 2MB)
              </div>
            </div>
          </label>
        </div>

        {previewUrl && (
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground mb-2">Preview:</p>
            <div className="bg-background p-4 flex justify-center items-center">
              <img
                src={previewUrl}
                alt="Signature preview"
                className="max-h-24 max-w-full object-contain"
              />
            </div>
            <p className="text-xs mt-2 truncate">
              {file?.name} ({Math.round(file?.size || 0 / 1024)} KB)
            </p>
          </div>
        )}

        <div className="flex justify-end">
          <Button
            onClick={handleUpload}
            disabled={!file || uploading}
          >
            {uploading ? (
              <>
                <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent"></span>
                Uploading...
              </>
            ) : (
              <>Upload Signature</>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}