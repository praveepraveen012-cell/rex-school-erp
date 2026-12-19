/**
 * Manual WhatsApp Test Utility for Grexio School Management
 * Powered by My Dreams Technology (MDT) Gateway
 *
 * Usage:
 *   node backend/send-test-whatsapp.js [mobile] [studentName] [grade] [date]
 *
 * Examples:
 *   node backend/send-test-whatsapp.js 9080994702
 *   node backend/send-test-whatsapp.js 9080994702 "Kavita" "Grade 10-A"
 */

const whatsappService = require('./services/whatsappService');

// Grab CLI arguments
const args = process.argv.slice(2);
const contact = args[0] || '9080994702';
const studentName = args[1] || 'Arun';
const gradeLevel = args[2] || '10th Standard';
const today = args[3] || new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
const parentName = args[4] || 'Parent';

console.log('================================================================');
console.log('📲 GREXOTIX - MANUAL WHATSAPP TEMPLATE DISPATCH TEST');
console.log('================================================================');
console.log(`• Recipient Mobile : ${contact}`);
console.log(`• Student Name     : ${studentName}`);
console.log(`• Grade / Class    : ${gradeLevel}`);
console.log(`• Date             : ${today}`);
console.log(`• Template         : student_absent_notification`);
console.log('----------------------------------------------------------------');
console.log('Sending single live message via My Dreams Technology gateway...\n');

whatsappService.sendStudentAbsentAlert({
  contact,
  studentName,
  gradeLevel,
  date: today,
  parentName
}).then(res => {
  console.log('\n================================================================');
  if (res.success) {
    console.log('✅ DISPATCH SUCCESSFUL!');
    console.log(`• Status     : ${res.status}`);
    console.log(`• Message ID : ${res.messageId}`);
    console.log(`• Template   : ${res.template}`);
    console.log('\nCheck your WhatsApp on the recipient device now.');
  } else {
    console.log('❌ DISPATCH FAILED!');
    console.log(`• Error      : ${res.error}`);
    console.log(`• HTTP Code  : ${res.statusCode || 'N/A'}`);
  }
  console.log('================================================================');
}).catch(err => {
  console.error('💥 Unexpected execution error:', err.message);
});

