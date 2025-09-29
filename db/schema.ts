import { 
  pgTable, 
  text, 
  serial, 
  timestamp, 
  boolean,
  integer,
  date,
  decimal,
  real,
  jsonb,
  uniqueIndex
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { relations } from "drizzle-orm";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  password: text("password"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  employeeNumber: text("employee_number").unique().notNull(),
  jobTitle: text("job_title"),
  email: text("email"), 
  role: text("role", { enum: ["master_admin", "company_admin", "company_view_only", "employee"] }).notNull(),
  companyId: integer("company_id").references(() => companies.id),
  active: boolean("active").notNull().default(true),
  approved: boolean("approved").notNull().default(false),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  employeeNumberCompanyUnique: uniqueIndex('employee_number_company_unique_idx').on(table.employeeNumber, table.companyId)
}));

export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  logoUrl: text("logo_url"),
  headerColor: text("header_color").default('#ffffff'),
  createdAt: timestamp("created_at").defaultNow(),
});

export const certificationOfferings = pgTable("certification_offerings", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id), // Optional company ID for company-specific offerings
  name: text("name").notNull(),
  description: text("description"),
  validityPeriod: integer("validity_period"), // in days
  requirements: text("requirements"),
  category: text("category"), // Optional category field for grouping certifications
  createdAt: timestamp("created_at").defaultNow(),
  createdBy: integer("created_by").notNull().references(() => users.id),
});

