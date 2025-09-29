import { Router, Request, Response } from "express";
import { db } from "@db";
import { 
  lmsCourses, 
  lmsQuizzes, 
  lmsQuestions, 
  lmsAssignments, 
  lmsQuizAttempts,
  lmsCourseCompanies,
  users,
  companies
} from "@db/schema";
import { eq, and, or, desc, asc, sql, like, gte, lt } from "drizzle-orm";
import { requireAuth, requireAdmin, getTenantScope, validateCompanyAccess } from "./middleware";
import { makeVideoToken, verifyVideoToken } from "./videoToken";
import { applyHeartbeat, canStartQuiz } from "./progress";
import { emitQuizPassedEvent, emitCourseCompletedEvent } from "./webhooks";
import { logActivity } from "../services/activity-logger";
import fs from "fs";
import { promises as fsPromises } from "fs";
import path from "path";
import multer from "multer";
import { v4 as uuidv4 } from "uuid";
import { createReadStream, createWriteStream } from "fs";
import { pipeline } from "stream/promises";

export const lmsRouter = Router();

// All routes require authentication
lmsRouter.use(requireAuth);

// Configure multer for video uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename: timestamp-originalname
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

// Regular upload multer config with video validation
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB limit
  },
  fileFilter: function (req, file, cb) {
    // Check if file is a video
    if (file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only video files are allowed!'));
    }
  }
});

// Chunked upload multer config without MIME validation
const chunkUpload = multer({
  storage: multer.diskStorage({
    destination: function (req, file, cb) {
      const tempDir = path.join(process.cwd(), "uploads", "temp");
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }
      cb(null, tempDir);
    },
    filename: function (req, file, cb) {
      // Use UUID for temp chunk filenames
      cb(null, uuidv4());
    }
  }),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB per chunk
  }
  // No fileFilter for chunks - they lose MIME type when sliced
});

// Filename sanitization utility
function sanitizeFilename(filename: string): string {
  // Extract basename and remove directory traversal
  const basename = path.basename(filename);
  // Allow only alphanumeric, dots, dashes, and underscores
  const sanitized = basename.replace(/[^a-zA-Z0-9._-]/g, '_');
  // Ensure it's not empty and doesn't start with dots
  return sanitized.startsWith('.') || sanitized.length === 0 ? 'video_' + sanitized : sanitized;
}

// Active uploads tracking with cumulative size enforcement
const activeUploads = new Map<string, {
  originalFileName: string;
  totalChunks: number;
  expectedFileSize: number;
  cumulativeBytes: number;
  receivedChunks: Set<number>;
  chunkPaths: Map<number, string>;
}>();

// Security constants
const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB
const MAX_CHUNKS = 1000; // Reasonable upper bound
const MAX_CHUNK_SIZE = 20 * 1024 * 1024; // 20MB per chunk 

// SECURE CHUNKED VIDEO UPLOAD ENDPOINTS

/**
 * Initialize chunked upload session - returns server-generated uploadId
 */
lmsRouter.post("/upload-video-init", requireAdmin, async (req: Request, res: Response) => {
  console.log("=== UPLOAD VIDEO INIT REQUEST ===");
  console.log("Request body:", req.body);
  console.log("Content-Type:", req.headers['content-type']);
  
  try {
    const { originalFileName, totalChunks, fileSize } = req.body;
    console.log("Parsed fields:", { originalFileName, totalChunks, fileSize });

    if (!originalFileName || !totalChunks || !fileSize) {
      console.log("Missing required fields");
      return res.status(400).json({ error: "Missing required fields: originalFileName, totalChunks, fileSize" });
    }

    // Validate and sanitize inputs
    const parsedTotalChunks = parseInt(totalChunks);
    const parsedFileSize = parseInt(fileSize);

    // Validate totalChunks as positive integer with upper bound
    if (!Number.isInteger(parsedTotalChunks) || parsedTotalChunks <= 0 || parsedTotalChunks > MAX_CHUNKS) {
      return res.status(400).json({ 
        error: `Invalid totalChunks. Must be a positive integer between 1 and ${MAX_CHUNKS}` 
      });
    }

    // Validate file size (500MB limit)
    if (!Number.isInteger(parsedFileSize) || parsedFileSize <= 0 || parsedFileSize > MAX_FILE_SIZE) {
      return res.status(413).json({ error: "File size exceeds 500MB limit" });
    }

    // Generate secure server-side uploadId
    const uploadId = uuidv4();
    
    // Sanitize filename
    const sanitizedFileName = sanitizeFilename(originalFileName);

    // Initialize upload tracking with cumulative size tracking
    activeUploads.set(uploadId, {
      originalFileName: sanitizedFileName,
      totalChunks: parsedTotalChunks,
      expectedFileSize: parsedFileSize,
      cumulativeBytes: 0,
      receivedChunks: new Set(),
      chunkPaths: new Map()
    });

    // Set cleanup timeout (30 minutes)
    setTimeout(() => {
      if (activeUploads.has(uploadId)) {
        const upload = activeUploads.get(uploadId)!;
        // Clean up any temporary chunk files
        upload.chunkPaths.forEach(chunkPath => {
          fs.unlink(chunkPath, () => {});
        });
        activeUploads.delete(uploadId);
        console.log(`Upload session ${uploadId} expired and cleaned up`);
      }
    }, 30 * 60 * 1000);

    console.log(`Initialized upload session ${uploadId} for ${sanitizedFileName}`);

    const responseData = {
      success: true,
      uploadId,
      sanitizedFileName
    };
    
    console.log("Sending response:", responseData);
    res.json(responseData);
  } catch (error: any) {
    console.error("Error initializing upload:", error);
    console.error("Error stack:", error.stack);
    const errorResponse = { error: "Failed to initialize upload" };
    console.log("Sending error response:", errorResponse);
    res.status(500).json(errorResponse);
  }
});

/**
 * Upload individual chunk with security validation
 */
