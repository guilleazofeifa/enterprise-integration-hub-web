import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { config } from '../core/config';
import { NOT_FOUND_IS_EXPECTED } from '../core/error.interceptor';

export type OrderStatus = 'Pending' | 'Completed' | 'Failed';
export const ORDER_STATUSES: OrderStatus[] = ['Pending', 'Completed', 'Failed'];

/** Completed and Failed are final: the Order service answers 409 to any change. */
export const isTerminal = (status: OrderStatus) => status !== 'Pending';

/** Mirrors OrderService.Orders.Order (and the Query service's OrderView). */
export interface Order {
  id: string;
  customerId: string;
  status: OrderStatus;
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OperationalSummary {
  customers: number;
  orders: number;
  ordersAmount: number;
  ordersByStatus: { status: string; count: number }[];
}

export interface OrderSearch {
  status?: OrderStatus | '';
  customerId?: string;
  limit?: number;
}

/** Writes and single reads go to the Order service (customerId is its partition key and is always required). */
@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${config.api.orders}/orders`;

  create(input: { customerId: string; amount: number }) {
    return this.http.post<Order>(this.url, input);
  }

  /** `quiet` is for callers that explain a 404 themselves (the ERP comparison). */
  get(customerId: string, id: string, quiet = false) {
    return this.http.get<Order>(`${this.url}/${id}`, {
      params: { customerId },
      context: new HttpContext().set(NOT_FOUND_IS_EXPECTED, quiet),
    });
  }

  update(order: Order, changes: { status: OrderStatus; amount: number }) {
    return this.http.put<Order>(`${this.url}/${order.id}`, {
      customerId: order.customerId,
      ...changes,
    });
  }
}

/** The CQRS read side: searches across customers, which the Order service cannot do. */
@Injectable({ providedIn: 'root' })
export class QueryApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${config.api.query}/query`;

  searchOrders(search: OrderSearch) {
    let params = new HttpParams();
    if (search.status) params = params.set('status', search.status);
    if (search.customerId?.trim()) params = params.set('customerId', search.customerId.trim());
    if (search.limit) params = params.set('limit', search.limit);
    return this.http.get<Order[]>(`${this.url}/orders`, { params });
  }

  summary() {
    return this.http.get<OperationalSummary>(`${this.url}/summary`);
  }
}
