import express from 'express';
import { db } from '@db';
import { companyNotificationSettings } from '@db/schema';
import { eq } from 'drizzle-orm';

export const notificationFrequencyRouter = express.Router();

// Get company notification frequency settings
notificationFrequencyRouter.get('/:companyId', async (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).send('Not authenticated');
  }

  try {
    const companyId = parseInt(req.params.companyId);

    if (isNaN(companyId)) {
      return res.status(400).send('Invalid company ID');
    }

    // Check if user has access to this company
    if (
      req.user.role !== 'master_admin' &&
      (!req.user.companyId || req.user.companyId !== companyId)
    ) {
      return res.status(403).send('Not authorized to access this company\'s settings');
    }

    const [settings] = await db
      .select()
      .from(companyNotificationSettings)
      .where(eq(companyNotificationSettings.companyId, companyId))
      .limit(1);

    const frequencySettings = settings ? {
      frequency: settings.frequency || 'daily',
      preferredHour: settings.preferredHour || 9,
      preferredDayOfWeek: settings.preferredDayOfWeek || 1,
      preferredDayOfMonth: settings.preferredDayOfMonth || 1,
    } : {
      frequency: 'daily',
      preferredHour: 9,
      preferredDayOfWeek: 1,
      preferredDayOfMonth: 1,
    };

    res.json(frequencySettings);
  } catch (error) {
    console.error('Error fetching notification frequency settings:', error);
    res.status(500).json({
      ok: false,
      message: 'Failed to fetch notification frequency settings',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// Update company notification frequency settings
notificationFrequencyRouter.post('/:companyId', async (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).send('Not authenticated');
  }

  try {
    const companyId = parseInt(req.params.companyId);

    if (isNaN(companyId)) {
      return res.status(400).send('Invalid company ID');
    }

    // Check if user has access to this company
    if (
      req.user.role !== 'master_admin' &&
      (!req.user.companyId || req.user.companyId !== companyId)
    ) {
      return res.status(403).send('Not authorized to modify this company\'s settings');
    }

    const [existingSettings] = await db
      .select()
      .from(companyNotificationSettings)
      .where(eq(companyNotificationSettings.companyId, companyId))
      .limit(1);

    // Extract frequency-related fields
    const updateData = {
      frequency: req.body.frequency,
      preferredHour: req.body.preferredHour,
      preferredDayOfWeek: req.body.preferredDayOfWeek,
      preferredDayOfMonth: req.body.preferredDayOfMonth,
      updatedAt: new Date()
    };

    // Remove undefined values
    Object.keys(updateData).forEach(key => {
      if (updateData[key] === undefined) {
        delete updateData[key];
      }
    });

    let settings;
    if (existingSettings) {
      [settings] = await db
        .update(companyNotificationSettings)
        .set(updateData)
        .where(eq(companyNotificationSettings.companyId, companyId))
        .returning();
    } else {
      // If no settings exist yet, create with defaults plus the frequency settings
      [settings] = await db
        .insert(companyNotificationSettings)
        .values({
          companyId,
          enabled: false,
          reminderDays: [30, 60, 90],
          emailNotifications: true,
          adminNotifications: true,
          employeeNotifications: true,
          frequency: updateData.frequency || 'daily',
          preferredHour: updateData.preferredHour || 9,
          preferredDayOfWeek: updateData.preferredDayOfWeek || 1,
          preferredDayOfMonth: updateData.preferredDayOfMonth || 1,
        })
        .returning();
    }

    res.json(settings);
  } catch (error) {
    console.error('Error updating notification frequency settings:', error);
    res.status(500).json({
      ok: false,
      message: 'Failed to update notification frequency settings',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});