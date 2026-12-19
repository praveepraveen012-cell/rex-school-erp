const db = require('../database/db');
const smsService = require('./smsService');

function buildAudienceRecipients(schoolId, eventId, audienceType) {
  const userIds = new Set();
  const mobiles = new Set();

  if (audienceType === 'entire_school') {
    const users = db.query(
      `SELECT id, mobile FROM users WHERE school_id = ? AND status = 'active' AND role IN ('TEACHER', 'PARENT', 'SUPER_ADMIN', 'SCHOOL_ADMIN')`,
      [schoolId]
    );
    users.forEach(u => {
      userIds.add(u.id);
      if (u.mobile) mobiles.add(u.mobile);
    });
    const parents = db.query(
      `SELECT DISTINCT p.mobile, p.user_id FROM parents p JOIN students s ON (s.parent_id = p.id OR s.id IN (SELECT student_id FROM student_parents WHERE parent_id = p.id)) WHERE s.school_id = ? AND s.status = 'active'`,
      [schoolId]
    );
    parents.forEach(p => {
      if (p.user_id) userIds.add(p.user_id);
      if (p.mobile) mobiles.add(p.mobile);
    });
  } else if (audienceType === 'all_students_parents') {
    const parents = db.query(
      `SELECT DISTINCT u.id as user_id, COALESCE(p.mobile, u.mobile, s.parent_mobile) as mobile
       FROM students s
       LEFT JOIN parents p ON s.parent_id = p.id
       LEFT JOIN users u ON p.user_id = u.id
       WHERE s.school_id = ? AND s.status = 'active'`,
      [schoolId]
    );
    parents.forEach(p => {
      if (p.user_id) userIds.add(p.user_id);
      if (p.mobile) mobiles.add(p.mobile);
    });
  } else if (audienceType === 'teachers') {
    const teachers = db.query(
      `SELECT DISTINCT u.id as user_id, COALESCE(t.mobile, u.mobile) as mobile
       FROM teachers t
       LEFT JOIN users u ON t.user_id = u.id
       WHERE t.school_id = ?`,
      [schoolId]
    );
    teachers.forEach(t => {
      if (t.user_id) userIds.add(t.user_id);
      if (t.mobile) mobiles.add(t.mobile);
    });
  } else if (audienceType === 'selected_classes' || audienceType === 'selected_sections') {
    const audRows = db.query(
      `SELECT class_id, section_id FROM event_audience WHERE event_id = ? AND school_id = ?`,
      [eventId, schoolId]
    );
    const classIds = [...new Set(audRows.map(r => r.class_id).filter(Boolean))];
    const sectionIds = [...new Set(audRows.map(r => r.section_id).filter(Boolean))];

    if (audienceType === 'selected_sections' && sectionIds.length > 0) {
      const ph = sectionIds.map(() => '?').join(',');
      const studentParents = db.query(
        `SELECT DISTINCT p.user_id, COALESCE(p.mobile, s.parent_mobile) as mobile
         FROM students s
         LEFT JOIN parents p ON s.parent_id = p.id
         WHERE s.school_id = ? AND s.status = 'active' AND s.section_id IN (${ph})`,
        [schoolId, ...sectionIds]
      );
      studentParents.forEach(sp => {
        if (sp.user_id) userIds.add(sp.user_id);
        if (sp.mobile) mobiles.add(sp.mobile);
      });

      const assignedTeachers = db.query(
        `SELECT DISTINCT t.user_id, t.mobile
         FROM teacher_assignments ta
         JOIN teachers t ON ta.teacher_id = t.id
         WHERE t.school_id = ? AND ta.section_id IN (${ph})`,
        [schoolId, ...sectionIds]
      );
      assignedTeachers.forEach(t => {
        if (t.user_id) userIds.add(t.user_id);
        if (t.mobile) mobiles.add(t.mobile);
      });
    } else if (classIds.length > 0) {
      const ph = classIds.map(() => '?').join(',');
      const studentParents = db.query(
        `SELECT DISTINCT p.user_id, COALESCE(p.mobile, s.parent_mobile) as mobile
         FROM students s
         LEFT JOIN parents p ON s.parent_id = p.id
         WHERE s.school_id = ? AND s.status = 'active' AND s.class_id IN (${ph})`,
        [schoolId, ...classIds]
      );
      studentParents.forEach(sp => {
        if (sp.user_id) userIds.add(sp.user_id);
        if (sp.mobile) mobiles.add(sp.mobile);
      });

      const assignedTeachers = db.query(
        `SELECT DISTINCT t.user_id, t.mobile
         FROM teacher_assignments ta
         JOIN teachers t ON ta.teacher_id = t.id
         WHERE t.school_id = ? AND ta.class_id IN (${ph})`,
        [schoolId, ...classIds]
      );
      assignedTeachers.forEach(t => {
        if (t.user_id) userIds.add(t.user_id);
        if (t.mobile) mobiles.add(t.mobile);
      });
    }
  }

  return {
    userIds: [...userIds],
    mobiles: [...mobiles].filter(Boolean)
  };
}

