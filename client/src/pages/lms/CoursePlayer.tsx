import { useState, useRef, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/hooks/use-user";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, Play, Pause, RotateCcw, CheckCircle, XCircle, Clock, BookOpen, History } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Assignment {
  id: number;
  courseId: number;
  status: string;
  lastPositionSeconds: number;
  watchedSeconds: number;
  watchedPercent: number;
  attempts: number;
  scorePercent?: number;
  passed?: boolean;
  course: {
    id: number;
    title: string;
    description: string;
    videoPath: string;
    videoUrl: string;
    minWatchPercent: number;
    passScorePercent: number;
    durationSeconds: number;
  };
}

interface Question {
  id: number;
  qtype: "mcq_single" | "mcq_multi" | "true_false";
  prompt: string;
  options?: string[];
  explanation?: string;
}

interface QuizAttempt {
  answers: Record<string, any>;
}

export default function CoursePlayer() {
  const { assignmentId } = useParams();
  const [, setLocation] = useLocation();
  const { user } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Video player state
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [watchedTime, setWatchedTime] = useState(0);
  const [videoToken, setVideoToken] = useState<string | null>(null);
  const [lastTrackedPosition, setLastTrackedPosition] = useState(0);

  // Quiz state
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [canTakeQuiz, setCanTakeQuiz] = useState(false);

  // Progress tracking
  const lastHeartbeatRef = useRef(0);
  const HEARTBEAT_INTERVAL = 5000; // 5 seconds

  const quizForm = useForm({
    defaultValues: {} as Record<string, any>,
  });

  // Fetch assignment details
  const { data: assignment, isLoading: isLoadingAssignment } = useQuery({
    queryKey: ["lms-assignment", assignmentId],
    queryFn: async () => {
      const response = await fetch(`/api/lms/assignments/${assignmentId}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch assignment");
      const data = await response.json();
      return data.assignment as Assignment;
    },
    enabled: !!assignmentId,
  });

  // Fetch quiz questions
  const { data: questions = [] } = useQuery({
    queryKey: ["lms-quiz-questions", assignment?.courseId],
    queryFn: async () => {
      if (!assignment) return [];
      // Get quiz for course
      const quizResponse = await fetch(`/api/lms/courses/${assignment.courseId}/quiz`, {
        method: "POST",
        credentials: "include",
      });
      if (!quizResponse.ok) return [];
      const quizData = await quizResponse.json();
      
      // Get questions for quiz
      const questionsResponse = await fetch(`/api/lms/quizzes/${quizData.quiz.id}/questions`, {
        credentials: "include",
      });
      if (!questionsResponse.ok) return [];
      const questionsData = await questionsResponse.json();
      return questionsData.questions || [];
    },
    enabled: !!assignment,
  });

  // Fetch attempt history
  const { data: attemptHistory = [], isLoading: isLoadingAttempts } = useQuery({
    queryKey: ["lms-assignment-attempts", assignmentId],
    queryFn: async () => {
      if (!assignmentId) return [];
      const response = await fetch(`/api/lms/assignments/${assignmentId}/attempts`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch attempt history");
      const data = await response.json();
      return data.attempts || [];
    },
    enabled: !!assignmentId,
  });

  // Get video token
  useEffect(() => {
    const getVideoToken = async () => {
      if (!assignment) return;
      
      try {
        const response = await fetch(`/api/lms/courses/${assignment.courseId}/player-url`, {
          credentials: "include",
        });
        
        if (response.ok) {
          const data = await response.json();
          // The backend returns { src: "/api/lms/video/:courseId?token=..." }
          // Extract the full URL as the video source
          setVideoToken(data.src);
        }
      } catch (error) {
        console.error("Failed to get video token:", error);
      }
    };

    getVideoToken();
  }, [assignment]);

  // Initialize video player
  useEffect(() => {
    if (!assignment || !videoRef.current) return;

    const video = videoRef.current;
    const isCompleted = assignment.status === "COMPLETED" || assignment.passed === true;
    
    // Set initial position from saved progress, but only resume to actual video position for incomplete videos
    if (assignment.lastPositionSeconds > 0) {
      if (isCompleted) {
        // Allow resuming anywhere for completed videos
        video.currentTime = assignment.lastPositionSeconds;
      } else {
        // For incomplete videos, resume to the actual last video position
        // Use lastPositionSeconds (actual video position) instead of watchedSeconds (cumulative time)
        video.currentTime = assignment.lastPositionSeconds;
      }
    }

    setWatchedTime(assignment.watchedSeconds);
    setLastTrackedPosition(assignment.lastPositionSeconds || 0);
    // Quiz unlock should be based on actual video position, not cumulative watch time
    const actualVideoPercent = assignment.course.durationSeconds > 0 ? 
      (assignment.lastPositionSeconds / assignment.course.durationSeconds) * 100 : 0;
    setCanTakeQuiz(actualVideoPercent >= assignment.course.minWatchPercent);
    setQuizCompleted(isCompleted);

    const handleLoadedMetadata = () => {
      setDuration(video.duration);
      
      // If course duration is 0 but video has duration, update the course
      if (assignment.course.durationSeconds === 0 && video.duration > 0) {
        updateCourseDuration(assignment.courseId, Math.floor(video.duration));
      }
    };

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
      
      // Send heartbeat progress every 5 seconds
      const now = Date.now();
      if (now - lastHeartbeatRef.current >= HEARTBEAT_INTERVAL) {
        sendProgressUpdate(video.currentTime);
        lastHeartbeatRef.current = now;
      }
    };

    const handleSeeking = () => {
      const isCompleted = assignment.status === "COMPLETED" || assignment.passed === true;
      
      if (!isCompleted) {
        // For incomplete videos, prevent seeking beyond furthest actual position in video
        // Use lastPositionSeconds (actual video position) instead of watchedSeconds (cumulative time)
        const maxAllowedPosition = Math.max(assignment.lastPositionSeconds || 0, lastTrackedPosition);
        
        if (video.currentTime > maxAllowedPosition + 5) { // Allow 5 second buffer
          video.currentTime = maxAllowedPosition;
          toast({
            title: "Seeking Limited",
            description: "You can only seek to positions you've already watched. Complete the video to enable free navigation.",
            variant: "default"
          });
        }
      }
    };

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    
    const handleEnded = () => {
      // When video ends, ensure we capture 100% completion
      const fullDuration = video.duration;
      if (fullDuration > 0) {
        sendProgressUpdate(fullDuration);
      }
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("seeking", handleSeeking);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);

    return () => {
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("seeking", handleSeeking);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
    };
  }, [assignment]);

  // Progress tracking mutation
  const progressMutation = useMutation({
    mutationFn: async ({ positionSeconds, playedDelta }: { positionSeconds: number; playedDelta: number }) => {
      const response = await fetch(`/api/lms/assignments/${assignmentId}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ positionSeconds, playedDelta }),
      });
      if (!response.ok) throw new Error("Failed to update progress");
      return response.json();
    },
    onSuccess: (data) => {
      if (data.progress) {
        setWatchedTime(data.progress.watchedSeconds || 0);
        setLastTrackedPosition(data.progress.lastPositionSeconds || 0);
        
        // Check quiz unlock based on actual video position, not cumulative watch time
        const actualVideoPercent = assignment!.course.durationSeconds > 0 ? 
          (data.progress.lastPositionSeconds / assignment!.course.durationSeconds) * 100 : 0;
        
        if (actualVideoPercent >= assignment!.course.minWatchPercent && !canTakeQuiz) {
          setCanTakeQuiz(true);
          toast({ 
            title: "Quiz Unlocked!", 
            description: `You've reached ${Math.round(actualVideoPercent)}% of the video. You can now take the quiz.` 
          });
        }
      }
    },
    onError: (error: any) => {
      console.error("Progress update failed:", error);
      // Silently fail - don't show error to user for progress tracking
    },
  });

  // Quiz submission mutation
  // State for quiz attempt
  const [quizAttemptId, setQuizAttemptId] = useState<number | null>(null);
  
  // Start quiz attempt mutation
  const startQuizMutation = useMutation({
    mutationFn: async () => {
      if (!assignment) throw new Error("Assignment not found");
      
      // Get quiz ID first
      const quizResponse = await fetch(`/api/lms/courses/${assignment.courseId}/quiz`, {
        method: "POST",
        credentials: "include",
      });
      if (!quizResponse.ok) throw new Error("Failed to get quiz");
      const quizData = await quizResponse.json();
      
      // Start quiz attempt
      const response = await fetch(`/api/lms/quizzes/${quizData.quiz.id}/attempts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to start quiz attempt");
      return response.json();
    },
    onSuccess: (data) => {
      setQuizAttemptId(data.attempt.id);
      setShowQuiz(true);
    },
    onError: (error: any) => {
      toast({ 
        title: "Error starting quiz", 
        description: error.message, 
        variant: "destructive" 
      });
    },
  });

  // Submit quiz answers mutation
  const quizMutation = useMutation({
    mutationFn: async (answers: Record<string, any>) => {
      if (!quizAttemptId) throw new Error("No quiz attempt found");
      
      const response = await fetch(`/api/lms/quiz-attempts/${quizAttemptId}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ answers }),
      });
      if (!response.ok) throw new Error("Failed to submit quiz");
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["lms-assignment", assignmentId] });
      setQuizCompleted(true);
      
      if (data.results.passed) {
        toast({ 
          title: "Congratulations!", 
          description: `You passed with ${data.results.scorePercent}%!`,
          variant: "default"
        });
      } else {
        toast({ 
          title: "Quiz Failed", 
          description: `You scored ${data.results.scorePercent}%. You need ${assignment!.course.passScorePercent}% to pass.`,
          variant: "destructive"
        });
      }
    },
    onError: (error: any) => {
      toast({ 
        title: "Error submitting quiz", 
        description: error.message, 
        variant: "destructive" 
      });
    },
  });

  const sendProgressUpdate = (positionSeconds: number) => {
    if (!assignment) return;
    
    // Prevent massive position jumps by limiting reasonable deltas
    const playedDelta = Math.max(0, Math.min(30, positionSeconds - lastTrackedPosition));
    
    if (playedDelta > 0.1) { // Only track meaningful progress (>0.1 seconds)
      progressMutation.mutate({ positionSeconds, playedDelta });
    }
  };

  const updateCourseDuration = async (courseId: number, durationSeconds: number) => {
    try {
      await fetch(`/api/lms/courses/${courseId}/duration`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ durationSeconds }),
      });
      console.log(`Updated course ${courseId} duration to ${durationSeconds} seconds`);
    } catch (error) {
      console.error("Failed to update course duration:", error);
    }
  };

  const handlePlayPause = async () => {
    if (!videoRef.current) return;
    
    try {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        // Handle play() promise to prevent interruption errors
        await videoRef.current.play();
      }
    } catch (error: any) {
      // Ignore play interruption errors - they're harmless
      if (error.name === 'AbortError' || error.message.includes('interrupted')) {
        console.log('Play request interrupted - this is normal');
      } else {
        console.error('Video playback error:', error);
      }
    }
  };

  const handleSeek = (time: number) => {
    if (!videoRef.current || !assignment) return;
    
    const isCompleted = assignment.status === "COMPLETED" || assignment.passed === true;
    
    if (!isCompleted) {
      // For incomplete videos, prevent seeking beyond furthest actual position in video
      // Use lastPositionSeconds (actual video position) instead of watchedSeconds (cumulative time)
      const maxAllowedPosition = Math.max(assignment.lastPositionSeconds || 0, lastTrackedPosition);
      
      if (time > maxAllowedPosition + 5) { // Allow 5 second buffer
        toast({
          title: "Seeking Limited",
          description: "You can only seek to positions you've already watched. Complete the video to enable free navigation.",
          variant: "default"
        });
        return; // Don't allow the seek
      }
    }
    
    videoRef.current.currentTime = time;
  };

  const handleStartQuiz = () => {
    startQuizMutation.mutate();
  };

  const handleSubmitQuiz = (data: Record<string, any>) => {
    // Format answers for submission
    const formattedAnswers: Record<string, any> = {};
    
    questions.forEach((question: Question) => {
      const answer = data[`question_${question.id}`];
      if (question.qtype === "mcq_multi") {
        // For multi-select, collect all checked answers
        formattedAnswers[question.id] = Object.keys(data)
          .filter(key => key.startsWith(`question_${question.id}_`) && data[key])
          .map(key => parseInt(key.split('_')[2]));
      } else {
        formattedAnswers[question.id] = answer;
      }
    });

    quizMutation.mutate(formattedAnswers);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getVideoSrc = () => {
    if (!assignment) return "";
    
    if (assignment.course.videoUrl) {
      return assignment.course.videoUrl;
    }
    
    // videoToken now contains the full URL with token
    if (videoToken) {
      return videoToken;
    }
    
    return "";
  };

  const watchPercent = duration > 0 ? Math.min(100, (watchedTime / duration) * 100) : 0;

  if (isLoadingAssignment) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  if (!assignment) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Assignment not found.</p>
        <Button onClick={() => setLocation("/lms/my-courses")} className="mt-4">
          Back to My Courses
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Course Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{assignment.course.title}</h1>
        <p className="text-muted-foreground">{assignment.course.description}</p>
        <div className="flex items-center space-x-4">
          <Badge variant={
            assignment.status === "COMPLETED" ? "default" :
            assignment.status === "IN_PROGRESS" ? "secondary" :
            assignment.status === "FAILED" ? "destructive" : "outline"
          }>
            {assignment.status}
          </Badge>
          {assignment.scorePercent !== null && assignment.scorePercent !== undefined && (
            <Badge variant="outline">
              Score: {assignment.scorePercent}%
            </Badge>
          )}
        </div>
      </div>

      {/* Progress Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Clock className="w-5 h-5 mr-2" />
            Progress Overview
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span>Video Progress</span>
              <span>{duration > 0 ? Math.round((currentTime / duration) * 100) : 0}% ({formatTime(currentTime)} / {formatTime(duration)})</span>
            </div>
            <Progress value={duration > 0 ? (currentTime / duration) * 100 : 0} className="h-2" />
          </div>
          
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Minimum Required</p>
              <p className="font-medium">{assignment.course.minWatchPercent}% to unlock quiz</p>
            </div>
            <div>
              <p className="text-muted-foreground">Pass Score Required</p>
              <p className="font-medium">{assignment.course.passScorePercent}%</p>
            </div>
          </div>

          {canTakeQuiz && !quizCompleted && !showQuiz && (
            <Alert>
              <CheckCircle className="h-4 w-4" />
              <AlertDescription>
                You've watched enough of the video to take the quiz!
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Video Player */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Play className="w-5 h-5 mr-2" />
            Course Video
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="aspect-video bg-black rounded-lg overflow-hidden">
            <video
              ref={videoRef}
              src={getVideoSrc()}
              className="w-full h-full"
              controls
              preload="metadata"
            >
              Your browser does not support the video tag.
            </video>
          </div>
          
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handlePlayPause}
                  disabled={!getVideoSrc()}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </Button>
                <span className="text-sm">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>
              
              <div className="text-sm text-muted-foreground">
                Progress saves automatically
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quiz Section */}
      {canTakeQuiz && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <BookOpen className="w-5 h-5 mr-2" />
              Course Quiz
            </CardTitle>
            <CardDescription>
              {quizCompleted 
                ? "You have completed this quiz."
                : `Complete the quiz with ${assignment.course.passScorePercent}% or higher to pass the course.`
              }
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!showQuiz && !quizCompleted && (
              <div className="text-center py-8">
                <Button onClick={handleStartQuiz} size="lg" disabled={startQuizMutation.isPending}>
                  {startQuizMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Start Quiz
                </Button>
                {assignment.attempts > 0 && (
                  <div className="mt-2">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="link" className="p-0 h-auto text-sm text-muted-foreground hover:text-primary">
                          <History className="w-4 h-4 mr-1" />
                          Previous attempts: {assignment.attempts}
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-md">
                        <DialogHeader>
                          <DialogTitle>Quiz Attempt History</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          {isLoadingAttempts ? (
                            <div className="flex items-center justify-center py-4">
                              <Loader2 className="w-6 h-6 animate-spin" />
                            </div>
                          ) : attemptHistory.length > 0 ? (
                            <div className="space-y-3">
                              {attemptHistory.map((attempt: any) => (
                                <div key={attempt.id} className="flex items-center justify-between p-3 border rounded-lg">
                                  <div>
                                    <div className="font-medium">
                                      Attempt #{attempt.attemptNumber}
                                    </div>
                                    <div className="text-sm text-muted-foreground">
                                      {new Date(attempt.startedAt).toLocaleDateString()} at {new Date(attempt.startedAt).toLocaleTimeString()}
                                    </div>
                                    {attempt.completedAt && (
                                      <div className="text-sm text-muted-foreground">
                                        Completed: {new Date(attempt.completedAt).toLocaleDateString()} at {new Date(attempt.completedAt).toLocaleTimeString()}
                                      </div>
                                    )}
                                  </div>
                                  <div className="text-right">
                                    <Badge variant={
                                      attempt.status === "PASSED" ? "default" :
                                      attempt.status === "FAILED" ? "destructive" : "secondary"
                                    }>
                                      {attempt.status === "PASSED" ? "Passed" :
                                       attempt.status === "FAILED" ? "Failed" : "In Progress"}
                                    </Badge>
                                    {attempt.scorePercent !== null && (
                                      <div className="text-sm text-muted-foreground mt-1">
                                        Score: {attempt.scorePercent}%
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-center text-muted-foreground py-4">
                              No attempt history available
                            </p>
                          )}
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                )}
              </div>
            )}

            {quizCompleted && (
              <div className="text-center py-8">
                <div className="flex items-center justify-center mb-4">
                  {assignment.passed ? (
                    <CheckCircle className="w-12 h-12 text-green-500" />
                  ) : (
                    <XCircle className="w-12 h-12 text-red-500" />
                  )}
                </div>
                <h3 className="text-lg font-semibold mb-2">
                  {assignment.passed ? "Congratulations!" : "Quiz Not Passed"}
                </h3>
                <p className="text-muted-foreground">
                  Final Score: {assignment.scorePercent}%
                  {assignment.passed 
                    ? " - You have successfully completed this course!"
                    : ` - You need ${assignment.course.passScorePercent}% to pass.`
                  }
                </p>
                {!assignment.passed && (
                  <Button 
                    onClick={() => setShowQuiz(true)} 
                    className="mt-4"
                    variant="outline"
                  >
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Retake Quiz
                  </Button>
                )}
              </div>
            )}

            {showQuiz && (
              <form onSubmit={quizForm.handleSubmit(handleSubmitQuiz)} className="space-y-6">
                {questions.map((question: Question, index: number) => (
                  <Card key={question.id}>
                    <CardHeader>
                      <CardTitle className="text-base">
                        Question {index + 1}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="font-medium">{question.prompt}</p>
                      
                      {question.qtype === "true_false" ? (
                        <RadioGroup 
                          onValueChange={(value) => 
                            quizForm.setValue(`question_${question.id}`, value === "true")
                          }
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="true" id={`${question.id}_true`} />
                            <Label htmlFor={`${question.id}_true`}>True</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="false" id={`${question.id}_false`} />
                            <Label htmlFor={`${question.id}_false`}>False</Label>
                          </div>
                        </RadioGroup>
                      ) : question.qtype === "mcq_single" ? (
                        <RadioGroup 
                          onValueChange={(value) => 
                            quizForm.setValue(`question_${question.id}`, parseInt(value))
                          }
                        >
                          {question.options?.map((option, optionIndex) => (
                            <div key={optionIndex} className="flex items-center space-x-2">
                              <RadioGroupItem 
                                value={optionIndex.toString()} 
                                id={`${question.id}_${optionIndex}`} 
                              />
                              <Label htmlFor={`${question.id}_${optionIndex}`}>{option}</Label>
                            </div>
                          ))}
                        </RadioGroup>
                      ) : (
                        <div className="space-y-2">
                          {question.options?.map((option, optionIndex) => (
                            <div key={optionIndex} className="flex items-center space-x-2">
                              <Checkbox
                                id={`${question.id}_${optionIndex}`}
                                onCheckedChange={(checked) => 
                                  quizForm.setValue(`question_${question.id}_${optionIndex}`, checked)
                                }
                              />
                              <Label htmlFor={`${question.id}_${optionIndex}`}>{option}</Label>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}

                <div className="flex justify-between">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => setShowQuiz(false)}
                  >
                    Cancel
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={quizMutation.isPending}
                  >
                    {quizMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Submit Quiz
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}
      
      {/* Back to My Courses Button */}
      <div className="flex justify-center pt-6">
        <Button 
          variant="outline" 
          onClick={() => setLocation("/lms/my-courses")}
          className="flex items-center space-x-2"
        >
          <span>Back to My Courses</span>
        </Button>
      </div>
    </div>
  );
}