export const certificates = pgTable("certificates", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  offeringId: integer("offering_id").notNull().references(() => certificationOfferings.id), 
  description: text("description"),
  issuedDate: date("issued_date").notNull(),
  expiryDate: date("expiry_date"),
  status: text("status", { enum: ["active", "expired", "revoked"] }).notNull(),
  isExternal: boolean("is_external").default(false),
  issuingOrganization: text("issuing_organization"),
  certificateFile: text("certificate_file"),
  category: text("category"), // Added category field to match the one in certification_offerings
  trainingSessionId: integer("training_session_id").references(() => training_sessions.id),
  trainingSessionName: text("training_session_name"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  url: text("url").notNull(),
  thumbnail: text("thumbnail"),
  access: text("access", { enum: ["all", "subscribers", "selected"] }).notNull(),
  price: decimal("price", { precision: 10, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow(),
});

export const videoAccess = pgTable("video_access", {
  id: serial("id").primaryKey(),
  videoId: integer("video_id").notNull().references(() => videos.id),
  companyId: integer("company_id").notNull().references(() => companies.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  plan: text("plan", { enum: ["basic", "premium", "enterprise"] }).notNull(),
  status: text("status", { enum: ["active", "cancelled", "expired"] }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const systemSettings = pgTable("system_settings", {
  id: serial("id").primaryKey(),
  key: text("key").unique().notNull(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedBy: integer("updated_by").references(() => users.id),
});

export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(),
  username: text("username").notNull(),
  ipAddress: text("ip_address").notNull(),
  success: boolean("success").notNull(),
  timestamp: timestamp("timestamp").defaultNow(),
  attemptType: text("attempt_type", { enum: ["login", "register"] }).notNull(),
  userAgent: text("user_agent"),
  errorMessage: text("error_message"),
});

export const activityLogs = pgTable("activity_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  employeeNumber: text("employee_number"),
  action: text("action").notNull(), // login, logout, create, update, delete, view, export, bulk_import, etc.
  resourceType: text("resource_type"), // user, certificate, company, training_session, notification_settings, etc.
  resourceId: integer("resource_id"), // ID of the affected resource
  details: jsonb("details"), // Additional details about the action
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  companyId: integer("company_id").references(() => companies.id),
  sessionId: text("session_id"), // Track session for security analysis
});

export const notificationSettings = pgTable("notification_settings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  enabled: boolean("enabled").notNull().default(true),
  reminderDays: integer("reminder_days").array().notNull().default([30, 14, 7]), 
  emailNotifications: boolean("email_notifications").notNull().default(true),
  lastNotified: timestamp("last_notified"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const companyNotificationSettings = pgTable("company_notification_settings", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  enabled: boolean("enabled").notNull().default(true),
  reminderDays: integer("reminder_days").array().notNull().default([90, 60, 30]), 
  emailNotifications: boolean("email_notifications").notNull().default(true),
  adminNotifications: boolean("admin_notifications").notNull().default(true),
  employeeNotifications: boolean("employee_notifications").notNull().default(true),
  // Notification frequency options: "daily", "weekly", "biweekly", "monthly"
  frequency: text("frequency", { enum: ["daily", "weekly", "biweekly", "monthly"] }).notNull().default("daily"),
  // Hour of day (0-23) when notifications should be sent
  preferredHour: integer("preferred_hour").notNull().default(9),
  // Day of week (0-6, where 0 is Sunday) for weekly/biweekly notifications
  preferredDayOfWeek: integer("preferred_day_of_week").default(1),
  // Day of month (1-31) for monthly notifications
  preferredDayOfMonth: integer("preferred_day_of_month").default(1),
  lastNotified: timestamp("last_notified"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const notificationRecipients = pgTable("notification_recipients", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(), // e.g., "John Doe"
  email: text("email").notNull(), // e.g., "john.doe@company.com"
  enabled: boolean("enabled").notNull().default(true),
  notificationType: text("notification_type", { enum: ["expiring_certifications", "all"] }).notNull().default("expiring_certifications"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdBy: integer("created_by").references(() => users.id),
});

export const trainers = pgTable("trainers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  name: text("name").notNull(),
  qualifications: text("qualifications"),
  isExternal: boolean("is_external").default(false),
  companyId: integer("company_id").references(() => companies.id),
  createdAt: timestamp("created_at").defaultNow(),
  createdBy: integer("created_by").references(() => users.id),
});

export const training_sessions = pgTable("training_sessions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  trainerName: text("trainer_name").notNull(),
  sessionDate: timestamp("session_date").notNull(),
  location: text("location").notNull(),
  maxParticipants: integer("max_participants"),
  status: text("status", { enum: ["scheduled", "in_progress", "completed", "cancelled"] }).notNull().default("scheduled"),
  type: text("type", { enum: ["in_person", "virtual"] }).notNull(),
  companyId: integer("company_id").references(() => companies.id),
  createdAt: timestamp("created_at").defaultNow(),
  createdBy: integer("created_by").references(() => users.id),
});

export const training_certifications = pgTable("training_certifications", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull().references(() => training_sessions.id),
  offeringId: integer("offering_id").notNull().references(() => certificationOfferings.id),
  createdAt: timestamp("created_at").defaultNow(),
});

export const training_enrollments = pgTable("training_enrollments", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => training_sessions.id).notNull(),
  userId: integer("user_id").references(() => users.id).notNull(),
  status: text("status", { enum: ["enrolled", "completed", "cancelled", "no_show"] }).notNull().default("enrolled"),
  completionDate: timestamp("completion_date"),
  attended: boolean("attended").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at"),
});

// LMS tables
export const lmsCourses = pgTable("lms_courses", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(), // tenant
  title: text("title").notNull(),
  description: text("description"),
  // For MVP we use MP4 via protected route. Store either relative file path under /uploads or external URL:
  videoPath: text("video_path"),     // e.g., "uploads/mycourse.mp4" (preferred for MVP)
  videoUrl: text("video_url"),       // optional external URL
  captionsVttUrl: text("captions_vtt_url"),
  minWatchPercent: integer("min_watch_percent").notNull().default(90),
  passScorePercent: integer("pass_score_percent").notNull().default(80),
  durationSeconds: integer("duration_seconds"), // optional
  createdAt: timestamp("created_at").defaultNow(),
});

export const lmsQuizzes = pgTable("lms_quizzes", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id").references(() => lmsCourses.id).notNull(),
});

export const lmsQuestions = pgTable("lms_questions", {
  id: serial("id").primaryKey(),
  quizId: integer("quiz_id").references(() => lmsQuizzes.id).notNull(),
  qtype: text("qtype", { enum: ["mcq_single","mcq_multi","true_false"] }).notNull(),
  prompt: text("prompt").notNull(),
  options: jsonb("options").$type<string[] | null>().default(null),            // for MCQ
  correctAnswers: jsonb("correct_answers").$type<number[] | boolean>().notNull(), // array idx or boolean for T/F
  explanation: text("explanation"),
});

export const lmsAssignments = pgTable("lms_assignments", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  userId: integer("user_id").references(() => users.id).notNull(),
  courseId: integer("course_id").references(() => lmsCourses.id).notNull(),
  status: text("status", { enum: ["ASSIGNED","IN_PROGRESS","COMPLETED","FAILED"] }).notNull().default("ASSIGNED"),
  assignedAt: timestamp("assigned_at").defaultNow(),
  dueAt: timestamp("due_at"),
  lastPositionSeconds: real("last_position_seconds").notNull().default(0),
  watchedSeconds: real("watched_seconds").notNull().default(0),
  watchedPercent: integer("watched_percent").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  scorePercent: integer("score_percent"),
  passed: boolean("passed"),
  completedAt: timestamp("completed_at"),
});