function mapAudienceForNotificationsTable(audienceType) {
  if (audienceType === 'teachers') return 'teachers';
  if (audienceType === 'all_students_parents') return 'parents';
  if (audienceType === 'selected_classes' || audienceType === 'selected_sections') return 'class';
  return 'all';
}

function formatNotificationContent(event, triggerType, schoolName) {
  const timeStr = event.start_time ? `${event.event_date} at ${event.start_time}` : event.event_date;
  switch (triggerType) {
    case 'published':
      return {
        title: `New Live Event: ${event.title}`,
        message: `${schoolName} has published "${event.title}" (${event.category}) scheduled for ${timeStr}.`
      };
    case 'scheduled':
      return {
        title: `Event Scheduled: ${event.title}`,
        message: `${schoolName} scheduled "${event.title}" on ${timeStr}. Watch live in the app when it starts.`
      };
    case 'updated':
      return {
        title: `Event Updated: ${event.title}`,
        message: `Details for "${event.title}" (${timeStr}) have been updated by ${schoolName}.`
      };
    case 'cancelled':
      return {
        title: `Event Cancelled: ${event.title}`,
        message: `"${event.title}" scheduled for ${timeStr} has been cancelled by ${schoolName}.`
      };
    case 'starting_soon':
      return {
        title: `Starting Soon: ${event.title}`,
        message: `Reminder: "${event.title}" at ${schoolName} starts soon (${timeStr}). Open Live Events to join.`
      };
    case 'live':
      return {
        title: `LIVE NOW: ${event.title}`,
        message: `${schoolName} is streaming "${event.title}" LIVE now! Open Live Events in the app to watch.`
      };
    default:
      return {
        title: `School Event: ${event.title}`,
        message: `${schoolName}: "${event.title}" on ${timeStr}.`
      };
  }
}

/**
 * Dispatch in-app notification + SMS for a Live Event lifecycle transition.
 * Prevents duplicate notifications via dedupKey and isolates SMS failures safely.
 */
