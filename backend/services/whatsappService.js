/**
 * Grexio School Management - WhatsApp Service
 * Powered by My Dreams Technology (MDT) Official Template & Rich Media Gateway
 * Supports:
 * - Templates: https://web.mydreamstechnology.in/api/v1/ext/send-template
 * - Rich Media (Images, PDFs, Voice Notes, Audio): https://web.mydreamstechnology.in/api/v1/ext/send-media
 */

const fs = require('fs');
const path = require('path');
const config = require('../config/env');
const db = require('../database/db');

function maskPhone(phone) {
  if (!phone) return 'N/A';
  const clean = String(phone).replace(/\D/g, '');
  if (clean.length < 4) return '***';
  return '+91 ******' + clean.slice(-4);
}

function normalizeContact(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) {
    return '91' + digits;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits;
  }
  return digits;
}

// Ensure whatsapp-media directory exists
const MEDIA_UPLOAD_DIR = path.resolve(__dirname, '..', '..', 'uploads', 'whatsapp-media');
if (!fs.existsSync(MEDIA_UPLOAD_DIR)) {
  fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
}

const whatsappService = {
  /**
   * Send WhatsApp Template message via My Dreams Technology (MDT) Gateway
   *
   * @param {Object} options
   * @param {string} options.contact - Recipient mobile (10-digit or 91-prefixed)
   * @param {string} options.template - DLT/Meta approved template name (e.g. 'student_absent_notification')
   * @param {string|Array<string>} options.params - Comma-separated params or Array of values
   * @param {string} [options.name] - Contact / Parent Name
   * @returns {Promise<{success: boolean, messageId?: string, status?: string, error?: string}>}
   */
  async sendWhatsAppTemplate({ contact, template, params, name = 'Parent' }) {
    const correlationId = `wa-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const normalizedPhone = normalizeContact(contact);

    if (!normalizedPhone || normalizedPhone.length < 10) {
      console.warn(`⚠️ [WHATSAPP DISPATCH REJECTED] Invalid recipient: ${contact}`);
      return { success: false, error: `Invalid recipient phone number: ${contact}` };
    }

    const templateName = template || config.mdtWhatsAppAbsentTemplate || 'student_absent_notification';
    const paramString = Array.isArray(params) ? params.join(',') : String(params || '');
    const logEntry = `[WHATSAPP TEMPLATE] ${templateName}: ${paramString}`;

    // Check Mock Mode for automated testing (prevents accidental credit drain)
    if (process.env.TEST_SMS_MOCK === 'true' || process.env.TEST_WHATSAPP_MOCK === 'true') {
      console.log(`🧪 [TEST MOCK WHATSAPP] CorrelationId: ${correlationId} | Recipient: ${maskPhone(normalizedPhone)} | Template: ${templateName}`);
      try {
        db.run(
          `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
           VALUES (?, ?, 'ANNOUNCEMENT', 'SENT', 'WHATSAPP_MDT')`,
          [normalizedPhone, logEntry]
        );
      } catch (_) {}
      return {
        success: true,
        messageId: `mock-wa-${Date.now()}`,
        status: 'QUEUED',
        template: templateName,
        isMock: true
      };
    }

    const licenseNumber = config.mdtWhatsAppLicense;
    const apiKey = config.mdtWhatsAppApiKey;
    const endpoint = config.mdtWhatsAppEndpoint || 'https://web.mydreamstechnology.in/api/v1/ext/send-template';

    if (!licenseNumber || !apiKey) {
      console.warn(`⚠️ [WHATSAPP CREDENTIALS MISSING] Operating in local simulated dispatch mode.`);
      try {
        db.run(
          `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
           VALUES (?, ?, 'ANNOUNCEMENT', 'SENT', 'WHATSAPP_SIMULATOR')`,
          [normalizedPhone, logEntry]
        );
      } catch (_) {}
      return {
        success: true,
        messageId: `wa-sim-${Date.now()}`,
        status: 'SIMULATED',
        template: templateName,
        simulated: true
      };
    }

    const queryParams = new URLSearchParams({
      LicenseNumber: licenseNumber,
      APIKey: apiKey,
      Contact: normalizedPhone,
      Template: templateName,
      Param: paramString,
      Name: name
    });

    console.log(`📡 [WHATSAPP DISPATCH] CorrelationId: ${correlationId} | Recipient: ${maskPhone(normalizedPhone)} | Template: ${templateName}`);

    try {
      const res = await fetch(`${endpoint}?${queryParams.toString()}`, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Grexotix-School-ERP/2.0'
        }
      });

      const bodyText = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(bodyText);
      } catch (_) {
        parsed = { raw: bodyText };
      }

      const isSuccess = res.ok && (parsed.success === true || parsed.status === 'success' || parsed.status === 'SENT' || parsed.messageId);

      try {
        db.run(
          `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
           VALUES (?, ?, 'ANNOUNCEMENT', ?, 'WHATSAPP_MDT')`,
          [normalizedPhone, logEntry, isSuccess ? 'SENT' : 'FAILED']
        );
      } catch (_) {}

      if (isSuccess) {
        console.log(`✅ [WHATSAPP DISPATCH SUCCESS] CorrelationId: ${correlationId} | MessageId: ${parsed.messageId} | Status: ${parsed.status}`);
        return {
          success: true,
          messageId: parsed.messageId,
          status: parsed.status,
          template: parsed.template
        };
      } else {
        const errorMsg = parsed.error || parsed.message || bodyText || `HTTP ${res.status}`;
        console.error(`❌ [WHATSAPP DISPATCH FAILED] CorrelationId: ${correlationId} | Status: ${res.status} | Error: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
          statusCode: res.status
        };
      }
    } catch (err) {
      console.error(`💥 [WHATSAPP NETWORK ERROR] CorrelationId: ${correlationId} | Error: ${err.message}`);
      return {
        success: false,
        error: `WhatsApp dispatch network failure: ${err.message}`
      };
    }
  },

  /**
   * Send WhatsApp Rich Media Message (Images, PDFs, Voice Notes, Audio)
   *
   * @param {Object} options
   * @param {string} options.contact - Recipient mobile (10-digit or 91-prefixed)
   * @param {'image'|'document'|'pdf'|'audio'|'voice'|'voice_note'} [options.mediaType='image']
   * @param {string} options.mediaUrl - Absolute URL or server-relative path (/uploads/...)
   * @param {string} [options.caption=''] - Accompanying text or announcement caption
   * @param {string} [options.filename] - Custom display filename (especially for PDFs and documents)
   * @param {boolean} [options.voiceNote=false] - If true, audio is flagged as a WhatsApp voice memo (PTT)
   * @param {string} [options.name='Parent'] - Contact / Recipient Name
   * @returns {Promise<{success: boolean, messageId?: string, status?: string, mediaType?: string, filename?: string, error?: string}>}
   */
  async sendWhatsAppMedia({ contact, mediaType = 'image', mediaUrl, caption = '', filename, voiceNote = false, name = 'Parent' }) {
    const correlationId = `wa-media-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const normalizedPhone = normalizeContact(contact);

    if (!normalizedPhone || normalizedPhone.length < 10) {
      console.warn(`⚠️ [WHATSAPP MEDIA DISPATCH REJECTED] Invalid recipient: ${contact}`);
      return { success: false, error: `Invalid recipient phone number: ${contact}` };
    }

    if (!mediaUrl) {
      return { success: false, error: 'Media URL or file path is required.' };
    }

    // Normalize media type
    let normalizedType = String(mediaType || 'image').toLowerCase();
    if (normalizedType === 'pdf') normalizedType = 'document';
    if (normalizedType === 'voice' || normalizedType === 'voicenote') normalizedType = 'audio';

    const defaultFilename = filename || (
      normalizedType === 'document' ? 'Institutional_Circular.pdf' :
      normalizedType === 'audio' ? 'Voice_Announcement.mp3' : 'School_Notice.jpg'
    );

    const logEntry = `[WHATSAPP ${normalizedType.toUpperCase()}] ${caption || defaultFilename} (${mediaUrl})`;

    // Check Mock Mode for automated testing (prevents accidental credit drain)
    if (process.env.TEST_SMS_MOCK === 'true' || process.env.TEST_WHATSAPP_MOCK === 'true') {
      console.log(`🧪 [TEST MOCK WHATSAPP MEDIA] CorrelationId: ${correlationId} | Recipient: ${maskPhone(normalizedPhone)} | Type: ${normalizedType} | File: ${defaultFilename}`);
      try {
        db.run(
          `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
           VALUES (?, ?, 'ANNOUNCEMENT', 'SENT', 'WHATSAPP_MDT')`,
          [normalizedPhone, logEntry]
        );
      } catch (_) {}
      return {
        success: true,
        messageId: `mock-wa-media-${Date.now()}`,
        status: 'DELIVERED',
        mediaType: normalizedType,
        mediaUrl,
        filename: defaultFilename,
        caption,
        isMock: true
      };
    }

    const licenseNumber = config.mdtWhatsAppLicense;
    const apiKey = config.mdtWhatsAppApiKey;
    const mediaEndpoint = process.env.MDT_WHATSAPP_MEDIA_ENDPOINT || 'https://web.mydreamstechnology.in/api/v1/ext/send-media';

    if (!licenseNumber || !apiKey) {
      console.warn(`⚠️ [WHATSAPP CREDENTIALS MISSING] Operating in local simulated dispatch mode.`);
      try {
        db.run(
          `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
           VALUES (?, ?, 'ANNOUNCEMENT', 'SENT', 'WHATSAPP_SIMULATOR')`,
          [normalizedPhone, logEntry]
        );
      } catch (_) {}
      return {
        success: true,
        messageId: `wa-sim-${Date.now()}`,
        status: 'SIMULATED',
        mediaType: normalizedType,
        mediaUrl,
        caption,
        filename: defaultFilename,
        simulated: true
      };
    }

    const queryParams = new URLSearchParams({
      LicenseNumber: licenseNumber,
      APIKey: apiKey,
      Contact: normalizedPhone,
      Type: normalizedType,
      Url: mediaUrl,
      Caption: caption || '',
      Filename: defaultFilename,
      Name: name,
      VoiceNote: voiceNote ? 'true' : 'false'
    });

    console.log(`📡 [WHATSAPP MEDIA DISPATCH] CorrelationId: ${correlationId} | Recipient: ${maskPhone(normalizedPhone)} | Type: ${normalizedType} | File: ${defaultFilename}`);

    try {
      const res = await fetch(`${mediaEndpoint}?${queryParams.toString()}`, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Grexotix-School-ERP/2.0'
        }
      });

      const bodyText = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(bodyText);
      } catch (_) {
        parsed = { raw: bodyText };
      }

      const isSuccess = res.ok && (parsed.success === true || parsed.status === 'success' || parsed.status === 'SENT' || parsed.messageId);

      try {
        db.run(
          `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
           VALUES (?, ?, 'ANNOUNCEMENT', ?, 'WHATSAPP_MDT')`,
          [normalizedPhone, logEntry, isSuccess ? 'SENT' : 'FAILED']
        );
      } catch (_) {}

      if (isSuccess) {
        console.log(`✅ [WHATSAPP MEDIA SUCCESS] CorrelationId: ${correlationId} | MessageId: ${parsed.messageId || 'SENT'} | Type: ${normalizedType}`);
        return {
          success: true,
          messageId: parsed.messageId || `wa-${Date.now()}`,
          status: parsed.status || 'SENT',
          mediaType: normalizedType,
          mediaUrl,
          filename: defaultFilename
        };
      } else {
        const errorMsg = parsed.error || parsed.message || bodyText || `HTTP ${res.status}`;
        console.error(`❌ [WHATSAPP MEDIA FAILED] CorrelationId: ${correlationId} | Status: ${res.status} | Error: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
          statusCode: res.status
        };
      }
    } catch (err) {
      console.error(`💥 [WHATSAPP MEDIA NETWORK ERROR] CorrelationId: ${correlationId} | Error: ${err.message}`);
      return {
        success: false,
        error: `WhatsApp media dispatch failure: ${err.message}`
      };
    }
  },

  /**
   * Send Student Absent Notification via WhatsApp
   * Template: student_absent_notification
   * Params: Name, Std, date
   */
  async sendStudentAbsentAlert({ contact, studentName, gradeLevel, date, parentName = 'Parent' }) {
    const today = date || new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
    const params = [
      studentName || 'Student',
      gradeLevel || 'Standard',
      today
    ];

    return this.sendWhatsAppTemplate({
      contact,
      template: 'student_absent_notification',
      params,
      name: parentName
    });
  }
};

module.exports = whatsappService;
