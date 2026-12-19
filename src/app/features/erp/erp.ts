import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth.service';
import { config } from '../../core/config';
import { ErpApi, ErpOrder } from '../../data/erp.api';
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

  ngOnInit() {
    this.erp.faults().subscribe({
      next: (f) => this.faults.setValue(f),
      error: () => this.faultsError.set(true),
    });
  }

  saveFaults() {
    this.erp.setFaults(this.faults.getRawValue()).subscribe((f) => {
      this.faults.setValue(f);
      this.snack.open('Faults applied.', 'Close', { duration: 3000 });
    });
  }

  reset() {
    this.faults.setValue({ failureRate: 0, latencyMs: 0, failureStatus: 503 });
    this.saveFaults();
  }

  compare() {
    const { id, customerId } = this.lookup.getRawValue();
    const next: Partial<Comparison> = {};
    const publish = () => {
      if (next.hub && next.erp) this.result.set(next as Comparison);
    };
    this.orders.get(customerId.trim(), id.trim()).subscribe({
      next: (value) => ((next.hub = { state: 'ok', value }), publish()),
      error: (e) => ((next.hub = side(e)), publish()),
    });
    this.erp.order(id.trim()).subscribe({
      next: (value) => ((next.erp = { state: 'ok', value }), publish()),
      error: (e) => ((next.erp = side(e)), publish()),
    });
  }

  protected differs(field: (typeof FIELDS)[number]) {
    const r = this.result();
    return (
      r?.hub.state === 'ok' && r.erp.state === 'ok' && r.hub.value[field] !== r.erp.value[field]
    );
  }
}

const FIELDS = ['status', 'amount', 'customerId'] as const;