async function notifyEventAudience({ eventId, schoolId, triggerType, createdBy = null, dedupSuffix = '' }) {
  const event = db.get('SELECT * FROM school_events WHERE id = ? AND school_id = ?', [eventId, schoolId]);
  if (!event) {
    return { success: false, skipped: true, reason: 'Event not found for school.' };
  }

  const dedupKey = `evt_${event.id}_${triggerType}_${dedupSuffix || event.updated_at || event.event_date}`;
  const existing = db.get('SELECT id FROM event_notifications WHERE dedup_key = ?', [dedupKey]);
  if (existing) {
    return { success: true, deduplicated: true, notificationRecordId: existing.id };
  }

  const school = db.get('SELECT display_name, name FROM schools WHERE id = ?', [schoolId]);
  const schoolName = school ? (school.display_name || school.name) : 'Your School';
  const { title, message } = formatNotificationContent(event, triggerType, schoolName);
  const recipients = buildAudienceRecipients(schoolId, event.id, event.audience_type);

  // Determine first class/section if targeted
  const firstAud = db.get('SELECT class_id, section_id FROM event_audience WHERE event_id = ? LIMIT 1', [event.id]);
  const notifTargetAudience = mapAudienceForNotificationsTable(event.audience_type);

  let inAppNotifId = null;
  try {
    const notifRes = db.run(
      `INSERT INTO notifications (school_id, title, message, type, target_audience, target_class_id, target_section_id, created_by, status)
       VALUES (?, ?, ?, 'event', ?, ?, ?, ?, 'active')`,
      [
        schoolId,
        title,
        message,
        notifTargetAudience,
        firstAud ? firstAud.class_id : null,
        firstAud ? firstAud.section_id : null,
        createdBy
      ]
    );
    inAppNotifId = notifRes.lastInsertRowid;

    for (const uid of recipients.userIds) {
      db.run(
        `INSERT OR IGNORE INTO notification_recipients (notification_id, user_id, is_read) VALUES (?, ?, 0)`,
        [inAppNotifId, uid]
      );
    }
  } catch (inAppErr) {
    console.warn('Live Event in-app notification error:', inAppErr.message);
  }

  // Send SMS to audience mobiles (never fail the event operation if SMS fails)
  let smsSent = 0;
  let smsFailed = 0;
  const errors = [];

  for (const mobile of recipients.mobiles) {
    try {
      const smsRes = await smsService.sendDirectSms({
        recipient: mobile,
        message: `${title} - ${message}`.slice(0, 300),
        type: 'ANNOUNCEMENT'
      });
      if (smsRes && smsRes.success) {
        smsSent++;
      } else {
        smsFailed++;
        if (smsRes && smsRes.error && errors.length < 3) {
          errors.push(smsRes.error);
        }
      }
    } catch (err) {
      smsFailed++;
      if (errors.length < 3) errors.push(err.message);
    }
  }

  let logStatus = 'sent';
  if (recipients.mobiles.length === 0) {
    logStatus = inAppNotifId ? 'sent' : 'skipped';
  } else if (smsFailed > 0 && smsSent === 0) {
    logStatus = 'failed';
  } else if (smsFailed > 0 && smsSent > 0) {
    logStatus = 'partial';
  }

  const logRes = db.run(
    `INSERT OR IGNORE INTO event_notifications (
       event_id, school_id, trigger_type, dedup_key, in_app_notification_id,
       total_recipients, sms_sent_count, sms_failed_count, status, error_details
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      event.id,
      schoolId,
      triggerType,
      dedupKey,
      inAppNotifId,
      recipients.userIds.length + recipients.mobiles.length,
      smsSent,
      smsFailed,
      logStatus,
      errors.join(' | ')
    ]
  );

  return {
    success: true,
    deduplicated: false,
    notificationRecordId: logRes.lastInsertRowid,
    inAppNotifId,
    userCount: recipients.userIds.length,
    mobileCount: recipients.mobiles.length,
    smsSent,
    smsFailed,
    status: logStatus
  };
}

/**
 * Check for Scheduled events starting within the next 15 minutes and send 'starting_soon' once.
 */
async function checkStartingSoonReminders() {
  try {
    const scheduled = db.query(
      `SELECT id, school_id, event_date, start_time FROM school_events WHERE status = 'Scheduled'`
    );
    const now = Date.now();
    for (const evt of scheduled) {
      if (!evt.event_date || !evt.start_time) continue;
      const startMs = new Date(`${evt.event_date}T${evt.start_time}:00`).getTime();
      if (isNaN(startMs)) continue;
      const diffMinutes = (startMs - now) / 60000;
      if (diffMinutes >= 0 && diffMinutes <= 15) {
        await notifyEventAudience({
          eventId: evt.id,
          schoolId: evt.school_id,
          triggerType: 'starting_soon',
          dedupSuffix: `${evt.event_date}_${evt.start_time}`
        });
      }
    }
  } catch (err) {
    console.warn('Starting-soon reminder check error:', err.message);
  }
}

module.exports = {
  buildAudienceRecipients,
  notifyEventAudience,
  checkStartingSoonReminders
};