lmsRouter.post("/upload-video-chunk", requireAdmin, chunkUpload.single('chunk'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No chunk file provided" });
    }

    const { chunkIndex, uploadId } = req.body;
    
    if (chunkIndex === undefined || !uploadId) {
      return res.status(400).json({ error: "Missing chunkIndex or uploadId" });
    }

    // Validate uploadId is a proper UUID (prevents path traversal)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(uploadId)) {
      return res.status(400).json({ error: "Invalid uploadId format" });
    }

    // Check if upload session exists
    const upload = activeUploads.get(uploadId);
    if (!upload) {
      // Clean up temp file
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ error: "Upload session not found or expired" });
    }

    // CRITICAL FIX: Validate chunkIndex as integer and handle NaN cases
    const chunkIdx = parseInt(chunkIndex);
    if (!Number.isInteger(chunkIdx) || chunkIdx < 0 || chunkIdx >= upload.totalChunks) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ 
        error: `Invalid chunk index. Must be integer between 0 and ${upload.totalChunks - 1}` 
      });
    }

    // CRITICAL FIX: Server-side total size enforcement
    const chunkSize = req.file.size;
    const newCumulativeBytes = upload.cumulativeBytes + chunkSize;
    
    if (newCumulativeBytes > MAX_FILE_SIZE) {
      // Clean up current chunk and all previous chunks
      fs.unlink(req.file.path, () => {});
      upload.chunkPaths.forEach(chunkPath => {
        fs.unlink(chunkPath, () => {});
      });
      activeUploads.delete(uploadId);
      return res.status(413).json({ 
        error: `Total upload size exceeds ${MAX_FILE_SIZE} bytes limit. Received: ${newCumulativeBytes} bytes` 
      });
    }

    // Additional safety check against individual chunk size
    if (chunkSize > MAX_CHUNK_SIZE) {
      fs.unlink(req.file.path, () => {});
      return res.status(413).json({ 
        error: `Chunk size exceeds ${MAX_CHUNK_SIZE} bytes limit` 
      });
    }

    // Check for duplicate chunks
    if (upload.receivedChunks.has(chunkIdx)) {
      fs.unlink(req.file.path, () => {});
      return res.status(409).json({ error: "Chunk already received" });
    }

    // Update cumulative bytes and store chunk
    upload.cumulativeBytes = newCumulativeBytes;
    upload.chunkPaths.set(chunkIdx, req.file.path);
    upload.receivedChunks.add(chunkIdx);

    console.log(`Chunk ${chunkIdx}/${upload.totalChunks} received for upload ${uploadId}`);

    // Check if all chunks are received
    const isComplete = upload.receivedChunks.size === upload.totalChunks;

    if (isComplete) {
      console.log(`All chunks received for upload ${uploadId}, combining...`);
      
      try {
        // Generate secure final filename
        const finalFileName = `${Date.now()}-${upload.originalFileName}`;
        const finalPath = path.join(process.cwd(), "uploads", finalFileName);
        const writeStream = createWriteStream(finalPath);

        // Combine chunks using streaming
        let combinePromise = Promise.resolve();
        for (let i = 0; i < upload.totalChunks; i++) {
          const chunkPath = upload.chunkPaths.get(i);
          if (!chunkPath || !fs.existsSync(chunkPath)) {
            throw new Error(`Missing chunk ${i}`);
          }
          
          combinePromise = combinePromise.then(async () => {
            const readStream = createReadStream(chunkPath);
            return pipeline(readStream, writeStream, { end: false });
          });
        }

        await combinePromise;
        
        // Properly close the write stream and wait for finish
        await new Promise<void>((resolve, reject) => {
          writeStream.end((err: any) => {
            if (err) reject(err);
            else resolve();
          });
        });

        // Clean up chunk files
        const cleanupPromises = Array.from(upload.chunkPaths.values()).map(chunkPath => 
          fsPromises.unlink(chunkPath).catch(() => {}) // Ignore cleanup errors
        );
        await Promise.all(cleanupPromises);

        // Remove from active uploads
        activeUploads.delete(uploadId);

        console.log(`File combined successfully: ${finalFileName}`);

        await logActivity({
          action: "UPLOAD_CHUNKED_VIDEO",
          resourceType: "lms_video", 
          resourceId: Date.now(), // Use timestamp as resource ID
          details: { 
            originalName: upload.originalFileName, 
            finalName: finalFileName,
            chunks: upload.totalChunks
          },
          req,
          userId: req.user!.id,
          companyId: req.user!.companyId || 0
        });

        return res.json({
          success: true,
          complete: true,
          videoPath: `uploads/${finalFileName}`,
          originalName: upload.originalFileName
        });

      } catch (combineError) {
        console.error("Error combining chunks:", combineError);
        
        // Clean up on error
        const cleanupPromises = Array.from(upload.chunkPaths.values()).map(chunkPath => 
          fsPromises.unlink(chunkPath).catch(() => {})
        );
        await Promise.all(cleanupPromises);
        activeUploads.delete(uploadId);
        
        return res.status(500).json({ error: "Failed to combine chunks" });
      }
    }

    res.json({
      success: true,
      complete: false,
      chunkIndex: chunkIdx,
      uploadedChunks: upload.receivedChunks.size,
      totalChunks: upload.totalChunks
    });

  } catch (error: any) {
    console.error("Error uploading chunk:", error);
    
    // Clean up temp file on error
    if (req.file?.path) {
      fs.unlink(req.file.path, () => {});
    }
    
    res.status(500).json({ error: "Failed to upload chunk" });
  }
});

// VIDEO UPLOAD ENDPOINT (Original - kept for compatibility)
/**
 * Upload video file for courses
 */
lmsRouter.post("/upload-video", requireAdmin, upload.single('video'), async (req: Request, res: Response) => {
  console.log("=== VIDEO UPLOAD REQUEST RECEIVED ===");
  console.log("Request received for video upload");
  console.log("File info:", req.file);
  console.log("Body:", req.body);
  
  try {
    if (!req.file) {
      console.log("No file provided in request");
      return res.status(400).json({ error: "No video file provided" });
    }

    console.log("File uploaded successfully:", {
      filename: req.file.filename,
      originalname: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype
    });

    const videoPath = `uploads/${req.file.filename}`;
    
    try {
      await logActivity({
        action: "UPLOAD_VIDEO",
        resourceType: "lms_video", 
        resourceId: req.file.size, // Use file size as ID instead of timestamp
        details: { originalName: req.file.originalname, size: req.file.size, filename: req.file.filename },
        req,
        userId: req.user!.id,
        companyId: req.user!.companyId || 0
      });
    } catch (logError) {
      console.log("Activity logging failed but continuing:", logError);
    }

    console.log("Sending success response");
    res.json({ 
      success: true, 
      videoPath,
      originalName: req.file.originalname,
      size: req.file.size
    });
  } catch (error: any) {
    console.error("Error uploading video:", error);
    res.status(500).json({ error: "Failed to upload video file" });
  }
});

// ADMIN ROUTES - Course Management

/**
 * Create a new course
 */
lmsRouter.post("/courses", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    const {
      title,
      description,
      videoPath,
      videoUrl,
      captionsVttUrl,
      minWatchPercent = 90,
      passScorePercent = 80,
      durationSeconds,
      companyIds = [],
      allCompanies = false
    } = req.body;

    // Validate required fields
    if (!title || (!videoPath && !videoUrl)) {
      return res.status(400).json({ 
        error: "Title and either videoPath or videoUrl are required" 
      });
    }

    // Determine target companies
    let targetCompanyIds: number[] = [];
    
    if (isMaster) {
      if (allCompanies) {
        // Get all company IDs if "All Companies" is selected
        const allCompaniesResult = await db.select({ id: companies.id }).from(companies);
        targetCompanyIds = allCompaniesResult.map(c => c.id);
      } else if (companyIds && companyIds.length > 0) {
        targetCompanyIds = companyIds;
      } else {
        return res.status(400).json({ error: "Please select at least one company" });
      }
    } else {
      // Company admin can only create courses for their own company
      if (!userCompanyId) {
        return res.status(400).json({ error: "Company ID is required" });
      }
      targetCompanyIds = [userCompanyId];
    }

    // Create the course (keeping original structure for backward compatibility)
    const primaryCompanyId = targetCompanyIds[0];
    const newCourse = await db.insert(lmsCourses).values({
      companyId: primaryCompanyId, // Keep for backward compatibility
      title,
      description,
      videoPath,
      videoUrl,
      captionsVttUrl,
      minWatchPercent,
      passScorePercent,
      durationSeconds
    }).returning();

    const courseId = newCourse[0].id;

    // Create course-company relationships for all selected companies
    const courseCompanyRelationships = targetCompanyIds.map(companyId => ({
      courseId,
      companyId
    }));

    await db.insert(lmsCourseCompanies).values(courseCompanyRelationships);

    await logActivity({
      action: "CREATE_COURSE",
      resourceType: "lms_course",
      resourceId: courseId,
      details: { title, companies: targetCompanyIds.length },
      req,
      userId: req.user!.id,
      companyId: primaryCompanyId
    });

    res.json({ 
      success: true, 
      course: newCourse[0],
      assignedCompanies: targetCompanyIds.length,
      message: `Course created successfully and assigned to ${targetCompanyIds.length} companies` 
    });
  } catch (error) {
    console.error("Error creating course:", error);
    res.status(500).json({ error: "Failed to create course" });
  }
});

/**
 * Update a course
 */
lmsRouter.put("/courses/:id", requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.id);
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    // Get existing course
    const existing = await db.select().from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
    if (existing.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }

    // Check permissions
    if (!isMaster && existing[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot modify courses from other companies" });
    }

    const updates = req.body;
    delete updates.id; // Don't allow ID changes
    delete updates.companyId; // Don't allow company changes

    const updated = await db
      .update(lmsCourses)
      .set(updates)
      .where(eq(lmsCourses.id, courseId))
      .returning();

    await logActivity({
      action: "UPDATE_COURSE",
      resourceType: "lms_course", 
      resourceId: courseId,
      details: updates,
      req,
      userId: req.user!.id,
      companyId: existing[0].companyId
    });

    res.json({ success: true, course: updated[0] });
  } catch (error) {
    console.error("Error updating course:", error);
    res.status(500).json({ error: "Failed to update course" });
  }
});

