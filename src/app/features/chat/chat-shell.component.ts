import { Component, OnInit, OnDestroy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ChatService } from '../../core/services/chat.service';

@Component({
  selector: 'app-chat-shell',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class ChatShellComponent implements OnInit, OnDestroy {
  constructor(private chatService: ChatService) {}

  ngOnInit(): void {
    this.chatService.connect();
  }

  ngOnDestroy(): void {
    // Keep connection alive across navigation — only disconnect on logout
    // chatService is a singleton, connection persists
  }
}
