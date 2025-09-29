import { db } from "@db";
import { lmsAssignments, lmsProgressEvents, lmsCourses } from "@db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { logActivity } from "../services/activity-logger";

export interface HeartbeatData {
  assignmentId: number;
  positionSeconds: number;
  playedDelta: number;
  ipAddress?: string;
}

export interface ProgressUpdate {
  lastPositionSeconds: number;
  watchedSeconds: number;
  watchedPercent: number;
  status: string;
}

/**
 * Apply a video progress heartbeat update
 */
export async function applyHeartbeat(
  heartbeatData: HeartbeatData,
  durationSeconds?: number
): Promise<ProgressUpdate> {
  const { assignmentId, positionSeconds, playedDelta, ipAddress } = heartbeatData;
  
  try {
    // Validate input data
    if (assignmentId <= 0 || positionSeconds < 0 || playedDelta < 0) {
      throw new Error("Invalid heartbeat data");
    }
    
    // Clamp played delta to reasonable bounds (max 30 seconds between heartbeats)
    const clampedDelta = Math.min(Math.max(playedDelta, 0), 30);
    
    // Get current assignment data
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(eq(lmsAssignments.id, assignmentId))
      .limit(1);
    
    if (assignment.length === 0) {
      throw new Error("Assignment not found");
    }
    
    const currentAssignment = assignment[0];
    
    // Get course duration if not provided
    let courseDuration = durationSeconds;
    if (!courseDuration) {
      const course = await db
        .select({ durationSeconds: lmsCourses.durationSeconds })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, currentAssignment.courseId))
        .limit(1);
      
      if (course.length > 0 && course[0].durationSeconds) {
        courseDuration = course[0].durationSeconds;
      }
    }
    
    // Calculate new watched seconds (avoid duplicates)
    const newWatchedSeconds = Math.max(
      currentAssignment.watchedSeconds + clampedDelta,
      currentAssignment.watchedSeconds
    );
    
    // Calculate watch percentage based on actual video position, not cumulative watch time
    let watchedPercent = 0;
    if (courseDuration && courseDuration > 0) {
      watchedPercent = Math.min(Math.floor((positionSeconds / courseDuration) * 100), 100);
    }
    
    // Determine status
    let newStatus = currentAssignment.status;
    if (newStatus === "ASSIGNED" && (positionSeconds > 0 || clampedDelta > 0)) {
      newStatus = "IN_PROGRESS";
    }
    
    // Insert progress event
    await db.insert(lmsProgressEvents).values({
      assignmentId,
      positionSeconds: Math.floor(positionSeconds),
      playedDelta: clampedDelta,
      ip: ipAddress,
    });
    
    // Update assignment
    const updatedAssignment = await db
      .update(lmsAssignments)
      .set({
        lastPositionSeconds: Math.floor(positionSeconds),
        watchedSeconds: newWatchedSeconds,
        watchedPercent,
        status: newStatus
      })
      .where(eq(lmsAssignments.id, assignmentId))
      .returning();
    
    if (updatedAssignment.length === 0) {
      throw new Error("Failed to update assignment");
    }
    
    const result = updatedAssignment[0];
    
    // Log significant progress milestones
    const milestones = [25, 50, 75, 90, 100];
    const previousPercent = currentAssignment.watchedPercent;
    
    for (const milestone of milestones) {
      if (previousPercent < milestone && watchedPercent >= milestone) {
        await logActivity({
          action: "REACH_PERCENT",
          resourceType: "lms_assignment",
          resourceId: assignmentId,
          details: {
            milestone,
            previousPercent,
            currentPercent: watchedPercent,
            courseId: currentAssignment.courseId,
            ipAddress
          },
          userId: currentAssignment.userId,
          companyId: currentAssignment.companyId
        });
        break; // Only log the first milestone reached in this update
      }
    }
    
    return {
      lastPositionSeconds: result.lastPositionSeconds,
      watchedSeconds: result.watchedSeconds,
      watchedPercent: result.watchedPercent,
      status: result.status
    };
    
  } catch (error) {
    console.error("Error applying heartbeat:", error);
    throw error;
  }
}

/**
 * Get progress summary for an assignment
 */