/**
 * Delete a course
 */
lmsRouter.delete("/courses/:id", requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.id);
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    if (!courseId || isNaN(courseId)) {
      return res.status(400).json({ error: "Invalid course ID" });
    }

    // Get existing course to check permissions and get details for logging
    const existing = await db.select().from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
    if (existing.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }

    // Check permissions
    if (!isMaster && existing[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot delete courses from other companies" });
    }

    // Check if course has any assignments - warn but allow deletion (cascade)
    const assignmentCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(lmsAssignments)
      .where(eq(lmsAssignments.courseId, courseId));
    
    const hasAssignments = assignmentCount[0]?.count > 0;

    // Manual cascade deletion to handle foreign key constraints properly
    // 1. First get the quiz ID for this course
    const existingQuiz = await db
      .select({ id: lmsQuizzes.id })
      .from(lmsQuizzes)
      .where(eq(lmsQuizzes.courseId, courseId))
      .limit(1);

    if (existingQuiz.length > 0) {
      const quizId = existingQuiz[0].id;
      
      // 2. Delete quiz questions first (child of quiz)
      await db.delete(lmsQuestions).where(eq(lmsQuestions.quizId, quizId));
      
      // 3. Delete the quiz (child of course)
      await db.delete(lmsQuizzes).where(eq(lmsQuizzes.id, quizId));
    }

    // 4. Delete assignments (child of course)
    await db.delete(lmsAssignments).where(eq(lmsAssignments.courseId, courseId));

    // 5. Finally delete the course (parent)
    await db.delete(lmsCourses).where(eq(lmsCourses.id, courseId));

    await logActivity({
      action: "DELETE_COURSE",
      resourceType: "lms_course",
      resourceId: courseId,
      details: { 
        title: existing[0].title,
        hadAssignments: hasAssignments,
        assignmentCount: assignmentCount[0]?.count || 0
      },
      req,
      userId: req.user!.id,
      companyId: existing[0].companyId
    });

    res.json({ 
      success: true, 
      message: hasAssignments 
        ? `Course deleted successfully. ${assignmentCount[0]?.count} assignments were also removed.`
        : "Course deleted successfully."
    });
  } catch (error) {
    console.error("Error deleting course:", error);
    res.status(500).json({ error: "Failed to delete course" });
  }
});

/**
 * List courses
 */
lmsRouter.get("/courses", async (req: Request, res: Response) => {
  try {
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    const { companyId: filterCompanyId, search, limit = 50, offset = 0 } = req.query;

    let whereConditions = [];

    // Company filtering
    if (isMaster && filterCompanyId) {
      whereConditions.push(eq(lmsCourses.companyId, parseInt(filterCompanyId as string)));
    } else if (!isMaster) {
      whereConditions.push(eq(lmsCourses.companyId, userCompanyId!));
    }

    // Search filtering
    if (search) {
      whereConditions.push(
        or(
          like(lmsCourses.title, `%${search}%`),
          like(lmsCourses.description, `%${search}%`)
        )
      );
    }

    const courses = await db
      .select({
        id: lmsCourses.id,
        title: lmsCourses.title,
        description: lmsCourses.description,
        videoPath: lmsCourses.videoPath,
        videoUrl: lmsCourses.videoUrl,
        minWatchPercent: lmsCourses.minWatchPercent,
        passScorePercent: lmsCourses.passScorePercent,
        durationSeconds: lmsCourses.durationSeconds,
        createdAt: lmsCourses.createdAt,
        companyId: lmsCourses.companyId
      })
      .from(lmsCourses)
      .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
      .orderBy(desc(lmsCourses.createdAt))
      .limit(parseInt(limit as string))
      .offset(parseInt(offset as string));

    // Fetch company assignments for each course
    const coursesWithCompanies = await Promise.all(
      courses.map(async (course) => {
        const companyAssignments = await db
          .select({ companyId: lmsCourseCompanies.companyId })
          .from(lmsCourseCompanies)
          .where(eq(lmsCourseCompanies.courseId, course.id));
        
        return {
          ...course,
          assignedCompanyIds: companyAssignments.map(ca => ca.companyId)
        };
      })
    );

    res.json({ courses: coursesWithCompanies });
  } catch (error) {
    console.error("Error listing courses:", error);
    res.status(500).json({ error: "Failed to list courses" });
  }
});

/**
 * Update course duration
 */
lmsRouter.patch("/courses/:id/duration", async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.id);
    const { durationSeconds } = req.body;
    const userId = req.user!.id;
    const userCompanyId = req.user!.companyId;
    const isMaster = req.user!.role === "master_admin";

    if (!courseId || durationSeconds < 0) {
      return res.status(400).json({ error: "Invalid course ID or duration" });
    }

    // Verify access to the course
    if (!isMaster) {
      const courseAccess = await db
        .select({ companyId: lmsCourses.companyId })
        .from(lmsCourses)
        .where(eq(lmsCourses.id, courseId))
        .limit(1);

      if (courseAccess.length === 0 || courseAccess[0].companyId !== userCompanyId) {
        return res.status(403).json({ error: "Access denied" });
      }
    }

    // Update course duration
    const updatedCourse = await db
      .update(lmsCourses)
      .set({ durationSeconds: Math.floor(durationSeconds) })
      .where(eq(lmsCourses.id, courseId))
      .returning({ id: lmsCourses.id, durationSeconds: lmsCourses.durationSeconds });

    console.log(`Updated course ${courseId} duration to ${durationSeconds} seconds`);
    res.json({ success: true, course: updatedCourse[0] });
  } catch (error) {
    console.error("Error updating course duration:", error);
    res.status(500).json({ error: "Failed to update course duration" });
  }
});

/**
 * Create quiz for a course
 */
lmsRouter.post("/courses/:id/quiz", requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.id);
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    // Verify course exists and user has access
    const course = await db.select().from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
    if (course.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }

    if (!isMaster && course[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot create quiz for courses from other companies" });
    }

    // Check if quiz already exists
    const existingQuiz = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.courseId, courseId)).limit(1);
    if (existingQuiz.length > 0) {
      return res.json({ success: true, quiz: existingQuiz[0] });
    }

    const newQuiz = await db.insert(lmsQuizzes).values({
      courseId
    }).returning();

    await logActivity({
      action: "CREATE_QUIZ",
      resourceType: "lms_quiz",
      resourceId: newQuiz[0].id,
      details: { courseId },
      req,
      userId: req.user!.id,
      companyId: course[0].companyId
    });

    res.json({ success: true, quiz: newQuiz[0] });
  } catch (error) {
    console.error("Error creating quiz:", error);
    res.status(500).json({ error: "Failed to create quiz" });
  }
});

/**
 * Get questions for a quiz
 */
