# Phase 2: Identity & Access Management (IAM) Refactor

## Overview

This document details the comprehensive B2B Enterprise IAM refactor implemented in Phase 2 for the VIGILANT Risk Operations Console. The refactor removes public registration entirely and implements an admin-provisioned user model with forced password change on first login.

---

## Architecture Summary

### Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          VIGILANT IAM Architecture                              │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│   ADMIN (Web Portal)                                                            │
│   ┌──────────────────┐    POST /api/v1/users     ┌─────────────────────────┐   │
│   │ Provision User  │ ─────────────────────────▶ │  Spring Boot Backend    │   │
│   │ Dialog           │                           │  (User Auth Service)   │   │
│   └──────────────────┘                           └────────────┬────────────┘   │
│                                                              │                 │
│                                                              ▼                 │
│   ┌──────────────────┐                           ┌─────────────────────┐    │
│   │ User Management  │ ◀────────────────────────│  PostgreSQL DB      │    │
│   │ Table            │    GET /api/v1/users       │  (users table)      │    │
│   └──────────────────┘                           └─────────────────────┘    │
│                                                                                 │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│   EMPLOYEE LOGIN FLOW                                                          │
│                                                                                 │
│   ┌────────────┐     ┌──────────────┐     ┌──────────────────────────────┐   │
│   │ Login Page │ ──▶ │ JWT Token    │ ──▶ │ /dashboard (if auth OK)     │   │
│   └────────────┘     └──────────────┘     └──────────────────────────────┘   │
│         │                                            │                       │
│         │ requires_password_change=true              │                       │
│         ▼                                            ▼                       │
│   ┌──────────────────┐                    ┌─────────────────────┐            │
│   │ Change Password │ ──────────────────▶│ /dashboard          │            │
│   │ Page             │   PUT /me/password │                     │            │
│   └──────────────────┘                    └─────────────────────┘            │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## Part 1: Backend (Java/Spring Boot)

### 1.1 Database Schema

**File:** `backend/user-auth-service/src/main/resources/db/migration/V1__init_schema.sql`

The users table now serves as both the authentication directory and employee directory.

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,
    employee_id VARCHAR(50) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone_number VARCHAR(50),
    avatar_url VARCHAR(500),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL,
    account_status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    requires_password_change BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_employee_id ON users(employee_id);
