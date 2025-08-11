# 🚀 Quick Start Guide - Prescripto Registration System

## ✅ Problem Fixed!
The Zone.js error (NG0908) has been resolved by updating the Angular configuration to use `provideZoneChangeDetection()` instead of the legacy imports.

## 🏁 Quick Start Steps

### 1. Navigate to Project Directory
```bash
cd C:\Users\2417874\OneDrive - Cognizant\Desktop\Registration\Registration
```

### 2. Install Dependencies (if not done)
```bash
npm install
```

### 3. Start Development Server
```bash
npm start
```

### 4. Access Application
- **Frontend URL**: http://localhost:4200
- **Application will open automatically in your browser**

## 🎯 Test the Application

### ✅ Patient Registration Flow
1. Click **"Create account"** button in header
2. Fill patient information form
3. Submit registration

### ✅ Job Application Flow  
1. Click **"Job Careers"** in navigation
2. Select **"Doctor"** or **"Help Desk"** role
3. Fill job application form
4. Submit application

## 🔧 What Was Fixed

1. **Zone.js Configuration**: 
   - Fixed `main.ts` Zone.js import
   - Updated `app.config.ts` to use `provideZoneChangeDetection()`
   - Removed conflicting BrowserModule imports

2. **NPM Scripts**: 
   - Added `dev` script
   - Updated `start` script with proper port

3. **Dependencies**: 
   - Added Zone.js package to dependencies

## 🌐 Backend Integration

Make sure your backend API is running on:
- **URL**: http://localhost:5294
- **Endpoint**: `/api/Registration/register`

## 🎨 Features Available

- ✅ Modern UI with animations
- ✅ Role-based registration forms
- ✅ Form validation
- ✅ Loading states
- ✅ Error handling
- ✅ Responsive design
- ✅ Doctor & Helpdesk icons
- ✅ Prescripto logo integration

## 📱 Browser Support
- Chrome ✅
- Firefox ✅  
- Edge ✅
- Safari ✅

## 🔍 If You See Errors

1. **Check Browser Console** (F12)
2. **Verify Backend is Running** on port 5294
3. **Check Network Tab** for API calls
4. **Clear Browser Cache** if needed

---

**🎉 Your application should now be running without the Zone.js error!** 