lmsRouter.get("/quizzes/:quizId/questions", async (req: Request, res: Response) => {
  try {
    const quizId = parseInt(req.params.quizId);

    // Verify quiz exists and check permissions
    const quiz = await db
      .select({
        quizId: lmsQuizzes.id,
        courseId: lmsQuizzes.courseId,
        companyId: lmsCourses.companyId
      })
      .from(lmsQuizzes)
      .innerJoin(lmsCourses, eq(lmsQuizzes.courseId, lmsCourses.id))
      .where(eq(lmsQuizzes.id, quizId))
      .limit(1);

    if (quiz.length === 0) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    if (!isMaster && quiz[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot access quiz from other companies" });
    }

    // Get questions for this quiz
    const questions = await db
      .select()
      .from(lmsQuestions)
      .where(eq(lmsQuestions.quizId, quizId))
      .orderBy(lmsQuestions.id);

    res.json({ success: true, questions });
  } catch (error) {
    console.error("Error fetching questions:", error);
    res.status(500).json({ error: "Failed to fetch questions" });
  }
});

/**
 * Add questions to a quiz
 */
lmsRouter.post("/quizzes/:quizId/questions", requireAdmin, async (req: Request, res: Response) => {
  try {
    const quizId = parseInt(req.params.quizId);
    const { questions } = req.body;

    if (!questions || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ error: "Questions array is required" });
    }

    // Verify quiz exists and get associated course for permissions
    const quiz = await db
      .select({
        quizId: lmsQuizzes.id,
        courseId: lmsQuizzes.courseId,
        companyId: lmsCourses.companyId
      })
      .from(lmsQuizzes)
      .innerJoin(lmsCourses, eq(lmsQuizzes.courseId, lmsCourses.id))
      .where(eq(lmsQuizzes.id, quizId))
      .limit(1);

    if (quiz.length === 0) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    if (!isMaster && quiz[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot modify quiz from other companies" });
    }

    // Validate and insert questions
    const questionValues = questions.map((q: any) => ({
      quizId,
      qtype: q.qtype,
      prompt: q.prompt,
      options: q.options || null,
      correctAnswers: q.correctAnswers,
      explanation: q.explanation || null
    }));

    const newQuestions = await db.insert(lmsQuestions).values(questionValues).returning();

    await logActivity({
      action: "ADD_QUESTIONS",
      resourceType: "lms_quiz",
      resourceId: quizId,
      details: { questionCount: questions.length, courseId: quiz[0].courseId },
      req,
      userId: req.user!.id,
      companyId: quiz[0].companyId
    });

    res.json({ success: true, questions: newQuestions });
  } catch (error) {
    console.error("Error adding questions:", error);
    res.status(500).json({ error: "Failed to add questions" });
  }
});

/**
 * Update a specific question
 */
