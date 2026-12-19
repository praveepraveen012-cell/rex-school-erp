const fs = require('fs');
const path = require('path');
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const db = require('../database/db');
const authenticate = require('../middleware/auth');
const auditService = require('../services/auditService');

// Ensure secure uploads directory exists
const LOGO_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads', 'logos');
if (!fs.existsSync(LOGO_UPLOADS_DIR)) {
  fs.mkdirSync(LOGO_UPLOADS_DIR, { recursive: true });
}

const DEFAULT_LOGO_PATH = path.resolve(process.cwd(), 'assets', 'grexotix_logo.png');
const FALLBACK_LOGO_PATH = path.resolve(process.cwd(), 'assets', 'logo.png');

function getDefaultLogoFile() {
  if (fs.existsSync(DEFAULT_LOGO_PATH)) return DEFAULT_LOGO_PATH;
  if (fs.existsSync(FALLBACK_LOGO_PATH)) return FALLBACK_LOGO_PATH;
  return null;
}

// ----------------------------------------------------------------------------
// 1. GET /api/school/logo - Serve authenticated or query-identified school logo
// ----------------------------------------------------------------------------
router.get('/logo', (req, res) => {
  let schoolId = null;

  // Try extracting token from header or query
  const authHeader = req.headers.authorization;
  const token = (authHeader && authHeader.startsWith('Bearer '))
    ? authHeader.split(' ')[1]
    : req.query.token;

  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      if (decoded && decoded.schoolId) {
        schoolId = decoded.schoolId;
      }
    } catch (_) {}
  }

  if (!schoolId && req.query.schoolId) {
    const parsed = parseInt(req.query.schoolId, 10);
    if (!isNaN(parsed)) schoolId = parsed;
  }

  if (!schoolId) {
    schoolId = 1; // Default tenant
  }

  const school = db.get(`SELECT id, code, school_logo_path, logo_url FROM schools WHERE id = ?`, [schoolId]);
  if (school && school.school_logo_path && fs.existsSync(school.school_logo_path)) {
    const ext = path.extname(school.school_logo_path).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return fs.createReadStream(school.school_logo_path).pipe(res);
  }

  // Fallback to default branding
  const defaultFile = getDefaultLogoFile();
  if (defaultFile) {
    res.setHeader('Content-Type', 'image/png');
    return fs.createReadStream(defaultFile).pipe(res);
  }

  return res.status(404).send('Logo not found.');
});

// ----------------------------------------------------------------------------
// 2. GET /api/school/:schoolId/logo - Serve specific school's logo
// ----------------------------------------------------------------------------
router.get('/:schoolId/logo', (req, res) => {
  const schoolParam = req.params.schoolId;
  const school = db.get(
    `SELECT id, code, school_logo_path, logo_url FROM schools WHERE id = ? OR code = ?`,
    [schoolParam, schoolParam]
  );

  if (school && school.school_logo_path && fs.existsSync(school.school_logo_path)) {
    const ext = path.extname(school.school_logo_path).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return fs.createReadStream(school.school_logo_path).pipe(res);
  }

  const defaultFile = getDefaultLogoFile();
  if (defaultFile) {
    res.setHeader('Content-Type', 'image/png');
    return fs.createReadStream(defaultFile).pipe(res);
  }

  return res.status(404).send('Logo not found.');
});

// All following routes require authentication
router.use(authenticate);

// ----------------------------------------------------------------------------
// 3. GET /api/school/profile - Fetch authenticated user's school profile
// ----------------------------------------------------------------------------
router.get('/profile', (req, res) => {
  const schoolId = req.user.school_id || req.schoolId || (req.school && req.school.id) || 100000;

  const school = db.get(`SELECT * FROM schools WHERE id = ?`, [schoolId]);
  if (!school) {
    return res.status(404).json({ success: false, error: 'School profile not found.' });
  }

  const settings = db.get(`SELECT * FROM school_settings WHERE school_id = ?`, [schoolId]) || {};
  const hasCustomLogo = !!(school.school_logo_path && fs.existsSync(school.school_logo_path));

  res.json({
    success: true,
    school: {
      ...school,
      hasCustomLogo,
      effectiveLogoUrl: hasCustomLogo ? `/api/school/logo?t=${Date.now()}` : '/assets/grexotix_logo.png',
      settings
    }
  });
});

