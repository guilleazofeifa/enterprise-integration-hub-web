import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { config } from '../core/config';
import { NOT_FOUND_IS_EXPECTED } from '../core/error.interceptor';

/** Mirrors ErpMock.Erp.FaultSettings. The mock rejects values outside these ranges with a 400. */
export interface FaultSettings {
  failureRate: number; // 0..1, share of order writes that fail
  latencyMs: number; // 0..60000
  failureStatus: number; // 400..599
}

/** Mirrors ErpMock.Erp.ErpOrderRecord. */
export interface ErpOrder {
  orderId: string;
  erpReference: string;
  customerId: string;
  status: string;
  amount: number;
  revision: number;
  receivedAt: string;
  updatedAt: string;
  eventAt: string;
}

/** The ERP mock has no auth (and no Entra token is sent to it): it is a dev-only test double. */
@Injectable({ providedIn: 'root' })
export class ErpApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${config.api.erp}/erp`;

  faults() {
    return this.http.get<FaultSettings>(`${this.url}/_faults`);
  }

  setFaults(settings: FaultSettings) {
    return this.http.put<FaultSettings>(`${this.url}/_faults`, settings);
  }

  order(id: string) {
    return this.http.get<ErpOrder>(`${this.url}/orders/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(NOT_FOUND_IS_EXPECTED, true),
    });
  }
}
