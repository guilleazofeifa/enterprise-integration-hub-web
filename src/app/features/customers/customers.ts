import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../core/auth.service';
import { Customer, CustomersApi } from '../../data/customers.api';
import { CustomerForm, CustomerFormResult } from './customer-form';

@Component({
  selector: 'app-customers',
  imports: [DatePipe, MatTableModule, MatButtonModule, MatProgressBarModule],
  template: `
    <div class="head">
      <h2>Customers</h2>
      @if (auth.canWrite()) {
        <button mat-flat-button (click)="open()">New customer</button>
      }
    </div>
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    <table mat-table [dataSource]="customers()">
      <ng-container matColumnDef="id">
        <th mat-header-cell *matHeaderCellDef>Id</th>
        <td mat-cell *matCellDef="let c">{{ c.id }}</td>
      </ng-container>
      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let c">{{ c.name }}</td>
      </ng-container>
      <ng-container matColumnDef="email">
        <th mat-header-cell *matHeaderCellDef>Email</th>
        <td mat-cell *matCellDef="let c">{{ c.email }}</td>
      </ng-container>
      <ng-container matColumnDef="updatedAt">
        <th mat-header-cell *matHeaderCellDef>Updated</th>
        <td mat-cell *matCellDef="let c">{{ c.updatedAt | date: 'short' }}</td>
      </ng-container>
      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let c">
          @if (auth.canWrite()) {
            <button mat-button (click)="open(c)">Edit</button>
          }
        </td>
      </ng-container>
      <tr mat-header-row *matHeaderRowDef="columns"></tr>
      <tr mat-row *matRowDef="let row; columns: columns"></tr>
    </table>
    @if (!loading() && customers().length === 0) {
      <p>No customers yet.</p>
    }
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    table {
      width: 100%;
    }
  `,
})
export class Customers implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(CustomersApi);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly columns = ['id', 'name', 'email', 'updatedAt', 'actions'];
  protected readonly customers = signal<Customer[]>([]);
  protected readonly loading = signal(false);

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (list) => {
        this.customers.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  open(customer: Customer | null = null) {
    this.dialog
      .open<CustomerForm, Customer | null, CustomerFormResult>(CustomerForm, { data: customer })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'saved') this.snack.open('Customer saved.', 'Close', { duration: 3000 });
        if (result) this.load();
      });
  }
}
