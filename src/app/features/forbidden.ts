import { Component } from '@angular/core';

@Component({
  selector: 'app-forbidden',
  template: `<h2>No access</h2>
    <p>Your role cannot read orders or customers. Ask an administrator to assign you a role.</p>`,
})
export class Forbidden {}