// ----------------------------------------------------------------------------
// 4. PUT /api/school/profile - Update school profile (Super Admin only)
// ----------------------------------------------------------------------------
router.put('/profile', (req, res) => {
  if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'SCHOOL_ADMIN' && req.user.role !== 'PLATFORM_ADMIN') {
    return res.status(403).json({ success: false, error: 'Only School Super Admin can update school profile.' });
  }

  const schoolId = req.user.school_id || req.schoolId || (req.school && req.school.id) || 100000;
  const { name, displayName, phone, email, address, city, state, postalCode, website, affiliationBoard, affiliationNumber } = req.body;

  db.run(
    `UPDATE schools SET
      name = COALESCE(?, name),
      display_name = COALESCE(?, display_name),
      phone = COALESCE(?, phone),
      email = COALESCE(?, email),
      address = COALESCE(?, address),
      city = COALESCE(?, city),
      state = COALESCE(?, state),
      postal_code = COALESCE(?, postal_code),
      website = COALESCE(?, website),
      affiliation_board = COALESCE(?, affiliation_board),
      affiliation_number = COALESCE(?, affiliation_number),
      updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [name, displayName, phone, email, address, city, state, postalCode, website, affiliationBoard, affiliationNumber, schoolId]
  );

  db.run(
    `UPDATE school_settings SET
      school_name = COALESCE(?, school_name),
      affiliation_no = COALESCE(?, affiliation_no),
      address = COALESCE(?, address),
      phone = COALESCE(?, phone),
      email = COALESCE(?, email),
      website = COALESCE(?, website)
     WHERE school_id = ?`,
    [name, affiliationNumber, address, phone, email, website, schoolId]
  );

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'SCHOOL_PROFILE_UPDATED',
    module: 'SCHOOL',
    recordId: schoolId,
    details: `School profile updated by ${req.user.username}`,
    ipAddress: req.ip
  });

  const updatedSchool = db.get(`SELECT * FROM schools WHERE id = ?`, [schoolId]);
  res.json({
    success: true,
    message: 'School profile updated successfully.',
    school: updatedSchool
  });
});

// ----------------------------------------------------------------------------
// 5. POST /api/school/logo - Upload / Replace School Logo (PNG, JPG, JPEG <= 2MB)
// ----------------------------------------------------------------------------
router.post('/logo', (req, res) => {
  if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'SCHOOL_ADMIN' && req.user.role !== 'PLATFORM_ADMIN') {
    return res.status(403).json({ success: false, error: 'Only School Administrators can upload school branding.' });
  }

  // Cross-tenant protection: if targetSchoolId provided, ensure it matches current tenant
  if (req.body.targetSchoolId && parseInt(req.body.targetSchoolId, 10) !== req.user.school_id && req.user.role !== 'PLATFORM_ADMIN') {
    return res.status(403).json({ success: false, error: 'Unauthorized: Cross-tenant logo modifications are strictly prohibited.' });
  }

  const schoolId = req.user.school_id || req.schoolId || (req.school && req.school.id) || 100000;
  const { logoData, base64, fileData, logoUrl: inputLogoUrl, logo } = req.body;
  const rawInput = logoData || base64 || fileData || inputLogoUrl || logo;

  if (!rawInput || typeof rawInput !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Please provide valid logo image data in base64 format.'
    });
  }

  // Extract base64 payload
  let base64String = rawInput;
  let declaredMime = '';
  const match = rawInput.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,(.+)$/);
  if (match) {
    declaredMime = match[1].toLowerCase();
    base64String = match[2];
  }

  let buffer;
  try {
    buffer = Buffer.from(base64String, 'base64');
  } catch (_) {
    return res.status(400).json({ success: false, error: 'Invalid base64 image data encoding.' });
  }

  // 1. File Size Validation (Max 2MB)
  const MAX_SIZE = 2 * 1024 * 1024; // 2 MB
  if (buffer.length > MAX_SIZE) {
    return res.status(400).json({
      success: false,
      error: `File size exceeds the 2MB limit. Uploaded file is ${(buffer.length / (1024 * 1024)).toFixed(2)}MB.`
    });
  }

  if (buffer.length < 8) {
    return res.status(400).json({ success: false, error: 'Image file is empty or corrupted.' });
  }

  // 2. Server-Side Magic Bytes & File Type Validation (PNG, JPG, JPEG)
  let detectedExt = null;
  // PNG magic number: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    detectedExt = 'png';
  }
  // JPEG magic number: FF D8 FF
  else if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    detectedExt = 'jpg';
  }

  if (!detectedExt) {
    return res.status(400).json({
      success: false,
      error: 'Invalid file format. Only PNG, JPG, and JPEG files are supported.'
    });
  }

  // 3. Save file securely to dedicated tenant storage
  const fileName = `school_${schoolId}_logo.${detectedExt}`;
  const filePath = path.join(LOGO_UPLOADS_DIR, fileName);

  try {
    fs.writeFileSync(filePath, buffer);
  } catch (err) {
    console.error('Failed to write logo file:', err);
    return res.status(500).json({ success: false, error: 'Server failed to store uploaded logo.' });
  }

  const logoUrl = `/api/school/logo?v=${Date.now()}`;

  // 4. Update database records (schools & school_settings)
  db.run(
    `UPDATE schools SET school_logo_path = ?, logo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [filePath, logoUrl, schoolId]
  );
  db.run(
    `UPDATE school_settings SET logo_url = ? WHERE school_id = ?`,
    [logoUrl, schoolId]
  );

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'SCHOOL_LOGO_UPDATED',
    module: 'SCHOOL',
    recordId: schoolId,
    details: `School logo uploaded (${detectedExt.toUpperCase()}, ${(buffer.length / 1024).toFixed(1)} KB)`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: 'School logo uploaded successfully.',
    logoUrl,
    schoolLogoPath: filePath,
    format: detectedExt.toUpperCase(),
    sizeBytes: buffer.length
  });
});

