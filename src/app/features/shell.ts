import { Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
  ],
  template: `
    <mat-toolbar color="primary">
      <span>Enterprise Integration Hub</span>
      <span class="spacer"></span>
      <span class="user">{{ auth.username() }} · {{ auth.roles().join(', ') || 'no role' }}</span>
      <button mat-button (click)="auth.logout()">Sign out</button>
    </mat-toolbar>
    <mat-sidenav-container>
      <mat-sidenav mode="side" opened>
        <mat-nav-list>
          @if (auth.canRead()) {
            <a mat-list-item routerLink="/dashboard" routerLinkActive="active">Dashboard</a>
            <a mat-list-item routerLink="/orders" routerLinkActive="active">Orders</a>
            <a mat-list-item routerLink="/customers" routerLinkActive="active">Customers</a>
          }
          <a mat-list-item routerLink="/erp" routerLinkActive="active">ERP mock</a>
        </mat-nav-list>
      </mat-sidenav>
      <mat-sidenav-content class="content"><router-outlet /></mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    mat-sidenav-container {
      flex: 1;
    }
    mat-sidenav {
      width: 200px;
    }
    .content {
      padding: 1rem 2rem;
    }
    .spacer {
      flex: 1;
    }
    .user {
      margin-right: 1rem;
      font-size: 0.85rem;
    }
    .active {
      background: var(--mat-sys-secondary-container);
    }
  `,
})
export class Shell implements OnInit {
  protected readonly auth = inject(AuthService);

  ngOnInit() {
    this.auth.load();
  }
}
