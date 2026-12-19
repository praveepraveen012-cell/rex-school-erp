const fs = require('fs');
const path = require('path');
const express = require('express');
const router = express.Router();
const authenticate = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const smsService = require('../services/smsService');
const whatsappService = require('../services/whatsappService');
const auditService = require('../services/auditService');
const db = require('../database/db');

router.use(authenticate);

// Directory for uploaded WhatsApp rich media (Images, PDFs, Voice Notes)
const MEDIA_DIR = path.resolve(__dirname, '..', '..', 'uploads', 'whatsapp-media');
if (!fs.existsSync(MEDIA_DIR)) {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

// ----------------------------------------------------------------------------
// GET /api/sms/logs - View SMS & WhatsApp dispatch logs (Admin only)
// ----------------------------------------------------------------------------
router.get('/logs', requireRole('SUPER_ADMIN'), (req, res) => {
  const { limit = 50, offset = 0, type, recipient } = req.query;
  const logs = smsService.getLogs({
    limit: parseInt(limit, 10),
    offset: parseInt(offset, 10),
    type,
    recipient
  });

  return res.json({
    success: true,
    count: logs.length,
    logs
  });
});

// ----------------------------------------------------------------------------
// GET /api/sms/stats - View SMS summary metrics (Admin only)
// ----------------------------------------------------------------------------
router.get('/stats', requireRole('SUPER_ADMIN'), (req, res) => {
  const stats = smsService.getStats();
  return res.json({
    success: true,
    stats
  });
});

// ----------------------------------------------------------------------------
// POST /api/sms/test - Test dispatch an SMS (Admin only)
// ----------------------------------------------------------------------------
router.post('/test', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { recipient, message, type } = req.body;

  if (!recipient || !message) {
    return res.status(400).json({
      success: false,
      error: 'Recipient mobile number and message text are required.'
    });
  }

  const result = await smsService.sendDirectSms({
    recipient,
    message,
    type: type || 'GENERAL'
  });

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'SMS_TEST_SENT',
    module: 'SMS',
    details: `Test SMS to ${smsService.maskMobile ? smsService.maskMobile(recipient) : '******'} (Type: ${type || 'GENERAL'})`,
    ipAddress: req.ip
  });

  return res.json({
    success: result.success,
    message: result.success ? 'Automated test SMS dispatched successfully.' : 'Failed to dispatch SMS.',
    result
  });
});

