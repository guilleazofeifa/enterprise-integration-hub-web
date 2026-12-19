import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { config } from '../../core/config';
import { Customer, CustomersApi } from '../../data/customers.api';
import { CustomerForm } from './customer-form';

const url = `${config.api.customers}/customers`;
const existing: Customer = {
  id: 'CUS-1',
  name: 'Ana',
  email: 'ana@example.com',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  _etag: '"v1"',
};

function setup(data: Customer | null) {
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

describe('CustomersApi', () => {
  it('sends the etag the user saw as If-Match on update', () => {
    const { http } = setup(null);
    TestBed.inject(CustomersApi)
      .update(existing, { name: 'Ana B', email: 'ana@example.com' })
      .subscribe();
    const req = http.expectOne(`${url}/CUS-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.get('If-Match')).toBe('"v1"');
    expect(req.request.body).toEqual({ name: 'Ana B', email: 'ana@example.com' });
  });

  it('creates with POST and no If-Match', () => {
    const { http } = setup(null);
    TestBed.inject(CustomersApi).create({ name: 'Bo', email: 'bo@example.com' }).subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.has('If-Match')).toBe(false);
  });
});

describe('CustomerForm', () => {
  const fill = (form: CustomerForm, name: string, email: string) =>
    (form as unknown as { form: { patchValue(v: object): void } }).form.patchValue({ name, email });

  it('does not submit an invalid form', () => {
    const { http } = setup(null);
    const form = TestBed.createComponent(CustomerForm).componentInstance;
    fill(form, '', 'not-an-email');
    form.save();
    http.expectNone(url);
  });

  it('closes with "saved" after a successful create', () => {
    const { http, ref } = setup(null);
    const form = TestBed.createComponent(CustomerForm).componentInstance;
    fill(form, 'Bo', 'bo@example.com');
    form.save();
    http.expectOne(url).flush({ ...existing, id: 'CUS-2' });
    expect(ref.close).toHaveBeenCalledWith('saved');
  });

  it('closes with "stale" on 412 so the list reloads', () => {
    const { http, ref } = setup(existing);
    const form = TestBed.createComponent(CustomerForm).componentInstance;
    form.save();
    http.expectOne(`${url}/CUS-1`).flush(null, { status: 412, statusText: 'Precondition Failed' });
    expect(ref.close).toHaveBeenCalledWith('stale');
  });

  it('puts the server validation message on the field and stays open', () => {
    const { http, ref } = setup(null);
    const fixture = TestBed.createComponent(CustomerForm);
    const form = fixture.componentInstance;
    fill(form, 'Bo', 'bo@example.com');
    form.save();
    http
      .expectOne(url)
      .flush(
        { errors: { email: ['A valid email address is required.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(ref.close).not.toHaveBeenCalled();
    const control = (form as unknown as { form: { controls: { email: { errors: unknown } } } }).form
      .controls.email;
    expect(control.errors).toEqual({ server: 'A valid email address is required.' });
  });
});
