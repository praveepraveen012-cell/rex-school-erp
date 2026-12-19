const db = require('../database/db');
const config = require('../config/env');
const httpModule = require('http');
const querystring = require('querystring');
const crypto = require('crypto');

/**
 * Mask mobile number safely for diagnostic logs (e.g. +91 ******5039)
 * Never exposes full personal phone numbers or secrets in console output
 */
function maskMobile(mobile) {
  if (!mobile || typeof mobile !== 'string') return '******';
  const clean = String(mobile).replace(/\D/g, '').slice(-10);
  if (clean.length < 4) return '******';
  return `+91 ******${clean.slice(-4)}`;
}

const smsService = {
  maskMobile,

  /**
   * Dispatch an automated SMS to a recipient
   * Uses My Dreams Technology (MDT) Gateway as the sole active provider
   * Endpoint: http://app.mydreamstechnology.in/vb/apikey.php
   * Parameters: apikey, senderid, number, message, format=json, templateid (optional)
   * @param {{ recipient: string, message: string, type: 'OTP'|'ABSENTEE_ALERT'|'EMERGENCY'|'ANNOUNCEMENT'|'GENERAL' }} param0
   */
  async sendDirectSms({ recipient, message, type = 'GENERAL' }) {
    if (!recipient || !message) {
      console.warn('⚠️ [SMS SERVICE] Missing recipient or message body.');
      return { success: false, error: 'Recipient and message are required' };
    }

    const cleanMobile = String(recipient).replace(/\D/g, '').slice(-10);
    // Strict Indian mobile validation: exactly 10 digits starting with 6, 7, 8, or 9
    if (!cleanMobile || cleanMobile.length !== 10 || !/^[6-9]\d{9}$/.test(cleanMobile)) {
      return {
        success: false,
        error: 'Invalid 10-digit Indian mobile number. Mobile numbers must be exactly 10 digits and start with 6, 7, 8, or 9.'
      };
    }

    // Correlation ID for end-to-end safe diagnostic tracing without leaking secrets
    const correlationId = `sms-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const maskedMobile = maskMobile(cleanMobile);

    console.log(`📡 [SMS DISPATCH INITIATED] [${type}] CorrelationId: ${correlationId} | Recipient: ${maskedMobile} | Provider: mdt`);

    const provider = 'mdt';

    // 1. Initial log entry in database
    let logId = null;
    try {
      const res = db.run(
        `INSERT INTO sms_logs (recipient, message, sms_type, status, provider)
         VALUES (?, ?, ?, 'PENDING', ?)`,
        [cleanMobile, message, type, provider]
      );
      logId = res.lastInsertRowid;
    } catch (e) {
      console.error('Failed to create sms_log entry:', e.message);
    }

    // If SMS globally disabled in configuration
    if (!config.smsEnabled) {
      console.log(`🔕 [SMS DISABLED IN CONFIG] To: ${cleanMobile} | Msg: "${message}"`);
      if (logId) {
        db.run(`UPDATE sms_logs SET status = 'FAILED', error_message = 'SMS disabled in configuration' WHERE id = ?`, [logId]);
      }
      return { success: false, reason: 'SMS disabled in config' };
    }

    // 2. Test / Mock bypass mode (ONLY when explicit MOCK_SMS or test runner is enabled)
    if (config.smsProvider === 'mock' || process.env.NODE_ENV === 'test' || process.env.MOCK_SMS === 'true') {
      console.log(`🧪 [TEST MOCK SMS] CorrelationId: ${correlationId} | Recipient: ${maskedMobile} | Type: ${type}`);
      if (logId) {
        db.run(`UPDATE sms_logs SET status = 'SENT', reference_id = ? WHERE id = ?`, [`TEST-MOCK-${Date.now()}`, logId]);
      }
      return {
        success: true,
        provider: 'mdt_simulated',
        deliveryStatus: 'ACCEPTED_BY_GATEWAY',
        gateway: 'http://app.mydreamstechnology.in/vb/apikey.php',
        message: 'Mock test SMS simulated',
        recipient: cleanMobile,
        maskedRecipient: maskedMobile,
        correlationId
      };
    }

    // 3. Dispatch via My Dreams Technology (MDT) Gateway - Sole Valid SMS Provider
    // API Endpoint: http://app.mydreamstechnology.in/vb/apikey.php
    try {
      if (!config.mdtApiKey) {
        const err = 'SMS Provider Error: MDT_API_KEY is not configured in server environment. My Dreams Technology (MDT) Gateway (http://app.mydreamstechnology.in/vb/apikey.php) is required.';
        if (logId) {
          db.run(`UPDATE sms_logs SET status = 'FAILED', error_message = ? WHERE id = ?`, [err, logId]);
        }
        return { success: false, provider: 'mdt', error: err };
      }

      const endpoint = config.mdtSmsEndpoint || 'http://app.mydreamstechnology.in/vb/apikey.php';
      const postParams = {
        apikey: config.mdtApiKey,
        senderid: config.mdtSenderId || 'MDTDMO',
        number: cleanMobile,
        message: message,
        format: 'json'
      };
      if (config.mdtRoute) {
        postParams.route = config.mdtRoute;
      }
      if (config.mdtTemplateId) {
        postParams.templateid = config.mdtTemplateId;
      }

      const postData = querystring.stringify(postParams);
      const parsedUrl = new URL(endpoint);

      const requestOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || 80,
        path: parsedUrl.pathname + (parsedUrl.search || ''),
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(postData)
        },
        timeout: 10000
      };

      const result = await new Promise((resolve) => {
        const req = httpModule.request(requestOptions, (res) => {
          let body = '';
          res.on('data', chunk => body += chunk);
          res.on('end', () => {
            let parsed = null;
            try {
              parsed = JSON.parse(body);
            } catch (_) {
              parsed = { raw: body };
            }
            // Mask secret API key in sanitized responses
            const maskedApiKey = config.mdtApiKey ? `${config.mdtApiKey.slice(0, 4)}****${config.mdtApiKey.slice(-4)}` : '****';
            const sanitizedStr = JSON.stringify(parsed).replace(new RegExp(config.mdtApiKey, 'g'), maskedApiKey);
            const sanitized = JSON.parse(sanitizedStr);

            const statusStr = String(parsed.status || '').toLowerCase();
            const isAccepted = (res.statusCode >= 200 && res.statusCode < 300) &&
              (statusStr === 'success' || statusStr === 'true' || parsed.status === true || parsed.code === '011' || parsed.code === '000' || parsed.code === '200');

            resolve({
              statusCode: res.statusCode,
              isAccepted,
              data: sanitized,
              rawBody: body
            });
          });
        });

        req.on('timeout', () => {
          req.destroy();
          resolve({ statusCode: 408, isAccepted: false, error: 'Network timeout contacting My Dreams Technology gateway (10s)' });
        });

        req.on('error', (err) => {
          resolve({ statusCode: 500, isAccepted: false, error: err.message });
        });

        req.write(postData);
        req.end();
      });

      let errorDetail = null;
      if (!result.isAccepted) {
        const desc = result.data?.description || result.error || 'Gateway rejected request';
        const code = result.data?.code || result.statusCode || '';
        if (code === '009' || (desc && desc.toLowerCase().includes('balance'))) {
          errorDetail = `Parent has Less Balance! (Code: 009). Please recharge your SMS balance at app.mydreamstechnology.in.`;
        } else if (code === '003' || (desc && desc.toLowerCase().includes('senderid'))) {
          errorDetail = `Invalid Sender ID (${config.mdtSenderId || 'MDTDMO'}). Please check registered sender ID at app.mydreamstechnology.in.`;
        } else {
          errorDetail = `${desc}${code ? ` (Code: ${code})` : ''}`;
        }
      }

      if (logId) {
        const refId = result.data?.data?.messageid || result.data?.request_id || result.data?.msgid || result.data?.code || null;
        db.run(
          `UPDATE sms_logs SET status = ?, reference_id = ?, error_message = ? WHERE id = ?`,
          [result.isAccepted ? 'SENT' : 'FAILED', refId ? String(refId) : null, errorDetail, logId]
        );
      }

      if (result.isAccepted) {
        console.log(`✅ [SMS DISPATCH SUCCESS] CorrelationId: ${correlationId} | Recipient: ${maskedMobile} | Ref: ${result.data?.data?.messageid || result.data?.code || 'OK'}`);
      } else {
        console.warn(`⚠️ [SMS DISPATCH REJECTED] CorrelationId: ${correlationId} | Recipient: ${maskedMobile} | Reason: ${errorDetail}`);
      }

      return {
        success: result.isAccepted,
        provider: 'mdt',
        gateway: endpoint,
        deliveryStatus: result.isAccepted ? 'ACCEPTED_BY_GATEWAY' : 'REJECTED',
        note: result.isAccepted ? 'Request accepted by My Dreams Technology gateway.' : undefined,
        statusCode: result.statusCode,
        response: result.data,
        error: errorDetail || undefined,
        recipient: cleanMobile,
        maskedRecipient: maskedMobile,
        correlationId
      };
    } catch (err) {
      console.error(`❌ [SMS SEND ERROR] To: ${cleanMobile}:`, err.message);
      if (logId) {
        db.run(`UPDATE sms_logs SET status = 'FAILED', error_message = ? WHERE id = ?`, [err.message, logId]);
      }
      return { success: false, error: err.message };
    }
  },

  /**
   * Automated OTP SMS via My Dreams Technology (MDT) Gateway
   * Adheres strictly to the official DLT-approved template registered under MDTDMO:
   * "Dear {#var#}, Your OTP for login to {#var#}. Valid for 30 minutes. Please do not share this OTP. Regards, My Dreams Technology Team"
   */
  async sendOtpSms(mobile, otp, appName = 'Grexotix') {
    const cleanMobile = String(mobile).replace(/\D/g, '').slice(-10);
    if (!cleanMobile || cleanMobile.length !== 10 || !/^[6-9]\d{9}$/.test(cleanMobile)) {
      return {
        success: false,
        error: 'Invalid 10-digit Indian mobile number. Recipient must be exactly 10 digits starting with 6, 7, 8, or 9.'
      };
    }
    let message;
    if (config.mdtOtpTemplate && config.mdtOtpTemplate.trim().length > 25 && (config.mdtOtpTemplate.includes('{#var#}') || config.mdtOtpTemplate.includes('{otp}'))) {
      let count = 0;
      message = config.mdtOtpTemplate
        .replace(/\{#var#\}/g, () => {
          count++;
          return count === 1 ? otp : appName;
        })
        .replace(/\{otp\}|%OTP%|\{#numeric#\}/gi, otp)
        .replace(/\{appName\}|\{app\}/gi, appName);
    } else {
      // Official DLT template for MDTDMO approved by TRAI / My Dreams Technology
      message = `Dear ${otp}, Your OTP for login to ${appName}. Valid for 30 minutes. Please do not share this OTP. Regards, My Dreams Technology Team`;
    }
    return this.sendDirectSms({
      recipient: cleanMobile,
      message,
      type: 'OTP'
    });
  },

  /**
   * Automated Daily Absentee Alert to Parent
   */
  async sendAbsenteeAlert({ mobile, studentName, rollNo, className, sectionName, date }) {
    const message = `Christus Rex School: Dear Parent, your ward ${studentName} (Class ${className}-${sectionName}, Roll ${rollNo}) is marked ABSENT on ${date}. Please contact the school office if this was unauthorized.`;
    return this.sendDirectSms({
      recipient: mobile,
      message,
      type: 'ABSENTEE_ALERT'
    });
  },

  /**
   * Automated Announcement / Emergency Broadcast SMS
   */
  async sendBroadcastSms({ mobile, title, message }) {
    const formatted = `Christus Rex Alert: [${title}] ${message}`;
    return this.sendDirectSms({
      recipient: mobile,
      message: formatted,
      type: 'EMERGENCY'
    });
  },

  /**
   * Get historical SMS dispatch logs with filtering
   */
  getLogs({ limit = 50, offset = 0, type, recipient } = {}) {
    let sql = `SELECT * FROM sms_logs WHERE 1=1`;
    const params = [];

    if (type) {
      sql += ` AND sms_type = ?`;
      params.push(type);
    }
    if (recipient) {
      sql += ` AND recipient LIKE ?`;
      params.push(`%${recipient}%`);
    }

    sql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    return db.query(sql, params);
  },

  /**
   * Get SMS summary stats
   */
  getStats() {
    const today = new Date().toISOString().split('T')[0];
    const total = db.get(`SELECT COUNT(*) as count FROM sms_logs`)?.count || 0;
    const sent = db.get(`SELECT COUNT(*) as count FROM sms_logs WHERE status = 'SENT'`)?.count || 0;
    const failed = db.get(`SELECT COUNT(*) as count FROM sms_logs WHERE status = 'FAILED'`)?.count || 0;
    const todayCount = db.get(`SELECT COUNT(*) as count FROM sms_logs WHERE date(created_at) = ?`, [today])?.count || 0;
    const byType = db.query(`SELECT sms_type, COUNT(*) as count FROM sms_logs GROUP BY sms_type`);

    return {
      total,
      sent,
      failed,
      todayCount,
      byType,
      provider: config.smsProvider,
      enabled: config.smsEnabled
    };
  }
};

module.exports = smsService;
