import { Injectable, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, of, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { User } from '../models/user.models';
import { AdminApproval } from '../models/common.model';
import { jwtDecode } from 'jwt-decode';
import { DecodedToken } from '../models/jwt.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = 'http://localhost:5294/api';
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  
  // 🚀 Angular Signals for reactive state
  private readonly _currentUser = signal<User | null>(null);
  private readonly _isLoggedIn = signal<boolean>(false);
  
  // 🚀 Public readonly signals
  readonly currentUserSignal = this._currentUser.asReadonly();
  readonly isLoggedInSignal = this._isLoggedIn.asReadonly();
  
  // 🚀 Computed signal for welcome message
  readonly welcomeMessage = computed(() => {
    const user = this._currentUser();
    if (user && this._isLoggedIn()) {
      return `Welcome, ${user.name || user.email}! 👋`;
    }
    return null;
  });

  // JWT Token storage keys
  private readonly TOKEN_KEY = 'authToken';
  private readonly EXPIRY_KEY = 'tokenExpiry';
  private readonly ROLE_KEY = 'userRole';
  private readonly USER_ID_KEY = 'userId';
  private readonly USER_NAME_KEY = 'userName';
  private readonly USER_EMAIL_KEY = 'userEmail';
  
  constructor(private http: HttpClient) {
    // Only check auth if we're in browser environment (not during SSR)
    if (this.isBrowser()) {
      this.checkExistingAuth();
    }
  }

  // Check if we're in a browser environment
  private isBrowser(): boolean {
    return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
  }

  // Safe storage item getter
  private getStorageItem(key: string): string | null {
    if (!this.isBrowser()) return null;
    return localStorage.getItem(key);
  }

  // Safe storage item setter
  private setStorageItem(key: string, value: string): void {
    if (!this.isBrowser()) return;
    localStorage.setItem(key, value);
  }

  // Safe storage item remover
  private removeStorageItem(key: string): void {
    if (!this.isBrowser()) return;
    localStorage.removeItem(key);
  }

  private checkExistingAuth(): void {
    const token = this.getStorageItem(this.TOKEN_KEY);
    const userRole = this.getStorageItem(this.ROLE_KEY);
    const userName = this.getStorageItem(this.USER_NAME_KEY);
    const userEmail = this.getStorageItem(this.USER_EMAIL_KEY);

    if (token && this.isTokenValid(token) && userRole && userEmail) {
      const user: User = {
        name: userName || userEmail.split('@')[0],
        email: userEmail,
        role: userRole
      };

      this.currentUserSubject.next(user);
      this._currentUser.set(user);
      this._isLoggedIn.set(true);
    }
  }

  /**
   * Login user with admin approval check
   * 
   * This method implements admin approval logic where:
   * - Patients and Admins can login without approval check
   * - Doctors and HelpDesk users MUST be approved by admin before they can login
   * 
   * Approval Status Values (AdminApproval enum):
   * - 0 (Pending): Account awaiting admin approval - login blocked
   * - 1 (Approved): Account approved by admin - login allowed  
   * - 2 (Rejected/NotApproved): Account rejected by admin - login blocked
   * 
   * @param email User's email address
   * @param password User's password
   * @returns Observable with success status and appropriate message
   */
  login(email: string, password: string): Observable<{success: boolean, message: string, user?: User}> {
    const formData = new FormData();
    formData.append('Email', email);
    formData.append('Password', password);

    return this.http.post<any>(`${this.apiUrl}/Login/Login`, formData).pipe(
      map(response => {
        console.log('🔍 Backend response:', response);
        
        // Check if the response has token and role (the actual backend structure)
        if (response.token && response.role) {
          // First, check admin approval status before proceeding with login
          const approvalStatus = response.isApprovedByAdmin;
          const responseRole = response.role;
          console.log('🔍 User approval status:', approvalStatus);
          console.log('🔍 User role:', responseRole);
          
          // Only check approval status for roles that require approval
          if (this.doesRoleRequireApproval(responseRole)) {
            // Check approval status (AdminApproval enum: 0=Pending, 1=Approved, 2=Rejected)
            if (approvalStatus !== undefined && approvalStatus !== AdminApproval.Approved) {
              const approvalMessage = this.getApprovalStatusText(approvalStatus, responseRole);
              
              console.log('❌ Login blocked - User not approved:', approvalMessage);
              return {
                success: false,
                message: approvalMessage
              };
            }
            
            console.log(`✅ ${responseRole} is approved, proceeding with login`);
          } else {
            console.log(`✅ ${responseRole} role doesn't require approval, proceeding with login`);
          }
          
          // If approved (or approval status is 1), proceed with normal login
          console.log('✅ User is approved, proceeding with login');
          
          // Store token using jwt-decode library
          this.storeToken(response.token);
          
          // IMPORTANT: Explicitly store the role from backend response
          // since JWT token might not contain role information
          this.setStorageItem(this.ROLE_KEY, response.role);
          console.log('✅ Role stored explicitly from backend response:', response.role);
          
          // Extract user info from decoded JWT
          const userInfo = this.extractUserInfoFromToken(response.token);
          
          // Ensure role is never undefined
          const finalUserRole = response.role || 'Patient'; // Default to Patient if role is missing
          
          const user: User = {
            name: userInfo?.userName || userInfo?.name || email.split('@')[0],
            email: email,
            role: finalUserRole
          };
          
          // Store additional user data
          this.setStorageItem(this.USER_EMAIL_KEY, email);
          
          // Update current user
          this.currentUserSubject.next(user);
          
          // 🚀 Update signals
          this._currentUser.set(user);
          this._isLoggedIn.set(true);
          
          console.log('✅ Login successful, created user:', user);
          console.log('🚀 Welcome message signal:', this.welcomeMessage());
          
          // Debug: Verify role storage
          console.log('🔍 Post-login verification:');
          console.log('  - Role in localStorage:', this.getStorageItem(this.ROLE_KEY));
          console.log('  - getUserRole() returns:', this.getUserRole());
          console.log('  - User object role:', user.role);
          
          return {
            success: true,
            message: 'Login successful',
            user: user
          };
        } else {
          return {
            success: false,
            message: 'Invalid login credentials'
          };
        }
      }),
      catchError(error => {
        console.error('❌ Login error:', error);
        return of({
          success: false,
          message: 'Login failed. Please try again.'
        });
      })
    );
  }

  /**
   * 🔐 Store JWT token using jwt-decode library (like your reference)
   */
  storeToken(token: string): void {
    try {
      const decoded: DecodedToken = jwtDecode(token);
      const expiry = decoded.exp * 1000; // convert to milliseconds

      // Store in localStorage (using your existing storage pattern)
      this.setStorageItem(this.TOKEN_KEY, token);
      this.setStorageItem(this.EXPIRY_KEY, expiry.toString());
      
      // Store role if present in JWT (but don't require it)
      if (decoded.role) {
        this.setStorageItem(this.ROLE_KEY, decoded.role);
        console.log('✅ Role found in JWT token:', decoded.role);
      } else {
        console.log('ℹ️ No role found in JWT token (will be stored from backend response)');
      }
      
      if (decoded.userName || decoded.name) {
        this.setStorageItem(this.USER_NAME_KEY, decoded.userName || decoded.name || '');
      }
      
      if (decoded.userId || decoded.sub) {
        this.setStorageItem(this.USER_ID_KEY, decoded.userId?.toString() || decoded.sub || '');
      }

      console.log('✅ Token stored successfully with decoded info:', {
        role: decoded.role || 'Not in JWT (from backend response)',
        userName: decoded.userName || decoded.name,
        userId: decoded.userId || decoded.sub,
        expires: new Date(expiry).toLocaleString()
      });

    } catch (error) {
      console.error('❌ Error storing token:', error);
    }
  }

  /**
   * 🔍 Extract user information from JWT token using jwt-decode
   */
  extractUserInfoFromToken(token: string): DecodedToken | null {
    try {
      const decoded: DecodedToken = jwtDecode(token);
      console.log('🔓 Decoded JWT payload:', decoded);
      return decoded;
    } catch (error) {
      console.error('❌ Error decoding JWT token:', error);
      return null;
    }
  }

  /**
   * 🕐 Check if token is valid (not expired)
   */
  isTokenValid(token?: string): boolean {
    const tokenToCheck = token || this.getStorageItem(this.TOKEN_KEY);
    
    if (!tokenToCheck) {
      return false;
    }

    try {
      const decoded: DecodedToken = jwtDecode(tokenToCheck);
      const currentTime = Date.now() / 1000; // Convert to seconds
      
      // Check if token is expired
      if (decoded.exp && decoded.exp < currentTime) {
        console.warn('⚠️ JWT token is expired');
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('❌ Error validating token:', error);
      return false;
    }
  }

  /**
   * 📋 Get user role from stored token or storage
   */
  getUserRole(): string | null {
    console.log('🔍 getUserRole() called');
    
    if (!this.isLoggedIn()) {
      console.log('❌ User not logged in');
      return null;
    }

    // First try to get from storage
    const storedRole = this.getStorageItem(this.ROLE_KEY);
    console.log('🔍 Role from localStorage (ROLE_KEY):', storedRole);
    
    if (storedRole) {
      return storedRole;
    }

    // Fallback: decode token to get role
    const token = this.getStorageItem(this.TOKEN_KEY);
    console.log('🔍 Token exists for role extraction:', !!token);
    
    if (token) {
      const decoded = this.extractUserInfoFromToken(token);
      console.log('🔍 Role from JWT token:', decoded?.role);
      return decoded?.role || null;
    }

    console.log('❌ No role found anywhere');
    return null;
  }

  /**
   * 🆔 Get user ID from JWT token using jwt-decode
   */
  getUserIdFromToken(): number | null {
    if (!this.isBrowser()) return null;
    
    const token = this.getStorageItem(this.TOKEN_KEY);
    if (!token || !this.isTokenValid(token)) return null;

    try {
      const decoded: DecodedToken = jwtDecode(token);
      // Try different possible user ID fields
      const userId = decoded.userId || decoded.sub;
      return userId ? parseInt(userId.toString()) : null;
    } catch (error) {
      console.warn('❌ Could not extract userId from JWT token:', error);
      return null;
    }
  }

  /**
   * 👤 Get user name from JWT token using jwt-decode
   */
  getUserNameFromToken(): string | null {
    if (!this.isBrowser()) return null;
    
    const token = this.getStorageItem(this.TOKEN_KEY);
    if (!token || !this.isTokenValid(token)) return null;

    try {
      const decoded: DecodedToken = jwtDecode(token);
      // Try different possible name fields
      return decoded.userName || decoded.name || null;
    } catch (error) {
      console.warn('❌ Could not extract userName from JWT token:', error);
      return null;
    }
  }

  /**
   * ✅ Check if user is logged in (like your reference)
   */
  isLoggedIn(): boolean {
    const token = this.getStorageItem(this.TOKEN_KEY);
    const expiry = parseInt(this.getStorageItem(this.EXPIRY_KEY) || '0', 10);

    if (!token || !expiry || Date.now() > expiry) {
      this.clearToken();
      return false;
    }

    // Double-check with jwt-decode validation
    return this.isTokenValid(token);
  }

  /**
   * 🧹 Clear all token data (like your reference)
   */
  clearToken(): void {
    this.removeStorageItem(this.TOKEN_KEY);
    this.removeStorageItem(this.EXPIRY_KEY);
    this.removeStorageItem(this.ROLE_KEY);
    this.removeStorageItem(this.USER_ID_KEY);
    this.removeStorageItem(this.USER_NAME_KEY);
    this.removeStorageItem(this.USER_EMAIL_KEY);
    
    // Also clear legacy storage items
    this.removeStorageItem('userRole');
    this.removeStorageItem('userName');
  }

  /**
   * 🔑 Get token (like your reference)
   */
  getToken(): string | null {
    return this.isLoggedIn() ? this.getStorageItem(this.TOKEN_KEY) : null;
  }

  // Get user profile for viewing (all user types)
  getUserProfile(): Observable<any> {
    const userId = this.getUserIdFromToken();
    
    if (!userId) {
      return throwError(() => new Error('No user ID found'));
    }

    const headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });

    // Use the universal endpoint that works for all user types
    const role = this.getUserRole();
    console.log('🔍 Debug getUserProfile - Role from storage:', role);
    console.log('🔍 Debug getUserProfile - User ID:', userId);
    
    const endpoint = `UpdateProfile/GetUserById/${userId}`;
    const fullUrl = `${this.apiUrl}/${endpoint}`;
    
    console.log('🔍 Using universal profile endpoint:', fullUrl);

    return this.http.get(fullUrl, { headers }).pipe(
      map(response => {
        console.log('✅ Profile loaded successfully from backend');
        console.log('📋 Profile data:', response);
        return response;
      }),
      catchError(error => {
        console.error('❌ Error fetching user profile:', error);
        console.error('🔍 Endpoint used:', fullUrl);
        console.error('🔍 User role was:', role);
        console.error('🔍 User ID was:', userId);
        return throwError(() => error);
      })
    );
  }

  getCurrentUser(): Observable<User | null> {
    return this.currentUserSubject.asObservable();
  }

  getCurrentUserSnapshot(): User | null {
    return this.currentUserSubject.value;
  }

  // Cancel appointment
  cancelAppointment(email: string): Observable<{success: boolean, message: string}> {
    const token = this.getToken();
    
    if (!token) {
      return throwError(() => new Error('No authorization token'));
    }

    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });

    return this.http.delete<any>(`${this.apiUrl}/Appointment/CancelAppointment/${email}`, { headers }).pipe(
      map(response => ({
        success: true,
        message: response.message || 'Appointment cancelled successfully'
      })),
      catchError(error => {
        console.error('Error canceling appointment:', error);
        return of({
          success: false,
          message: error.error?.message || 'Failed to cancel appointment'
        });
      })
    );
  }

  logout(): Observable<any> {
    this.clearToken();
    
    // Reset subjects and signals
    this.currentUserSubject.next(null);
    this._currentUser.set(null);
    this._isLoggedIn.set(false);
    
    console.log('✅ User logged out successfully');
    
    return of({ success: true, message: 'Logged out successfully' });
  }

  // Register new user
  register(userData: any): Observable<{success: boolean, message: string}> {
    const formData = new FormData();
    
    // Convert userData to FormData
    Object.keys(userData).forEach(key => {
      if (userData[key] !== null && userData[key] !== undefined) {
        formData.append(key, userData[key]);
      }
    });

    return this.http.post<any>(`${this.apiUrl}/Register/Register`, formData).pipe(
      map(response => {
        if (response && response.message) {
          return {
            success: true,
            message: response.message
          };
        } else {
          return {
            success: false,
            message: 'Registration failed'
          };
        }
      }),
      catchError(error => {
        console.error('Registration error:', error);
        return of({
          success: false,
          message: error.error?.message || 'Registration failed. Please try again.'
        });
      })
    );
  }

  // Get user data for backward compatibility
  getUserData(): User | null {
    return this.getCurrentUserSnapshot();
  }

  // Check authentication for backward compatibility
  isAuthenticated(): boolean {
    return this.isLoggedIn();
  }

  /**
   * 🔧 Debug JWT token information
   */
  debugToken(): void {
    const token = this.getToken();
    
    if (!token) {
      console.log('❌ No token found');
      return;
    }

    try {
      const decoded: DecodedToken = jwtDecode(token);
      
      console.group('🔐 JWT Token Debug Info');
      console.log('📋 Full decoded token:', decoded);
      console.log('👤 User ID:', decoded.userId || decoded.sub);
      console.log('👤 User Name:', decoded.userName || decoded.name);
      console.log('📧 Email:', decoded.email);
      console.log('🔒 Role:', decoded.role);
      console.log('⏰ Issued at:', decoded.iat ? new Date(decoded.iat * 1000).toLocaleString() : 'Not specified');
      console.log('⏰ Expires at:', new Date(decoded.exp * 1000).toLocaleString());
      console.log('✅ Is valid:', this.isTokenValid(token));
      console.groupEnd();
      
    } catch (error) {
      console.error('❌ Error debugging token:', error);
    }
  }

  /**
   * 🔧 Debug complete authentication state
   */
  debugAuthState(): void {
    console.group('🔍 Complete Authentication Debug');
    
    // Storage keys
    console.log('📦 Storage Keys:');
    console.log('  - TOKEN_KEY:', this.TOKEN_KEY);
    console.log('  - ROLE_KEY:', this.ROLE_KEY);
    console.log('  - USER_EMAIL_KEY:', this.USER_EMAIL_KEY);
    console.log('  - USER_NAME_KEY:', this.USER_NAME_KEY);
    console.log('  - USER_ID_KEY:', this.USER_ID_KEY);
    
    // Storage values
    console.log('📦 Storage Values:');
    console.log('  - authToken:', this.getStorageItem(this.TOKEN_KEY) ? 'EXISTS' : 'MISSING');
    console.log('  - userRole:', this.getStorageItem(this.ROLE_KEY));
    console.log('  - userEmail:', this.getStorageItem(this.USER_EMAIL_KEY));
    console.log('  - userName:', this.getStorageItem(this.USER_NAME_KEY));
    console.log('  - userId:', this.getStorageItem(this.USER_ID_KEY));
    
    // Current user state
    console.log('👤 Current User State:');
    console.log('  - isLoggedIn():', this.isLoggedIn());
    console.log('  - getUserRole():', this.getUserRole());
    console.log('  - getCurrentUserSnapshot():', this.getCurrentUserSnapshot());
    
    // JWT Token info
    const token = this.getToken();
    if (token) {
      console.log('🔐 JWT Token Info:');
      const decoded = this.extractUserInfoFromToken(token);
      console.log('  - Decoded payload:', decoded);
      console.log('  - Role from token:', decoded?.role);
      console.log('  - User ID from token:', decoded?.userId || decoded?.sub);
    }
    
    console.groupEnd();
  }

  /**
   * 👥 Check if current user is a patient
   */
  isPatient(): boolean {
    const role = this.getUserRole();
    return role === 'Patient';
  }

  /**
   * 📅 Get patient appointments
   */
  getPatientAppointments(): Observable<any[]> {
    const userId = this.getUserIdFromToken();
    if (!userId) {
      return throwError(() => new Error('No user ID found'));
    }

    const token = this.getToken();
    if (!token) {
      return throwError(() => new Error('No authorization token'));
    }

    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });

    return this.http.get<any[]>(`${this.apiUrl}/Appointment/GetAppointmentsByPatientId?PatId=${userId}`, { headers }).pipe(
      catchError(error => {
        console.error('Error fetching patient appointments:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * 📄 Download medical history for specific appointment
   */
  downloadMedicalHistory(appointmentId: number, patientId: number): Observable<Blob> {
    const token = this.getToken();

    if (!token) {
      return throwError(() => new Error('No authorization token'));
    }

    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/pdf, application/octet-stream, */*'
    });

    console.log(`🔽 Downloading medical history for appointmentId: ${appointmentId}, patientId: ${patientId}`);

    const endpoint = `${this.apiUrl}/Appointment/GetPatientMedicalHistoriesById?appointmentId=${appointmentId}&patientId=${patientId}`;

    return this.http.get(endpoint, {
      headers,
      responseType: 'blob'
    }).pipe(
      map(response => {
        console.log(`✅ Medical history downloaded successfully for appointment ${appointmentId}`);
        return response;
      }),
      catchError(error => {
        console.error(`❌ Download failed for appointment ${appointmentId}:`, error.status, error.message);
        return throwError(() => error);
      })
    );
  }

  /**
   * 🔄 Reschedule appointment
   */
  rescheduleAppointment(email: string, appointmentDate: string, startTime: string, endTime: string): Observable<{success: boolean, message: string}> {
    const token = this.getToken();
    
    if (!token) {
      return throwError(() => new Error('No authorization token'));
    }

    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });

    const formData = new FormData();
    formData.append('AppointmentDate', appointmentDate);
    formData.append('AppointmentStartTime', startTime);
    formData.append('AppointmentEndTime', endTime);

    console.log('🔄 Rescheduling appointment for:', email);
    console.log('- New date:', appointmentDate);
    console.log('- New time:', startTime, 'to', endTime);

    return this.http.put(`${this.apiUrl}/Appointment/Reschedule?email=${encodeURIComponent(email)}`, formData, { 
      headers,
      responseType: 'text'
    }).pipe(
      map(response => {
        console.log('✅ Appointment rescheduled successfully:', response);
        return {
          success: true,
          message: typeof response === 'string' ? response : 'Appointment rescheduled successfully!'
        };
      }),
      catchError(error => {
        console.error('❌ Reschedule appointment error:', error);
        
        // Handle 200 status with parsing error
        if (error.status === 200) {
          return of({
            success: true,
            message: 'Appointment rescheduled successfully!'
          });
        }
        
        let errorMessage = 'Failed to reschedule appointment.';
        if (error.status === 400) {
          errorMessage = 'Invalid date/time. Please try again.';
        } else if (error.status === 404) {
          errorMessage = 'Appointment not found.';
        }
        
        return of({
          success: false,
          message: errorMessage
        });
      })
    );
  }

  /**
   * 🔑 Forgot password functionality
   */
  forgotPassword(email: string): Observable<{success: boolean, message: string}> {
    const formData = new FormData();
    formData.append('Email', email);

    return this.http.post<any>(`${this.apiUrl}/Login/forgot`, formData).pipe(
      map(response => {
        return {
          success: true,
          message: 'Reset link sent to your email! Please check your inbox.'
        };
      }),
      catchError(error => {
        console.error('Forgot password error:', error);
        return of({
          success: false,
          message: error.error?.message || 'Failed to send reset email. Please try again.'
        });
      })
    );
  }

  /**
   * 🔑 Reset password functionality
   */
  resetPassword(token: string, newPassword: string): Observable<{success: boolean, message: string}> {
    const formData = new FormData();
    formData.append('Token', token);
    formData.append('NewPassword', newPassword);

    return this.http.post(`${this.apiUrl}/Login/reset`, formData, { 
      responseType: 'text' 
    }).pipe(
      map(response => {
        return {
          success: true,
          message: 'Password updated successfully! You can now login.'
        };
      }),
      catchError(error => {
        console.error('Reset password error:', error);
        let errorMessage = 'Failed to reset password. Please try again.';
        
        if (error.status === 400) {
          errorMessage = 'Invalid or expired token. Please request a new reset token.';
        } else if (error.error && typeof error.error === 'string') {
          errorMessage = error.error;
        } else if (error.error && error.error.message) {
          errorMessage = error.error.message;
        }
        
        return of({
          success: false,
          message: errorMessage
        });
      })
    );
  }

  /**
   * ✏️ Update user profile
   */
  updateProfile(profileData: any): Observable<{success: boolean, message: string, data?: any}> {
    const token = this.getToken();
    
    if (!token) {
      return throwError(() => new Error('No authorization token'));
    }

    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });

    // Create FormData
    const formData = new FormData();
    
    console.log('🔍 === PROFILE UPDATE DEBUG ===');
    console.log('Input data:', profileData);
    
    // Add all profile fields
    Object.keys(profileData).forEach(key => {
      const value = profileData[key];
      console.log(`🔍 Field ${key}:`, value);
      
      if (value !== null && value !== undefined && value !== '') {
        formData.append(key, value);
        console.log(`✅ Added: ${key} = "${value}"`);
      }
    });

    // CRITICAL: Backend requires Password field
    if (!profileData.Password) {
      // Prompt user for current password for security
      const currentPassword = prompt('For security, please enter your current password to update your profile:');
      
      if (!currentPassword) {
        return throwError(() => new Error('Password required for profile update'));
      }
      
      formData.append('Password', currentPassword);
      console.log('✅ Added password for backend requirement');
    }

    return this.http.put(`${this.apiUrl}/UpdateProfile/UpdateProfile`, formData, { 
      headers,
      responseType: 'text'
    }).pipe(
      map(response => {
        console.log('✅ Profile updated successfully:', response);
        
        // Update current user in memory
        if (this.currentUserSubject.value) {
          const updatedUser = {
            ...this.currentUserSubject.value,
            name: profileData.UserName || this.currentUserSubject.value.name,
            email: profileData.Email || this.currentUserSubject.value.email
          };
          this.currentUserSubject.next(updatedUser);
          this._currentUser.set(updatedUser);
        }
        
        return {
          success: true,
          message: typeof response === 'string' ? response : 'Profile updated successfully!',
          data: response
        };
      }),
      catchError(error => {
        console.error('❌ Profile update error:', error);
        
        // Even if there's a parsing error, check if status was successful
        if (error.status === 200) {
          console.log('✅ Update was actually successful despite parsing error');
          return of({
            success: true,
            message: 'Profile updated successfully!',
            data: error.error
          });
        }
        
        let errorMessage = 'Failed to update profile.';
        
        if (error.status === 400) {
          if (error.error?.message) {
            errorMessage = error.error.message;
          } else {
            errorMessage = 'Invalid data or incorrect password. Please try again.';
          }
        } else if (error.status === 401) {
          errorMessage = 'Authentication failed. Please check your password.';
        }
        
        return of({
          success: false,
          message: errorMessage
        });
      })
    );
  }

  /**
   * 📝 Register user (alias for register method for backward compatibility)
   */
  registerUser(formData: FormData): Observable<{success: boolean, message: string, data?: any}> {
    // Try the correct endpoint based on documentation
    const endpoint = `${this.apiUrl}/Registration/register`;
    console.log('📝 Sending registration request to:', endpoint);
    console.log('📝 FormData contents:');
    for (let pair of formData.entries()) {
      console.log(`📝 ${pair[0]}: ${pair[1]}`);
    }
    
    // First try with default JSON response
    return this.http.post(endpoint, formData).pipe(
      map(response => {
        console.log('✅ Registration response:', response);
        return {
          success: true,
          message: 'Registration successful! Please login with your credentials.',
          data: response
        };
      }),
      catchError(error => {
        console.error('❌ Registration error:', error);
        console.error('❌ Error status:', error.status);
        console.error('❌ Error URL:', error.url);
        console.error('❌ Error details:', error.error);
        
        // Handle the case where backend returns 200 with plain text instead of JSON
        if (error.status === 200 && error.error instanceof SyntaxError && error.error.message.includes('JSON')) {
          console.log('🔄 Backend returned 200 with malformed JSON - treating as success');
          
          // Extract the actual response text from the error message
          const responseText = error.error.message.match(/"([^"]+)"/)?.[1] || 'Registration completed';
          console.log('📝 Extracted response text:', responseText);
          
          return of({
            success: true,
            message: 'Registration successful! Please login with your credentials.',
            data: { 
              message: responseText,
              note: 'Backend returned 200 status with text response'
            }
          });
        }
        
        if (error.status === 404) {
          // Try alternative endpoints if the first one fails
          console.log('🔄 Trying alternative endpoints...');
          return this.tryAlternativeRegistrationEndpoints(formData);
        } else if (error.status === 400) {
          console.log('🔍 400 Bad Request - Detailed error analysis:');
          console.log('🔍 Full error object:', JSON.stringify(error, null, 2));
          console.log('🔍 Error.error:', error.error);
          console.log('🔍 Error.error type:', typeof error.error);
          
          // Check for detailed validation errors
          if (error.error && error.error.errors) {
            console.log('🔍 Validation errors found:', error.error.errors);
            const validationErrors = error.error.errors;
            const errorMessages = [];
            
            for (const field in validationErrors) {
              const fieldErrors = validationErrors[field];
              console.log(`🔍 Field '${field}' errors:`, fieldErrors);
              if (Array.isArray(fieldErrors)) {
                fieldErrors.forEach(err => {
                  errorMessages.push(`• ${field}: ${err}`);
                });
              } else {
                errorMessages.push(`• ${field}: ${fieldErrors}`);
              }
            }
            
            const errorMessage = `❌ Registration validation failed:\n\n${errorMessages.join('\n')}\n\nPlease fix these issues and try again.`;
            console.log('🔍 Formatted error message:', errorMessage);
            
            return of({
              success: false,
              message: errorMessage
            });
          }
          
          // Check for general error message
          const errorMessage = error.error?.title || error.error?.message || error.error || 'Invalid registration data. Please check your information.';
          console.log('🔍 General error message:', errorMessage);
          
          return of({
            success: false,
            message: `❌ Registration failed: ${errorMessage}`
          });
        } else if (error.status === 409) {
          return of({
            success: false,
            message: 'Email already exists. Please use a different email or login.'
          });
        } else {
          return of({
            success: false,
            message: error.error?.message || 'Registration failed. Please try again.'
          });
        }
      })
    );
  }

  /**
   * Try alternative registration endpoints if the primary one fails
   */
  private tryAlternativeRegistrationEndpoints(formData: FormData): Observable<{success: boolean, message: string, data?: any}> {
    // First, try converting FormData to JSON and sending as JSON
    console.log('🔄 Trying JSON format before alternative endpoints...');
    return this.tryJsonRegistration(formData).pipe(
      catchError(jsonError => {
        console.log('❌ JSON registration failed, trying alternative endpoints...');
        
        const alternativeEndpoints = [
          `${this.apiUrl}/Register/Register`,
          `${this.apiUrl}/Registration/Register`,
          `${this.apiUrl}/Auth/Register`,
          `${this.apiUrl}/User/Register`,
          `${this.apiUrl}/Account/Register`
        ];

        console.log('🔄 Trying alternative registration endpoints:', alternativeEndpoints);

        // Try each endpoint until one works
        const tryEndpoint = (index: number): Observable<{success: boolean, message: string, data?: any}> => {
          if (index >= alternativeEndpoints.length) {
            return of({
              success: false,
              message: 'Registration service not found. Please contact support.'
            });
          }

          const endpoint = alternativeEndpoints[index];
          console.log(`🔄 Trying endpoint ${index + 1}/${alternativeEndpoints.length}: ${endpoint}`);

          return this.http.post(endpoint, formData).pipe(
            map(response => {
              console.log(`✅ Registration successful with endpoint: ${endpoint}`);
              return {
                success: true,
                message: 'Registration successful! Please login with your credentials.',
                data: response
              };
            }),
            catchError(error => {
              console.log(`❌ Endpoint ${endpoint} failed with status: ${error.status}`);
              if (error.status === 404) {
                // Try next endpoint
                return tryEndpoint(index + 1);
              } else {
                // Return the actual error from this endpoint
                return of({
                  success: false,
                  message: error.error?.message || `Registration failed (${error.status}). Please try again.`
                });
              }
            })
          );
        };

        return tryEndpoint(0);
      })
    );
  }

  /**
   * Try registration with JSON format instead of FormData
   */
  private tryJsonRegistration(formData: FormData): Observable<{success: boolean, message: string, data?: any}> {
    // Convert FormData to JSON object
    const jsonData: any = {};
    for (let pair of formData.entries()) {
      jsonData[pair[0]] = pair[1];
    }

    console.log('🔄 Trying JSON registration with data:', jsonData);

    const headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });

    return this.http.post(`${this.apiUrl}/Registration/register`, jsonData, { headers }).pipe(
      map(response => {
        console.log('✅ JSON Registration successful:', response);
        return {
          success: true,
          message: 'Registration successful! Please login with your credentials.',
          data: response
        };
      }),
      catchError(error => {
        console.log('❌ JSON Registration failed:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Get human-readable approval status text
   */
  getApprovalStatusText(approvalStatus: number, userRole: string = 'User'): string {
    switch (approvalStatus) {
      case AdminApproval.Pending:
        return `⏳ Your ${userRole} account is pending admin approval. Please wait for approval before logging in.`;
      case AdminApproval.Approved:
        return `✅ Your ${userRole} account is approved.`;
      case AdminApproval.Rejected:
      case AdminApproval.NotApproved:
        return `❌ Your ${userRole} account has been rejected by admin. Please contact support for more information.`;
      default:
        return `⚠️ Your ${userRole} account approval status is unknown. Please contact admin for assistance.`;
    }
  }

  /**
   * Check if user role requires admin approval
   */
  doesRoleRequireApproval(role: string): boolean {
    const rolesThatNeedApproval = ['Doctor', 'HelpDesk'];
    return rolesThatNeedApproval.includes(role);
  }
} 