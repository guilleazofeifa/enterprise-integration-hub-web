import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../core/auth.service';
import { ORDER_STATUSES, Order, OrdersApi, QueryApi, isTerminal } from '../../data/orders.api';
import { OrderForm } from './order-form';

@Component({
  selector: 'app-orders',
  imports: [
    CurrencyPipe,
    DatePipe,
    ReactiveFormsModule,
    MatTableModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
  ],
  template: `
    <div class="head">
      <h2>Orders</h2>
      @if (auth.canWrite()) {
        <button mat-flat-button (click)="open()">New order</button>
      }
    </div>
    <form class="filters" [formGroup]="filters" (ngSubmit)="search()">
      <mat-form-field>
        <mat-label>Status</mat-label>
        <mat-select formControlName="status">
          <mat-option value="">Any</mat-option>
          @for (s of statuses; track s) {
            <mat-option [value]="s">{{ s }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Customer id</mat-label>
        <input matInput formControlName="customerId" />
      </mat-form-field>
      <mat-form-field class="limit">
        <mat-label>Max rows</mat-label>
        <input matInput type="number" min="1" max="200" formControlName="limit" />
      </mat-form-field>
      <button mat-stroked-button type="submit">Search</button>
    </form>
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    <table mat-table [dataSource]="orders()">
      <ng-container matColumnDef="id">
        <th mat-header-cell *matHeaderCellDef>Id</th>
        <td mat-cell *matCellDef="let o">{{ o.id }}</td>
      </ng-container>
      <ng-container matColumnDef="customerId">
        <th mat-header-cell *matHeaderCellDef>Customer</th>
        <td mat-cell *matCellDef="let o">{{ o.customerId }}</td>
      </ng-container>
      <ng-container matColumnDef="status">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let o">{{ o.status }}</td>
      </ng-container>
      <ng-container matColumnDef="amount">
        <th mat-header-cell *matHeaderCellDef>Amount</th>
        <td mat-cell *matCellDef="let o">{{ o.amount | currency }}</td>
      </ng-container>
      <ng-container matColumnDef="updatedAt">
        <th mat-header-cell *matHeaderCellDef>Updated</th>
        <td mat-cell *matCellDef="let o">{{ o.updatedAt | date: 'short' }}</td>
      </ng-container>
      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let o">
          @if (auth.canWrite() && !final(o)) {
            <button mat-button (click)="open(o)">Edit</button>
          }
        </td>
      </ng-container>
      <tr mat-header-row *matHeaderRowDef="columns"></tr>
      <tr mat-row *matRowDef="let row; columns: columns"></tr>
    </table>
    @if (!loading() && orders().length === 0) {
      <p>No orders match.</p>
    }
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .filters {
      display: flex;
      gap: 1rem;
      align-items: baseline;
    }
    .limit {
      width: 110px;
    }
    table {
      width: 100%;
    }
  `,
})
export class Orders implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly query = inject(QueryApi);
  private readonly orders$ = inject(OrdersApi);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly statuses = ORDER_STATUSES;
  protected readonly columns = ['id', 'customerId', 'status', 'amount', 'updatedAt', 'actions'];
  protected readonly orders = signal<Order[]>([]);
  protected readonly loading = signal(false);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    status: [''],
    customerId: [''],
    limit: [50],
  });

  protected final(order: Order) {
    return isTerminal(order.status);
  }

  ngOnInit() {
    this.search();
  }

  search() {
    this.loading.set(true);
    const { status, customerId, limit } = this.filters.getRawValue();
    this.query
      .searchOrders({ status: status as Order['status'] | '', customerId, limit })
      .subscribe({
        next: (list) => {
          this.orders.set(list);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  /** Editing first reads the order from the Order service, so the form never starts from a stale row. */
  open(order: Order | null = null) {
    if (!order) return this.showForm(null);
    this.orders$.get(order.customerId, order.id).subscribe((fresh) => {
      if (isTerminal(fresh.status)) {
        this.snack.open(`Order is ${fresh.status} and can no longer change.`, 'Close', {
          duration: 5000,
        });
        this.search();
      } else {
        this.showForm(fresh);
      }
    });
  }

  private showForm(order: Order | null) {
    this.dialog
      .open<OrderForm, Order | null, 'saved'>(OrderForm, { data: order })
      .afterClosed()
      .subscribe((result) => {
        if (result !== 'saved') return;
        this.snack.open('Order saved.', 'Close', { duration: 3000 });
        this.search();
      });
  }
}
