# Troubleshooting Guide - Prescripto Registration System

## 🔧 Fixed Issues

### ✅ Zone.js Error (NG0908) - RESOLVED
**Error**: `NG0908: In this configuration Angular requires Zone.js`

**Solution Applied**:
1. Added `zone.js` dependency to package.json
2. Updated `app.config.ts` to use standard Angular configuration
3. Fixed `main.ts` to properly import Zone.js
4. Used `importProvidersFrom` instead of `provideZoneChangeDetection`

### ✅ Missing NPM Scripts - RESOLVED
**Error**: `Missing script: "dev"` and `Missing script: "start"`

**Solution Applied**:
1. Added `dev` script: `"dev": "ng serve --port 4200 --open"`
2. Updated `start` script: `"start": "ng serve --port 4200 --open"`

## 🚀 How to Run the Application

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Start Development Server
```bash
npm start
# OR
npm run dev
```

### Step 3: Access Application
- **URL**: http://localhost:4200
- **API Endpoint**: http://localhost:5294/api (ensure your backend is running)

## 🧪 Testing the Application

### Patient Registration Flow
1. Go to http://localhost:4200
2. Click "Create account" button
3. Fill out the patient registration form
4. Submit and verify success message

### Job Careers Flow
1. Go to http://localhost:4200
2. Click "Job Careers" in navigation
3. Select "Doctor" or "Help Desk"
4. Fill out the job application form
5. Submit and verify success message

## 🛠 Backend Requirements

Ensure your backend API is running at:
- **Base URL**: `http://localhost:5294`
- **Registration Endpoint**: `POST /api/Registration/register`

### Required API Response Format
```json
{
  "success": true,
  "message": "Registration successful",
  "data": { ... }
}
```

## 🔍 Debugging Tips

### Browser Console
Open browser dev tools (F12) and check:
- Network tab for API calls
- Console tab for error messages
- Application logs for detailed information

### Common Issues

1. **CORS Error**: Ensure backend allows requests from `http://localhost:4200`
2. **API Connection Error**: Verify backend is running on port 5294
3. **Form Validation**: Check required fields are filled correctly

### Developer Tools
The application includes extensive logging:
- Registration flow initialization
- API request/response data
- Form validation results
- Navigation events

## 📱 Browser Compatibility
- Chrome (recommended)
- Firefox
- Edge
- Safari

## 🎯 Features Working
- ✅ Patient registration
- ✅ Doctor job application
- ✅ Helpdesk job application
- ✅ Form validation
- ✅ Loading states
- ✅ Error handling
- ✅ Responsive design
- ✅ Modern UI with animations

## 🔄 If Issues Persist

1. **Clear Browser Cache**: Ctrl+Shift+R (Chrome/Firefox)
2. **Restart Development Server**: 
   ```bash
   Ctrl+C (stop server)
   npm start (restart)
   ```
3. **Reinstall Dependencies**:
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

## 📞 Need Help?
Check the browser console for detailed error messages and API response data. 