import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, Subject, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { config } from '../../core/config';
import { ErpApi, ErpOrder, FaultSettings } from '../../data/erp.api';
import { Order, OrdersApi } from '../../data/orders.api';

type Side<T> = { state: 'ok'; value: T } | { state: 'missing' } | { state: 'error' };

interface Comparison {
  hub: Side<Order>;
  erp: Side<ErpOrder>;
}

const side = <T>(e: HttpErrorResponse): Side<T> =>
  e.status === 404 ? { state: 'missing' } : { state: 'error' };

@Component({
  selector: 'app-erp',
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  template: `
    <h2>ERP mock</h2>

    <section aria-label="Fault injection">
      <h3>Fault injection</h3>
      <p class="hint">
        Applies to order writes the integration sends to the ERP. Dev only: the mock has no auth.
      </p>
      <form class="row" [formGroup]="faults" (ngSubmit)="saveFaults()">
        <mat-form-field>
          <mat-label>Failure rate (0–1)</mat-label>
          <input matInput type="number" step="0.1" formControlName="failureRate" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Latency (ms)</mat-label>
          <input matInput type="number" formControlName="latencyMs" />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Failure status</mat-label>
          <input matInput type="number" formControlName="failureStatus" />
        </mat-form-field>
        @if (auth.canWrite()) {
          <button mat-flat-button type="submit" [disabled]="faults.invalid">Apply</button>
          <button mat-stroked-button type="button" (click)="reset()">Reset</button>
        }
      </form>
      @if (faultsError()) {
        <p class="bad">Could not reach the ERP mock.</p>
      }
    </section>

    @if (auth.canRead()) {
      <section aria-label="Compare an order">
        <h3>Hub vs ERP</h3>
        <form class="row" [formGroup]="lookup" (ngSubmit)="compare()">
          <mat-form-field>
            <mat-label>Order id</mat-label>
            <input matInput formControlName="id" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Customer id</mat-label>
            <input matInput formControlName="customerId" />
          </mat-form-field>
          <button mat-stroked-button type="submit" [disabled]="lookup.invalid">Compare</button>
        </form>
        @if (result(); as r) {
          <div class="compare">
            @for (c of columns(); track c.label) {
              <div class="col" [attr.aria-label]="c.label">
                <h4>{{ c.label }}</h4>
                @if (c.view; as v) {
                  <dl>
                    <dt>Status</dt>
                    <dd [class.diff]="differs('status')">{{ v.status }}</dd>
                    <dt>Amount</dt>
                    <dd [class.diff]="differs('amount')">{{ v.amount | currency }}</dd>
                    <dt>Customer</dt>
                    <dd [class.diff]="differs('customerId')">{{ v.customerId }}</dd>
                  </dl>
                } @else if (c.state === 'missing') {
                  <p>Not found.</p>
                } @else {
                  <p>Could not be read.</p>
                }
              </div>
            }
          </div>
          <p class="verdict" role="status">
            <mat-icon aria-hidden="true">{{ verdict().icon }}</mat-icon>
            {{ verdict().text }}
          </p>
        }
      </section>
    }

    <section aria-label="Observability">
      <h3>Observability</h3>
      <a mat-stroked-button [href]="links.traces" target="_blank" rel="noopener">
        Aspire dashboard (traces, logs)
      </a>
      <a mat-stroked-button [href]="links.cosmos" target="_blank" rel="noopener">
        Cosmos Explorer
      </a>
    </section>
  `,
  styles: `
    section {
      margin-bottom: 2rem;
    }
    .row {
      display: flex;
      gap: 1rem;
      align-items: baseline;
      flex-wrap: wrap;
    }
    .hint {
      color: var(--mat-sys-on-surface-variant);
      font-size: 0.85rem;
    }
    .bad {
      color: var(--mat-sys-error);
    }
    .compare {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .col {
      min-width: 240px;
      padding: 0.5rem 1.25rem;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.25rem 1rem;
    }
    dd {
      margin: 0;
    }
    .diff {
      font-weight: 600;
      color: var(--mat-sys-error);
    }
    .verdict {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }
    a {
      margin-right: 0.75rem;
    }
  `,
})
export class Erp implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly erp = inject(ErpApi);
  private readonly orders = inject(OrdersApi);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly links = config.links;
  protected readonly faultsError = signal(false);
  protected readonly result = signal<Comparison | null>(null);

  protected readonly faults = this.fb.group({
    failureRate: [0, [Validators.required, Validators.min(0), Validators.max(1)]],
    latencyMs: [0, [Validators.required, Validators.min(0), Validators.max(60_000)]],
    failureStatus: [503, [Validators.required, Validators.min(400), Validators.max(599)]],
  });
  protected readonly lookup = this.fb.group({
    id: ['', Validators.required],
    customerId: ['', Validators.required],
  });

  /** The same fields, read from either side, so the template renders both columns alike. */
  protected readonly columns = computed(() => {
    const r = this.result();
    if (!r) return [];
    const view = (s: Side<Order | ErpOrder>) => (s.state === 'ok' ? s.value : null);
    return [
      { label: 'Hub', view: view(r.hub), state: r.hub.state },
      { label: 'ERP', view: view(r.erp), state: r.erp.state },
    ];
  });

  protected readonly verdict = computed(() => {
    const r = this.result();
    if (!r || r.hub.state !== 'ok') {
      return { icon: 'help', text: 'The order could not be read from the hub.' };
    }
    if (r.erp.state === 'missing') {
      return { icon: 'schedule', text: 'The ERP has not received this order yet.' };
    }
    if (r.erp.state === 'error') return { icon: 'help', text: 'The ERP could not be read.' };
    return FIELDS.some((f) => this.differs(f))
      ? { icon: 'warning', text: 'The hub and the ERP disagree (highlighted).' }
      : { icon: 'check_circle', text: 'The hub and the ERP agree.' };
  });

  private readonly destroyRef = inject(DestroyRef);
  private readonly lookups$ = new Subject<{ id: string; customerId: string }>();

  constructor() {
    // Viewers and Auditors can read the faults but not change them: no inputs, and no Enter-to-submit.
    effect(() => (this.auth.canWrite() ? this.faults.enable() : this.faults.disable()));

    // switchMap drops the answers of an older lookup, so the panel always matches the last one asked.
    this.lookups$
      .pipe(
        switchMap(({ id, customerId }) =>
          forkJoin({
            hub: this.orders.get(customerId, id, true).pipe(this.toSide<Order>()),
            erp: this.erp.order(id).pipe(this.toSide<ErpOrder>()),
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => this.result.set(r));
  }

  ngOnInit() {
    this.loadFaults();
  }

  private loadFaults() {
    this.erp.faults().subscribe({
      next: (f) => this.showFaults(f),
      error: () => this.faultsError.set(true),
    });
  }

  /** Only the three known fields: a field the mock adds later must not break the form. */
  private showFaults(f: FaultSettings) {
    this.faults.patchValue({
      failureRate: f.failureRate,
      latencyMs: f.latencyMs,
      failureStatus: f.failureStatus,
    });
  }

  saveFaults() {
    if (!this.auth.canWrite() || this.faults.invalid) return;
    this.send(this.faults.getRawValue());
  }

  reset() {
    if (!this.auth.canWrite()) return;
    this.send({ failureRate: 0, latencyMs: 0, failureStatus: 503 });
  }

  /** The form follows what the mock confirms; on a rejection the user is told why and the form shows the real state. */
  private send(settings: FaultSettings) {
    this.erp.setFaults(settings).subscribe({
      next: (f) => {
        this.showFaults(f);
        this.snack.open('Faults applied.', 'Close', { duration: 3000 });
      },
      error: (e: HttpErrorResponse) => {
        // The interceptor leaves 400s to the form, so say it here (the other statuses already got a toast).
        if (e.status === 400) {
          const detail = e.error?.errors?.faults?.[0] ?? 'The ERP mock rejected those values.';
          this.snack.open(detail, 'Close', { duration: 6000 });
        }
        this.loadFaults();
      },
    });
  }

  compare() {
    if (this.lookup.invalid) return;
    const { id, customerId } = this.lookup.getRawValue();
    this.lookups$.next({ id: id.trim(), customerId: customerId.trim() });
  }

  private toSide<T>() {
    return (source: Observable<T>) =>
      source.pipe(
        map((value): Side<T> => ({ state: 'ok', value })),
        catchError((e: HttpErrorResponse) => of(side<T>(e))),
      );
  }

  protected differs(field: (typeof FIELDS)[number]) {
    const r = this.result();
    return (
      r?.hub.state === 'ok' && r.erp.state === 'ok' && r.hub.value[field] !== r.erp.value[field]
    );
  }
}

const FIELDS = ['status', 'amount', 'customerId'] as const;
