import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { config } from '../../core/config';
import { Order, OrdersApi, QueryApi, isTerminal } from '../../data/orders.api';
import { OrderForm } from './order-form';

const orders = `${config.api.orders}/orders`;
const query = `${config.api.query}/query`;
const pending: Order = {
  id: 'ORD-1',
  customerId: 'CUS-1',
  status: 'Pending',
  amount: 10,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function setup(data: Order | null) {
  const ref = { close: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: MAT_DIALOG_DATA, useValue: data },
      { provide: MatDialogRef, useValue: ref },
    ],
  });
  return { ref, http: TestBed.inject(HttpTestingController) };
}

describe('QueryApi.searchOrders', () => {
  it('sends only the filters that are set', () => {
    const { http } = setup(null);
    TestBed.inject(QueryApi)
      .searchOrders({ status: 'Failed', customerId: ' CUS-1 ', limit: 20 })
      .subscribe();
    const req = http.expectOne((r) => r.url === `${query}/orders`);
    expect(req.request.params.get('status')).toBe('Failed');
    expect(req.request.params.get('customerId')).toBe('CUS-1');
    expect(req.request.params.get('limit')).toBe('20');
  });

  it('sends nothing for empty filters', () => {
    const { http } = setup(null);
    TestBed.inject(QueryApi).searchOrders({ status: '', customerId: '' }).subscribe();
    const req = http.expectOne((r) => r.url === `${query}/orders`);
    expect(req.request.params.keys()).toEqual([]);
  });
});

describe('OrdersApi', () => {
  it('reads one order with its customerId (the partition key)', () => {
    const { http } = setup(null);
    TestBed.inject(OrdersApi).get('CUS-1', 'ORD-1').subscribe();
    const req = http.expectOne((r) => r.url === `${orders}/ORD-1`);
    expect(req.request.params.get('customerId')).toBe('CUS-1');
  });

  it('updates with the order customerId and the changes', () => {
    const { http } = setup(null);
    TestBed.inject(OrdersApi).update(pending, { status: 'Completed', amount: 12 }).subscribe();
    const req = http.expectOne(`${orders}/ORD-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ customerId: 'CUS-1', status: 'Completed', amount: 12 });
  });

  it('knows which statuses are final', () => {
    expect(isTerminal('Pending')).toBe(false);
    expect(isTerminal('Completed')).toBe(true);
    expect(isTerminal('Failed')).toBe(true);
  });
});

describe('OrderForm', () => {
  const formOf = (c: OrderForm) =>
    (
      c as unknown as {
        form: { patchValue(v: object): void; controls: Record<string, { errors: unknown }> };
      }
    ).form;

  it('creates an order for the chosen customer', () => {
    const { http, ref } = setup(null);
    const fixture = TestBed.createComponent(OrderForm);
    fixture.detectChanges();
    http.expectOne(`${config.api.customers}/customers`).flush([]);
    formOf(fixture.componentInstance).patchValue({ customerId: 'CUS-1', amount: 25 });
    fixture.componentInstance.save();
    const req = http.expectOne(orders);
    expect(req.request.body).toEqual({ customerId: 'CUS-1', amount: 25 });
    req.flush(pending);
    expect(ref.close).toHaveBeenCalledWith('saved');
  });

  it('does not submit a zero amount', () => {
    const { http } = setup(null);
    const fixture = TestBed.createComponent(OrderForm);
    fixture.detectChanges();
    http.expectOne(`${config.api.customers}/customers`).flush([]);
    formOf(fixture.componentInstance).patchValue({ customerId: 'CUS-1', amount: 0 });
    fixture.componentInstance.save();
    http.expectNone(orders);
  });

  it('stays open on 409 so the user can read the message and reload', () => {
    const { http, ref } = setup(pending);
    const form = TestBed.createComponent(OrderForm).componentInstance;
    formOf(form).patchValue({ status: 'Completed', amount: 10 });
    form.save();
    http
      .expectOne(`${orders}/ORD-1`)
      .flush({ error: 'x' }, { status: 409, statusText: 'Conflict' });
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('shows the server validation message on the amount field', () => {
    const { http } = setup(pending);
    const form = TestBed.createComponent(OrderForm).componentInstance;
    formOf(form).patchValue({ amount: 5 });
    form.save();
    http
      .expectOne(`${orders}/ORD-1`)
      .flush(
        { errors: { amount: ['Amount must be greater than zero.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(formOf(form).controls['amount'].errors).toEqual({
      server: 'Amount must be greater than zero.',
    });
  });
});