export const lmsProgressEvents = pgTable("lms_progress_events", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").references(() => lmsAssignments.id).notNull(),
  positionSeconds: real("position_seconds").notNull(),
  playedDelta: real("played_delta").notNull(), // seconds since last heartbeat
  ip: text("ip"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const lmsQuizAttempts = pgTable("lms_quiz_attempts", {
  id: serial("id").primaryKey(),
  assignmentId: integer("assignment_id").references(() => lmsAssignments.id).notNull(),
  startedAt: timestamp("started_at").defaultNow(),
  completedAt: timestamp("completed_at"),
  scorePercent: integer("score_percent"),
  passed: boolean("passed"),
  answers: jsonb("answers").$type<Record<string, any>>(),
  ip: text("ip"),
});

export const lmsWebhookEndpoints = pgTable("lms_webhook_endpoints", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  events: text("events").array().notNull().default(["quiz_passed"]),
  isActive: boolean("is_active").notNull().default(true),
});

// Junction table for many-to-many relationship between courses and companies
export const lmsCourseCompanies = pgTable("lms_course_companies", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id").references(() => lmsCourses.id, { onDelete: "cascade" }).notNull(),
  companyId: integer("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Unique constraint to prevent duplicate course-company pairs
  courseCompanyUnique: uniqueIndex("course_company_unique").on(table.courseId, table.companyId),
}));

// Tenant metadata table for managing separate databases per client
export const tenants = pgTable("tenants", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull().unique(),
  slug: text("slug").notNull().unique(), // e.g., "cdsmith", "fivestar"
  databaseUrl: text("database_url").notNull(), // Connection string for tenant database
  status: text("status", { enum: ["active", "migrating", "inactive"] }).notNull().default("inactive"),
  migratedAt: timestamp("migrated_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const trainersRelations = relations(trainers, ({ one, many }) => ({
  company: one(companies, {
    fields: [trainers.companyId],
    references: [companies.id],
  }),
  creator: one(users, {
    fields: [trainers.createdBy],
    references: [users.id],
  }),
  user: one(users, {
    fields: [trainers.userId],
    references: [users.id],
  }),
  sessions: many(training_sessions),
}));

export const trainingSessionsRelations = relations(training_sessions, ({ one, many }) => ({
  trainer: one(trainers, {
    fields: [training_sessions.trainerName as any],
    references: [trainers.name as any],
  }),
  company: one(companies, {
    fields: [training_sessions.companyId],
    references: [companies.id],
  }),
  creator: one(users, {
    fields: [training_sessions.createdBy],
    references: [users.id],
  }),
  enrollments: many(training_enrollments),
  certifications: many(training_certifications),
}));

export const trainingCertificationsRelations = relations(training_certifications, ({ one }) => ({
  session: one(training_sessions, {
    fields: [training_certifications.sessionId],
    references: [training_sessions.id],
  }),
  offering: one(certificationOfferings, {
    fields: [training_certifications.offeringId],
    references: [certificationOfferings.id],
  }),
}));