lmsRouter.put("/questions/:questionId", requireAdmin, async (req: Request, res: Response) => {
  try {
    const questionId = parseInt(req.params.questionId);
    const { qtype, prompt, options, correctAnswers, explanation } = req.body;

    if (!qtype || !prompt) {
      return res.status(400).json({ error: "Question type and prompt are required" });
    }

    // Verify question exists and check permissions
    const question = await db
      .select({
        questionId: lmsQuestions.id,
        quizId: lmsQuestions.quizId,
        courseId: lmsQuizzes.courseId,
        companyId: lmsCourses.companyId
      })
      .from(lmsQuestions)
      .innerJoin(lmsQuizzes, eq(lmsQuestions.quizId, lmsQuizzes.id))
      .innerJoin(lmsCourses, eq(lmsQuizzes.courseId, lmsCourses.id))
      .where(eq(lmsQuestions.id, questionId))
      .limit(1);

    if (question.length === 0) {
      return res.status(404).json({ error: "Question not found" });
    }

    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    if (!isMaster && question[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot modify question from other companies" });
    }

    // Update the question
    const updatedQuestion = await db
      .update(lmsQuestions)
      .set({
        qtype,
        prompt,
        options: options || null,
        correctAnswers,
        explanation: explanation || null
      })
      .where(eq(lmsQuestions.id, questionId))
      .returning();

    await logActivity({
      action: "UPDATE_QUESTION",
      resourceType: "lms_question",
      resourceId: questionId,
      details: { quizId: question[0].quizId, courseId: question[0].courseId },
      req,
      userId: req.user!.id,
      companyId: question[0].companyId
    });

    res.json({ success: true, question: updatedQuestion[0] });
  } catch (error) {
    console.error("Error updating question:", error);
    res.status(500).json({ error: "Failed to update question" });
  }
});

/**
 * Delete a specific question
 */
lmsRouter.delete("/questions/:questionId", requireAdmin, async (req: Request, res: Response) => {
  try {
    const questionId = parseInt(req.params.questionId);

    // Verify question exists and check permissions
    const question = await db
      .select({
        questionId: lmsQuestions.id,
        quizId: lmsQuestions.quizId,
        courseId: lmsQuizzes.courseId,
        companyId: lmsCourses.companyId
      })
      .from(lmsQuestions)
      .innerJoin(lmsQuizzes, eq(lmsQuestions.quizId, lmsQuizzes.id))
      .innerJoin(lmsCourses, eq(lmsQuizzes.courseId, lmsCourses.id))
      .where(eq(lmsQuestions.id, questionId))
      .limit(1);

    if (question.length === 0) {
      return res.status(404).json({ error: "Question not found" });
    }

    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    if (!isMaster && question[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot delete question from other companies" });
    }

    // Delete the question
    await db.delete(lmsQuestions).where(eq(lmsQuestions.id, questionId));

    await logActivity({
      action: "DELETE_QUESTION",
      resourceType: "lms_question",
      resourceId: questionId,
      details: { quizId: question[0].quizId, courseId: question[0].courseId },
      req,
      userId: req.user!.id,
      companyId: question[0].companyId
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting question:", error);
    res.status(500).json({ error: "Failed to delete question" });
  }
});

/**
 * Create assignment
 */
lmsRouter.post("/assignments", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { userId, courseId, dueAt, employeeNumber, email } = req.body;
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    let targetUserId = userId;
    let targetCompanyId = userCompanyId;

    // If userId not provided, look up by employeeNumber or email
    if (!targetUserId && (employeeNumber || email)) {
      let foundUsers;
      
      if (employeeNumber) {
        foundUsers = await db.select().from(users).where(eq(users.employeeNumber, employeeNumber)).limit(1);
      } else if (email) {
        foundUsers = await db.select().from(users).where(eq(users.email, email)).limit(1);
      }
      if (!foundUsers || foundUsers.length === 0) {
        return res.status(404).json({ error: "User not found" });
      }

      targetUserId = foundUsers[0].id;
      targetCompanyId = foundUsers[0].companyId;
    }

    if (!targetUserId || !courseId) {
      return res.status(400).json({ error: "userId and courseId are required" });
    }

    // Verify course exists and permissions
    const course = await db.select().from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
    if (course.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }

    if (!isMaster && course[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot assign courses from other companies" });
    }

    // Check if assignment already exists
    const existingAssignment = await db
      .select()
      .from(lmsAssignments)
      .where(and(
        eq(lmsAssignments.userId, targetUserId),
        eq(lmsAssignments.courseId, courseId)
      ))
      .limit(1);

    if (existingAssignment.length > 0) {
      return res.status(400).json({ error: "Assignment already exists", assignment: existingAssignment[0] });
    }

    const newAssignment = await db.insert(lmsAssignments).values({
      companyId: targetCompanyId!,
      userId: targetUserId,
      courseId,
      dueAt: dueAt ? new Date(dueAt) : null
    }).returning();

    await logActivity({
      action: "CREATE_ASSIGNMENT",
      resourceType: "lms_assignment",
      resourceId: newAssignment[0].id,
      details: { userId: targetUserId, courseId, dueAt },
      req,
      userId: req.user!.id,
      companyId: targetCompanyId!
    });

    res.json({ success: true, assignment: newAssignment[0] });
  } catch (error) {
    console.error("Error creating assignment:", error);
    res.status(500).json({ error: "Failed to create assignment" });
  }
});

/**
 * Delete assignment (unassign course from user)
 */
lmsRouter.delete("/assignments/:assignmentId", requireAdmin, async (req: Request, res: Response) => {
  try {
    const assignmentId = parseInt(req.params.assignmentId);
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    if (!assignmentId || isNaN(assignmentId)) {
      return res.status(400).json({ error: "Invalid assignment ID" });
    }

    // Get assignment to check permissions
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(eq(lmsAssignments.id, assignmentId))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(404).json({ error: "Assignment not found" });
    }

    // Check permissions - can only delete assignments in your company (unless master admin)
    if (!isMaster && assignment[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Cannot delete assignments from other companies" });
    }

    // Delete the assignment
    await db.delete(lmsAssignments).where(eq(lmsAssignments.id, assignmentId));

    await logActivity({
      action: "DELETE_ASSIGNMENT",
      resourceType: "lms_assignment",
      resourceId: assignmentId,
      details: { 
        userId: assignment[0].userId, 
        courseId: assignment[0].courseId,
        originalStatus: assignment[0].status 
      },
      req,
      userId: req.user!.id,
      companyId: assignment[0].companyId
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting assignment:", error);
    res.status(500).json({ error: "Failed to delete assignment" });
  }
});

// LEARNER ROUTES

/**
 * Get user assignments
 */
lmsRouter.get("/assignments", async (req: Request, res: Response) => {
  try {
    const { mine, courseId } = req.query;
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    let whereConditions = [];

    // If courseId is specified, filter by that course
    if (courseId) {
      whereConditions.push(eq(lmsAssignments.courseId, parseInt(courseId as string)));
      // For course-specific queries, company admins can see all assignments in their company for that course
      // Master admins can see all assignments for that course
      if (!isMaster) {
        whereConditions.push(eq(lmsAssignments.companyId, userCompanyId!));
      }
    } else if (mine === "true" || (!isMaster && req.user?.role === "employee")) {
      // Regular users can only see their own assignments
      whereConditions.push(eq(lmsAssignments.userId, req.user!.id));
    } else if (!isMaster) {
      // Company admins can see all assignments in their company
      whereConditions.push(eq(lmsAssignments.companyId, userCompanyId!));
    }

    const assignments = await db
      .select({
        id: lmsAssignments.id,
        userId: lmsAssignments.userId,
        status: lmsAssignments.status,
        assignedAt: lmsAssignments.assignedAt,
        dueAt: lmsAssignments.dueAt,
        watchedPercent: lmsAssignments.watchedPercent,
        attempts: lmsAssignments.attempts,
        scorePercent: lmsAssignments.scorePercent,
        passed: lmsAssignments.passed,
        completedAt: lmsAssignments.completedAt,
        courseTitle: lmsCourses.title,
        courseDescription: lmsCourses.description,
        courseId: lmsCourses.id,
        // User information
        userName: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
        userEmail: users.email,
        employeeNumber: users.employeeNumber
      })
      .from(lmsAssignments)
      .innerJoin(lmsCourses, eq(lmsAssignments.courseId, lmsCourses.id))
      .innerJoin(users, eq(lmsAssignments.userId, users.id))
      .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
      .orderBy(desc(lmsAssignments.assignedAt));

    res.json({ assignments });
  } catch (error) {
    console.error("Error getting assignments:", error);
    res.status(500).json({ error: "Failed to get assignments" });
  }
});

/**
 * Get individual assignment by ID
 */
lmsRouter.get("/assignments/:assignmentId", async (req: Request, res: Response) => {
  try {
    const assignmentId = parseInt(req.params.assignmentId);
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    if (!assignmentId || isNaN(assignmentId)) {
      return res.status(400).json({ error: "Invalid assignment ID" });
    }

    const assignmentData = await db
      .select({
        // Assignment fields
        id: lmsAssignments.id,
        courseId: lmsAssignments.courseId,
        userId: lmsAssignments.userId,
        status: lmsAssignments.status,
        lastPositionSeconds: lmsAssignments.lastPositionSeconds,
        watchedSeconds: lmsAssignments.watchedSeconds,
        watchedPercent: lmsAssignments.watchedPercent,
        attempts: lmsAssignments.attempts,
        scorePercent: lmsAssignments.scorePercent,
        passed: lmsAssignments.passed,
        assignedAt: lmsAssignments.assignedAt,
        dueAt: lmsAssignments.dueAt,
        completedAt: lmsAssignments.completedAt,
        // Course fields (flattened)
        courseTitle: lmsCourses.title,
        courseDescription: lmsCourses.description,
        courseVideoPath: lmsCourses.videoPath,
        courseVideoUrl: lmsCourses.videoUrl,
        courseMinWatchPercent: lmsCourses.minWatchPercent,
        coursePassScorePercent: lmsCourses.passScorePercent,
        courseDurationSeconds: lmsCourses.durationSeconds
      })
      .from(lmsAssignments)
      .innerJoin(lmsCourses, eq(lmsAssignments.courseId, lmsCourses.id))
      .where(eq(lmsAssignments.id, assignmentId))
      .limit(1);

    if (assignmentData.length === 0) {
      return res.status(404).json({ error: "Assignment not found" });
    }

    const rawAssignment = assignmentData[0];
    
    // Format the response to match frontend interface
    const formattedAssignment = {
      id: rawAssignment.id,
      courseId: rawAssignment.courseId,
      userId: rawAssignment.userId,
      status: rawAssignment.status,
      lastPositionSeconds: rawAssignment.lastPositionSeconds || 0,
      watchedSeconds: rawAssignment.watchedSeconds || 0,
      watchedPercent: rawAssignment.watchedPercent || 0,
      attempts: rawAssignment.attempts || 0,
      scorePercent: rawAssignment.scorePercent,
      passed: rawAssignment.passed,
      assignedAt: rawAssignment.assignedAt,
      dueAt: rawAssignment.dueAt,
      completedAt: rawAssignment.completedAt,
      course: {
        id: rawAssignment.courseId,
        title: rawAssignment.courseTitle,
        description: rawAssignment.courseDescription,
        videoPath: rawAssignment.courseVideoPath,
        videoUrl: rawAssignment.courseVideoUrl || "",
        minWatchPercent: rawAssignment.courseMinWatchPercent,
        passScorePercent: rawAssignment.coursePassScorePercent,
        durationSeconds: rawAssignment.courseDurationSeconds || 0
      }
    };

    // Check access permissions
    if (!isMaster && formattedAssignment.userId !== req.user!.id) {
      // Company admins can access assignments in their company
      if (req.user!.role === "company_admin") {
        // Check if the assignment belongs to their company
        const assignmentWithCompany = await db
          .select({ companyId: lmsAssignments.companyId })
          .from(lmsAssignments)
          .where(eq(lmsAssignments.id, assignmentId))
          .limit(1);
          
        if (assignmentWithCompany.length === 0 || assignmentWithCompany[0].companyId !== userCompanyId) {
          return res.status(403).json({ error: "Access denied" });
        }
      } else {
        return res.status(403).json({ error: "Access denied" });
      }
    }

    console.log("=== ASSIGNMENT DATA RESPONSE ===");
    console.log("Assignment ID:", assignmentId);
    console.log("Formatted Assignment:", JSON.stringify(formattedAssignment, null, 2));
    
    res.json({ assignment: formattedAssignment });
  } catch (error) {
    console.error("Error getting assignment:", error);
    res.status(500).json({ error: "Failed to get assignment" });
  }
});

/**
 * Get my assignments (current user's assignments only)
 */
lmsRouter.get("/my-assignments", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const assignmentsData = await db
      .select({
        id: lmsAssignments.id,
        courseId: lmsAssignments.courseId,
        status: lmsAssignments.status,
        assignedAt: lmsAssignments.assignedAt,
        dueAt: lmsAssignments.dueAt,
        lastPositionSeconds: lmsAssignments.lastPositionSeconds,
        watchedSeconds: lmsAssignments.watchedSeconds,
        watchedPercent: lmsAssignments.watchedPercent,
        attempts: lmsAssignments.attempts,
        scorePercent: lmsAssignments.scorePercent,
        passed: lmsAssignments.passed,
        completedAt: lmsAssignments.completedAt,
        // Course details
        courseTitle: lmsCourses.title,
        courseDescription: lmsCourses.description,
        courseMinWatchPercent: lmsCourses.minWatchPercent,
        coursePassScorePercent: lmsCourses.passScorePercent,
        courseDurationSeconds: lmsCourses.durationSeconds
      })
      .from(lmsAssignments)
      .innerJoin(lmsCourses, eq(lmsAssignments.courseId, lmsCourses.id))
      .where(eq(lmsAssignments.userId, userId))
      .orderBy(desc(lmsAssignments.assignedAt));

    // Transform the data to match the expected frontend structure
    const assignments = assignmentsData.map(row => ({
      id: row.id,
      courseId: row.courseId,
      status: row.status,
      assignedAt: row.assignedAt,
      dueAt: row.dueAt,
      lastPositionSeconds: row.lastPositionSeconds || 0,
      watchedSeconds: row.watchedSeconds || 0,
      watchedPercent: row.watchedPercent || 0,
      attempts: row.attempts || 0,
      scorePercent: row.scorePercent,
      passed: row.passed,
      completedAt: row.completedAt,
      course: {
        id: row.courseId,
        title: row.courseTitle,
        description: row.courseDescription,
        minWatchPercent: row.courseMinWatchPercent,
        passScorePercent: row.coursePassScorePercent,
        durationSeconds: row.courseDurationSeconds
      }
    }));

    res.json({ assignments });
  } catch (error) {
    console.error("Error getting my assignments:", error);
    res.status(500).json({ error: "Failed to get my assignments" });
  }
});

/**
 * Get completion report
 * Returns completed courses grouped by course, then by employee last name
 */
lmsRouter.get("/completion-report", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    console.log("=== COMPLETION REPORT DEBUG ===");
    console.log("Start Date:", startDate);
    console.log("End Date:", endDate);
    console.log("User Company ID:", userCompanyId);
    console.log("Is Master:", isMaster);

    if (!startDate || !endDate) {
      return res.status(400).json({ error: "Start date and end date are required" });
    }

    // Use simple where conditions without complex SQL
    let whereConditions: any[] = [
      eq(lmsAssignments.status, "COMPLETED")
    ];

    // Company admins can only see their company's data
    if (!isMaster) {
      whereConditions.push(eq(lmsAssignments.companyId, userCompanyId!));
    }

    console.log("Where conditions count:", whereConditions.length);

    const completedAssignments = await db
      .select({
        assignmentId: lmsAssignments.id,
        courseId: lmsAssignments.courseId,
        userId: lmsAssignments.userId,
        status: lmsAssignments.status,
        completedAt: lmsAssignments.completedAt,
        attempts: lmsAssignments.attempts,
        scorePercent: lmsAssignments.scorePercent,
        passed: lmsAssignments.passed,
        courseTitle: lmsCourses.title,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        userEmployeeNumber: users.employeeNumber,
        companyId: lmsAssignments.companyId,
        companyName: companies.name,
      })
      .from(lmsAssignments)
      .innerJoin(lmsCourses, eq(lmsAssignments.courseId, lmsCourses.id))
      .innerJoin(users, eq(lmsAssignments.userId, users.id))
      .innerJoin(companies, eq(lmsAssignments.companyId, companies.id))
      .where(and(...whereConditions))
      .orderBy(lmsCourses.title, users.lastName, users.firstName);

    console.log("Raw assignments found:", completedAssignments.length);

    // Filter by date range in JavaScript for now to avoid SQL issues
    const filteredAssignments = completedAssignments.filter(assignment => {
      if (!assignment.completedAt) return false;
      const completedDate = new Date(assignment.completedAt);
      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      end.setHours(23, 59, 59, 999); // Include the full end date
      return completedDate >= start && completedDate <= end;
    });

    console.log("Filtered assignments found:", filteredAssignments.length);

    // Group by course, then by employee
    const reportData: any = {};
    
    filteredAssignments.forEach((assignment) => {
      const courseKey = `${assignment.courseId}`;
      
      if (!reportData[courseKey]) {
        reportData[courseKey] = {
          courseId: assignment.courseId,
          courseTitle: assignment.courseTitle,
          companyName: assignment.companyName,
          employees: {}
        };
      }
      
      const employeeKey = `${assignment.userId}`;
      
      if (!reportData[courseKey].employees[employeeKey]) {
        reportData[courseKey].employees[employeeKey] = {
          userId: assignment.userId,
          employeeNumber: assignment.userEmployeeNumber,
          firstName: assignment.userFirstName,
          lastName: assignment.userLastName,
          completedAt: assignment.completedAt,
          attempts: assignment.attempts,
          scorePercent: assignment.scorePercent,
          passed: assignment.passed
        };
      }
    });

    // Convert to array format and sort by course title, then employee last name
    const formattedReport = Object.values(reportData)
      .sort((a: any, b: any) => a.courseTitle.localeCompare(b.courseTitle))
      .map((course: any) => ({
        ...course,
        employees: Object.values(course.employees)
          .sort((a: any, b: any) => a.lastName.localeCompare(b.lastName))
      }));

    console.log("Final report courses:", formattedReport.length);
    console.log("=== COMPLETION REPORT DEBUG END ===");

    res.json({ 
      report: formattedReport,
      dateRange: { startDate, endDate },
      totalCompletions: filteredAssignments.length
    });
  } catch (error) {
    console.error("Error generating completion report:", error);
    res.status(500).json({ error: "Failed to generate completion report" });
  }
});

/**
 * Get course player state
 */
lmsRouter.get("/courses/:id/player-state", async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.id);
    const userId = req.user!.id;

    // Get assignment for this user and course
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(and(
        eq(lmsAssignments.userId, userId),
        eq(lmsAssignments.courseId, courseId)
      ))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(404).json({ error: "Assignment not found" });
    }

    // Get course details
    const course = await db
      .select()
      .from(lmsCourses)
      .where(eq(lmsCourses.id, courseId))
      .limit(1);

    if (course.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }

    const assignmentData = assignment[0];
    const courseData = course[0];

    // Check if quiz can be started
    const quizEligibility = await canStartQuiz(assignmentData.id);

    await logActivity({
      action: "VIEW_COURSE",
      resourceType: "lms_course",
      resourceId: courseId,
      details: { assignmentId: assignmentData.id },
      req,
      userId,
      companyId: assignmentData.companyId
    });

    res.json({
      assignmentId: assignmentData.id,
      watchedPercent: assignmentData.watchedPercent,
      lastPositionSeconds: assignmentData.lastPositionSeconds,
      status: assignmentData.status,
      attempts: assignmentData.attempts,
      scorePercent: assignmentData.scorePercent,
      passed: assignmentData.passed,
      canStartQuiz: quizEligibility.canStart,
      quizReason: quizEligibility.reason,
      minWatchPercent: courseData.minWatchPercent,
      passScorePercent: courseData.passScorePercent,
      title: courseData.title,
      description: courseData.description,
      durationSeconds: courseData.durationSeconds
    });
  } catch (error) {
    console.error("Error getting player state:", error);
    res.status(500).json({ error: "Failed to get player state" });
  }
});

