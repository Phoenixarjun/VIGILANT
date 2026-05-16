'use server';

import { userService } from "@/features/users/api/user.service";
import { User, UserRole, TenantScope, AccountStatus } from "@/features/users/types";
import { revalidatePath } from "next/cache";

/**
 * Updates a user's role and enforces the corresponding tenant scope.
 * ADMIN/OPS roles are restricted to 'global' scope.
 */
export async function updateUserRole(userId: string, role: UserRole): Promise<User> {
  // Get current user data first to ensure we don't overwrite other fields
  const users = await userService.getUsers();
  const targetUser = users.find(u => u.id === userId);
  
  if (!targetUser) {
    throw new Error(`User with ID ${userId} not found`);
  }

  // Determine appropriate tenant scope based on the new role
  let newScope: TenantScope = targetUser.tenant_scope;
  if (role === 'ADMIN' || role === 'OPS') {
    newScope = 'global';
  }

  const updatedUser = await userService.updateUser(userId, {
    firstName: targetUser.firstName,
    lastName: targetUser.lastName,
    role: role,
    accountStatus: targetUser.accountStatus,
    tenant_scope: newScope,
    avatarUrl: targetUser.avatarUrl
  });

  revalidatePath('/admin/users');
  return updatedUser;
}

/**
 * Updates a user's tenant assignment. 
 * This is primarily for INVESTIGATOR and ML_ENGINEER roles.
 */
export async function updateUserTenant(userId: string, tenantId: TenantScope): Promise<User> {
  const users = await userService.getUsers();
  const targetUser = users.find(u => u.id === userId);
  
  if (!targetUser) {
    throw new Error(`User with ID ${userId} not found`);
  }

  // Optimization: If role is ADMIN/OPS, they must stay in global
  if ((targetUser.role === 'ADMIN' || targetUser.role === 'OPS') && tenantId !== 'global') {
    throw new Error("ADMIN and OPS roles must remain in 'global' scope.");
  }

  const updatedUser = await userService.updateUser(userId, {
    firstName: targetUser.firstName,
    lastName: targetUser.lastName,
    role: targetUser.role,
    accountStatus: targetUser.accountStatus,
    tenant_scope: tenantId,
    avatarUrl: targetUser.avatarUrl
  });

  revalidatePath('/admin/users');
  return updatedUser;
}

/**
 * Batch update for administrative changes.
 */
export async function adminUpdateUser(
  userId: string, 
  data: { 
    firstName: string; 
    lastName: string; 
    role: UserRole; 
    status: AccountStatus; 
    tenant: TenantScope;
  }
): Promise<User> {
  const updatedUser = await userService.updateUser(userId, {
    firstName: data.firstName,
    lastName: data.lastName,
    role: data.role,
    accountStatus: data.status,
    tenant_scope: data.tenant
  });

  revalidatePath('/admin/users');
  return updatedUser;
}
