const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const rawJwtSecret = process.env.JWT_SECRET || '';
if (nodeEnv === 'production' && rawJwtSecret.length < 32) {
  throw new Error('FATAL: JWT_SECRET environment variable must be set (min 32 chars) in production.');
}

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  nodeEnv,
  isDev: nodeEnv === 'development',
  dbFile: path.resolve(process.cwd(), process.env.DATABASE_FILE || './database.sqlite'),
  jwtSecret: rawJwtSecret || 'fallback_development_secret_do_not_use_in_prod_1234567890',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  otpExpiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES, 10) || 30,
  maxOtpAttempts: parseInt(process.env.MAX_OTP_ATTEMPTS, 10) || 3,
  smsEnabled: process.env.SMS_ENABLED !== 'false',
  smsProvider: process.env.SMS_PROVIDER || 'mdt',
  // My Dreams Technology (MDT) SMS Gateway Configuration (Sole Active SMS Provider)
  mdtApiKey: process.env.MDT_API_KEY || '',
  mdtSenderId: process.env.MDT_SENDER_ID || 'MDTDMO',

  mdtSmsEndpoint: process.env.MDT_SMS_ENDPOINT || 'http://app.mydreamstechnology.in/vb/apikey.php',
  mdtTemplateId: process.env.MDT_TEMPLATE_ID || '',
  mdtRoute: process.env.MDT_ROUTE || 'otp',
  mdtOtpTemplate: process.env.MDT_OTP_TEMPLATE || '',
  mdtAllowInsecureHttp: process.env.MDT_ALLOW_INSECURE_HTTP !== 'false',
  schoolTimezone: process.env.SCHOOL_TIMEZONE || 'Asia/Kolkata',
  autoSendHour: parseInt(process.env.AUTO_SEND_HOUR, 10) || 17,
  autoSendMinute: parseInt(process.env.AUTO_SEND_MINUTE, 10) || 0,
  trialTeacherLimit: parseInt(process.env.TRIAL_TEACHER_LIMIT, 10) || 5,
  trialStudentLimit: parseInt(process.env.TRIAL_STUDENT_LIMIT, 10) || 20,
  // My Dreams Technology WhatsApp Gateway Configuration
  mdtWhatsAppEndpoint: process.env.MDT_WHATSAPP_ENDPOINT || 'https://web.mydreamstechnology.in/api/v1/ext/send-template',
  mdtWhatsAppLicense: process.env.MDT_WHATSAPP_LICENSE || '',
  mdtWhatsAppApiKey: process.env.MDT_WHATSAPP_API_KEY || '',
  mdtWhatsAppAbsentTemplate: process.env.MDT_WHATSAPP_ABSENT_TEMPLATE || 'student_absent_notification',
  whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  whatsappBusinessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
  googleMapsWebApiKey: process.env.GOOGLE_MAPS_WEB_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
  googleMapsAndroidApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY || ''
};

module.exports = config;