// ----------------------------------------------------------------------------
// 6. DELETE /api/school/logo - Remove School Logo and Restore Default Branding
// ----------------------------------------------------------------------------
router.delete('/logo', (req, res) => {
  if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'SCHOOL_ADMIN' && req.user.role !== 'PLATFORM_ADMIN') {
    return res.status(403).json({ success: false, error: 'Only School Administrators can remove school branding.' });
  }

  // Cross-tenant protection
  if (req.body.targetSchoolId && parseInt(req.body.targetSchoolId, 10) !== req.user.school_id && req.user.role !== 'PLATFORM_ADMIN') {
    return res.status(403).json({ success: false, error: 'Unauthorized: Cross-tenant logo modifications are strictly prohibited.' });
  }

  const schoolId = req.user.school_id || req.schoolId || (req.school && req.school.id) || 100000;
  const school = db.get(`SELECT id, school_logo_path FROM schools WHERE id = ?`, [schoolId]);

  if (school && school.school_logo_path && fs.existsSync(school.school_logo_path)) {
    try {
      fs.unlinkSync(school.school_logo_path);
    } catch (_) {}
  }

  db.run(
    `UPDATE schools SET school_logo_path = NULL, logo_url = 'assets/logo.png', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [schoolId]
  );
  db.run(
    `UPDATE school_settings SET logo_url = 'assets/logo.png' WHERE school_id = ?`,
    [schoolId]
  );

  auditService.log({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'SCHOOL_LOGO_REMOVED',
    module: 'SCHOOL',
    recordId: schoolId,
    details: `School logo removed and reset to default Grexotix branding`,
    ipAddress: req.ip
  });

  return res.json({
    success: true,
    message: 'School logo removed successfully. Default Grexotix branding restored.',
    logoUrl: 'assets/logo.png'
  });
});

module.exports = router;

