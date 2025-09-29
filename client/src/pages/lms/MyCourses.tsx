import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useUser } from "@/hooks/use-user";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  Loader2, 
  Play, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Calendar,
  Search,
  BookOpen,
  Target,
  TrendingUp,
  History
} from "lucide-react";
import { format, formatDistanceToNow, isPast } from "date-fns";

interface Assignment {
  id: number;
  courseId: number;
  status: "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  assignedAt: string;
  dueAt?: string;
  lastPositionSeconds: number;
  watchedSeconds: number;
  watchedPercent: number;
  attempts: number;
  scorePercent?: number;
  passed?: boolean;
  completedAt?: string;
  course: {
    id: number;
    title: string;
    description: string;
    minWatchPercent: number;
    passScorePercent: number;
    durationSeconds: number;
  };
}

interface QuizAttempt {
  id: number;
  scorePercent: number;
  passed: boolean;
  startedAt: string;
  completedAt: string;
  attemptNumber: number;
  status: string;
}

export default function MyCourses() {
  const { user } = useUser();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number | null>(null);

  // Cleanup state when component unmounts to prevent errors during navigation
  useEffect(() => {
    return () => {
      setSelectedAssignmentId(null);
      setSearchQuery("");
    };
  }, []);

  // Fetch user's course assignments
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ["my-course-assignments"],
    queryFn: async () => {
      try {
        const response = await fetch("/api/lms/my-assignments", {
          credentials: "include",
        });
        if (!response.ok) throw new Error("Failed to fetch assignments");
        const data = await response.json();
        return data.assignments;
      } catch (error) {
        console.error("Error fetching assignments:", error);
        return [];
      }
    },
  });

  // Fetch attempt history for selected assignment
  const { data: attemptHistory = [], isLoading: isLoadingHistory } = useQuery({
    queryKey: ["assignment-attempts", selectedAssignmentId],
    queryFn: async () => {
      if (!selectedAssignmentId) return [];
      try {
        const response = await fetch(`/api/lms/assignments/${selectedAssignmentId}/attempts`, {
          credentials: "include",
        });
        if (!response.ok) throw new Error("Failed to fetch attempt history");
        const data = await response.json();
        return data.attempts || [];
      } catch (error) {
        console.error("Error fetching attempt history:", error);
        return [];
      }
    },
    enabled: !!selectedAssignmentId,
  });

  // Filter assignments based on search
  const filteredAssignments = assignments.filter((assignment: Assignment) =>
    assignment.course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    assignment.course.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Group assignments by status
  const groupedAssignments = filteredAssignments.reduce((acc: Record<string, Assignment[]>, assignment: Assignment) => {
    const key = assignment.status;
    if (!acc[key]) acc[key] = [];
    acc[key].push(assignment);
    return acc;
  }, {});

  // Calculate statistics
  const stats = {
    total: assignments.length,
    completed: assignments.filter((a: Assignment) => a.status === "COMPLETED").length,
    inProgress: assignments.filter((a: Assignment) => a.status === "IN_PROGRESS").length,
    overdue: assignments.filter((a: Assignment) => 
      a.dueAt && isPast(new Date(a.dueAt)) && a.status !== "COMPLETED"
    ).length,
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusIcon = (status: string, passed?: boolean) => {
    switch (status) {
      case "COMPLETED":
        return passed ? (
          <CheckCircle className="w-4 h-4 text-green-500" />
        ) : (
          <XCircle className="w-4 h-4 text-red-500" />
        );
      case "IN_PROGRESS":
        return <Play className="w-4 h-4 text-blue-500" />;
      case "FAILED":
        return <XCircle className="w-4 h-4 text-red-500" />;
      default:
        return <Clock className="w-4 h-4 text-gray-500" />;
    }
  };

  const getStatusVariant = (status: string, passed?: boolean) => {
    switch (status) {
      case "COMPLETED":
        return passed ? "default" : "destructive";
      case "IN_PROGRESS":
        return "secondary";
      case "FAILED":
        return "destructive";
      default:
        return "outline";
    }
  };

  const isOverdue = (assignment: Assignment) => {
    return assignment.dueAt && 
           isPast(new Date(assignment.dueAt)) && 
           assignment.status !== "COMPLETED";
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">My Learning Courses</h1>
        <p className="text-muted-foreground">
          Track your progress and complete assigned courses
        </p>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Courses</p>
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
              <BookOpen className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold text-green-600">{stats.completed}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">In Progress</p>
                <p className="text-2xl font-bold text-blue-600">{stats.inProgress}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Overdue</p>
                <p className="text-2xl font-bold text-red-600">{stats.overdue}</p>
              </div>
              <Target className="w-8 h-8 text-red-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="flex items-center space-x-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Search courses..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Course Assignments */}
      {filteredAssignments.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8">
            <BookOpen className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Courses Found</h3>
            <p className="text-muted-foreground">
              {searchQuery ? "No courses match your search." : "You haven't been assigned any courses yet."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Course Assignments</CardTitle>
            <CardDescription>
              Click on a course to continue learning
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssignments.map((assignment: Assignment) => (
                  <TableRow 
                    key={assignment.id}
                    className={isOverdue(assignment) ? "bg-red-50 hover:bg-red-100" : ""}
                  >
                    <TableCell>
                      <div className="space-y-1">
                        <p className="font-medium">{assignment.course.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {assignment.course.description}
                        </p>
                        <div className="flex items-center space-x-2 text-xs text-muted-foreground">
                          <span>Duration: {formatTime(assignment.course.durationSeconds)}</span>
                          <span>•</span>
                          <span>Pass: {assignment.course.passScorePercent}%</span>
                        </div>
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Watch Progress</span>
                          <span>{assignment.course.durationSeconds > 0 ? Math.round((assignment.lastPositionSeconds / assignment.course.durationSeconds) * 100) : 0}%</span>
                        </div>
                        <Progress 
                          value={assignment.course.durationSeconds > 0 ? (assignment.lastPositionSeconds / assignment.course.durationSeconds) * 100 : 0} 
                          className="h-2" 
                        />
                        <div className="text-xs text-muted-foreground">
                          {formatTime(assignment.lastPositionSeconds)} / {formatTime(assignment.course.durationSeconds)}
                        </div>
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      <div className="space-y-1">
                        <div>
                          <Badge variant={getStatusVariant(assignment.status, assignment.passed)}>
                            {assignment.status === "COMPLETED" && assignment.passed === false 
                              ? "FAILED QUIZ" 
                              : assignment.status}
                          </Badge>
                        </div>
                        {assignment.attempts > 0 && (
                          <Dialog>
                            <DialogTrigger asChild>
                              <button 
                                className="text-xs text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                onClick={() => setSelectedAssignmentId(assignment.id)}
                              >
                                <div className="flex items-center gap-1">
                                  <History className="w-3 h-3" />
                                  {assignment.attempts} attempt{assignment.attempts !== 1 ? 's' : ''}
                                </div>
                              </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl">
                              <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                  <History className="w-4 h-4" />
                                  Quiz Attempt History
                                </DialogTitle>
                              </DialogHeader>
                              
                              {isLoadingHistory ? (
                                <div className="flex items-center justify-center py-8">
                                  <Loader2 className="w-6 h-6 animate-spin" />
                                </div>
                              ) : attemptHistory.length > 0 ? (
                                <div className="space-y-3 max-h-96 overflow-y-auto">
                                  {attemptHistory.map((attempt: QuizAttempt, index: number) => (
                                    <div key={attempt.id} className="p-4 border rounded-lg">
                                      <div className="flex items-center justify-between mb-2">
                                        <h4 className="font-medium">
                                          Attempt #{attempt.attemptNumber}
                                        </h4>
                                        <Badge variant={attempt.passed ? "default" : "destructive"}>
                                          {attempt.passed ? "PASS" : "FAIL"}
                                        </Badge>
                                      </div>
                                      
                                      <div className="grid grid-cols-2 gap-4 text-sm">
                                        <div>
                                          <span className="text-muted-foreground">Score:</span>
                                          <span className={`ml-2 font-medium ${
                                            attempt.passed ? 'text-green-600' : 'text-red-600'
                                          }`}>
                                            {attempt.scorePercent}%
                                          </span>
                                        </div>
                                        <div>
                                          <span className="text-muted-foreground">Date:</span>
                                          <span className="ml-2">
                                            {attempt.completedAt 
                                              ? format(new Date(attempt.completedAt), 'MMM d, yyyy h:mm a')
                                              : format(new Date(attempt.startedAt), 'MMM d, yyyy h:mm a')
                                            }
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-center py-8 text-muted-foreground">
                                  No attempt history found
                                </div>
                              )}
                            </DialogContent>
                          </Dialog>
                        )}
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      {assignment.dueAt ? (
                        <div className={`text-sm ${isOverdue(assignment) ? 'text-red-600 font-medium' : ''}`}>
                          <div>{format(new Date(assignment.dueAt), 'MMM d, yyyy')}</div>
                          <div className="text-xs text-muted-foreground">
                            {isOverdue(assignment) ? 'Overdue' : 
                             formatDistanceToNow(new Date(assignment.dueAt), { addSuffix: true })}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">No due date</span>
                      )}
                    </TableCell>
                    
                    <TableCell>
                      {assignment.scorePercent !== null && assignment.scorePercent !== undefined ? (
                        <div className="text-sm">
                          <div className={`font-medium ${
                            assignment.passed ? 'text-green-600' : 'text-red-600'
                          }`}>
                            {assignment.scorePercent}%
                          </div>
                          {assignment.completedAt && (
                            <div className="text-xs text-muted-foreground">
                              {format(new Date(assignment.completedAt), 'MMM d')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    
                    <TableCell>
                      <Button 
                        asChild 
                        size="sm"
                        variant={assignment.status === "ASSIGNED" ? "default" : "outline"}
                      >
                        <Link href={`/lms/course-player/${assignment.id}`}>
                          {assignment.status === "ASSIGNED" ? "Start Course" :
                           assignment.status === "COMPLETED" && assignment.passed ? "Review" :
                           assignment.status === "COMPLETED" && !assignment.passed ? "Retry" :
                           "Continue"}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}