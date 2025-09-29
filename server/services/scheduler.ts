import { checkExpiringCertificates } from './notification';
import { log } from '../vite';
import { db } from '@db';
import { companyNotificationSettings } from '@db/schema';
import { eq } from 'drizzle-orm';

// Base interval in milliseconds (1 hour)
const BASE_CHECK_INTERVAL = 60 * 60 * 1000;

let schedulerTimer: NodeJS.Timeout | null = null;

/**
 * Determines if a company should receive notifications based on their frequency setting and the current time
 * @param settings The company notification settings record
 * @returns Boolean indicating if notifications should be sent
 */
function shouldSendNotification(settings: any): boolean {
  const now = new Date();
  const currentHour = now.getHours();
  const currentDay = now.getDay(); // 0 = Sunday, 1 = Monday, ...
  const currentDate = now.getDate(); // 1-31
  
  // Only send notifications during the preferred hour
  if (currentHour !== settings.preferredHour) {
    return false;
  }
  
  // Check frequency settings
  switch (settings.frequency) {
    case 'daily':
      return true;
      
    case 'weekly':
      // Send on the preferred day of week
      return currentDay === settings.preferredDayOfWeek;
      
    case 'biweekly':
      // Send on the preferred day of week, every other week
      // This is a simple implementation - we'll consider weeks starting from the epoch
      const weekNumber = Math.floor((now.getTime() / (7 * 24 * 60 * 60 * 1000)));
      return currentDay === settings.preferredDayOfWeek && weekNumber % 2 === 0;
      
    case 'monthly':
      // Send on the preferred day of month
      return currentDate === settings.preferredDayOfMonth;
      
    default:
      return false;
  }
}

/**
 * Starts the scheduler service for periodic tasks
 */
export function startScheduler() {
  if (schedulerTimer) {
    log('Scheduler already running, skipping initialization');
    return;
  }

  // Temporarily disabled the scheduler while fixing database connection issues
  // scheduleNextCheck();
  
  log('Scheduler temporarily disabled while fixing DB issues');
}

/**
 * Schedules the next notification check based on company settings
 */
async function scheduleNextCheck() {
  // Clear any existing timer
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
  
  // Check for notifications now
  await runNotificationCheck();
  
  // Schedule the next check in 1 hour
  schedulerTimer = setTimeout(() => {
    scheduleNextCheck();
  }, BASE_CHECK_INTERVAL);
}

/**
 * Stops the scheduler service
 */
export function stopScheduler() {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
    log('Scheduler stopped');
  }
}

/**
 * Runs the notification check process for certificate expirations
 * @returns Object with counts of notifications sent, or undefined if an error occurred
 */
export async function runNotificationCheck() {
  try {
    log('Running scheduled certificate expiration check');
    
    // Get all company notification settings to check which ones should run now
    const allSettings = await db.select().from(companyNotificationSettings);
    
    // Filter to only get companies that should receive notifications now based on their schedule
    const settingsToProcess = allSettings.filter(settings => {
      return settings.enabled && shouldSendNotification(settings);
    });
    
    // If no companies need notifications now, skip the check
    if (settingsToProcess.length === 0) {
      log('No companies scheduled for notifications in this time slot');
      return { personalNotifications: 0, companyNotifications: 0 };
    }
    
    // Run the notification check
    const result = await checkExpiringCertificates();
    log(`Certificate expiration check completed. Personal notifications: ${result.personalNotifications}, Company notifications: ${result.companyNotifications}`);
    return result;
  } catch (error) {
    console.error('Error in scheduled certificate check:', error);
    return undefined;
  }
}