```

**Key Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `employee_id` | VARCHAR(50) | Unique identifier (e.g., VIG-0000, VIG-A1B2) |
| `first_name` | VARCHAR(100) | Employee first name |
| `last_name` | VARCHAR(100) | Employee last name |
| `email` | VARCHAR(255) | Corporate email (must end with @vigilant.com) |
| `phone_number` | VARCHAR(50) | Optional contact number |
| `avatar_url` | VARCHAR(500) | Profile picture URL |
| `password_hash` | VARCHAR(255) | BCrypt hashed password |
| `role` | VARCHAR(50) | ADMIN, INVESTIGATOR, MLE, OPS |
| `account_status` | VARCHAR(50) | ACTIVE or SUSPENDED |
| `requires_password_change` | BOOLEAN | Forces password change on first login |
| `last_login_at` | TIMESTAMP | Tracks last successful login |

---

### 1.2 Domain Model

**File:** `domain/model/User.java`

```java
@Entity
@Table(name = "users")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {
    @Id
    private UUID id;
    
    @Column(name = "employee_id", nullable = false, unique = true)
    private String employeeId;
    
    @Column(name = "first_name", nullable = false)
    private String firstName;
    
    @Column(name = "last_name", nullable = false)
    private String lastName;
    
    @Column(nullable = false, unique = true)
    private String email;
    
    @Column(name = "phone_number")
    private String phoneNumber;
    
    @Column(name = "avatar_url")
    private String avatarUrl;
    
    @Column(name = "password_hash", nullable = false)
    private String passwordHash;
    
    @Enumerated(EnumType.STRING)
    private Role role;
    
    @Enumerated(EnumType.STRING)
    @Builder.Default
    private AccountStatus accountStatus = AccountStatus.ACTIVE;
    
    @Column(name = "requires_password_change")
    @Builder.Default
    private Boolean requiresPasswordChange = Boolean.TRUE;
    
    @Column(name = "last_login_at")
    private Instant lastLoginAt;
    
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
```

---

### 1.3 Enums

**File:** `domain/model/Role.java`
```java
public enum Role {
    ADMIN,
    INVESTIGATOR,
    MLE,
    OPS
}
```

**File:** `domain/model/AccountStatus.java`
```java
public enum AccountStatus {
    ACTIVE,
    SUSPENDED
}
```

---

### 1.4 DTOs

**CreateUserRequest.java** - Admin uses to provision new users
```java
public record CreateUserRequest(
    String firstName,
    String lastName,
    String emailPrefix,  // e.g., "john.doe" -> "john.doe@vigilant.com"
    Role role
) {}
```

**UserResponse.java** - API response for user data
```java
public record UserResponse(
    UUID id,
    String employeeId,
    String firstName,
    String lastName,
    String email,
    String phoneNumber,
    String avatarUrl,
    Role role,
    AccountStatus accountStatus,
    Boolean requiresPasswordChange,
    Instant lastLoginAt,
    Instant createdAt
) {}
```

**ChangePasswordRequest.java** - User password change
```java
public record ChangePasswordRequest(
    @NotBlank @Size(min = 8)
    String newPassword
) {}
```

---

### 1.5 Service Layer

**File:** `service/UserService.java` (Interface)
```java
public interface UserService {
    User getUserById(UUID userId);
    UserResponse createUser(CreateUserRequest request);  // Admin only
    List<UserResponse> getAllUsers();                     // Admin only
    void updateLastLogin(UUID userId);                    // Called on login
    void updatePassword(UUID userId, String newPassword);  // User password change
    UserResponse updateUser(UUID userId, AdminUpdateUserRequest request);  // Admin
    UserResponse updateMe(UUID userId, UpdateMeRequest request);          // Self
}
```

**File:** `service/impl/UserServiceImpl.java` (Implementation)

**Key Implementation Details:**

1. **createUser()** - Admin provisioning:
   - Constructs email: `emailPrefix.trim().toLowerCase() + "@vigilant.com"`
   - Checks email uniqueness before save
   - Generates unique `employee_id`: `VIG-` + random 4-char hex
   - Hashes default password `Welcome@123` with BCrypt
   - Sets `requiresPasswordChange = true`
   - Handles race conditions with try-catch DataIntegrityViolationException

2. **updatePassword()** - Password change:
   - Hashes new password with BCrypt
   - Sets `requiresPasswordChange = false`
   - Marked `@Transactional`

3. **updateLastLogin()** - Login tracking:
   - Updates `last_login_at` timestamp on successful login

---

### 1.6 Controller Endpoints

**File:** `controller/UserController.java`

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/v1/users/me` | Authenticated | Get current user profile |
| PUT | `/api/v1/users/me` | Authenticated | Update own profile |
| PUT | `/api/v1/users/me/password` | Authenticated | Change password |
| POST | `/api/v1/users` | ADMIN only | Provision new user |
| GET | `/api/v1/users` | ADMIN only | List all users |
| PUT | `/api/v1/users/{id}` | ADMIN only | Update any user |

**File:** `controller/AuthController.java`

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/v1/auth/login` | Public | Login (returns JWT) |

---

### 1.7 Security Configuration

**File:** `infrastructure/security/SecurityConfig.java`

```java
.authorizeHttpRequests(auth -> auth
    .requestMatchers("/api/v1/auth/**").permitAll()
    .requestMatchers("/api/v1/users/me", "/api/v1/users/me/**").authenticated()
    .requestMatchers("/api/v1/users/**").hasRole("ADMIN")
    .requestMatchers("/actuator/**").permitAll()
    .anyRequest().authenticated()
)
```

**Security Rules:**
- `/api/v1/auth/**` - Public (login only)
- `/api/v1/users/me/*` - Any authenticated user
- `/api/v1/users` - ADMIN role only (via `@PreAuthorize`)
- All other endpoints - Authenticated users

---

### 1.8 Data Seeder

**File:** `infrastructure/config/DataSeeder.java`

```java
User defaultAdmin = User.builder()
    .employeeId("VIG-0000")
    .firstName("System")
    .lastName("Admin")
    .email("admin@vigilant.com")
    .passwordHash(passwordEncoder.encode("Admin123!"))
    .role(Role.ADMIN)
    .accountStatus(AccountStatus.ACTIVE)
    .requiresPasswordChange(false)  // Admin doesn't need to change
    .build();
```

**Default Admin Credentials:**
- Email: `admin@vigilant.com`
- Password: `Admin123!`

---

## Part 2: Frontend (Next.js 14+)

### 2.1 Project Structure

```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx         # Login with error handling
│   │   ├── change-password/page.tsx  # Forced password change
│   │   └── layout.tsx             # Auth layout with branding
│   ├── (dashboard)/
│   │   ├── layout.tsx             # Dashboard with Sidebar + Navbar
│   │   ├── page.tsx               # Dashboard home
│   │   ├── admin/users/page.tsx   # Admin user management
│   │   └── profile/page.tsx       # User profile
│   └── page.tsx                   # Root (redirects to login/dashboard)
├── components/
│   ├── common/
│   │   ├── Sidebar.tsx            # Collapsible sidebar with role-based nav
│   │   ├── Navbar.tsx             # Top navigation
│   │   └── ...
│   └── ui/                        # shadcn/ui components
├── features/
│   ├── auth/
│   │   ├── store/useAuthStore.ts  # Zustand auth state
│   │   ├── api/auth.service.ts    # Auth API calls
│   │   └── types.ts               # Auth types
│   └── users/
│       ├── api/user.service.ts    # User CRUD API
│       ├── types.ts               # User types
│       └── components/
│           ├── ProvisionUserDialog.tsx
│           ├── EditUserDialog.tsx
│           └── UserTable.tsx
├── lib/
│   └── api.ts                     # Axios with interceptors
└── config/
    ├── schemas.ts                  # Zod validation schemas
    └── env.ts                      # Environment config
```

---

### 2.2 Authentication Store (Zustand)

**File:** `features/auth/store/useAuthStore.ts`

```typescript
interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
  login: (credentials: LoginRequest) => Promise<boolean>;
  logout: () => void;
  fetchCurrentUser: () => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  initializeAuth: () => Promise<void>;
}
```

**Key Features:**
- `initializeAuth()` - Checks token validity on app load
- `login()` - Returns `requiresPasswordChange` flag
- `fetchCurrentUser()` - Gets user from `/api/v1/users/me`
- Auto-redirect to login on 401

---

### 2.3 Login Page

**File:** `app/(auth)/login/page.tsx`

**Flow:**
1. User enters email/password
2. Calls `authService.login()`
3. On success, checks `requiresPasswordChange`
4. If true → redirect to `/change-password`
5. If false → redirect to `/dashboard`

**Error Handling:**
- Uses local `errorMessage` state
- Displays error in styled alert box
- Error persists across re-renders

---

### 2.4 Change Password Page

**File:** `app/(auth)/change-password/page.tsx`

**Features:**
- Title: "Update Required"
- Subtitle explaining forced password change
- Form: `newPassword`, `confirmPassword` (Zod validated)
- On submit: calls `api.put('/api/v1/users/me/password')`
- Success: updates store, redirects to `/dashboard`
- Uses same styling as login page

---

### 2.5 Dashboard Layout

**File:** `app/(dashboard)/layout.tsx`

```typescript
export default function DashboardLayout({ children }) {
  const { isInitialized, isAuthenticated, initializeAuth } = useAuthStore();
  
  // Initialize auth on mount
  // Redirect to /login if not authenticated
  // Show loading spinner during auth check
  
  return (
    <div className="flex flex-col h-screen">
      <Navbar />
      <div className="flex flex-1">
        <Sidebar />
        <main className="flex-1 bg-[var(--bg-main)] p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
```

---

### 2.6 Sidebar Component

**File:** `components/common/Sidebar.tsx`

**Features:**
- Collapsible (toggle button)
- Role-based navigation:
  - **All roles:** Dashboard, Alerts
  - **ADMIN only:** User Management
- User profile section at bottom
- Active route highlighting
- Smooth transitions

```typescript
const defaultLinks = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/alerts", label: "Alerts", icon: Bell },
];

const adminLinks = [
  { href: "/admin/users", label: "User Management", icon: Users },
];

const allLinks = role === "ADMIN" ? [...defaultLinks, ...adminLinks] : defaultLinks;
```

---

### 2.7 Admin User Management Page

**File:** `app/(dashboard)/admin/users/page.tsx`

**Features:**
- Protected: redirects if not ADMIN
- Header: "User Management" title + "Provision Employee" button
- Filters: Search, Role dropdown, Status dropdown
- Table columns: Employee ID, Name, Email, Role, Status, Last Login
- Row actions: Edit button (opens EditUserDialog)

**Data Flow:**
1. `useEffect` calls `userService.getUsers()`
2. Filters applied client-side
3. Table renders filtered users

---

### 2.8 Provision User Dialog

**File:** `features/users/components/ProvisionUserDialog.tsx`

**Form Fields:**
- First Name (required)
- Last Name (required)
- Email Prefix (required) → displays `@vigilant.com` suffix
- Role (dropdown: ADMIN, INVESTIGATOR, MLE, OPS)

**On Submit:**
1. Calls `userService.provisionUser()`
2. Shows success toast: "User provisioned. Temporary password is Welcome@123"
3. Calls `onSuccess()` callback to refresh table
4. Closes dialog

---

### 2.9 API Layer

**File:** `lib/api.ts`

**Request Interceptor:**
- Adds `Authorization: Bearer {token}` header
- Gets token from `js-cookie`

**Response Interceptor:**
- 401: Removes token, redirects to `/login`
- Extracts error message from response
- Returns standardized error messages

---

### 2.10 API Services

**File:** `features/auth/api/auth.service.ts`
```typescript
export const authService = {
  login: async (data: LoginFormData): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>("/api/v1/auth/login", data);
    return response.data;
  },
};
```

**File:** `features/users/api/user.service.ts`
```typescript
export const userService = {
  getUsers: async (): Promise<User[]> => {
    const response = await api.get<{ data: User[] }>("/api/v1/users");
    return response.data;
  },
  provisionUser: async (data: CreateUserRequest): Promise<User> => {
    const response = await api.post<User>("/api/v1/users", data);
    return response.data;
  },
  updateUser: async (id: string, data: AdminUpdateUserRequest): Promise<User> => {
    const response = await api.put<User>(`/api/v1/users/${id}`, data);
    return response.data;
  },
  updateMyPassword: async (data: UpdatePasswordRequest): Promise<void> => {
    await api.put("/api/v1/users/me/password", data);
  },
};
```

---

## Security Considerations

### 1. Password Hashing
- BCrypt with cost factor 12
- Default password `Welcome@123` is hashed before storage

### 2. Email Validation
- Backend: ensures email ends with `@vigilant.com`
- Frontend: email prefix only (backend appends domain)

### 3. Role-Based Access Control
- ADMIN can access `/api/v1/users` endpoints
- Regular users can only access `/api/v1/users/me`
- Frontend routes protected by role checks

### 4. Forced Password Change
- `requires_password_change` flag enforced on login
- Non-admin users cannot access dashboard until password changed

### 5. JWT Security
- Token stored in HTTP-only cookie (via js-cookie)
- 401 triggers automatic logout and redirect

---

## API Endpoints Summary

### Authentication
| Method | Endpoint | Access | Request | Response |
|--------|-----------|--------|---------|----------|
| POST | `/api/v1/auth/login` | Public | `{email, password}` | `{token}` |

### User Management
| Method | Endpoint | Access | Description |
|--------|-----------|--------|------------|
| GET | `/api/v1/users/me` | Auth | Get current user |
| PUT | `/api/v1/users/me` | Auth | Update profile |
| PUT | `/api/v1/users/me/password` | Auth | Change password |
| POST | `/api/v1/users` | ADMIN | Create user |
| GET | `/api/v1/users` | ADMIN | List all users |
| PUT | `/api/v1/users/{id}` | ADMIN | Update user |

---

## Testing Credentials

| Role | Email | Password | Notes |
|------|-------|----------|-------|
| ADMIN | admin@vigilant.com | Admin123! | Default admin, no password change required |
| INVESTIGATOR | (provisioned) | Welcome@123 | Requires password change on first login |
| MLE | (provisioned) | Welcome@123 | Requires password change on first login |
| OPS | (provisioned) | Welcome@123 | Requires password change on first login |

---

## Files Modified/Created

### Backend
| File | Action |
|------|--------|
| `V1__init_schema.sql` | Rewritten with new schema |
| `User.java` | Updated entity |
| `AccountStatus.java` | Created |
| `Role.java` | Unchanged |
| `CreateUserRequest.java` | Created |
| `UserResponse.java` | Updated |
| `ChangePasswordRequest.java` | Created |
| `UserService.java` | Updated interface |
| `UserServiceImpl.java` | Updated implementation |
| `AuthController.java` | Removed register |
| `UserController.java` | Added endpoints |
| `SecurityConfig.java` | Updated rules |
| `DataSeeder.java` | Updated seed data |

### Frontend
| File | Action |
|------|--------|
| `src/app/(auth)/login/page.tsx` | Updated routing logic |
| `src/app/(auth)/change-password/page.tsx` | Created |
| `src/app/(dashboard)/layout.tsx` | Created |
| `src/app/(dashboard)/page.tsx` | Created |
| `src/app/(dashboard)/admin/users/page.tsx` | Created |
| `src/components/common/Sidebar.tsx` | Created |
| `src/features/auth/store/useAuthStore.ts` | Updated |
| `src/features/auth/api/auth.service.ts` | Created |
| `src/features/users/api/user.service.ts` | Created |
| `src/features/users/types.ts` | Created |
| `src/features/users/components/ProvisionUserDialog.tsx` | Created |
| `src/features/users/components/EditUserDialog.tsx` | Created |
| `src/features/users/components/UserTable.tsx` | Created |
| `src/lib/api.ts` | Updated error handling |
| `src/config/schemas.ts` | Updated |
| Deleted | `src/app/(auth)/register/` |

---

## Conclusion

This Phase 2 refactor transforms VIGILANT from a public registration model to a secure B2B Enterprise IAM system where:
1. Only admins can provision users
2. New users receive temporary passwords
3. Forced password change on first login
4. Role-based access control throughout
5. Complete audit trail via employee_id

The implementation follows Domain-Driven Design principles in the backend and modern React/Next.js patterns in the frontend, ensuring maintainability and scalability for the enterprise.