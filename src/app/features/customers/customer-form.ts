import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Customer, CustomersApi } from '../../data/customers.api';

/** Dialog result: 'saved' or 'stale' (412: the list must be reloaded). */
export type CustomerFormResult = 'saved' | 'stale';

@Component({
  selector: 'app-customer-form',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ customer ? 'Edit customer' : 'New customer' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content class="fields">
        <mat-form-field>
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" />
          @if (form.controls.name.errors; as e) {
            <mat-error>{{ e['server'] ?? 'Name is required.' }}</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" />
          @if (form.controls.email.errors; as e) {
            <mat-error>{{ e['server'] ?? 'A valid email address is required.' }}</mat-error>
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
      min-width: 320px;
    }
  `,
})
export class CustomerForm {
  protected readonly customer = inject<Customer | null>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<CustomerForm, CustomerFormResult>>(MatDialogRef);
  private readonly api = inject(CustomersApi);

  protected readonly saving = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.customer?.name ?? '', Validators.required],
    email: [this.customer?.email ?? '', [Validators.required, Validators.email]],
  });

  save() {
    if (this.form.invalid) return;
    this.saving.set(true);
    const input = this.form.getRawValue();
    const call = this.customer ? this.api.update(this.customer, input) : this.api.create(input);
    call.subscribe({
      next: () => this.ref.close('saved'),
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        if (e.status === 412) {
          this.ref.close('stale');
        } else if (e.status === 400) {
          this.showServerErrors(e.error?.errors);
        }
      },
    });
  }

  /** ValidationProblem answers `{ errors: { name: [...], email: [...] } }`: put each message on its field. */
  private showServerErrors(errors?: Record<string, string[]>) {
    for (const [field, messages] of Object.entries(errors ?? {})) {
      const control = this.form.get(field.toLowerCase());
      control?.setErrors({ server: messages[0] });
    }
  }
}