// ----------------------------------------------------------------------------
// POST /api/sms/whatsapp/upload-media - Upload Images, PDFs, Voice Notes
// ----------------------------------------------------------------------------
router.post('/whatsapp/upload-media', (req, res) => {
  const { data, filename, mediaType } = req.body;
  if (!data) {
    return res.status(400).json({ success: false, error: 'No media data payload provided.' });
  }

  try {
    let base64Content = data;
    let detectedExt = '.jpg';

    if (data.includes(';base64,')) {
      const parts = data.split(';base64,');
      const mime = parts[0].replace('data:', '');
      base64Content = parts[1];

      if (mime.includes('image/png')) detectedExt = '.png';
      else if (mime.includes('image/jpeg')) detectedExt = '.jpg';
      else if (mime.includes('image/webp')) detectedExt = '.webp';
      else if (mime.includes('pdf')) detectedExt = '.pdf';
      else if (mime.includes('audio/ogg') || mime.includes('audio/opus')) detectedExt = '.ogg';
      else if (mime.includes('audio/mpeg') || mime.includes('audio/mp3')) detectedExt = '.mp3';
      else if (mime.includes('audio/wav')) detectedExt = '.wav';
      else if (mime.includes('audio/m4a') || mime.includes('audio/mp4')) detectedExt = '.m4a';
    }

    if (filename && filename.includes('.')) {
      detectedExt = path.extname(filename).toLowerCase();
    }

    const safeName = `wa-${Date.now()}-${Math.random().toString(36).substring(2, 8)}${detectedExt}`;
    const filePath = path.join(MEDIA_DIR, safeName);
    const buffer = Buffer.from(base64Content, 'base64');
    fs.writeFileSync(filePath, buffer);

    const publicUrl = `/uploads/whatsapp-media/${safeName}`;

    return res.json({
      success: true,
      message: 'Media uploaded successfully.',
      filename: filename || safeName,
      safeFilename: safeName,
      mediaUrl: publicUrl,
      sizeBytes: buffer.length,
      mediaType: mediaType || (detectedExt === '.pdf' ? 'document' : (['.mp3', '.ogg', '.wav', '.m4a'].includes(detectedExt) ? 'audio' : 'image'))
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to save media: ' + err.message });
  }
});

// ----------------------------------------------------------------------------
// POST /api/sms/whatsapp/send-media - Dispatch WhatsApp Images, PDFs, Voice Notes
// ----------------------------------------------------------------------------
router.post('/whatsapp/send-media', async (req, res) => {
  const {
    recipient,
    recipients,
    contact,
    phone,
    mobile,
    targetAudience,
    mediaType = 'image',
    mediaUrl,
    caption = '',
    filename,
    voiceNote = false,
    name = 'Parent'
  } = req.body;

  let targetNumbers = [];

  const singleRecipient = recipient || contact || phone || mobile;
  if (singleRecipient) {
    targetNumbers.push(String(singleRecipient).trim());
  } else if (Array.isArray(recipients) && recipients.length > 0) {
    targetNumbers = recipients.map(r => String(r).trim());
  } else if (targetAudience) {
    const schoolId = req.user.school_id || 1;
    if (targetAudience === 'All Parents' || targetAudience === 'all') {
      const students = db.query(`SELECT DISTINCT parent_mobile FROM students WHERE (school_id = ? OR school_id = 1) AND parent_mobile IS NOT NULL`, [schoolId]);
      targetNumbers = students.map(s => s.parent_mobile).filter(Boolean);
    } else if (targetAudience.includes('Grade 10') || targetAudience.includes('10-A')) {
      const students = db.query(`SELECT DISTINCT s.parent_mobile FROM students s JOIN classes c ON s.class_id = c.id WHERE c.name LIKE '%10%' AND s.parent_mobile IS NOT NULL`);
      targetNumbers = students.map(s => s.parent_mobile).filter(Boolean);
    } else if (targetAudience.includes('Outstanding') || targetAudience.includes('Fee')) {
      const students = db.query(`SELECT DISTINCT parent_mobile FROM students WHERE (fees_total - fees_paid) > 0 AND parent_mobile IS NOT NULL`);
      targetNumbers = students.map(s => s.parent_mobile).filter(Boolean);
    }
  }

  if (targetNumbers.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Please specify recipient mobile number(s) or select a target audience.'
    });
  }

  if (!mediaUrl) {
    return res.status(400).json({
      success: false,
      error: 'Media URL or uploaded file is required for media dispatch.'
    });
  }

  // Prepend host URL if relative path
  let fullUrl = mediaUrl;
  if (mediaUrl.startsWith('/')) {
    const protocol = req.protocol || 'http';
    const host = req.get('host') || 'localhost:3000';
    fullUrl = `${protocol}://${host}${mediaUrl}`;
  }

  const results = [];
  let successCount = 0;

  for (const phone of targetNumbers) {
    const r = await whatsappService.sendWhatsAppMedia({
      contact: phone,
      mediaType,
      mediaUrl: fullUrl,
      caption,
      filename,
      voiceNote: Boolean(voiceNote),
      name
    });
    if (r.success) successCount++;
    results.push({ phone, ...r });
  }

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'WHATSAPP_MEDIA_SENT',
    module: 'COMMUNICATION',
    details: `WhatsApp ${mediaType.toUpperCase()} sent to ${targetNumbers.length} recipient(s). Caption: ${caption || filename || 'Media attachment'}`,
    ipAddress: req.ip
  });

  return res.json({
    success: successCount > 0,
    dispatchedCount: successCount,
    totalCount: targetNumbers.length,
    results,
    message: `WhatsApp ${mediaType.toUpperCase()} dispatched successfully to ${successCount} recipient(s).`
  });
});

// ----------------------------------------------------------------------------
// POST /api/sms/whatsapp/send-template - Dispatch WhatsApp Template
// ----------------------------------------------------------------------------
router.post('/whatsapp/send-template', async (req, res) => {
  const { contact, template, params, name } = req.body;
  if (!contact) {
    return res.status(400).json({ success: false, error: 'Recipient contact phone is required.' });
  }

  const result = await whatsappService.sendWhatsAppTemplate({
    contact,
    template,
    params,
    name: name || 'Parent'
  });

  return res.json(result);
});

module.exports = router;
