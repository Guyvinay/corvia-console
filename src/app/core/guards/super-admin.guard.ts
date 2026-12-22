import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const superAdminGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  const role   = auth.currentUser?.role as string;
  if (role === 'SUPER_ADMIN') return true;
  router.navigate(['/home']);
  return false;
};