import {
  Component,
  Input,
  OnInit,
  OnChanges,
  SimpleChanges,
  ViewChild,
  ElementRef,
  AfterViewChecked,
  OnDestroy,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { ReactiveFormsModule, FormControl, Validators } from "@angular/forms";
import { MatIconModule } from "@angular/material/icon";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { Subject } from "rxjs";
import { filter, takeUntil } from "rxjs/operators";

import { Conversation, ChatMessage, WsStatus, UserPresence, ChatAttachment } from "../chat.models";
import { AuthService } from "../../../core/services/auth.service";
import { ChatService, initials } from "../../../core/services/chat.service";

@Component({
  selector: "app-chat-thread",
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
  ],
  templateUrl: "./chat-thread.component.html",
  styleUrls: ["./chat-thread.component.scss"],
})
export class ChatThreadComponent
  implements OnInit, OnChanges, AfterViewChecked, OnDestroy {
  @Input() conversation!: Conversation;
  @ViewChild("messageList") messageList!: ElementRef<HTMLDivElement>;

  messages: ChatMessage[] = [];
  wsStatus: WsStatus = "disconnected";
  messageControl = new FormControl("");
  isPeerTyping = false;
  pendingAttachment: ChatAttachment | null = null;
  showEmojiPicker = false;

  readonly emojis = ["😀", "😂", "😍", "👍", "❤️", "🔥", "🎉", "🚀", "🙌", "💯", "✨", "🙏"];

  private shouldScroll = false;
  private destroy$ = new Subject<void>();
  private typingTimer: any = null;

  constructor(
    private chatService: ChatService,
    public authService: AuthService,
  ) { }

  ngOnInit(): void {
    this.chatService.status$.pipe(takeUntil(this.destroy$)).subscribe((s) => {
      this.wsStatus = s;
    });

    this.chatService.activeMessages$
      .pipe(takeUntil(this.destroy$))
      .subscribe((msgs) => {
        this.messages = msgs;
      });

    this.chatService.activePresence$
      .pipe(
        takeUntil(this.destroy$),
        filter((p): p is UserPresence => !!p),
        filter(p => p.username === this.conversation.peerEmail)
      )
      .subscribe((presence) => {
        this.conversation.online = presence.status === 'ONLINE';
        this.conversation.lastSeen = new Date(presence.at);
      });

    // Listen for typing events from peer
    this.chatService.typing$
      .pipe(
        takeUntil(this.destroy$),
        filter(t => t.username === this.conversation.peerEmail || t.recipientUsername === this.authService.currentUser?.email)
      )
      .subscribe((typing) => {
        if (typing.username === this.conversation.peerEmail) {
          this.isPeerTyping = typing.isTyping;
        }
      });

    // Send typing notification on local input
    this.messageControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.onInputChange();
      });

    // Re-render messages when new ones arrive
    this.chatService.conversations$
      .pipe(takeUntil(this.destroy$))
      .subscribe((convos) => {
        const convo = convos.find(
          (c) => c.peerEmail === this.conversation.peerEmail,
        );
        if (convo) {
          const hadNew = convo.messages.length > this.messages.length;
          this.messages = convo.messages;
          if (hadNew) this.shouldScroll = true;
        }
      });

    this.messages = [...(this.conversation.messages ?? [])];
    this.shouldScroll = true;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes["conversation"]) {
      this.messages = [...(this.conversation.messages ?? [])];
      this.shouldScroll = true;
      this.messageControl.reset();
      this.pendingAttachment = null;
      this.isPeerTyping = false;
      this.showEmojiPicker = false;
    }
  }

  ngAfterViewChecked(): void {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  ngOnDestroy(): void {
    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.destroy$.next();
    this.destroy$.complete();
  }

  private onInputChange(): void {
    if (!this.conversation?.peerEmail || this.wsStatus !== "connected") return;
    this.chatService.sendTyping(this.conversation.peerEmail, true);

    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => {
      if (this.conversation?.peerEmail) {
        this.chatService.sendTyping(this.conversation.peerEmail, false);
      }
    }, 2000);
  }

  triggerFileInput(fileInput: HTMLInputElement): void {
    fileInput.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    const reader = new FileReader();

    reader.onload = () => {
      const result = reader.result as string;
      const isImage = file.type.startsWith("image/");
      this.pendingAttachment = {
        name: file.name,
        url: result,
        type: isImage ? "image" : "file",
        size: file.size,
      };
      input.value = "";
    };

    reader.readAsDataURL(file);
  }

  removeAttachment(): void {
    this.pendingAttachment = null;
  }

  toggleEmojiPicker(): void {
    this.showEmojiPicker = !this.showEmojiPicker;
  }

  insertEmoji(emoji: string): void {
    const current = this.messageControl.value || "";
    this.messageControl.setValue(current + emoji);
    this.showEmojiPicker = false;
  }

  send(): void {
    const text = (this.messageControl.value ?? "").trim();
    if ((!text && !this.pendingAttachment) || this.wsStatus !== "connected") return;

    const sent = this.chatService.sendMessage(
      this.conversation.peerEmail,
      text || (this.pendingAttachment ? `[Attachment: ${this.pendingAttachment.name}]` : ""),
      this.pendingAttachment ?? undefined,
    );

    if (sent) {
      if (this.typingTimer) clearTimeout(this.typingTimer);
      this.chatService.sendTyping(this.conversation.peerEmail, false);

      this.messageControl.reset();
      this.pendingAttachment = null;
      this.showEmojiPicker = false;
      this.shouldScroll = true;
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  private scrollToBottom(): void {
    try {
      const el = this.messageList?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    } catch {
      /* ignore */
    }
  }

  formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  formatDate(date: Date): string {
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday) return "Today";
    const diff = (now.getTime() - date.getTime()) / 86400000;
    if (diff < 2) return "Yesterday";
    return date.toLocaleDateString([], {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  }

  get groupedMessages(): {
    showDate: boolean;
    dateLabel: string;
    msg: ChatMessage;
  }[] {
    let lastDate = "";
    return this.messages.map((msg) => {
      const dateKey = msg.timestamp.toDateString();
      const showDate = dateKey !== lastDate;
      lastDate = dateKey;
      return { showDate, dateLabel: this.formatDate(msg.timestamp), msg };
    });
  }

  get canSend(): boolean {
    return (
      this.wsStatus === "connected" &&
      (!!this.messageControl.value?.trim() || !!this.pendingAttachment)
    );
  }

  get myInitials(): string {
    const me = this.authService.currentUser;
    return initials(me?.name || me?.email || "Me");
  }
}