/**
 * Get video URL with token
 */
lmsRouter.get("/courses/:id/player-url", async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.id);
    const userId = req.user!.id;

    // Verify user has assignment for this course
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(and(
        eq(lmsAssignments.userId, userId),
        eq(lmsAssignments.courseId, courseId)
      ))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(403).json({ error: "No assignment found for this course" });
    }

    // Generate short-lived token (5 minutes)
    const token = makeVideoToken(userId, courseId, 5 * 60 * 1000);

    res.json({
      src: `/api/lms/video/${courseId}?token=${encodeURIComponent(token)}`
    });
  } catch (error) {
    console.error("Error generating video URL:", error);
    res.status(500).json({ error: "Failed to generate video URL" });
  }
});

/**
 * Assignment progress update (used by CoursePlayer frontend)
 */
lmsRouter.post("/assignments/:id/progress", async (req: Request, res: Response) => {
  try {
    const assignmentId = parseInt(req.params.id);
    const { positionSeconds, playedDelta } = req.body;
    const userId = req.user!.id;

    console.log("=== PROGRESS UPDATE ===");
    console.log("Assignment ID:", assignmentId);
    console.log("Position Seconds:", positionSeconds);
    console.log("Played Delta:", playedDelta);
    console.log("User ID:", userId);

    if (!assignmentId || positionSeconds < 0 || playedDelta < 0) {
      return res.status(400).json({ error: "Invalid progress data" });
    }

    // Verify assignment belongs to user
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(and(
        eq(lmsAssignments.id, assignmentId),
        eq(lmsAssignments.userId, userId)
      ))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(403).json({ error: "Assignment not found or access denied" });
    }

    const progress = await applyHeartbeat({
      assignmentId,
      positionSeconds,
      playedDelta,
      ipAddress: req.ip || "unknown"
    });

    console.log("Progress update result:", progress);
    res.json({ success: true, progress });
  } catch (error) {
    console.error("Error updating progress:", error);
    res.status(500).json({ error: "Failed to update progress" });
  }
});

