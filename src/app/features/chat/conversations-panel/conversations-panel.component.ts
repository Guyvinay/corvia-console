import { Component, OnInit, OnDestroy, ChangeDetectorRef } from "@angular/core";
import { CommonModule } from "@angular/common";
import { ReactiveFormsModule, FormControl } from "@angular/forms";
import { ActivatedRoute, Router } from "@angular/router";
import { MatIconModule } from "@angular/material/icon";
import { MatButtonModule } from "@angular/material/button";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { MatDialogModule, MatDialog } from "@angular/material/dialog";
import { Subject } from "rxjs";
import {
  takeUntil,
  debounceTime,
  distinctUntilChanged,
  take,
  finalize,
} from "rxjs/operators";

import { MatTooltipModule } from "@angular/material/tooltip";
import { Conversation, WsStatus } from "../chat.models";
import { ChatThreadComponent } from "../chat-thread/chat-thread.component";
import { NewConversationDialogComponent } from "../new-conversation-dialog/new-conversation-dialog.component";
import { ChatService } from "../../../core/services/chat.service";

@Component({
  selector: "app-conversations-panel",
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    ChatThreadComponent,
  ],
  templateUrl: "./conversations-panel.component.html",
  styleUrls: ["./conversations-panel.component.scss"],
})
export class ConversationsPanelComponent implements OnInit, OnDestroy {
  isCollapsed = false;
  conversations: Conversation[] = [];
  filteredConversations: Conversation[] = [];
  selectedPeerEmail: string | null = null;
  wsStatus: WsStatus = "disconnected";
  searchControl = new FormControl("");

  private destroy$ = new Subject<void>();

  constructor(
    private chatService: ChatService,
    private route: ActivatedRoute,
    private router: Router,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const saved = localStorage.getItem("formix_chat_nav_collapsed");
    if (saved !== null) {
      this.isCollapsed = saved === "true";
    }

    // Pick up peerEmail from route param
    this.route.paramMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      this.selectedPeerEmail = params.get("peerEmail");
      if (this.selectedPeerEmail) {
        this.chatService.markRead(this.selectedPeerEmail);
      }
      this.cdr.markForCheck();
    });
  
    // Conversations list
    this.chatService.conversations$
      .pipe(takeUntil(this.destroy$))
      .subscribe((convos) => {
        this.conversations = convos;
        this.applySearch();
        this.cdr.markForCheck();
      });

    // load conversations
    this.chatService.loadConversations();

    // WebSocket status
    this.chatService.status$.pipe(takeUntil(this.destroy$)).subscribe((s) => {
      this.wsStatus = s;
      this.cdr.markForCheck();
    });

    // Search filter
    this.searchControl.valueChanges
      .pipe(debounceTime(200), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => this.applySearch());
  }


  toggleCollapse(): void {
    this.isCollapsed = !this.isCollapsed;
    localStorage.setItem("formix_chat_nav_collapsed", String(this.isCollapsed));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private applySearch(): void {
    const q = (this.searchControl.value ?? "").toLowerCase().trim();
    this.filteredConversations = q
      ? this.conversations.filter(
          (c) =>
            c.peerName.toLowerCase().includes(q) ||
            c.peerEmail.toLowerCase().includes(q),
        )
      : this.conversations;
  }

  selectConversation(convo: Conversation): void {
    this.chatService.markRead(convo.peerEmail);

    const currentUser = this.chatService.currentUserEmail() || "";
    this.chatService.loadConversation(currentUser, convo.peerEmail);

    this.router.navigate(["/messages", convo.peerEmail]);
  }

  openNewConversation(): void {
    const ref = this.dialog.open(NewConversationDialogComponent, {
      width: "420px",
      panelClass: "ff-dialog",
    });
    ref.afterClosed().subscribe((result?: { email: string; name: string }) => {
      if (result) {
        this.chatService
          .saveAndOpenConversation(result.email, result.name)
          .pipe(
            take(1),
            finalize(() => {
              this.chatService.openConversation(result.email, result.name);
              this.router.navigate(["/messages", result.email]);
            }),
          )
          .subscribe({
            error: (err) =>
              console.error("[Chat] Failed to open conversation", err),
          });
      }
    });
  }

  get selectedConversation(): Conversation | undefined {
    return this.selectedPeerEmail
      ? this.conversations.find((c) => c.peerEmail === this.selectedPeerEmail)
      : undefined;
  }

  get wsStatusLabel(): string {
    return {
      connecting: "Connecting…",
      connected: "Connected",
      disconnected: "Disconnected",
      error: "Connection error",
    }[this.wsStatus];
  }

  get wsStatusClass(): string {
    return {
      connecting: "status--connecting",
      connected: "status--connected",
      disconnected: "status--disconnected",
      error: "status--error",
    }[this.wsStatus];
  }

  formatTime(date: Date | null): string {
    if (!date) return "";
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday)
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    const diff = (now.getTime() - date.getTime()) / 86400000;
    if (diff < 7) return date.toLocaleDateString([], { weekday: "short" });
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }
}
