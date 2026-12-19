import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { config } from '../../core/config';
import { OperationalSummary } from '../../data/orders.api';
import { Dashboard, REFRESH_MS } from './dashboard';

const url = `${config.api.query}/query/summary`;
const summary: OperationalSummary = {
  customers: 3,
  orders: 10,
  ordersAmount: 1250.5,
  // No Failed entry on purpose: the API only returns statuses that exist.
  ordersByStatus: [
    { status: 'Completed', count: 6 },
    { status: 'Pending', count: 4 },
  ],
};

function setup() {
  vi.useFakeTimers();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  // The first tick of timer(0, ...) fires on the next macrotask.
  vi.advanceTimersByTime(0);
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

const text = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

describe('Dashboard', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the totals and every known status, in a fixed order, even with no orders in one', () => {
    const { fixture, http } = setup();
    http.expectOne(url).flush(summary);
    fixture.detectChanges();

    const rows = [...fixture.nativeElement.querySelectorAll('.rows li')] as HTMLElement[];
    expect(rows.map((r) => r.querySelector('.name')?.textContent?.trim())).toEqual([
      'schedule Pending',
      'check_circle Completed',
      'error Failed',
    ]);
    expect(rows[1].querySelector('.figure')?.textContent).toContain('6 · 60%');
    expect(rows[2].querySelector('.figure')?.textContent).toContain('0 · 0%');
    expect(text(fixture)).toContain('1,250.50');
  });

  it('asks again every 30 seconds', () => {
    const { http } = setup();
    http.expectOne(url).flush(summary);
    vi.advanceTimersByTime(REFRESH_MS);
    http.expectOne(url).flush(summary);
  });

  it('keeps the last data, says the refresh failed, and tries again on the next tick', () => {
    const { fixture, http } = setup();
    http.expectOne(url).flush(summary);
    vi.advanceTimersByTime(REFRESH_MS);
    http.expectOne(url).flush(null, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();
    expect(text(fixture)).toContain('Last refresh failed.');
    expect(text(fixture)).toContain('Completed');

    vi.advanceTimersByTime(REFRESH_MS);
    http.expectOne(url).flush(summary);
    fixture.detectChanges();
    expect(text(fixture)).not.toContain('Last refresh failed.');
  });
});