export const trainingEnrollmentsRelations = relations(training_enrollments, ({ one }) => ({
  session: one(training_sessions, {
    fields: [training_enrollments.sessionId],
    references: [training_sessions.id],
  }),
  user: one(users, {
    fields: [training_enrollments.userId],
    references: [users.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  company: one(companies, {
    fields: [users.companyId],
    references: [companies.id],
  }),
  certificates: many(certificates),
  createdOfferings: many(certificationOfferings, { relationName: "creator" }),
  notificationSettings: one(notificationSettings),
  enrollments: many(training_enrollments),
  trainerProfile: one(trainers, {
    fields: [users.id],
    references: [trainers.userId],
  }),
}));

export const companiesRelations = relations(companies, ({ many, one }) => ({
  users: many(users),
  videoAccess: many(videoAccess),
  subscriptions: many(subscriptions),
  certificationOfferings: many(certificationOfferings),
  notificationSettings: one(companyNotificationSettings, {
    fields: [companies.id],
    references: [companyNotificationSettings.companyId],
  }),
  courseCompanies: many(lmsCourseCompanies),
}));

export const videosRelations = relations(videos, ({ many }) => ({
  videoAccess: many(videoAccess),
}));

export const certificatesRelations = relations(certificates, ({ one }) => ({
  user: one(users, {
    fields: [certificates.userId],
    references: [users.id],
  }),
  offering: one(certificationOfferings, {
    fields: [certificates.offeringId],
    references: [certificationOfferings.id],
  }),
  trainingSession: one(training_sessions, {
    fields: [certificates.trainingSessionId],
    references: [training_sessions.id],
  }),
}));

export const certificationOfferingsRelations = relations(certificationOfferings, ({ one, many }) => ({
  creator: one(users, {
    fields: [certificationOfferings.createdBy],
    references: [users.id],
  }),
  certificates: many(certificates),
  company: one(companies, {
    fields: [certificationOfferings.companyId],
    references: [companies.id],
  }),
}));

export const notificationSettingsRelations = relations(notificationSettings, ({ one }) => ({
  user: one(users, {
    fields: [notificationSettings.userId],
    references: [users.id],
  }),
}));

export const companyNotificationSettingsRelations = relations(companyNotificationSettings, ({ one }) => ({
  company: one(companies, {
    fields: [companyNotificationSettings.companyId],
    references: [companies.id],
  }),
}));

export const notificationRecipientsRelations = relations(notificationRecipients, ({ one }) => ({
  company: one(companies, {
    fields: [notificationRecipients.companyId],
    references: [companies.id],
  }),
  creator: one(users, {
    fields: [notificationRecipients.createdBy],
    references: [users.id],
  }),
}));

// LMS Relations
export const lmsCoursesRelations = relations(lmsCourses, ({ one, many }) => ({
  company: one(companies, {
    fields: [lmsCourses.companyId],
    references: [companies.id],
  }),
  quiz: one(lmsQuizzes, {
    fields: [lmsCourses.id],
    references: [lmsQuizzes.courseId],
  }),
  assignments: many(lmsAssignments),
  courseCompanies: many(lmsCourseCompanies),
}));

export const lmsQuizzesRelations = relations(lmsQuizzes, ({ one, many }) => ({
  course: one(lmsCourses, {
    fields: [lmsQuizzes.courseId],
    references: [lmsCourses.id],
  }),
  questions: many(lmsQuestions),
}));

export const lmsQuestionsRelations = relations(lmsQuestions, ({ one }) => ({
  quiz: one(lmsQuizzes, {
    fields: [lmsQuestions.quizId],
    references: [lmsQuizzes.id],
  }),
}));

export const lmsAssignmentsRelations = relations(lmsAssignments, ({ one, many }) => ({
  company: one(companies, {
    fields: [lmsAssignments.companyId],
    references: [companies.id],
  }),
  user: one(users, {
    fields: [lmsAssignments.userId],
    references: [users.id],
  }),
  course: one(lmsCourses, {
    fields: [lmsAssignments.courseId],
    references: [lmsCourses.id],
  }),
  progressEvents: many(lmsProgressEvents),
  quizAttempts: many(lmsQuizAttempts),
}));

export const lmsProgressEventsRelations = relations(lmsProgressEvents, ({ one }) => ({
  assignment: one(lmsAssignments, {
    fields: [lmsProgressEvents.assignmentId],
    references: [lmsAssignments.id],
  }),
}));

export const lmsQuizAttemptsRelations = relations(lmsQuizAttempts, ({ one }) => ({
  assignment: one(lmsAssignments, {
    fields: [lmsQuizAttempts.assignmentId],
    references: [lmsAssignments.id],
  }),
}));

export const lmsWebhookEndpointsRelations = relations(lmsWebhookEndpoints, ({ one }) => ({
  company: one(companies, {
    fields: [lmsWebhookEndpoints.companyId],
    references: [companies.id],
  }),
}));

export const lmsCourseCompaniesRelations = relations(lmsCourseCompanies, ({ one }) => ({
  course: one(lmsCourses, {
    fields: [lmsCourseCompanies.courseId],
    references: [lmsCourses.id],
  }),
  company: one(companies, {
    fields: [lmsCourseCompanies.companyId],
    references: [companies.id],
  }),
}));

export const tenantsRelations = relations(tenants, ({ one }) => ({
  company: one(companies, {
    fields: [tenants.companyId],
    references: [companies.id],
  }),
}));

export const insertTrainerSchema = createInsertSchema(trainers);
export const selectTrainerSchema = createSelectSchema(trainers);
export const insertTrainingSessionSchema = createInsertSchema(training_sessions);
export const selectTrainingSessionSchema = createSelectSchema(training_sessions);
export const insertTrainingEnrollmentSchema = createInsertSchema(training_enrollments);
export const selectTrainingEnrollmentSchema = createSelectSchema(training_enrollments);

export const insertUserSchema = createInsertSchema(users);
export const selectUserSchema = createSelectSchema(users);
export const insertCompanySchema = createInsertSchema(companies);
export const selectCompanySchema = createSelectSchema(companies);
export const insertCertificateSchema = createInsertSchema(certificates);
export const selectCertificateSchema = createSelectSchema(certificates);
export const insertVideoSchema = createInsertSchema(videos);
export const selectVideoSchema = createSelectSchema(videos);
export const insertCertificationOfferingSchema = createInsertSchema(certificationOfferings);
export const selectCertificationOfferingSchema = createSelectSchema(certificationOfferings);
export const insertSystemSettingsSchema = createInsertSchema(systemSettings);
export const selectSystemSettingsSchema = createSelectSchema(systemSettings);
export const insertNotificationSettingsSchema = createInsertSchema(notificationSettings);
export const selectNotificationSettingsSchema = createSelectSchema(notificationSettings);
export const insertCompanyNotificationSettingsSchema = createInsertSchema(companyNotificationSettings);
export const selectCompanyNotificationSettingsSchema = createSelectSchema(companyNotificationSettings);
export const insertNotificationRecipientSchema = createInsertSchema(notificationRecipients).omit({
  id: true,
  companyId: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
});
export const selectNotificationRecipientSchema = createSelectSchema(notificationRecipients);

export const insertActivityLogSchema = createInsertSchema(activityLogs);
export const selectActivityLogSchema = createSelectSchema(activityLogs);

// LMS schema exports
export const insertLmsCourseSchema = createInsertSchema(lmsCourses);
export const selectLmsCourseSchema = createSelectSchema(lmsCourses);
export const insertLmsQuizSchema = createInsertSchema(lmsQuizzes);
export const selectLmsQuizSchema = createSelectSchema(lmsQuizzes);
export const insertLmsQuestionSchema = createInsertSchema(lmsQuestions);
export const selectLmsQuestionSchema = createSelectSchema(lmsQuestions);

export const insertTenantSchema = createInsertSchema(tenants);
export const selectTenantSchema = createSelectSchema(tenants);
export const insertLmsAssignmentSchema = createInsertSchema(lmsAssignments);
export const selectLmsAssignmentSchema = createSelectSchema(lmsAssignments);
export const insertLmsProgressEventSchema = createInsertSchema(lmsProgressEvents);
export const selectLmsProgressEventSchema = createSelectSchema(lmsProgressEvents);
export const insertLmsQuizAttemptSchema = createInsertSchema(lmsQuizAttempts);
export const selectLmsQuizAttemptSchema = createSelectSchema(lmsQuizAttempts);
export const insertLmsWebhookEndpointSchema = createInsertSchema(lmsWebhookEndpoints);
export const selectLmsWebhookEndpointSchema = createSelectSchema(lmsWebhookEndpoints);
export const insertLmsCourseCompanySchema = createInsertSchema(lmsCourseCompanies);
export const selectLmsCourseCompanySchema = createSelectSchema(lmsCourseCompanies);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Company = typeof companies.$inferSelect;
export type InsertCompany = typeof companies.$inferInsert;
export type Certificate = typeof certificates.$inferSelect;
export type InsertCertificate = typeof certificates.$inferInsert;
export type Video = typeof videos.$inferSelect;
export type InsertVideo = typeof videos.$inferInsert;
export type CertificationOffering = typeof certificationOfferings.$inferSelect;
export type InsertCertificationOffering = typeof certificationOfferings.$inferInsert;
export type SystemSettings = typeof systemSettings.$inferSelect;
export type InsertSystemSettings = typeof systemSettings.$inferInsert;
export type LoginAttempt = typeof loginAttempts.$inferSelect;
export type InsertLoginAttempt = typeof loginAttempts.$inferInsert;
export type NotificationSettings = typeof notificationSettings.$inferSelect;
export type InsertNotificationSettings = typeof notificationSettings.$inferInsert;
export type CompanyNotificationSettings = typeof companyNotificationSettings.$inferSelect;
export type InsertCompanyNotificationSettings = typeof companyNotificationSettings.$inferInsert;
export type NotificationRecipient = typeof notificationRecipients.$inferSelect;
export type InsertNotificationRecipient = typeof notificationRecipients.$inferInsert;
export type Trainer = typeof trainers.$inferSelect;
export type InsertTrainer = typeof trainers.$inferInsert;
export type TrainingSession = typeof training_sessions.$inferSelect;
export type InsertTrainingSession = typeof training_sessions.$inferInsert;
export type TrainingEnrollment = typeof training_enrollments.$inferSelect;
export type InsertTrainingEnrollment = typeof training_enrollments.$inferInsert;
export type TrainingCertification = typeof training_certifications.$inferSelect;
export type InsertTrainingCertification = typeof training_certifications.$inferInsert;
export type ActivityLog = typeof activityLogs.$inferSelect;
export type InsertActivityLog = typeof activityLogs.$inferInsert;

// LMS Types
export type LmsCourse = typeof lmsCourses.$inferSelect;
export type InsertLmsCourse = typeof lmsCourses.$inferInsert;
export type LmsQuiz = typeof lmsQuizzes.$inferSelect;
export type InsertLmsQuiz = typeof lmsQuizzes.$inferInsert;
export type LmsQuestion = typeof lmsQuestions.$inferSelect;
export type InsertLmsQuestion = typeof lmsQuestions.$inferInsert;
export type LmsAssignment = typeof lmsAssignments.$inferSelect;
export type InsertLmsAssignment = typeof lmsAssignments.$inferInsert;
export type LmsProgressEvent = typeof lmsProgressEvents.$inferSelect;
export type InsertLmsProgressEvent = typeof lmsProgressEvents.$inferInsert;
export type LmsQuizAttempt = typeof lmsQuizAttempts.$inferSelect;
export type InsertLmsQuizAttempt = typeof lmsQuizAttempts.$inferInsert;
export type LmsWebhookEndpoint = typeof lmsWebhookEndpoints.$inferSelect;
export type InsertLmsWebhookEndpoint = typeof lmsWebhookEndpoints.$inferInsert;
export type LmsCourseCompany = typeof lmsCourseCompanies.$inferSelect;
export type InsertLmsCourseCompany = typeof lmsCourseCompanies.$inferInsert;