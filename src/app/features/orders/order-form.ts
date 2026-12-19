import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Customer, CustomersApi } from '../../data/customers.api';
import { ORDER_STATUSES, Order, OrdersApi } from '../../data/orders.api';

/** Create (data = null) or edit (data = the order). A final order (Completed/Failed) cannot be edited. */
@Component({
  selector: 'app-order-form',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ order ? 'Edit order ' + order.id : 'New order' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content class="fields">
        @if (order) {
          <mat-form-field>
            <mat-label>Status</mat-label>
            <mat-select formControlName="status">
              @for (s of statuses; track s) {
                <mat-option [value]="s">{{ s }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        } @else {
          <mat-form-field>
            <mat-label>Customer</mat-label>
            <mat-select formControlName="customerId">
              @for (c of customers(); track c.id) {
                <mat-option [value]="c.id">{{ c.name }} ({{ c.id }})</mat-option>
              }
            </mat-select>
            @if (form.controls.customerId.errors; as e) {
              <mat-error>{{ e['server'] ?? 'Choose a customer.' }}</mat-error>
            }
          </mat-form-field>
        }
        <mat-form-field>
          <mat-label>Amount</mat-label>
          <input matInput type="number" min="0.01" step="0.01" formControlName="amount" />
          @if (form.controls.amount.errors; as e) {
            <mat-error>{{ e['server'] ?? 'Amount must be greater than zero.' }}</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="form.invalid || saving()">Save</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields {
      display: flex;
      flex-direction: column;
      min-width: 340px;
    }
  `,
})
export class OrderForm implements OnInit {
  protected readonly order = inject<Order | null>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<OrderForm, 'saved'>>(MatDialogRef);
  private readonly orders = inject(OrdersApi);
  private readonly customersApi = inject(CustomersApi);

  protected readonly statuses = ORDER_STATUSES;
  protected readonly customers = signal<Customer[]>([]);
  protected readonly saving = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    customerId: [this.order?.customerId ?? '', Validators.required],
    status: [this.order?.status ?? 'Pending'],
    amount: [this.order?.amount ?? 0, [Validators.required, Validators.min(0.01)]],
  });

  ngOnInit() {
    if (!this.order) this.customersApi.list().subscribe((list) => this.customers.set(list));
  }

  save() {
    if (this.form.invalid) return;
    this.saving.set(true);
    const { customerId, status, amount } = this.form.getRawValue();
    const call = this.order
      ? this.orders.update(this.order, { status, amount })
      : this.orders.create({ customerId, amount });
    call.subscribe({
      next: () => this.ref.close('saved'),
      // 409 (final order, concurrent change) already got a message from the error interceptor: stay open.
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        if (e.status === 400) this.showServerErrors(e.error?.errors);
      },
    });
  }

  /** ValidationProblem answers `{ errors: { amount: [...] } }`: put each message on its field. */
  private showServerErrors(errors?: Record<string, string[]>) {
    for (const [field, messages] of Object.entries(errors ?? {})) {
      this.form
        .get(field.charAt(0).toLowerCase() + field.slice(1))
        ?.setErrors({ server: messages[0] });
    }
  }
}