/**
 * Video progress heartbeat
 */
lmsRouter.post("/progress/heartbeat", async (req: Request, res: Response) => {
  try {
    const { assignmentId, positionSeconds, playedDelta } = req.body;
    const userId = req.user!.id;

    if (!assignmentId || positionSeconds < 0 || playedDelta < 0) {
      return res.status(400).json({ error: "Invalid heartbeat data" });
    }

    // Verify assignment belongs to user
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(and(
        eq(lmsAssignments.id, assignmentId),
        eq(lmsAssignments.userId, userId)
      ))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(403).json({ error: "Assignment not found or access denied" });
    }

    const progress = await applyHeartbeat({
      assignmentId,
      positionSeconds,
      playedDelta,
      ipAddress: req.ip
    });

    res.json({ success: true, progress });
  } catch (error) {
    console.error("Error processing heartbeat:", error);
    res.status(500).json({ error: "Failed to process heartbeat" });
  }
});

/**
 * Start quiz attempt
 */
lmsRouter.post("/quizzes/:id/attempts", async (req: Request, res: Response) => {
  try {
    const quizId = parseInt(req.params.id);
    const userId = req.user!.id;

    // Get quiz and course info
    const quiz = await db
      .select({
        quizId: lmsQuizzes.id,
        courseId: lmsQuizzes.courseId,
        companyId: lmsCourses.companyId
      })
      .from(lmsQuizzes)
      .innerJoin(lmsCourses, eq(lmsQuizzes.courseId, lmsCourses.id))
      .where(eq(lmsQuizzes.id, quizId))
      .limit(1);

    if (quiz.length === 0) {
      return res.status(404).json({ error: "Quiz not found" });
    }

    // Get user's assignment
    const assignment = await db
      .select()
      .from(lmsAssignments)
      .where(and(
        eq(lmsAssignments.userId, userId),
        eq(lmsAssignments.courseId, quiz[0].courseId)
      ))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(403).json({ error: "No assignment found for this course" });
    }

    // Check if user can start quiz
    const quizEligibility = await canStartQuiz(assignment[0].id);
    if (!quizEligibility.canStart) {
      return res.status(403).json({ error: quizEligibility.reason });
    }

    // Get quiz questions
    const questions = await db
      .select({
        id: lmsQuestions.id,
        qtype: lmsQuestions.qtype,
        prompt: lmsQuestions.prompt,
        options: lmsQuestions.options
        // Don't include correct answers or explanations
      })
      .from(lmsQuestions)
      .where(eq(lmsQuestions.quizId, quizId))
      .orderBy(lmsQuestions.id);

    // Create quiz attempt
    const attempt = await db.insert(lmsQuizAttempts).values({
      assignmentId: assignment[0].id,
      ip: req.ip
    }).returning();

    await logActivity({
      action: "START_QUIZ",
      resourceType: "lms_quiz_attempt",
      resourceId: attempt[0].id,
      details: { quizId, courseId: quiz[0].courseId, assignmentId: assignment[0].id },
      req,
      userId,
      companyId: quiz[0].companyId
    });

    res.json({
      success: true,
      attempt: {
        id: attempt[0].id,
        startedAt: attempt[0].startedAt
      },
      questions
    });
  } catch (error) {
    console.error("Error starting quiz attempt:", error);
    res.status(500).json({ error: "Failed to start quiz attempt" });
  }
});

/**
 * Submit quiz answers and grade
 */
lmsRouter.post("/quiz-attempts/:attemptId/answers", async (req: Request, res: Response) => {
  try {
    const attemptId = parseInt(req.params.attemptId);
    const { answers } = req.body;
    const userId = req.user!.id;

    if (!answers || typeof answers !== "object") {
      return res.status(400).json({ error: "Answers object is required" });
    }

    // Get attempt and verify ownership
    const attempt = await db
      .select({
        attemptId: lmsQuizAttempts.id,
        assignmentId: lmsQuizAttempts.assignmentId,
        startedAt: lmsQuizAttempts.startedAt,
        userId: lmsAssignments.userId,
        courseId: lmsAssignments.courseId,
        companyId: lmsAssignments.companyId,
        quizId: lmsQuizzes.id,
        passScorePercent: lmsCourses.passScorePercent
      })
      .from(lmsQuizAttempts)
      .innerJoin(lmsAssignments, eq(lmsQuizAttempts.assignmentId, lmsAssignments.id))
      .innerJoin(lmsCourses, eq(lmsAssignments.courseId, lmsCourses.id))
      .innerJoin(lmsQuizzes, eq(lmsQuizzes.courseId, lmsCourses.id))
      .where(eq(lmsQuizAttempts.id, attemptId))
      .limit(1);

    if (attempt.length === 0) {
      return res.status(404).json({ error: "Quiz attempt not found" });
    }

    const attemptData = attempt[0];

    if (attemptData.userId !== userId) {
      return res.status(403).json({ error: "Access denied to this quiz attempt" });
    }

    // Get quiz questions with correct answers
    const questions = await db
      .select()
      .from(lmsQuestions)
      .where(eq(lmsQuestions.quizId, attemptData.quizId))
      .orderBy(lmsQuestions.id);

    // Grade the quiz
    let correctCount = 0;
    const gradingDetails: any = {};

    for (const question of questions) {
      const questionId = question.id.toString();
      const userAnswer = answers[questionId];
      const correctAnswers = question.correctAnswers;

      let isCorrect = false;

      if (question.qtype === "true_false") {
        isCorrect = userAnswer === correctAnswers;
      } else if (question.qtype === "mcq_single") {
        isCorrect = Array.isArray(correctAnswers) && correctAnswers.includes(userAnswer);
      } else if (question.qtype === "mcq_multi") {
        if (Array.isArray(userAnswer) && Array.isArray(correctAnswers)) {
          isCorrect = userAnswer.length === correctAnswers.length && 
                     userAnswer.every((ans: number) => correctAnswers.includes(ans));
        }
      }

      if (isCorrect) correctCount++;

      gradingDetails[questionId] = {
        userAnswer,
        correctAnswers,
        isCorrect,
        explanation: question.explanation
      };
    }

    const scorePercent = Math.round((correctCount / questions.length) * 100);
    const passed = scorePercent >= attemptData.passScorePercent;

    // Update quiz attempt
    const completedAttempt = await db
      .update(lmsQuizAttempts)
      .set({
        completedAt: new Date(),
        scorePercent,
        passed,
        answers
      })
      .where(eq(lmsQuizAttempts.id, attemptId))
      .returning();

    // Update assignment
    const status = passed ? "COMPLETED" : "FAILED";
    await db
      .update(lmsAssignments)
      .set({
        attempts: sql`attempts + 1`,
        scorePercent,
        passed,
        status,
        completedAt: passed ? new Date() : null
      })
      .where(eq(lmsAssignments.id, attemptData.assignmentId));

    // Log the quiz completion
    await logActivity({
      action: passed ? "PASS_QUIZ" : "FAIL_QUIZ",
      resourceType: "lms_quiz_attempt",
      resourceId: attemptId,
      details: { 
        scorePercent, 
        passed, 
        correctCount, 
        totalQuestions: questions.length,
        courseId: attemptData.courseId 
      },
      req,
      userId,
      companyId: attemptData.companyId
    });

    // Emit webhook if passed
    if (passed) {
      try {
        await emitQuizPassedEvent(
          attemptData.companyId,
          userId,
          attemptData.courseId,
          attemptData.assignmentId,
          scorePercent,
          {
            attemptId,
            correctCount,
            totalQuestions: questions.length,
            startedAt: attemptData.startedAt,
            completedAt: completedAttempt[0].completedAt
          }
        );
      } catch (webhookError) {
        console.error("Failed to emit quiz passed webhook:", webhookError);
        // Don't fail the request if webhook fails
      }
    }

    res.json({
      success: true,
      results: {
        scorePercent,
        passed,
        correctCount,
        totalQuestions: questions.length,
        gradingDetails: gradingDetails
      }
    });
  } catch (error) {
    console.error("Error grading quiz:", error);
    res.status(500).json({ error: "Failed to grade quiz" });
  }
});

