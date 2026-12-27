import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from './sidebar/sidebar.component';
import { ThemeService } from '../core/services/theme.service';
import { AuthService } from '../core/services/auth.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent],
  template: `
    <div class="shell">
      <app-sidebar />
      <div class="shell__body">
        <main class="shell__content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [`
    .shell { display: flex; height: 100vh; overflow: hidden; background: var(--ff-bg); }
    .shell__body { flex: 1; display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
    .shell__content { flex: 1; overflow-y: auto; overflow-x: hidden; }
  `],
})
export class ShellComponent implements OnInit {
  constructor(
    private themeService: ThemeService,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    // Load and apply tenant theme as soon as the authenticated shell mounts
    this.themeService.init();
    // Hand the logged-in user's live token getter to the embedded Corvia widget for testing
    this.authService.syncWidgetUser();
  }
}