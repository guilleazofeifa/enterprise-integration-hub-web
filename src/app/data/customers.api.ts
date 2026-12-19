import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { config } from '../core/config';

/** Mirrors CustomerService.Customers.Customer; `_etag` is the Cosmos concurrency token. */
export interface Customer {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
  _etag?: string;
}

export interface CustomerInput {
  name: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class CustomersApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${config.api.customers}/customers`;

  list() {
    return this.http.get<Customer[]>(this.url);
  }

  create(input: CustomerInput) {
    return this.http.post<Customer>(this.url, input);
  }

  /** Sends the version the user saw as If-Match, so a concurrent change answers 412 instead of being overwritten. */
  update(customer: Customer, input: CustomerInput) {
    const headers = customer._etag ? new HttpHeaders({ 'If-Match': customer._etag }) : undefined;
    return this.http.put<Customer>(`${this.url}/${customer.id}`, input, { headers });
  }
}
