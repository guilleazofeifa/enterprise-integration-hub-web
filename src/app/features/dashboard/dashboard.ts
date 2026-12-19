import { CurrencyPipe, DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Subject, catchError, merge, of, switchMap, tap, timer } from 'rxjs';
import { ORDER_STATUSES, OperationalSummary, QueryApi } from '../../data/orders.api';

export const REFRESH_MS = 30_000;

/**
 * Status colors are the fixed status palette (good / critical) plus a neutral for Pending, which is not a problem.
 * Each row also carries an icon and the status name, so color is never the only signal.
 */
const LOOK: Record<string, { icon: string; color: string }> = {
  Pending: { icon: 'schedule', color: '#767676' },
  Completed: { icon: 'check_circle', color: '#0aac23' },
  Failed: { icon: 'error', color: '#dc3c3d' },
};
const UNKNOWN = { icon: 'help', color: '#767676' };

@Component({
  selector: 'app-dashboard',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    PercentPipe,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
  ],
  template: `
    <div class="head">
      <h2>Dashboard</h2>
      <span class="meta">
        @if (error()) {
          Last refresh failed.
        }
        @if (updatedAt(); as at) {
          Updated {{ at | date: 'mediumTime' }} · refreshes every {{ seconds }} s
        }
      </span>
      <button mat-stroked-button (click)="refresh()">Refresh</button>
    </div>
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (summary(); as s) {
      <section class="tiles" aria-label="Totals">
        <div class="tile">
          <span class="label">Orders</span>
          <span class="value hero">{{ s.orders | number }}</span>
        </div>
        <div class="tile">
          <span class="label">Customers</span>
          <span class="value">{{ s.customers | number }}</span>
        </div>
        <div class="tile">
          <span class="label">Orders amount</span>
          <span class="value">{{ s.ordersAmount | currency }}</span>
        </div>
      </section>

      <section aria-label="Orders by status">
        <h3>Orders by status</h3>
        <ul class="rows">
          @for (r of rows(); track r.status) {
            <li [attr.title]="r.status + ': ' + r.count + ' of ' + s.orders + ' orders'">
              <span class="name">
                <mat-icon [style.color]="r.color" aria-hidden="true">{{ r.icon }}</mat-icon>
                {{ r.status }}
              </span>
              <span class="track">
                <span
                  class="bar"
                  [style.width.%]="r.share * 100"
                  [style.background]="r.color"
                ></span>
              </span>
              <span class="figure">{{ r.count | number }} · {{ r.share | percent: '1.0-0' }}</span>
            </li>
          }
        </ul>
      </section>
    } @else if (!loading()) {
      <p>No data yet.</p>
    }
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .head h2 {
      flex: 1;
    }
    .meta {
      font-size: 0.85rem;
      color: var(--mat-sys-on-surface-variant);
    }
    .tiles {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin: 1rem 0 2rem;
    }
    .tile {
      display: flex;
      flex-direction: column;
      min-width: 180px;
      padding: 1rem 1.25rem;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
    }
    .label {
      font-size: 0.85rem;
      color: var(--mat-sys-on-surface-variant);
    }
    .value {
      font-size: 1.75rem;
      font-weight: 500;
    }
    .hero {
      font-size: 3rem;
    }
    .rows {
      list-style: none;
      padding: 0;
      max-width: 640px;
    }
    .rows li {
      display: grid;
      grid-template-columns: 130px 1fr 110px;
      align-items: center;
      gap: 0.75rem;
      padding: 0.35rem 0;
    }
    .name {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }
    .track {
      height: 10px;
      border-radius: 5px;
      background: var(--mat-sys-surface-container-highest);
      overflow: hidden;
    }
    .bar {
      display: block;
      height: 100%;
      border-radius: 0 4px 4px 0;
    }
    .figure {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class Dashboard implements OnInit {
  private readonly query = inject(QueryApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh$ = new Subject<void>();

  protected readonly seconds = REFRESH_MS / 1000;
  protected readonly summary = signal<OperationalSummary | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);
  protected readonly updatedAt = signal<Date | null>(null);

  /** The known statuses in a fixed order (color follows the status, not its rank), then any status the API adds. */
  protected readonly rows = computed(() => {
    const s = this.summary();
    if (!s) return [];
    const counts = new Map(s.ordersByStatus.map((c) => [c.status, c.count]));
    const names = [
      ...ORDER_STATUSES,
      ...[...counts.keys()].filter((k) => !ORDER_STATUSES.includes(k as never)),
    ];
    return names.map((status) => {
      const count = counts.get(status) ?? 0;
      return {
        status,
        count,
        share: s.orders > 0 ? count / s.orders : 0,
        ...(LOOK[status] ?? UNKNOWN),
      };
    });
  });

  ngOnInit() {
    merge(timer(0, REFRESH_MS), this.refresh$)
      .pipe(
        tap(() => this.loading.set(true)),
        // A failed refresh must not end the stream: the next tick tries again.
        switchMap(() => this.query.summary().pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary) => {
        this.loading.set(false);
        this.error.set(summary === null);
        if (summary) {
          this.summary.set(summary);
          this.updatedAt.set(new Date());
        }
      });
  }

  refresh() {
    this.refresh$.next();
  }
}
