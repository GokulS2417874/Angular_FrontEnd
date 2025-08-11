# 🛡️ Authentication & Authorization Guards

This directory contains the route guards that protect your healthcare management system routes.

## 📁 Files

### `auth.guard.ts` - Authentication Guard
- **Purpose**: Protects routes that require user authentication
- **Behavior**: 
  - ✅ Allows access if user is logged in
  - ❌ Redirects to `/login` if user is not authenticated
  - 🔄 Preserves intended URL in `returnUrl` query parameter

### `role.guard.ts` - Role-Based Access Control Guard
- **Purpose**: Protects routes based on user roles
- **Behavior**:
  - ✅ Allows access if user has required role
  - ❌ Redirects to appropriate dashboard if wrong role
  - 🚫 Redirects to login if not authenticated

## 🎯 Usage in Routes

```typescript
// Protected route (authentication only)
{
  path: 'profile',
  component: ProfileComponent,
  canActivate: [AuthGuard]
}

// Role-protected route
{
  path: 'admin-dashboard',
  component: AdminComponent,
  canActivate: [AuthGuard, RoleGuard],
  data: { expectedRoles: ['Admin'] }
}
```

## 🔧 Supported Roles

- **Patient**: Access to appointments, profile
- **Doctor**: Access to doctor dashboard, prescriptions
- **Admin**: Access to admin dashboard, all management features
- **HelpDesk**: Access to helpdesk dashboard, patient support

## 🚀 Auto-Redirection

Guards automatically redirect users to appropriate dashboards:
- **Patient** → `/appointments`
- **Doctor** → `/doctor-dashboard`
- **Admin** → `/admin-dashboard`
- **HelpDesk** → `/helpdesk` 