export async function getProgressSummary(assignmentId: number) {
  try {
    const assignment = await db
      .select({
        id: lmsAssignments.id,
        lastPositionSeconds: lmsAssignments.lastPositionSeconds,
        watchedSeconds: lmsAssignments.watchedSeconds,
        watchedPercent: lmsAssignments.watchedPercent,
        status: lmsAssignments.status,
        attempts: lmsAssignments.attempts,
        scorePercent: lmsAssignments.scorePercent,
        passed: lmsAssignments.passed,
        courseId: lmsAssignments.courseId,
        userId: lmsAssignments.userId,
        companyId: lmsAssignments.companyId
      })
      .from(lmsAssignments)
      .where(eq(lmsAssignments.id, assignmentId))
      .limit(1);
    
    if (assignment.length === 0) {
      return null;
    }
    
    // Get recent progress events
    const recentEvents = await db
      .select({
        positionSeconds: lmsProgressEvents.positionSeconds,
        playedDelta: lmsProgressEvents.playedDelta,
        createdAt: lmsProgressEvents.createdAt
      })
      .from(lmsProgressEvents)
      .where(eq(lmsProgressEvents.assignmentId, assignmentId))
      .orderBy(desc(lmsProgressEvents.createdAt))
      .limit(10);
    
    return {
      assignment: assignment[0],
      recentEvents
    };
    
  } catch (error) {
    console.error("Error getting progress summary:", error);
    throw error;
  }
}

/**
 * Reset assignment progress (admin function)
 */
export async function resetProgress(assignmentId: number, userId: number) {
  try {
    const result = await db
      .update(lmsAssignments)
      .set({
        lastPositionSeconds: 0,
        watchedSeconds: 0,
        watchedPercent: 0,
        attempts: 0,
        scorePercent: null,
        passed: null,
        status: "ASSIGNED",
        completedAt: null
      })
      .where(eq(lmsAssignments.id, assignmentId))
      .returning();
    
    if (result.length === 0) {
      throw new Error("Assignment not found");
    }
    
    // Log the reset action
    await logActivity({
      action: "RESET_PROGRESS",
      resourceType: "lms_assignment",
      resourceId: assignmentId,
      details: {
        resetBy: userId,
        resetAt: new Date().toISOString()
      },
      userId,
      companyId: result[0].companyId
    });
    
    return result[0];
    
  } catch (error) {
    console.error("Error resetting progress:", error);
    throw error;
  }
}

/**
 * Get aggregated progress statistics for a course
 */
export async function getCourseProgressStats(courseId: number, companyId?: number) {
  try {
    const whereConditions = [eq(lmsAssignments.courseId, courseId)];
    if (companyId) {
      whereConditions.push(eq(lmsAssignments.companyId, companyId));
    }
    
    const stats = await db
      .select({
        total: sql<number>`count(*)`,
        assigned: sql<number>`count(*) filter (where status = 'ASSIGNED')`,
        inProgress: sql<number>`count(*) filter (where status = 'IN_PROGRESS')`,
        completed: sql<number>`count(*) filter (where status = 'COMPLETED')`,
        failed: sql<number>`count(*) filter (where status = 'FAILED')`,
        avgWatchPercent: sql<number>`avg(watched_percent)`,
        avgScore: sql<number>`avg(score_percent) filter (where score_percent is not null)`
      })
      .from(lmsAssignments)
      .where(and(...whereConditions));
    
    return stats[0] || {
      total: 0,
      assigned: 0,
      inProgress: 0,
      completed: 0,
      failed: 0,
      avgWatchPercent: 0,
      avgScore: 0
    };
    
  } catch (error) {
    console.error("Error getting course progress stats:", error);
    throw error;
  }
}

/**
 * Check if user can start quiz based on watch percentage
 */
export async function canStartQuiz(assignmentId: number): Promise<{ canStart: boolean; reason?: string; progress: any }> {
  try {
    const assignment = await db
      .select({
        watchedPercent: lmsAssignments.watchedPercent,
        courseId: lmsAssignments.courseId,
        status: lmsAssignments.status
      })
      .from(lmsAssignments)
      .where(eq(lmsAssignments.id, assignmentId))
      .limit(1);
    
    if (assignment.length === 0) {
      return { canStart: false, reason: "Assignment not found", progress: null };
    }
    
    const assignmentData = assignment[0];
    
    // Get course minimum watch percentage
    const course = await db
      .select({ minWatchPercent: lmsCourses.minWatchPercent })
      .from(lmsCourses)
      .where(eq(lmsCourses.id, assignmentData.courseId))
      .limit(1);
    
    if (course.length === 0) {
      return { canStart: false, reason: "Course not found", progress: assignmentData };
    }
    
    const minWatchPercent = course[0].minWatchPercent;
    const currentWatchPercent = assignmentData.watchedPercent;
    
    if (currentWatchPercent >= minWatchPercent) {
      return { canStart: true, progress: assignmentData };
    } else {
      return { 
        canStart: false, 
        reason: `Must watch ${minWatchPercent}% of video (currently ${currentWatchPercent}%)`,
        progress: assignmentData 
      };
    }
    
  } catch (error) {
    console.error("Error checking quiz eligibility:", error);
    return { canStart: false, reason: "Error checking eligibility", progress: null };
  }
}