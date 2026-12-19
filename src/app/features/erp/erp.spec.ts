import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth.service';
import { config } from '../../core/config';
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
      provideHttpClient(),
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
    compare(fixture);
    http.expectOne(`${config.api.orders}/orders/O-1?customerId=C-1`).flush(hubOrder);
    http
      .expectOne(`${config.api.erp}/erp/orders/O-1`)
      .flush(null, { status: 404, statusText: 'x' });
    fixture.detectChanges();
    expect(el.textContent).toContain('has not received this order yet');
  });
});