/**
 * Protected video streaming
 */
lmsRouter.get("/video/:courseId", async (req: Request, res: Response) => {
  try {
    const courseId = parseInt(req.params.courseId);
    const token = req.query.token as string;

    if (!token) {
      return res.status(401).json({ error: "Video token required" });
    }

    // Verify token
    const tokenPayload = verifyVideoToken(token);
    if (!tokenPayload) {
      return res.status(401).json({ error: "Invalid or expired video token" });
    }

    if (tokenPayload.courseId !== courseId) {
      return res.status(403).json({ error: "Token does not match course" });
    }

    // Get course and verify user has assignment (unless master admin)
    const course = await db.select().from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);
    if (course.length === 0) {
      return res.status(404).json({ error: "Course not found" });
    }

    const { isMaster } = getTenantScope(req);
    
    if (!isMaster) {
      // Verify user has assignment for this course
      const assignment = await db
        .select()
        .from(lmsAssignments)
        .where(and(
          eq(lmsAssignments.userId, tokenPayload.userId),
          eq(lmsAssignments.courseId, courseId)
        ))
        .limit(1);

      if (assignment.length === 0) {
        return res.status(403).json({ error: "No assignment found for this course" });
      }

      // Check company access
      if (!validateCompanyAccess(req, course[0].companyId)) {
        return res.status(403).json({ error: "Access denied to this company's content" });
      }
    }

    const courseData = course[0];

    // Serve video file
    if (courseData.videoPath) {
      const videoPath = path.join(process.cwd(), courseData.videoPath);
      
      if (!fs.existsSync(videoPath)) {
        return res.status(404).json({ error: "Video file not found" });
      }

      const stat = fs.statSync(videoPath);
      const fileSize = stat.size;
      const range = req.headers.range;

      if (range) {
        // Support for range requests (video seeking)
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunksize = (end - start) + 1;
        const file = fs.createReadStream(videoPath, { start, end });
        const head = {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': 'video/mp4',
        };
        res.writeHead(206, head);
        file.pipe(res);
      } else {
        const head = {
          'Content-Length': fileSize,
          'Content-Type': 'video/mp4',
        };
        res.writeHead(200, head);
        fs.createReadStream(videoPath).pipe(res);
      }

      // Log video access
      await logActivity({
        action: "START_VIDEO",
        resourceType: "lms_course",
        resourceId: courseId,
        details: { tokenUsed: true },
        req,
        userId: tokenPayload.userId,
        companyId: courseData.companyId
      });
    } else if (courseData.videoUrl) {
      // Redirect to external video URL
      res.redirect(courseData.videoUrl);
    } else {
      res.status(404).json({ error: "No video source configured" });
    }
  } catch (error) {
    console.error("Error serving video:", error);
    res.status(500).json({ error: "Failed to serve video" });
  }
});

/**
 * Get quiz attempt history for an assignment
 */
lmsRouter.get("/assignments/:assignmentId/attempts", async (req: Request, res: Response) => {
  try {
    const assignmentId = parseInt(req.params.assignmentId);
    const userId = req.user!.id;
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);

    if (!assignmentId || isNaN(assignmentId)) {
      return res.status(400).json({ error: "Invalid assignment ID" });
    }

    // Get assignment and verify access
    const assignment = await db
      .select({
        id: lmsAssignments.id,
        userId: lmsAssignments.userId,
        companyId: lmsAssignments.companyId,
        courseId: lmsAssignments.courseId
      })
      .from(lmsAssignments)
      .where(eq(lmsAssignments.id, assignmentId))
      .limit(1);

    if (assignment.length === 0) {
      return res.status(404).json({ error: "Assignment not found" });
    }

    // Check access permissions
    if (!isMaster && assignment[0].companyId !== userCompanyId) {
      return res.status(403).json({ error: "Access denied" });
    }

    // For non-admins, they can only see their own attempts
    if (!isMaster && req.user?.role === "employee" && assignment[0].userId !== userId) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Get all quiz attempts for this assignment
    const attempts = await db
      .select({
        id: lmsQuizAttempts.id,
        startedAt: lmsQuizAttempts.startedAt,
        completedAt: lmsQuizAttempts.completedAt,
        scorePercent: lmsQuizAttempts.scorePercent,
        passed: lmsQuizAttempts.passed
      })
      .from(lmsQuizAttempts)
      .where(eq(lmsQuizAttempts.assignmentId, assignmentId))
      .orderBy(desc(lmsQuizAttempts.startedAt));

    res.json({ 
      success: true, 
      attempts: attempts.map((attempt, index) => ({
        ...attempt,
        attemptNumber: attempts.length - index, // Most recent is attempt #1, oldest is highest number
        status: attempt.completedAt ? (attempt.passed ? "PASSED" : "FAILED") : "IN_PROGRESS"
      }))
    });
  } catch (error) {
    console.error("Error getting quiz attempts:", error);
    res.status(500).json({ error: "Failed to get quiz attempts" });
  }
});

// REPORTS

/**
 * Export completions CSV
 */
lmsRouter.get("/reports/completions.csv", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { isMaster, companyId: userCompanyId } = getTenantScope(req);
    const { companyId: filterCompanyId } = req.query;

    let whereConditions = [];

    // Company filtering
    if (isMaster && filterCompanyId) {
      whereConditions.push(eq(lmsAssignments.companyId, parseInt(filterCompanyId as string)));
    } else if (!isMaster) {
      whereConditions.push(eq(lmsAssignments.companyId, userCompanyId!));
    }

    const completions = await db
      .select({
        assignmentId: lmsAssignments.id,
        status: lmsAssignments.status,
        assignedAt: lmsAssignments.assignedAt,
        completedAt: lmsAssignments.completedAt,
        watchedPercent: lmsAssignments.watchedPercent,
        attempts: lmsAssignments.attempts,
        scorePercent: lmsAssignments.scorePercent,
        passed: lmsAssignments.passed,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        userEmployeeNumber: users.employeeNumber,
        userEmail: users.email,
        courseTitle: lmsCourses.title,
        companyName: companies.name
      })
      .from(lmsAssignments)
      .innerJoin(users, eq(lmsAssignments.userId, users.id))
      .innerJoin(lmsCourses, eq(lmsAssignments.courseId, lmsCourses.id))
      .innerJoin(companies, eq(lmsAssignments.companyId, companies.id))
      .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
      .orderBy(desc(lmsAssignments.completedAt));

    // Convert to CSV
    const csvHeader = "Assignment ID,Employee Number,First Name,Last Name,Email,Course Title,Company,Status,Assigned At,Completed At,Watched Percent,Attempts,Score Percent,Passed\n";
    const csvRows = completions.map(row => [
      row.assignmentId,
      row.userEmployeeNumber,
      row.userFirstName || "",
      row.userLastName || "",
      row.userEmail || "",
      row.courseTitle,
      row.companyName,
      row.status,
      row.assignedAt?.toISOString() || "",
      row.completedAt?.toISOString() || "",
      row.watchedPercent,
      row.attempts,
      row.scorePercent || "",
      row.passed !== null ? (row.passed ? "Yes" : "No") : ""
    ].map(field => `"${String(field).replace(/"/g, '""')}"`).join(",")).join("\n");

    await logActivity({
      action: "EXPORT_COMPLETIONS",
      resourceType: "lms_assignment", 
      details: { 
        recordCount: completions.length,
        companyFilter: filterCompanyId || userCompanyId
      },
      req,
      userId: req.user!.id,
      companyId: userCompanyId || undefined
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="lms-completions-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csvHeader + csvRows);
  } catch (error) {
    console.error("Error exporting completions:", error);
    res.status(500).json({ error: "Failed to export completions" });
  }
});

export default lmsRouter;