export interface LoginFormData {
  email: string;
  password?: string;
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    email: string;
    role: "ADMIN" | "INVESTIGATOR" | "MLE" | "OPS";
    accountStatus: "ACTIVE" | "INACTIVE" | "SUSPENDED";
    requiresPasswordChange: boolean;
  };
}
