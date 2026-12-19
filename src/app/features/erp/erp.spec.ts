import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../core/auth.service';
import { config } from '../../core/config';
import { errorInterceptor } from '../../core/error.interceptor';
import { ErpOrder } from '../../data/erp.api';
import { Order } from '../../data/orders.api';
import { Erp } from './erp';

const faultsUrl = `${config.api.erp}/erp/_faults`;
const hubOrder: Order = {
  id: 'O-1',
  customerId: 'C-1',
  status: 'Completed',
  amount: 10,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const erpOrder: ErpOrder = {
  orderId: 'O-1',
  erpReference: 'ERP-1',
  customerId: 'C-1',
  status: 'Pending',
  amount: 10,
  revision: 1,
  receivedAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  eventAt: '2026-01-01T00:00:00Z',
};

function setup(roles: string[] = ['Operator']) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([errorInterceptor])),
      provideHttpClientTesting(),
      {
        provide: AuthService,
        useValue: {
          canRead: () => roles.some((r) => r !== 'Auditor'),
          canWrite: () => roles.some((r) => r === 'Operator' || r === 'Administrator'),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Erp);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(faultsUrl).flush({ failureRate: 0.5, latencyMs: 200, failureStatus: 500 });
  fixture.detectChanges();
  return { fixture, http, el: fixture.nativeElement as HTMLElement };
}

function compare(fixture: ReturnType<typeof setup>['fixture']) {
  const cmp = fixture.componentInstance as unknown as {
    lookup: { setValue(v: object): void };
    compare(): void;
  };
  cmp.lookup.setValue({ id: 'O-1', customerId: 'C-1' });
  cmp.compare();
}

describe('Erp', () => {
  it('loads the current faults into the form', () => {
    const { el } = setup();
    const inputs = [...el.querySelectorAll('input')] as HTMLInputElement[];
    expect(inputs.map((i) => i.value).slice(0, 3)).toEqual(['0.5', '200', '500']);
  });

  it('applies the faults with PUT', () => {
    const { fixture, http } = setup();
    (fixture.componentInstance as unknown as { saveFaults(): void }).saveFaults();
    const req = http.expectOne(faultsUrl);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ failureRate: 0.5, latencyMs: 200, failureStatus: 500 });
    req.flush(req.request.body);
  });

  it('hides the write buttons from a Viewer', () => {
    const { el } = setup(['Viewer']);
    expect(el.textContent).not.toContain('Apply');
    expect(el.textContent).toContain('Hub vs ERP');
  });

  it('hides the order comparison from an Auditor', () => {
    const { el } = setup(['Auditor']);
    expect(el.textContent).not.toContain('Hub vs ERP');
  });

  it('highlights what differs between the hub and the ERP', () => {
    const { fixture, http, el } = setup();
    compare(fixture);
    http.expectOne(`${config.api.orders}/orders/O-1?customerId=C-1`).flush(hubOrder);
    http.expectOne(`${config.api.erp}/erp/orders/O-1`).flush(erpOrder);
    fixture.detectChanges();
    expect([...el.querySelectorAll('.diff')].map((d) => d.textContent?.trim())).toEqual([
      'Completed',
      'Pending',
    ]);
    expect(el.textContent).toContain('disagree');
  });

  it('says the ERP has not received an order it answers 404 for', () => {
    const { fixture, http, el } = setup();
    const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    compare(fixture);
    http.expectOne(`${config.api.orders}/orders/O-1?customerId=C-1`).flush(hubOrder);
    http
      .expectOne(`${config.api.erp}/erp/orders/O-1`)
      .flush(null, { status: 404, statusText: 'x' });
    fixture.detectChanges();
    expect(el.textContent).toContain('has not received this order yet');
    expect(open).not.toHaveBeenCalled();
  });

  it('does not send anything when a Viewer submits the faults form', () => {
    const { fixture, http } = setup(['Viewer']);
    const cmp = fixture.componentInstance as unknown as { saveFaults(): void; reset(): void };
    cmp.saveFaults();
    cmp.reset();
    http.expectNone(faultsUrl);
  });

  it('tells the user when the mock rejects the values, and shows the real settings again', () => {
    const { fixture, http } = setup();
    const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    (fixture.componentInstance as unknown as { reset(): void }).reset();
    http
      .expectOne(faultsUrl)
      .flush(
        { errors: { faults: ['failureRate must be 0..1.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(open).toHaveBeenCalledWith('failureRate must be 0..1.', 'Close', expect.anything());
    // The form is not left showing the values that were refused.
    http.expectOne(faultsUrl).flush({ failureRate: 0.5, latencyMs: 200, failureStatus: 500 });
  });

  it('keeps working when the mock adds a field to its answer', () => {
    const { fixture, http } = setup();
    (fixture.componentInstance as unknown as { saveFaults(): void }).saveFaults();
    http
      .expectOne(faultsUrl)
      .flush({ failureRate: 0.2, latencyMs: 1, failureStatus: 502, since: 'x' });
    const inputs = [...fixture.nativeElement.querySelectorAll('input')] as HTMLInputElement[];
    fixture.detectChanges();
    expect(inputs[0].value).toBe('0.2');
  });

  it('shows the last lookup when an older one answers late', () => {
    const { fixture, http, el } = setup();
    const cmp = fixture.componentInstance as unknown as {
      lookup: { setValue(v: object): void };
      compare(): void;
    };
    cmp.lookup.setValue({ id: 'O-1', customerId: 'C-1' });
    cmp.compare();
    const first = [
      http.expectOne(`${config.api.orders}/orders/O-1?customerId=C-1`),
      http.expectOne(`${config.api.erp}/erp/orders/O-1`),
    ];
    cmp.lookup.setValue({ id: 'O-2', customerId: 'C-1' });
    cmp.compare();
    http
      .expectOne(`${config.api.orders}/orders/O-2?customerId=C-1`)
      .flush({ ...hubOrder, id: 'O-2', status: 'Pending' });
    http.expectOne(`${config.api.erp}/erp/orders/O-2`).flush({ ...erpOrder, orderId: 'O-2' });
    expect(first[0].cancelled).toBe(true);
    fixture.detectChanges();
    expect(el.textContent).toContain('agree');
  });
});
