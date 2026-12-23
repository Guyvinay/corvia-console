import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AgentsService } from '../services/agents.service';
import { AgentDto } from '../models/agent.models';

@Component({
  selector: 'app-agents-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatSnackBarModule,
  ],
  templateUrl: './agents-list.component.html',
  styleUrls: ['./agents-list.component.scss'],
})
export class AgentsListComponent implements OnInit {
  agents: AgentDto[] = [];
  loading = true;
  error = '';

  constructor(
    private agentsService: AgentsService,
    private router: Router,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.loadAgents();
  }

  loadAgents(): void {
    this.loading = true;
    this.error = '';
    this.agentsService.listAgents().subscribe({
      next: (list) => {
        this.agents = list;
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Could not load agents. Please verify dev-ai-server is running.';
        this.loading = false;
      },
    });
  }

  createNew(): void {
    this.router.navigate(['/settings/ai/agents/new']);
  }

  openAgent(agent: AgentDto, tab?: string): void {
    this.router.navigate(['/settings/ai/agents', agent.id], {
      queryParams: tab ? { tab } : undefined,
    });
  }

  toggleStatus(event: Event, agent: AgentDto): void {
    event.stopPropagation();
    this.agentsService.toggleStatus(agent.id).subscribe({
      next: (updated) => {
        this.agents = this.agents.map(a => (a.id === updated.id ? updated : a));
        this.snackBar.open(
          `${updated.name} is now ${updated.status === 'ACTIVE' ? 'active' : 'paused'}`,
          'OK',
          { duration: 2500 }
        );
      },
      error: () => this.snackBar.open('Failed to update agent status', 'Close', { duration: 3000 }),
    });
  }

  deleteAgent(event: Event, agent: AgentDto): void {
    event.stopPropagation();
    if (!confirm(`Delete agent "${agent.name}"? All of its API keys will be revoked immediately.`)) {
      return;
    }
    this.agentsService.deleteAgent(agent.id).subscribe({
      next: () => {
        this.agents = this.agents.filter(a => a.id !== agent.id);
        this.snackBar.open(`Deleted ${agent.name}`, 'OK', { duration: 2500 });
      },
      error: () => this.snackBar.open('Failed to delete agent', 'Close', { duration: 3000 }),
    });
  }

  get activeCount(): number {
    return this.agents.filter(a => a.status === 'ACTIVE').length;
  }

  get embedEnabledCount(): number {
    return this.agents.filter(a => a.allowPublicEmbed).length;
  }

  get totalConversations(): number {
    return this.agents.reduce((sum, a) => sum + (a.conversationCount || 0), 0);
  }
}
