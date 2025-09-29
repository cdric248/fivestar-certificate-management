import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/hooks/use-user";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Plus, Pencil, Users, BookOpen, Play, FileQuestion, UserPlus, Trash2, Search, Check, ChevronsUpDown, FileText, Calendar, Download } from "lucide-react";
import { ChunkedUploader } from "@/lib/chunkedUpload";
import { useToast } from "@/hooks/use-toast";
import { useAllEmployees } from "@/hooks/use-employees";
import type { Employee } from "@/hooks/use-employees";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";

interface Course {
  id: number;
  title: string;
  description: string;
  videoPath: string;
  videoUrl: string;
  minWatchPercent: number;
  passScorePercent: number;
  durationSeconds: number;
  createdAt: string;
  companyId: number;
}

interface Question {
  id?: number;
  qtype: "mcq_single" | "mcq_multi" | "true_false";
  prompt: string;
  options?: string[];
  correctAnswers: number[] | boolean;
  explanation?: string;
}

interface Assignment {
  id: number;
  userId: number;
  courseId: number;
  status: string;
  assignedAt: string;
  dueAt?: string;
  userFirstName: string;
  userLastName: string;
  userEmail: string;
  courseTitle: string;
}

export default function AdminCourses() {
  const { user } = useUser();
  const { employees, isLoading: isLoadingEmployees } = useAllEmployees();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // State management
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isQuestionsDialogOpen, setIsQuestionsDialogOpen] = useState(false);
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<number[]>([]);
  const [selectAllCompanies, setSelectAllCompanies] = useState(false);
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [useChunkedUpload, setUseChunkedUpload] = useState(true);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [deletingQuestionId, setDeletingQuestionId] = useState<number | null>(null);
  const [activeQuestionTab, setActiveQuestionTab] = useState("existing");
  const [isAssignmentsDialogOpen, setIsAssignmentsDialogOpen] = useState(false);
  const [selectedCourseForAssignments, setSelectedCourseForAssignments] = useState<Course | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isEmployeeSearchOpen, setIsEmployeeSearchOpen] = useState(false);
  const [isEmailUpdateDialogOpen, setIsEmailUpdateDialogOpen] = useState(false);
  const [pendingEmailUpdate, setPendingEmailUpdate] = useState<{employee: Employee, email: string} | null>(null);
  const [unassigningAssignmentId, setUnassigningAssignmentId] = useState<number | null>(null);
  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [reportStartDate, setReportStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    return date.toISOString().split('T')[0];
  });
  const [reportEndDate, setReportEndDate] = useState(() => {
    const date = new Date();
    return date.toISOString().split('T')[0];
  });
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportData, setReportData] = useState<any>(null);

  // Forms
  const courseForm = useForm({
    defaultValues: {
      title: "",
      description: "",
      videoFile: null as File | null,
      videoUrl: "",
      minWatchPercent: 90,
      passScorePercent: 80,
      durationSeconds: 0,
      companyIds: [] as number[],
      allCompanies: false,
    },
  });

  const questionForm = useForm({
    defaultValues: {
      qtype: "mcq_single" as "mcq_single" | "mcq_multi" | "true_false",
      prompt: "",
      options: ["", "", "", ""],
      correctAnswers: [] as number[] | boolean,
      explanation: "",
    },
  });

  const assignForm = useForm({
    defaultValues: {
      employeeNumber: "",
      email: "",
      dueAt: "",
    },
  });

  // API Queries
  const { data: courses = [], isLoading: isLoadingCourses } = useQuery({
    queryKey: ["lms-courses"],
    queryFn: async () => {
      const response = await fetch("/api/lms/courses", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch courses");
      const data = await response.json();
      return data.courses;
    },
  });

  const { data: companies = [] } = useQuery({
    queryKey: ["companies"],
    queryFn: async () => {
      const response = await fetch("/api/companies", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch companies");
      const data = await response.json();
      return data.companies || data; // Handle both possible response structures
    },
    enabled: user?.role === "master_admin",
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ["lms-assignments"],
    queryFn: async () => {
      const response = await fetch("/api/lms/assignments", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch assignments");
      const data = await response.json();
      return data.assignments;
    },
  });

  const { data: questions = [] } = useQuery({
    queryKey: ["lms-questions", selectedCourse?.id],
    queryFn: async () => {
      if (!selectedCourse) return [];
      // First get the quiz for this course
      const quizResponse = await fetch(`/api/lms/courses/${selectedCourse.id}/quiz`, {
        method: "POST",
        credentials: "include",
      });
      if (!quizResponse.ok) return [];
      const quizData = await quizResponse.json();
      
      // Then get questions for the quiz
      const questionsResponse = await fetch(`/api/lms/quizzes/${quizData.quiz.id}/questions`, {
        credentials: "include",
      });
      if (!questionsResponse.ok) return [];
      const questionsData = await questionsResponse.json();
      return questionsData.questions || [];
    },
    enabled: !!selectedCourse,
  });

  // Fetch assignments for selected course
  const { data: courseAssignments = [], isLoading: assignmentsLoading } = useQuery({
    queryKey: ["lms-course-assignments", selectedCourseForAssignments?.id],
    queryFn: async () => {
      if (!selectedCourseForAssignments) return [];
      const response = await fetch(`/api/lms/assignments?courseId=${selectedCourseForAssignments.id}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch course assignments");
      const data = await response.json();
      return data.assignments;
    },
    enabled: !!selectedCourseForAssignments,
  });

  // Fetch assignment count for course being deleted
  const { data: deletingCourseAssignments = [], isLoading: deletingAssignmentsLoading } = useQuery({
    queryKey: ["lms-course-assignments", deletingCourse?.id],
    queryFn: async () => {
      if (!deletingCourse) return [];
      const response = await fetch(`/api/lms/assignments?courseId=${deletingCourse.id}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch course assignments");
      const data = await response.json();
      return data.assignments;
    },
    enabled: !!deletingCourse,
  });

  // API Mutations
  const createCourseMutation = useMutation({
    mutationFn: async (data: any) => {
      console.log("Making API request with data:", data);
      const response = await fetch("/api/lms/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      console.log("API response status:", response.status);
      if (!response.ok) {
        const errorText = await response.text();
        console.error("API error response:", errorText);
        throw new Error(errorText || "Failed to create course");
      }
      const result = await response.json();
      console.log("API response data:", result);
      return result;
    },
  });

  const updateCourseMutation = useMutation({
    mutationFn: async ({ id, ...data }: any) => {
      const response = await fetch(`/api/lms/courses/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error("Failed to update course");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lms-courses"] });
      setEditingCourse(null);
      courseForm.reset();
      toast({ title: "Course updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error updating course", description: error.message, variant: "destructive" });
    },
  });

  const deleteCourseMutation = useMutation({
    mutationFn: async (courseId: number) => {
      const response = await fetch(`/api/lms/courses/${courseId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to delete course");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lms-courses"] });
      setDeletingCourse(null);
      toast({ title: "Course deleted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error deleting course", description: error.message, variant: "destructive" });
    },
  });

  const addQuestionMutation = useMutation({
    mutationFn: async ({ courseId, questions }: { courseId: number; questions: Question[] }) => {
      // First ensure quiz exists
      const quizResponse = await fetch(`/api/lms/courses/${courseId}/quiz`, {
        method: "POST",
        credentials: "include",
      });
      if (!quizResponse.ok) throw new Error("Failed to create quiz");
      const quizData = await quizResponse.json();

      // Add questions to quiz
      const response = await fetch(`/api/lms/quizzes/${quizData.quiz.id}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ questions }),
      });
      if (!response.ok) throw new Error("Failed to add questions");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lms-questions"] });
      questionForm.reset();
      toast({ title: "Question added successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error adding question", description: error.message, variant: "destructive" });
    },
  });

  const updateQuestionMutation = useMutation({
    mutationFn: async ({ questionId, questionData }: { questionId: number; questionData: Question }) => {
      const response = await fetch(`/api/lms/questions/${questionId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(questionData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Failed to update question");
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lms-questions"] });
      toast({ title: "Success", description: "Question updated successfully" });
      setEditingQuestion(null);
      setActiveQuestionTab("existing");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update question",
        variant: "destructive",
      });
    },
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: async (questionId: number) => {
      const response = await fetch(`/api/lms/questions/${questionId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Failed to delete question");
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lms-questions"] });
      toast({ title: "Success", description: "Question deleted successfully" });
      setDeletingQuestionId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete question",
        variant: "destructive",
      });
    },
  });

  const assignCourseMutation = useMutation({
    mutationFn: async (data: any) => {
      console.log("Assigning course with data:", data);
      const response = await fetch("/api/lms/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      
      console.log("Assignment response status:", response.status);
      const result = await response.json();
      console.log("Assignment response data:", result);
      
      if (!response.ok) {
        throw new Error(result.error || "Failed to assign course");
      }
      return result;
    },
    onSuccess: (data) => {
      console.log("Assignment successful:", data);
      queryClient.invalidateQueries({ queryKey: ["lms-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["lms-my-assignments"] });
      // Invalidate course-specific assignments query
      queryClient.invalidateQueries({ queryKey: ["lms-course-assignments", selectedCourseForAssignments?.id] });
      // Reset form after successful assignment
      assignForm.reset();
      setSelectedEmployee(null);
      toast({ title: "Course assigned successfully" });
    },
    onError: (error: any) => {
      console.error("Assignment error:", error);
      toast({
        title: "Assignment Failed",
        description: error.message || "Failed to assign course",
        variant: "destructive",
      });
    },
  });

  const updateEmployeeEmailMutation = useMutation({
    mutationFn: async ({ employeeId, email }: { employeeId: number; email: string }) => {
      const response = await fetch(`/api/employees/${employeeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email }),
      });
      
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Failed to update employee email");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "Employee email updated successfully" });
    },
    onError: (error: any) => {
      toast({
        title: "Update Failed",
        description: error.message || "Failed to update employee email",
        variant: "destructive",
      });
    },
  });

  // CSV export utility
  const generateCSVReport = (reportData: any) => {
    const headers = [
      'Course Title',
      'Company Name', 
      'Employee Number',
      'First Name',
      'Last Name',
      'Completed Date',
      'Number of Attempts',
      'Score Percent',
      'Result'
    ];
    
    let csvContent = headers.join(',') + '\n';
    
    reportData.report.forEach((course: any) => {
      course.employees.forEach((employee: any) => {
        const row = [
          `"${course.courseTitle}"`,
          `"${course.companyName}"`,
          employee.employeeNumber,
          `"${employee.firstName}"`,
          `"${employee.lastName}"`,
          new Date(employee.completedAt).toLocaleDateString(),
          employee.attempts,
          employee.scorePercent,
          employee.passed ? 'Pass' : 'Fail'
        ];
        csvContent += row.join(',') + '\n';
      });
    });
    
    return csvContent;
  };

  // Report handler
  const handleGenerateReport = async () => {
    if (!reportStartDate || !reportEndDate) {
      toast({ title: "Error", description: "Please select both start and end dates", variant: "destructive" });
      return;
    }

    setIsGeneratingReport(true);
    try {
      const response = await fetch(`/api/lms/completion-report?startDate=${reportStartDate}&endDate=${reportEndDate}`, {
        credentials: "include",
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to generate report");
      }
      
      const data = await response.json();
      setReportData(data);
      toast({ title: "Report generated successfully" });
    } catch (error: any) {
      toast({ title: "Error generating report", description: error.message, variant: "destructive" });
    } finally {
      setIsGeneratingReport(false);
    }
  };

  // Handlers
  const handleCreateCourse = async (data: any) => {
    // Synchronous guard to prevent duplicate submissions
    if (isSubmitting || createCourseMutation.isPending || isUploadingVideo) {
      return;
    }

    setIsSubmitting(true);

    try {
      console.log("Form submission data:", data);
      console.log("User role:", user?.role);
      console.log("Selected company IDs:", selectedCompanyIds);
      
      // Ensure at least one company is selected
      if (user?.role === "master_admin" && (!data.companyIds || data.companyIds.length === 0)) {
        console.log("Validation failed: No companies selected");
        toast({ 
          title: "Error", 
          description: "Please select at least one company for this course", 
          variant: "destructive" 
        });
        return;
      }

      // Validate that either video file or external URL is provided
      if (!selectedVideoFile && !data.videoUrl) {
        console.log("Validation failed: No video file or URL provided");
        toast({ 
          title: "Error", 
          description: "Please upload a video file or provide an external video URL", 
          variant: "destructive" 
        });
        return;
      }

      console.log("Validation passed, proceeding with course creation...");

      const courseData = {
        ...data,
        // For company_admin users, use their companyId
        companyIds: user?.role === "master_admin" ? data.companyIds : [user?.companyId],
        allCompanies: user?.role === "master_admin" ? data.allCompanies : false,
      };

      console.log("Course data before file upload:", courseData);

      // If there's a file to upload, handle it separately
      if (selectedVideoFile) {
        setIsUploadingVideo(true);
        setUploadProgress(0);
        console.log("Starting video upload:", selectedVideoFile.name, "Size:", selectedVideoFile.size);
        
        let uploadResult;
        
        if (useChunkedUpload && selectedVideoFile.size > 10 * 1024 * 1024) { // Use chunked upload for files > 10MB
          console.log("Using chunked upload for large file");
          uploadResult = await ChunkedUploader.uploadVideo({
            file: selectedVideoFile,
            onProgress: (progress) => {
              setUploadProgress(progress);
              console.log(`Upload progress: ${progress.toFixed(1)}%`);
            }
          });
          
          if (!uploadResult.success) {
            throw new Error(uploadResult.error || 'Chunked upload failed');
          }
          
          courseData.videoPath = uploadResult.videoPath;
        } else {
          // Fallback to regular upload for smaller files
          console.log("Using regular upload for small file");
          const formData = new FormData();
          formData.append("video", selectedVideoFile);
          
          const uploadResponse = await fetch("/api/lms/upload-video", {
            method: "POST",
            credentials: "include",
            body: formData,
          });
          
          if (!uploadResponse.ok) {
            const errorText = await uploadResponse.text();
            throw new Error(`Upload failed: ${errorText || 'Unknown error'}`);
          }

          const result = await uploadResponse.json();
          courseData.videoPath = result.videoPath;
        }
      } else {
        console.log("No file to upload, using external URL:", data.videoUrl);
      }
      
      // Remove videoFile from course data since it's not needed for the API
      delete courseData.videoFile;
      
      console.log("Final course data:", courseData);
      console.log("Calling createCourseMutation.mutateAsync...");
      
      // Use mutateAsync for better async control
      await createCourseMutation.mutateAsync(courseData);
      
      // Invalidate queries and show success message
      queryClient.invalidateQueries({ queryKey: ["lms-courses"] });
      toast({ title: "Course created successfully" });
      
      // Reset form and close dialog on success
      setIsCreateDialogOpen(false);
      resetCreateForm();
      
    } catch (error: any) {
      console.error("Course creation error:", error);
      toast({ 
        title: "Creation Error", 
        description: error.message || "Failed to create course", 
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
      setIsUploadingVideo(false);
      setUploadProgress(0);
    }
  };

  const handleUpdateCourse = async (data: any) => {
    if (!editingCourse) return;

    const courseData = { ...data };

    // If there's a new video file to upload, handle it
    if (selectedVideoFile) {
      try {
        setIsUploadingVideo(true);
        setUploadProgress(0);
        console.log("Starting video upload for edit:", selectedVideoFile.name, "Size:", selectedVideoFile.size);
        
        let uploadResult;
        
        if (useChunkedUpload && selectedVideoFile.size > 10 * 1024 * 1024) { // Use chunked upload for files > 10MB
          console.log("Using chunked upload for large file edit");
          uploadResult = await ChunkedUploader.uploadVideo({
            file: selectedVideoFile,
            onProgress: (progress) => {
              setUploadProgress(progress);
              console.log(`Edit upload progress: ${progress.toFixed(1)}%`);
            }
          });
          
          if (!uploadResult.success) {
            throw new Error(uploadResult.error || 'Chunked upload failed');
          }
          
          courseData.videoPath = uploadResult.videoPath;
        } else {
          // Fallback to regular upload for smaller files
          console.log("Using regular upload for small file edit");
          const formData = new FormData();
          formData.append("video", selectedVideoFile);
          
          const uploadResponse = await fetch("/api/lms/upload-video", {
            method: "POST",
            credentials: "include",
            body: formData,
          });
          
          if (!uploadResponse.ok) {
            const errorText = await uploadResponse.text();
            throw new Error(`Upload failed: ${errorText || 'Unknown error'}`);
          }

          const result = await uploadResponse.json();
          courseData.videoPath = result.videoPath;
        }
        
        // Clear videoUrl if we're uploading a new file
        courseData.videoUrl = "";
      } catch (error: any) {
        console.error("File upload error:", error);
        toast({ 
          title: "Upload Error", 
          description: error.message || "Failed to upload video file", 
          variant: "destructive" 
        });
        setIsUploadingVideo(false);
        return;
      } finally {
        setIsUploadingVideo(false);
      }
    }
    
    updateCourseMutation.mutate({ id: editingCourse.id, ...courseData });
  };

  const handleAddQuestion = (data: any) => {
    if (!selectedCourse) return;

    const question: Question = {
      qtype: data.qtype,
      prompt: data.prompt,
      explanation: data.explanation,
      options: data.qtype === "true_false" ? undefined : data.options.filter((opt: string) => opt.trim()),
      correctAnswers: data.qtype === "true_false" 
        ? data.correctAnswers 
        : data.qtype === "mcq_single" 
          ? [parseInt(data.correctAnswers)]
          : data.correctAnswers,
    };

    addQuestionMutation.mutate({ courseId: selectedCourse.id, questions: [question] });
  };

  const handleEditQuestion = (question: any) => {
    setEditingQuestion(question);
    setActiveQuestionTab("edit");
    
    // Reset form with existing question data
    questionForm.reset({
      qtype: question.qtype,
      prompt: question.prompt,
      options: question.options || ["", "", "", ""],
      correctAnswers: question.correctAnswers,
      explanation: question.explanation || "",
    });
  };

  const handleUpdateQuestion = (data: any) => {
    if (!editingQuestion) return;

    const questionData: Question = {
      qtype: data.qtype,
      prompt: data.prompt,
      explanation: data.explanation,
      options: data.qtype === "true_false" ? undefined : data.options.filter((opt: string) => opt.trim()),
      correctAnswers: data.qtype === "true_false" 
        ? data.correctAnswers 
        : data.qtype === "mcq_single" 
          ? [parseInt(data.correctAnswers)]
          : data.correctAnswers,
    };

    updateQuestionMutation.mutate({ questionId: editingQuestion.id!, questionData });
  };

  const handleDeleteQuestion = (questionId: number) => {
    setDeletingQuestionId(questionId);
  };

  const confirmDeleteQuestion = () => {
    if (deletingQuestionId) {
      deleteQuestionMutation.mutate(deletingQuestionId);
    }
  };

  const handleAssignCourse = (data: any) => {
    if (!selectedCourse) return;
    
    // Check if user is adding email for employee without one
    if (selectedEmployee && !selectedEmployee.email && data.email) {
      // Show confirmation dialog to update employee record
      setPendingEmailUpdate({ employee: selectedEmployee, email: data.email });
      setIsEmailUpdateDialogOpen(true);
      return;
    }
    
    // Proceed with normal assignment
    assignCourseMutation.mutate({
      courseId: selectedCourse.id,
      employeeNumber: data.employeeNumber || undefined,
      email: data.email || undefined,
      dueAt: data.dueAt || undefined,
    });
  };

  const unassignCourseMutation = useMutation({
    mutationFn: async (assignmentId: number) => {
      const response = await fetch(`/api/lms/assignments/${assignmentId}`, {
        method: "DELETE",
        credentials: "include",
      });
      
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || "Failed to unassign course");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lms-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["lms-my-assignments"] });
      // Invalidate course-specific assignments query
      queryClient.invalidateQueries({ queryKey: ["lms-course-assignments", selectedCourseForAssignments?.id] });
      toast({ title: "Course unassigned successfully" });
    },
    onError: (error: any) => {
      toast({
        title: "Unassign Failed",
        description: error.message || "Failed to unassign course",
        variant: "destructive",
      });
    },
  });

  const handleUnassignCourse = (assignmentId: number) => {
    setUnassigningAssignmentId(assignmentId);
  };

  const confirmUnassignCourse = () => {
    if (unassigningAssignmentId) {
      unassignCourseMutation.mutate(unassigningAssignmentId);
      setUnassigningAssignmentId(null);
    }
  };

  const handleDeleteCourse = (course: Course) => {
    setDeletingCourse(course);
  };

  const confirmDeleteCourse = () => {
    if (deletingCourse) {
      deleteCourseMutation.mutate(deletingCourse.id);
    }
  };

  const handleConfirmEmailUpdate = async () => {
    if (!pendingEmailUpdate) return;
    
    try {
      // Update employee email first
      await updateEmployeeEmailMutation.mutateAsync({
        employeeId: pendingEmailUpdate.employee.id,
        email: pendingEmailUpdate.email
      });
      
      // Then proceed with course assignment
      assignCourseMutation.mutate({
        courseId: selectedCourse!.id,
        employeeNumber: pendingEmailUpdate.employee.employeeNumber,
        email: pendingEmailUpdate.email,
        dueAt: assignForm.getValues("dueAt") || undefined,
      });
      
      // Close dialog and reset state
      setIsEmailUpdateDialogOpen(false);
      setPendingEmailUpdate(null);
      
    } catch (error) {
      console.error("Error updating email:", error);
    }
  };

  const handleCancelEmailUpdate = () => {
    if (!pendingEmailUpdate) return;
    
    // Proceed with assignment without updating employee record
    assignCourseMutation.mutate({
      courseId: selectedCourse!.id,
      employeeNumber: pendingEmailUpdate.employee.employeeNumber,
      email: pendingEmailUpdate.email,
      dueAt: assignForm.getValues("dueAt") || undefined,
    });
    
    // Close dialog and reset state
    setIsEmailUpdateDialogOpen(false);
    setPendingEmailUpdate(null);
  };

  const openEditDialog = (course: Course) => {
    setEditingCourse(course);
    setSelectedVideoFile(null); // Clear any selected video file
    
    // Use assignedCompanyIds if available, otherwise fallback to single companyId
    const courseCompanyIds = (course as any).assignedCompanyIds || [course.companyId];
    const allCompanyIds = companies.map((c: any) => c.companyId || c.id);
    const isAllCompaniesSelected = courseCompanyIds.length === allCompanyIds.length && 
      allCompanyIds.every((id: number) => courseCompanyIds.includes(id));
    
    courseForm.reset({
      title: course.title,
      description: course.description,
      videoFile: null,
      videoUrl: course.videoUrl,
      minWatchPercent: course.minWatchPercent,
      passScorePercent: course.passScorePercent,
      durationSeconds: course.durationSeconds,
      companyIds: courseCompanyIds,
      allCompanies: isAllCompaniesSelected,
    });
    setSelectedCompanyIds(courseCompanyIds);
    setSelectAllCompanies(isAllCompaniesSelected);
  };

  const resetCreateForm = () => {
    courseForm.reset({
      title: "",
      description: "",
      videoFile: null,
      videoUrl: "",
      minWatchPercent: 90,
      passScorePercent: 80,
      durationSeconds: 0,
      companyIds: [],
      allCompanies: false,
    });
    setSelectedCompanyIds([]);
    setSelectAllCompanies(false);
    // Clear file input
    const fileInput = document.getElementById("videoFile") as HTMLInputElement;
    if (fileInput) fileInput.value = "";
  };

  if (isLoadingCourses) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">LMS Course Management</h1>
          <p className="text-muted-foreground">
            Create and manage learning courses, quizzes, and assignments
          </p>
        </div>
        <div className="flex gap-3">
          <Dialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <FileText className="w-4 h-4 mr-2" />
                Completion Report
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl h-[95vh] flex flex-col">
              <DialogHeader>
                <DialogTitle>Course Completion Report</DialogTitle>
                <DialogDescription>
                  Generate a report showing all completed courses within a specified timeframe
                </DialogDescription>
              </DialogHeader>
              <div className="flex-1 flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="startDate">Start Date</Label>
                    <Input
                      id="startDate"
                      type="date"
                      value={reportStartDate}
                      onChange={(e) => setReportStartDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="endDate">End Date</Label>
                    <Input
                      id="endDate"
                      type="date"
                      value={reportEndDate}
                      onChange={(e) => setReportEndDate(e.target.value)}
                    />
                  </div>
                </div>
                {!reportData ? (
                  <div className="flex justify-between">
                    <Button variant="outline" onClick={() => setIsReportDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      onClick={handleGenerateReport}
                      disabled={isGeneratingReport || !reportStartDate || !reportEndDate}
                    >
                      {isGeneratingReport && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Generate Report
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4 flex-1 min-h-0">
                    <div className="flex justify-between items-center">
                      <div className="text-sm text-muted-foreground">
                        Report for {reportStartDate} to {reportEndDate} • {reportData.totalCompletions} total completions
                      </div>
                      <div className="flex gap-2">
                        <Button 
                          variant="outline" 
                          onClick={() => {
                            // Export report as CSV
                            const csvContent = generateCSVReport(reportData);
                            const blob = new Blob([csvContent], { type: 'text/csv' });
                            const url = window.URL.createObjectURL(blob);
                            const link = document.createElement('a');
                            link.href = url;
                            link.download = `course-completion-report-${reportStartDate}-to-${reportEndDate}.csv`;
                            link.click();
                            window.URL.revokeObjectURL(url);
                          }}
                        >
                          <Download className="w-4 h-4 mr-2" />
                          Export CSV
                        </Button>
                        <Button 
                          variant="outline" 
                          onClick={() => {
                            setReportData(null);
                            // Reset to last 7 days default
                            const endDate = new Date();
                            const startDate = new Date();
                            startDate.setDate(startDate.getDate() - 7);
                            setReportStartDate(startDate.toISOString().split('T')[0]);
                            setReportEndDate(endDate.toISOString().split('T')[0]);
                          }}
                        >
                          New Report
                        </Button>
                        <Button variant="outline" onClick={() => setIsReportDialogOpen(false)}>
                          Close
                        </Button>
                      </div>
                    </div>
                    
                    <div className="flex-1 max-h-80 overflow-y-auto border rounded-md">
                      {reportData.report.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                          <p>No completed courses found in the selected date range</p>
                        </div>
                      ) : (
                        <div className="space-y-6 p-4">
                          {reportData.report.map((course: any) => (
                            <div key={course.courseId} className="border-b pb-4 last:border-b-0">
                              <h3 className="text-lg font-semibold text-blue-600 mb-2">
                                {course.courseTitle}
                              </h3>
                              <p className="text-sm text-muted-foreground mb-3">
                                Company: {course.companyName}
                              </p>
                              <div className="space-y-2">
                                {course.employees.map((employee: any) => (
                                  <div key={employee.userId} className="flex justify-between items-center py-2 px-3 bg-gray-50 rounded">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-3">
                                        <span className="font-medium">
                                          {employee.lastName}, {employee.firstName}
                                        </span>
                                        <span className="text-sm text-muted-foreground">
                                          #{employee.employeeNumber}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-4 text-sm">
                                      <span>
                                        Completed: {new Date(employee.completedAt).toLocaleDateString()}
                                      </span>
                                      <span>
                                        Attempts: {employee.attempts}
                                      </span>
                                      <Badge variant={employee.passed ? "default" : "destructive"}>
                                        {employee.scorePercent}% {employee.passed ? "Pass" : "Fail"}
                                      </Badge>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
          <Dialog open={isCreateDialogOpen} onOpenChange={(open) => {
            setIsCreateDialogOpen(open);
            if (open) resetCreateForm();
          }}>
            <DialogTrigger asChild>
              <Button onClick={resetCreateForm}>
                <Plus className="w-4 h-4 mr-2" />
                Create Course
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create New Course</DialogTitle>
            </DialogHeader>
            <form onSubmit={courseForm.handleSubmit(handleCreateCourse, (errors) => {
              console.log("Form validation errors:", errors);
              toast({ title: "Form Error", description: "Please check all required fields", variant: "destructive" });
            })} className="space-y-4">
              {user?.role === "master_admin" && (
                <div>
                  <Label>Companies</Label>
                  <div className="space-y-3 max-h-48 overflow-y-auto border rounded-md p-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="all-companies"
                        checked={selectAllCompanies}
                        onCheckedChange={(checked) => {
                          setSelectAllCompanies(!!checked);
                          if (checked) {
                            const allIds = companies.map((c: any) => c.companyId || c.id);
                            setSelectedCompanyIds(allIds);
                            courseForm.setValue("companyIds", allIds);
                            courseForm.setValue("allCompanies", true);
                          } else {
                            setSelectedCompanyIds([]);
                            courseForm.setValue("companyIds", []);
                            courseForm.setValue("allCompanies", false);
                          }
                        }}
                      />
                      <Label htmlFor="all-companies" className="font-medium">
                        All Companies
                      </Label>
                    </div>
                    <div className="border-t pt-3 space-y-2">
                      {companies.map((company: any) => {
                        const companyId = company.companyId || company.id;
                        return (
                          <div key={companyId} className="flex items-center space-x-2">
                            <Checkbox
                              id={`company-${companyId}`}
                              checked={selectedCompanyIds.includes(companyId)}
                              onCheckedChange={(checked) => {
                                let newIds;
                                if (checked) {
                                  newIds = [...selectedCompanyIds, companyId];
                                } else {
                                  newIds = selectedCompanyIds.filter(id => id !== companyId);
                                  setSelectAllCompanies(false);
                                  courseForm.setValue("allCompanies", false);
                                }
                                setSelectedCompanyIds(newIds);
                                courseForm.setValue("companyIds", newIds);
                              }}
                            />
                            <Label htmlFor={`company-${companyId}`} className="text-sm">
                              {company.companyName || company.name}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="title">Course Title</Label>
                  <Input
                    id="title"
                    {...courseForm.register("title", { required: "Title is required" })}
                  />
                </div>
                <div>
                  <Label htmlFor="durationSeconds">Duration (seconds)</Label>
                  <Input
                    id="durationSeconds"
                    type="number"
                    {...courseForm.register("durationSeconds", { valueAsNumber: true })}
                  />
                </div>
              </div>
              
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  {...courseForm.register("description")}
                />
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="videoFile">Upload Video File</Label>
                  <Input
                    id="videoFile"
                    type="file"
                    accept="video/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      console.log("File selected:", file);
                      if (file) {
                        setSelectedVideoFile(file);
                        // Clear the external URL if a file is selected
                        courseForm.setValue("videoUrl", "");
                        console.log("File stored in state:", file.name);
                      }
                    }}
                    className="cursor-pointer"
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    Supported formats: MP4, WebM, AVI (max 500MB)
                  </p>
                </div>
                <div className="text-center text-sm text-muted-foreground">
                  - OR -
                </div>
                <div>
                  <Label htmlFor="videoUrl">External Video URL</Label>
                  <Input
                    id="videoUrl"
                    placeholder="https://example.com/video.mp4"
                    {...courseForm.register("videoUrl")}
                    onChange={(e) => {
                      if (e.target.value) {
                        // Clear the file input if URL is provided
                        courseForm.setValue("videoFile", null);
                        const fileInput = document.getElementById("videoFile") as HTMLInputElement;
                        if (fileInput) fileInput.value = "";
                      }
                    }}
                  />
                  {selectedVideoFile && (
                    <p className="text-sm text-muted-foreground">
                      Selected: {selectedVideoFile.name} ({Math.round(selectedVideoFile.size / 1024 / 1024)}MB)
                      {selectedVideoFile.size > 10 * 1024 * 1024 && " - Will use fast chunked upload"}
                    </p>
                  )}
                  {isUploadingVideo && uploadProgress > 0 && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Upload Progress</span>
                        <span>{Math.round(uploadProgress)}%</span>
                      </div>
                      <Progress value={uploadProgress} />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="minWatchPercent">Min Watch % for Quiz</Label>
                  <Input
                    id="minWatchPercent"
                    type="number"
                    min="0"
                    max="100"
                    {...courseForm.register("minWatchPercent", { valueAsNumber: true })}
                  />
                </div>
                <div>
                  <Label htmlFor="passScorePercent">Pass Score %</Label>
                  <Input
                    id="passScorePercent"
                    type="number"
                    min="0"
                    max="100"
                    {...courseForm.register("passScorePercent", { valueAsNumber: true })}
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                  Cancel
                </Button>
                <Button 
                  type="submit"
                  disabled={isSubmitting || isUploadingVideo || createCourseMutation.isPending}
                >
                  {(isSubmitting || isUploadingVideo || createCourseMutation.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {isSubmitting || isUploadingVideo || createCourseMutation.isPending ? "Creating..." : "Create Course"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {/* Courses Table */}
      <Card>
        <CardHeader>
          <CardTitle>Courses</CardTitle>
          <CardDescription>Manage your learning courses</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Description</TableHead>
                {user?.role === "master_admin" && <TableHead>Company</TableHead>}
                <TableHead>Min Watch %</TableHead>
                <TableHead>Pass Score %</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {courses.map((course: Course) => {
                const courseCompany = companies.find((c: any) => c.id === course.companyId);
                return (
                  <TableRow key={course.id}>
                    <TableCell className="font-medium">{course.title}</TableCell>
                    <TableCell className="max-w-xs truncate">{course.description}</TableCell>
                    {user?.role === "master_admin" && (
                      <TableCell>
                        <Badge variant="outline">
                          {courseCompany?.name || "Unknown"}
                        </Badge>
                      </TableCell>
                    )}
                    <TableCell>{course.minWatchPercent}%</TableCell>
                    <TableCell>{course.passScorePercent}%</TableCell>
                    <TableCell>{new Date(course.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(course)}
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedCourse(course);
                            setIsQuestionsDialogOpen(true);
                          }}
                        >
                          <FileQuestion className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedCourseForAssignments(course);
                            setSelectedCourse(course); // Also set for assignment form
                            setIsAssignmentsDialogOpen(true);
                          }}
                        >
                          <Users className="w-4 h-4 mr-1" />
                          Manage
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteCourse(course)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Edit Course Dialog */}
      <Dialog open={!!editingCourse} onOpenChange={() => setEditingCourse(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Course</DialogTitle>
          </DialogHeader>
          <form onSubmit={courseForm.handleSubmit(handleUpdateCourse)} className="space-y-4">
            {user?.role === "master_admin" && (
              <div>
                <Label>Companies</Label>
                <div className="space-y-3 max-h-48 overflow-y-auto border rounded-md p-3">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="edit-all-companies"
                      checked={selectAllCompanies}
                      onCheckedChange={(checked) => {
                        setSelectAllCompanies(!!checked);
                        if (checked) {
                          const allIds = companies.map((c: any) => c.companyId || c.id);
                          setSelectedCompanyIds(allIds);
                          courseForm.setValue("companyIds", allIds);
                          courseForm.setValue("allCompanies", true);
                        } else {
                          setSelectedCompanyIds([]);
                          courseForm.setValue("companyIds", []);
                          courseForm.setValue("allCompanies", false);
                        }
                      }}
                    />
                    <Label htmlFor="edit-all-companies" className="font-medium">
                      All Companies
                    </Label>
                  </div>
                  <div className="border-t pt-3 space-y-2">
                    {companies.map((company: any) => {
                      const companyId = company.companyId || company.id;
                      return (
                        <div key={companyId} className="flex items-center space-x-2">
                          <Checkbox
                            id={`edit-company-${companyId}`}
                            checked={selectedCompanyIds.includes(companyId)}
                            onCheckedChange={(checked) => {
                              let newIds;
                              if (checked) {
                                newIds = [...selectedCompanyIds, companyId];
                              } else {
                                newIds = selectedCompanyIds.filter(id => id !== companyId);
                                setSelectAllCompanies(false);
                                courseForm.setValue("allCompanies", false);
                              }
                              setSelectedCompanyIds(newIds);
                              courseForm.setValue("companyIds", newIds);
                            }}
                          />
                          <Label htmlFor={`edit-company-${companyId}`} className="text-sm">
                            {company.companyName || company.name}
                          </Label>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-title">Course Title</Label>
                <Input
                  id="edit-title"
                  {...courseForm.register("title", { required: "Title is required" })}
                />
              </div>
              <div>
                <Label htmlFor="edit-durationSeconds">Duration (seconds)</Label>
                <Input
                  id="edit-durationSeconds"
                  type="number"
                  {...courseForm.register("durationSeconds", { valueAsNumber: true })}
                />
              </div>
            </div>
            
            <div>
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                {...courseForm.register("description")}
              />
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-videoFile">Upload New Video (Optional)</Label>
                {editingCourse?.videoPath && (
                  <div className="p-3 bg-muted rounded-md">
                    <p className="text-sm font-medium">Current Video:</p>
                    <p className="text-sm text-muted-foreground">
                      {editingCourse.videoPath.split('/').pop()?.replace(/^\d+-/, '') || editingCourse.videoPath}
                    </p>
                  </div>
                )}
                <Input
                  id="edit-videoFile"
                  type="file"
                  accept="video/*"
                  onChange={(e) => setSelectedVideoFile(e.target.files?.[0] || null)}
                />
                {selectedVideoFile ? (
                  <p className="text-sm text-muted-foreground">
                    Selected: {selectedVideoFile.name} ({Math.round(selectedVideoFile.size / 1024 / 1024)}MB)
                    {selectedVideoFile.size > 10 * 1024 * 1024 && " - Will use fast chunked upload"}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {editingCourse?.videoPath ? "Upload a new video to replace the current one" : "Upload a video file"}
                  </p>
                )}
                {isUploadingVideo && uploadProgress > 0 && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Upload Progress</span>
                      <span>{Math.round(uploadProgress)}%</span>
                    </div>
                    <Progress value={uploadProgress} />
                  </div>
                )}
              </div>
              
              <div className="text-center text-muted-foreground">OR</div>
              
              <div>
                <Label htmlFor="edit-videoUrl">Video URL</Label>
                <Input
                  id="edit-videoUrl"
                  {...courseForm.register("videoUrl")}
                />
                <p className="text-sm text-muted-foreground mt-1">
                  Use an external video URL (YouTube, Vimeo, etc.)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-minWatchPercent">Min Watch %</Label>
                <Input
                  id="edit-minWatchPercent"
                  type="number"
                  min="0"
                  max="100"
                  {...courseForm.register("minWatchPercent", { valueAsNumber: true })}
                />
              </div>
              <div>
                <Label htmlFor="edit-passScorePercent">Pass Score %</Label>
                <Input
                  id="edit-passScorePercent"
                  type="number"
                  min="0"
                  max="100"
                  {...courseForm.register("passScorePercent", { valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={() => setEditingCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateCourseMutation.isPending || isUploadingVideo}>
                {(updateCourseMutation.isPending || isUploadingVideo) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {isUploadingVideo ? "Uploading..." : "Update Course"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Questions Management Dialog */}
      <Dialog open={isQuestionsDialogOpen} onOpenChange={setIsQuestionsDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage Questions - {selectedCourse?.title}</DialogTitle>
          </DialogHeader>
          
          <Tabs 
            value={activeQuestionTab} 
            onValueChange={(value) => {
              setActiveQuestionTab(value);
              // Reset form when switching tabs
              if (value === "add") {
                questionForm.reset({
                  qtype: "mcq_single",
                  prompt: "",
                  options: ["", "", "", ""],
                  correctAnswers: [],
                  explanation: "",
                });
              }
            }} 
            className="w-full"
          >
            <TabsList>
              <TabsTrigger value="existing">Existing Questions</TabsTrigger>
              <TabsTrigger value="add">Add Question</TabsTrigger>
              {editingQuestion && (
                <TabsTrigger value="edit">Edit Question</TabsTrigger>
              )}
            </TabsList>
            
            <TabsContent value="existing" className="space-y-4">
              <div className="space-y-2">
                {questions.length === 0 ? (
                  <p className="text-muted-foreground">No questions added yet.</p>
                ) : (
                  questions.map((question: any, index: number) => (
                    <Card key={question.id}>
                      <CardContent className="pt-4">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <Badge variant="outline" className="mb-2">
                              {question.qtype === "mcq_single" ? "Multiple Choice (Single)" :
                               question.qtype === "mcq_multi" ? "Multiple Choice (Multi)" :
                               "True/False"}
                            </Badge>
                            <p className="font-medium">{question.prompt}</p>
                            {question.options && (
                              <ul className="mt-2 ml-4 list-disc">
                                {question.options.map((option: string, i: number) => (
                                  <li key={i} className="text-sm">{option}</li>
                                ))}
                              </ul>
                            )}
                            {question.explanation && (
                              <p className="mt-2 text-sm text-muted-foreground">
                                <strong>Explanation:</strong> {question.explanation}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-2 ml-4">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleEditQuestion(question)}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteQuestion(question.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </TabsContent>
            
            <TabsContent value="add" className="space-y-4">
              <form onSubmit={questionForm.handleSubmit(handleAddQuestion)} className="space-y-4">
                <div>
                  <Label>Question Type</Label>
                  <Select onValueChange={(value) => questionForm.setValue("qtype", value as any)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select question type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mcq_single">Multiple Choice (Single Answer)</SelectItem>
                      <SelectItem value="mcq_multi">Multiple Choice (Multiple Answers)</SelectItem>
                      <SelectItem value="true_false">True/False</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="prompt">Question</Label>
                  <Textarea
                    id="prompt"
                    placeholder="Enter your question here..."
                    {...questionForm.register("prompt", { required: "Question is required" })}
                  />
                </div>

                {questionForm.watch("qtype") !== "true_false" && (
                  <div>
                    <Label>Answer Options</Label>
                    <div className="space-y-2">
                      {[0, 1, 2, 3].map((index) => (
                        <Input
                          key={index}
                          placeholder={`Option ${index + 1}`}
                          {...questionForm.register(`options.${index}`)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <Label>Correct Answer(s)</Label>
                  {questionForm.watch("qtype") === "true_false" ? (
                    <RadioGroup onValueChange={(value) => questionForm.setValue("correctAnswers", value === "true")}>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="true" id="true" />
                        <Label htmlFor="true">True</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="false" id="false" />
                        <Label htmlFor="false">False</Label>
                      </div>
                    </RadioGroup>
                  ) : questionForm.watch("qtype") === "mcq_single" ? (
                    <RadioGroup onValueChange={(value) => questionForm.setValue("correctAnswers", [parseInt(value)])}>
                      {[0, 1, 2, 3].map((index) => (
                        <div key={index} className="flex items-center space-x-2">
                          <RadioGroupItem value={index.toString()} id={`option-${index}`} />
                          <Label htmlFor={`option-${index}`}>Option {index + 1}</Label>
                        </div>
                      ))}
                    </RadioGroup>
                  ) : (
                    <div className="space-y-2">
                      {[0, 1, 2, 3].map((index) => (
                        <div key={index} className="flex items-center space-x-2">
                          <Checkbox
                            id={`multi-option-${index}`}
                            onCheckedChange={(checked) => {
                              const current = questionForm.getValues("correctAnswers") as number[] || [];
                              if (checked) {
                                questionForm.setValue("correctAnswers", [...current, index]);
                              } else {
                                questionForm.setValue("correctAnswers", current.filter(i => i !== index));
                              }
                            }}
                          />
                          <Label htmlFor={`multi-option-${index}`}>Option {index + 1}</Label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <Label htmlFor="explanation">Explanation (Optional)</Label>
                  <Textarea
                    id="explanation"
                    placeholder="Explain why this is the correct answer..."
                    {...questionForm.register("explanation")}
                  />
                </div>

                <Button type="submit" disabled={addQuestionMutation.isPending}>
                  {addQuestionMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Add Question
                </Button>
              </form>
            </TabsContent>
            
            {editingQuestion && (
              <TabsContent value="edit" className="space-y-4">
                <form onSubmit={questionForm.handleSubmit(handleUpdateQuestion)} className="space-y-4">
                  <div>
                    <Label>Question Type</Label>
                    <Select 
                      value={questionForm.watch("qtype")}
                      onValueChange={(value) => questionForm.setValue("qtype", value as any)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select question type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mcq_single">Multiple Choice (Single Answer)</SelectItem>
                        <SelectItem value="mcq_multi">Multiple Choice (Multiple Answers)</SelectItem>
                        <SelectItem value="true_false">True/False</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="edit-prompt">Question</Label>
                    <Textarea
                      id="edit-prompt"
                      placeholder="Enter your question here..."
                      {...questionForm.register("prompt", { required: "Question is required" })}
                    />
                  </div>

                  {questionForm.watch("qtype") !== "true_false" && (
                    <div>
                      <Label>Answer Options</Label>
                      <div className="space-y-2">
                        {[0, 1, 2, 3].map((index) => (
                          <Input
                            key={index}
                            placeholder={`Option ${index + 1}`}
                            {...questionForm.register(`options.${index}`)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <Label>Correct Answer(s)</Label>
                    {questionForm.watch("qtype") === "true_false" ? (
                      <RadioGroup 
                        value={questionForm.watch("correctAnswers") === true ? "true" : "false"}
                        onValueChange={(value) => questionForm.setValue("correctAnswers", value === "true")}
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="true" id="edit-true" />
                          <Label htmlFor="edit-true">True</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="false" id="edit-false" />
                          <Label htmlFor="edit-false">False</Label>
                        </div>
                      </RadioGroup>
                    ) : questionForm.watch("qtype") === "mcq_single" ? (
                      <RadioGroup 
                        value={Array.isArray(questionForm.watch("correctAnswers")) ? (questionForm.watch("correctAnswers") as number[])[0]?.toString() : ""}
                        onValueChange={(value) => questionForm.setValue("correctAnswers", [parseInt(value)])}
                      >
                        {[0, 1, 2, 3].map((index) => (
                          <div key={index} className="flex items-center space-x-2">
                            <RadioGroupItem value={index.toString()} id={`edit-option-${index}`} />
                            <Label htmlFor={`edit-option-${index}`}>Option {index + 1}</Label>
                          </div>
                        ))}
                      </RadioGroup>
                    ) : (
                      <div className="space-y-2">
                        {[0, 1, 2, 3].map((index) => (
                          <div key={index} className="flex items-center space-x-2">
                            <Checkbox
                              id={`edit-multi-option-${index}`}
                              checked={Array.isArray(questionForm.watch("correctAnswers")) && (questionForm.watch("correctAnswers") as number[]).includes(index)}
                              onCheckedChange={(checked) => {
                                const current = questionForm.getValues("correctAnswers") as number[] || [];
                                if (checked) {
                                  questionForm.setValue("correctAnswers", [...current, index]);
                                } else {
                                  questionForm.setValue("correctAnswers", current.filter(i => i !== index));
                                }
                              }}
                            />
                            <Label htmlFor={`edit-multi-option-${index}`}>Option {index + 1}</Label>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="edit-explanation">Explanation (Optional)</Label>
                    <Textarea
                      id="edit-explanation"
                      placeholder="Explain why this is the correct answer..."
                      {...questionForm.register("explanation")}
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={() => {
                        setEditingQuestion(null);
                        setActiveQuestionTab("existing");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={updateQuestionMutation.isPending}>
                      {updateQuestionMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                      Update Question
                    </Button>
                  </div>
                </form>
              </TabsContent>
            )}
          </Tabs>
        </DialogContent>
      </Dialog>


      {/* Delete Question Confirmation Dialog */}
      <AlertDialog open={!!deletingQuestionId} onOpenChange={() => setDeletingQuestionId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Question</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this question? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingQuestionId(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteQuestion}
              disabled={deleteQuestionMutation.isPending}
            >
              {deleteQuestionMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Course Assignments Dialog */}
      <Dialog open={isAssignmentsDialogOpen} onOpenChange={setIsAssignmentsDialogOpen}>
        <DialogContent className="max-w-5xl h-[95vh] flex flex-col">
          <DialogHeader className="pb-3">
            <DialogTitle className="text-xl">
              Manage Assignments - {selectedCourseForAssignments?.title}
            </DialogTitle>
            <DialogDescription>
              Assign new users to this course and view existing assignments and progress
            </DialogDescription>
          </DialogHeader>

          {/* Assign User Form - At the top */}
          <Card className="mb-4">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                Assign New User
              </CardTitle>
            </CardHeader>
            <CardContent className="py-4">
              <form onSubmit={assignForm.handleSubmit(handleAssignCourse)} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-sm">Employee</Label>
                    <Popover open={isEmployeeSearchOpen} onOpenChange={setIsEmployeeSearchOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={isEmployeeSearchOpen}
                          className="w-full justify-between"
                        >
                          {selectedEmployee
                            ? `${selectedEmployee.firstName} ${selectedEmployee.lastName} (#${selectedEmployee.employeeNumber})`
                            : "Search employee..."}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Search employees..." />
                          <CommandList>
                            <CommandEmpty>No employee found.</CommandEmpty>
                            <CommandGroup>
                              {employees.map((employee) => (
                                <CommandItem
                                  key={employee.id}
                                  value={`${employee.firstName} ${employee.lastName} ${employee.employeeNumber} ${employee.email || ''}`}
                                  onSelect={() => {
                                    setSelectedEmployee(employee);
                                    assignForm.setValue("employeeNumber", employee.employeeNumber);
                                    // Auto-populate email if employee has one
                                    if (employee.email) {
                                      assignForm.setValue("email", employee.email);
                                    } else {
                                      assignForm.setValue("email", "");
                                    }
                                    setIsEmployeeSearchOpen(false);
                                  }}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 ${
                                      selectedEmployee?.id === employee.id ? "opacity-100" : "opacity-0"
                                    }`}
                                  />
                                  <div className="flex-1">
                                    <div className="font-medium">
                                      {employee.firstName} {employee.lastName}
                                    </div>
                                    <div className="text-sm text-muted-foreground">
                                      #{employee.employeeNumber}
                                      {employee.email && ` • ${employee.email}`}
                                    </div>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div>
                    <Label htmlFor="email" className="text-sm">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="Enter email address"
                      className="h-9"
                      {...assignForm.register("email")}
                      onChange={(e) => {
                        assignForm.setValue("email", e.target.value);
                        // Check if user is manually entering email for employee without one
                        if (selectedEmployee && !selectedEmployee.email && e.target.value) {
                          // Don't show dialog immediately, wait until they submit or finish typing
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dueAt" className="text-sm">Due Date (Optional)</Label>
                    <div className="flex gap-2">
                      <Input
                        id="dueAt"
                        type="datetime-local"
                        className="h-9"
                        {...assignForm.register("dueAt")}
                      />
                      <Button type="submit" disabled={assignCourseMutation.isPending} className="h-9 px-3">
                        {assignCourseMutation.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                        <UserPlus className="w-4 h-4 mr-1" />
                        Assign
                      </Button>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Enter either an employee number OR email address to assign this course
                </p>
              </form>
            </CardContent>
          </Card>

          {/* Current Assignments Section */}
          <div className="flex-1 flex flex-col min-h-0">
            <h3 className="text-base font-semibold mb-3 flex items-center gap-2 border-t pt-3">
              <Users className="w-4 h-4" />
              Current Assignments
            </h3>
            {assignmentsLoading ? (
              <div className="flex items-center justify-center h-20">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : (
              <div className="flex-1 min-h-0">
                {courseAssignments.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No assignments found for this course</p>
                    <p className="text-xs">Use the form above to assign users to this course</p>
                  </div>
                ) : (
                  <div className="border rounded-md overflow-hidden">
                    <div className="max-h-96 overflow-y-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-white z-10">
                          <TableRow>
                            <TableHead className="py-2 text-xs">Employee</TableHead>
                            <TableHead className="py-2 text-xs">Status</TableHead>
                            <TableHead className="py-2 text-xs">Progress</TableHead>
                            <TableHead className="py-2 text-xs">Score</TableHead>
                            <TableHead className="py-2 text-xs">Assigned</TableHead>
                            <TableHead className="py-2 text-xs">Due Date</TableHead>
                            <TableHead className="py-2 text-xs">Completed</TableHead>
                            <TableHead className="py-2 text-xs">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {courseAssignments.map((assignment: any) => (
                            <TableRow key={assignment.id} className="hover:bg-gray-50">
                              <TableCell className="py-3">
                                <div>
                                  <p className="text-sm font-medium">{assignment.userName}</p>
                                  <p className="text-xs text-muted-foreground">#{assignment.employeeNumber}</p>
                                  {assignment.userEmail && (
                                    <p className="text-xs text-muted-foreground truncate max-w-32">{assignment.userEmail}</p>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="py-3">
                                <Badge 
                                  variant={
                                    assignment.status === "COMPLETED" ? (assignment.passed ? "default" : "destructive") :
                                    assignment.status === "IN_PROGRESS" ? "secondary" :
                                    assignment.status === "FAILED" ? "destructive" : "outline"
                                  }
                                  className="text-xs"
                                >
                                  {assignment.status === "COMPLETED" && assignment.passed ? "PASS" : 
                                   assignment.status === "COMPLETED" && !assignment.passed ? "FAIL" : 
                                   assignment.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="py-3">
                                <div className="flex items-center gap-1">
                                  <div className="w-16 bg-gray-200 rounded-full h-1.5">
                                    <div 
                                      className="bg-blue-600 h-1.5 rounded-full" 
                                      style={{ width: `${assignment.watchedPercent || 0}%` }}
                                    ></div>
                                  </div>
                                  <span className="text-xs">{Math.round(assignment.watchedPercent || 0)}%</span>
                                </div>
                              </TableCell>
                              <TableCell className="py-3 text-xs">
                                {assignment.scorePercent !== null ? `${assignment.scorePercent}%` : "-"}
                              </TableCell>
                              <TableCell className="py-3 text-xs">
                                {new Date(assignment.assignedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}
                              </TableCell>
                              <TableCell className="py-3 text-xs">
                                {assignment.dueAt ? new Date(assignment.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }) : "-"}
                              </TableCell>
                              <TableCell className="py-3 text-xs">
                                {assignment.completedAt ? new Date(assignment.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }) : "-"}
                              </TableCell>
                              <TableCell className="py-3">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleUnassignCourse(assignment.id)}
                                  disabled={unassignCourseMutation.isPending}
                                  className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                                >
                                  {unassignCourseMutation.isPending && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                                  Unassign
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t">
            <Button variant="outline" onClick={() => setIsAssignmentsDialogOpen(false)} className="h-8 px-3 text-sm">
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Email Update Confirmation Dialog */}
      <AlertDialog open={isEmailUpdateDialogOpen} onOpenChange={setIsEmailUpdateDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update Employee Email?</AlertDialogTitle>
            <AlertDialogDescription>
              The employee <strong>{pendingEmailUpdate?.employee.firstName} {pendingEmailUpdate?.employee.lastName}</strong> doesn't have an email address on file.
              <br /><br />
              You've entered: <strong>{pendingEmailUpdate?.email}</strong>
              <br /><br />
              Would you like to update their employee record with this email address? 
              This will make it easier to assign courses in the future.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelEmailUpdate}>
              No, just assign the course
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleConfirmEmailUpdate}
              disabled={updateEmployeeEmailMutation.isPending}
            >
              {updateEmployeeEmailMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Yes, update their record
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unassign Course Confirmation Dialog */}
      <AlertDialog open={!!unassigningAssignmentId} onOpenChange={() => setUnassigningAssignmentId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unassign Course</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to unassign this course from the employee? 
              <br /><br />
              This will remove their access to the course and delete their progress. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setUnassigningAssignmentId(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmUnassignCourse}
              disabled={unassignCourseMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {unassignCourseMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Unassign Course
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Course Confirmation Dialog */}
      <AlertDialog open={!!deletingCourse} onOpenChange={() => setDeletingCourse(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Course</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the course <strong>"{deletingCourse?.title}"</strong>?
              <br /><br />
              {deletingAssignmentsLoading ? (
                "Checking assignments..."
              ) : (
                <>
                  {deletingCourseAssignments.length > 0 ? (
                    <>
                      <strong className="text-orange-600">
                        Warning: {deletingCourseAssignments.length} {deletingCourseAssignments.length === 1 ? 'person' : 'people'} will lose access to this course.
                      </strong>
                      <br /><br />
                      The following employees are currently assigned:
                      <ul className="list-disc list-inside mt-2 mb-2 text-sm">
                        {deletingCourseAssignments.slice(0, 5).map((assignment: any) => (
                          <li key={assignment.id}>
                            {assignment.userName} ({assignment.employeeNumber})
                          </li>
                        ))}
                        {deletingCourseAssignments.length > 5 && (
                          <li>...and {deletingCourseAssignments.length - 5} more</li>
                        )}
                      </ul>
                    </>
                  ) : (
                    "No employees are currently assigned to this course."
                  )}
                </>
              )}
              <br />
              This will permanently delete the course, all its questions, and remove all assignments. 
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingCourse(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteCourse}
              disabled={deleteCourseMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleteCourseMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Delete Course
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Blocking Saving/Uploading Modal */}
      <Dialog open={isSubmitting || isUploadingVideo || createCourseMutation.isPending} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isUploadingVideo ? "Uploading Video" : "Saving Course"}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center space-y-4 py-4">
            {isUploadingVideo ? (
              <>
                <div className="w-full">
                  <div className="flex justify-between text-sm text-muted-foreground mb-2">
                    <span>Uploading video...</span>
                    <span>{Math.round(uploadProgress)}%</span>
                  </div>
                  <Progress value={uploadProgress} />
                </div>
              </>
            ) : (
              <>
                <Loader2 className="w-8 h-8 animate-spin" />
                <p className="text-sm text-muted-foreground">Creating course, please wait...</p>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}