import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../core/services/auth.service';

interface NavSection { label: string; adminOnly?: boolean; superAdminOnly?: boolean; items: NavItem[]; }
interface NavItem    { label: string; icon: string; route: string; adminOnly?: boolean; superAdminOnly?: boolean; }

@Component({
  selector: 'app-settings-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatTooltipModule, MatButtonModule],
  templateUrl: './settings-shell.component.html',
  styleUrls: ['./settings-shell.component.scss'],
})
export class SettingsShellComponent implements OnInit {
  isCollapsed = false;
  navWidth = 220;
  isResizing = false;

  readonly MIN_WIDTH = 160;
  readonly MAX_WIDTH = 360;
  readonly DEFAULT_WIDTH = 220;
  readonly COLLAPSED_WIDTH = 56;

  private startX = 0;
  private startWidth = 0;

  readonly allSections: NavSection[] = [
    {
      label: 'Account',
      items: [
        { label: 'Profile',             icon: 'person_outline', route: '/settings/profile'  },
        { label: 'Security & Sessions', icon: 'lock_outline',   route: '/settings/security' },
      ],
    },
    {
      label: 'Workspace',
      adminOnly: true,
      items: [
        { label: 'Members & Groups',    icon: 'group_outline',        route: '/settings/members' },
        { label: 'Roles & Permissions', icon: 'admin_panel_settings', route: '/settings/roles'   },
        { label: 'Theme & Appearance',  icon: 'palette',              route: '/settings/theme'   },
      ],
    },
    {
      label: 'AI & Channels',
      adminOnly: true,
      items: [
        { label: 'AI Settings',     icon: 'auto_awesome', route: '/settings/ai'              },
        { label: 'Email Providers', icon: 'mail_outline', route: '/settings/email-providers' },
        { label: 'Email Templates', icon: 'drafts',       route: '/settings/email-templates' },
      ],
    },
    {
      label: 'Platform',
      superAdminOnly: true,
      items: [
        { label: 'Tenants & Onboarding', icon: 'corporate_fare', route: '/settings/tenants', superAdminOnly: true },
        { label: 'Platform Dashboard',   icon: 'dashboard',      route: '/home',             superAdminOnly: true },
      ],
    },
  ];

  sections: NavSection[] = [];

  constructor(
    private router: Router,
    public authService: AuthService,
  ) {}

  ngOnInit(): void {
    const savedCollapsed = localStorage.getItem('corvia_settings_nav_collapsed');
    if (savedCollapsed !== null) {
      this.isCollapsed = savedCollapsed === 'true';
    }

    const savedWidth = localStorage.getItem('corvia_settings_nav_width');
    if (savedWidth !== null) {
      const w = parseInt(savedWidth, 10);
      if (!isNaN(w) && w >= this.MIN_WIDTH && w <= this.MAX_WIDTH) {
        this.navWidth = w;
      }
    }

    const isSuperAdmin = this.authService.isSuperAdmin;
    const isAdmin = this.authService.isAdmin;

    this.sections = this.allSections
      .filter(section => {
        if (section.superAdminOnly && !isSuperAdmin) return false;
        if (section.adminOnly && !isAdmin && !isSuperAdmin) return false;
        return true;
      })
      .map(section => ({
        ...section,
        items: section.items.filter(item => {
          if (item.superAdminOnly && !isSuperAdmin) return false;
          if (item.adminOnly && !isAdmin && !isSuperAdmin) return false;
          return true;
        }),
      }))
      .filter(section => section.items.length > 0);
  }

  toggleCollapse(): void {
    this.isCollapsed = !this.isCollapsed;
    localStorage.setItem('corvia_settings_nav_collapsed', String(this.isCollapsed));
  }

  onResizeStart(event: MouseEvent): void {
    if (this.isCollapsed) return;
    event.preventDefault();
    event.stopPropagation();
    this.isResizing = true;
    this.startX = event.clientX;
    this.startWidth = this.navWidth;

    const onMouseMove = (e: MouseEvent) => {
      if (!this.isResizing) return;
      const deltaX = e.clientX - this.startX;
      let newWidth = this.startWidth + deltaX;

      if (newWidth < 120) {
        this.isCollapsed = true;
        localStorage.setItem('corvia_settings_nav_collapsed', 'true');
        onMouseUp();
        return;
      }

      newWidth = Math.max(this.MIN_WIDTH, Math.min(this.MAX_WIDTH, newWidth));
      this.navWidth = newWidth;
    };

    const onMouseUp = () => {
      if (!this.isResizing) return;
      this.isResizing = false;
      localStorage.setItem('corvia_settings_nav_width', String(this.navWidth));
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  resetWidth(event: MouseEvent): void {
    event.preventDefault();
    this.navWidth = this.DEFAULT_WIDTH;
    this.isCollapsed = false;
    localStorage.setItem('corvia_settings_nav_width', String(this.DEFAULT_WIDTH));
    localStorage.setItem('corvia_settings_nav_collapsed', 'false');
  }

  goBack(): void { this.router.navigate(['/home']); }
}